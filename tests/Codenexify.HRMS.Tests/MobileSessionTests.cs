using Codenexify.HRMS.Application.Identity;
using Codenexify.HRMS.Application.Tenancy;
using Codenexify.HRMS.Infrastructure.Persistence;
using Codenexify.HRMS.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Codenexify.HRMS.Tests;

/// <summary>Mobile app sessions: rotating refresh tokens. Clock: 15 June 2026.</summary>
public sealed class MobileSessionTests : IAsyncLifetime
{
    private TestHost _host = null!;
    private int _org;
    private const string Password = "Passw0rd!x";

    public async Task InitializeAsync()
    {
        _host = await TestHost.CreateAsync();
        _org = await _host.ProvisionAsync("mob", "FOUNDATION", trial: false, password: Password);
    }

    public async Task DisposeAsync() => await _host.DisposeAsync();
    private static T S<T>(IServiceProvider sp) where T : notnull => sp.GetRequiredService<T>();

    private async Task<(AuthenticatedPrincipal Principal, MobileSessionIssue Session)> SignInAsync(string device = "Test phone")
    {
        _host.Context.AsAnonymous();
        var r = await _host.RunAsync(sp => S<ITenantAuthService>(sp).SignInAsync("mob", "admin@mob.test", Password, "10.0.0.1", "tests"));
        Assert.True(r.Succeeded, r.Message);
        var s = await _host.RunAsync(sp => S<IMobileSessionService>(sp).StartAsync(r.Principal!, device, "android", "10.0.0.1"));
        return (r.Principal!, s);
    }

    private Task<MobileSessionRefresh?> RefreshAsync(string token)
    {
        _host.Context.AsAnonymous();
        return _host.RunAsync(sp => S<IMobileSessionService>(sp).RefreshAsync(token, "10.0.0.2"));
    }

    [Fact]
    public async Task Refresh_rotates_the_token_and_a_replayed_old_token_ends_the_session()
    {
        var (_, first) = await SignInAsync();
        Assert.False(string.IsNullOrEmpty(first.RefreshToken));

        var second = await RefreshAsync(first.RefreshToken);
        Assert.NotNull(second);
        Assert.Equal("admin@mob.test", second!.Principal.Email);
        Assert.NotEqual(first.RefreshToken, second.Session.RefreshToken);
        Assert.Equal(first.SessionId, second.Session.SessionId);

        // Only hashes are stored.
        _host.Context.AsPlatform();
        var row = await _host.RunAsync(sp => S<AppDbContext>(sp).MobileSessions.SingleAsync());
        Assert.NotEqual(second.Session.RefreshToken, row.TokenHash);
        Assert.Equal(MobileSessionService.Hash(second.Session.RefreshToken), row.TokenHash);

        // Someone replays the old token: refused, and the session is ended so the copy and the original both stop working.
        Assert.Null(await RefreshAsync(first.RefreshToken));
        Assert.Null(await RefreshAsync(second.Session.RefreshToken));
    }

    [Fact]
    public async Task Sessions_end_on_sign_out_password_change_disabled_user_and_expiry()
    {
        // Sign out.
        var (_, a) = await SignInAsync("Phone A");
        await _host.RunAsync(async sp => { await S<IMobileSessionService>(sp).RevokeAsync(a.RefreshToken, "Signed out"); return 0; });
        Assert.Null(await RefreshAsync(a.RefreshToken));

        // Password change (new security stamp) ends existing sessions.
        var (principal, b) = await SignInAsync("Phone B");
        _host.Context.AsTenant(_org, principal.UserId);
        var changed = await _host.RunAsync(sp => S<ITenantAdminService>(sp).ChangeOwnPasswordAsync(Password, "N3w-Passw0rd!x"));
        Assert.True(changed.Succeeded, changed.Error);
        Assert.Null(await RefreshAsync(b.RefreshToken));

        // A session that is used keeps sliding; one left unused past the sliding lifetime expires.
        _host.Context.AsAnonymous();
        var again = await _host.RunAsync(sp => S<ITenantAuthService>(sp).SignInAsync("mob", "admin@mob.test", "N3w-Passw0rd!x", null, null));
        Assert.True(again.Succeeded, again.Message);
        var c = await _host.RunAsync(sp => S<IMobileSessionService>(sp).StartAsync(again.Principal!, "Phone C", "ios", null));
        _host.Clock.UtcNow = _host.Clock.UtcNow + MobileSessionService.SlidingLifetime - TimeSpan.FromDays(1);
        var kept = await RefreshAsync(c.RefreshToken);
        Assert.NotNull(kept); // used just in time: extended
        _host.Clock.UtcNow = _host.Clock.UtcNow + MobileSessionService.SlidingLifetime + TimeSpan.FromMinutes(1);
        Assert.Null(await RefreshAsync(kept!.Session.RefreshToken)); // then left unused too long
    }

    [Fact]
    public async Task A_disabled_user_cannot_refresh()
    {
        var (_, s) = await SignInAsync();
        _host.Context.AsPlatform();
        await _host.RunAsync(async sp =>
        {
            var db = S<AppDbContext>(sp);
            (await db.Users.IgnoreQueryFilters().SingleAsync(u => u.Email == "admin@mob.test" && u.OrganizationId == _org)).IsActive = false;
            return await db.SaveChangesAsync();
        });
        Assert.Null(await RefreshAsync(s.RefreshToken));
        _host.Context.AsPlatform();
        var reason = await _host.RunAsync(sp => S<AppDbContext>(sp).MobileSessions.Select(x => x.RevokedReason).SingleAsync());
        Assert.Equal("Account changed", reason);
    }

    [Fact]
    public async Task Users_see_and_end_only_their_own_sessions()
    {
        var (p, a) = await SignInAsync("Phone A");
        var (_, b) = await SignInAsync("Phone B");
        _host.Context.AsTenant(_org, p.UserId);
        var list = await _host.RunAsync(sp => S<IMobileSessionService>(sp).ForUserAsync(_org, p.UserId, a.SessionId));
        Assert.Equal(2, list.Count);
        Assert.True(list.Single(x => x.Id == a.SessionId).IsCurrent);

        Assert.False(await _host.RunAsync(sp => S<IMobileSessionService>(sp).RevokeByIdAsync(_org, p.UserId + 999, b.SessionId))); // someone else
        Assert.True(await _host.RunAsync(sp => S<IMobileSessionService>(sp).RevokeByIdAsync(_org, p.UserId, b.SessionId)));
        Assert.Null(await RefreshAsync(b.RefreshToken));
        Assert.NotNull(await RefreshAsync(a.RefreshToken));
    }
}
