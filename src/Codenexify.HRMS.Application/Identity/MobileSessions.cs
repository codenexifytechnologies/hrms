using System.Security.Cryptography;
using System.Text;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Domain.Identity;
using Microsoft.EntityFrameworkCore;

namespace Codenexify.HRMS.Application.Identity;

public sealed record MobileSessionIssue(string RefreshToken, DateTime RefreshExpiresAtUtc, long SessionId);
public sealed record MobileSessionRefresh(AuthenticatedPrincipal Principal, MobileSessionIssue Session);
public sealed record MobileSessionRow(long Id, string? DeviceName, string? Platform, DateTime CreatedAtUtc, DateTime LastUsedAtUtc, bool IsCurrent);

/// <summary>Long-lived, rotating refresh tokens for the mobile app (see <see cref="MobileSession"/>).</summary>
public interface IMobileSessionService
{
    Task<MobileSessionIssue> StartAsync(AuthenticatedPrincipal principal, string? deviceName, string? platform, string? ip, CancellationToken ct = default);
    /// <summary>Returns null when the token is unknown, expired, revoked, replayed, or the user/organization is no longer allowed in.</summary>
    Task<MobileSessionRefresh?> RefreshAsync(string refreshToken, string? ip, CancellationToken ct = default);
    Task RevokeAsync(string refreshToken, string reason, CancellationToken ct = default);
    Task<IReadOnlyList<MobileSessionRow>> ForUserAsync(int organizationId, int userId, long? currentSessionId, CancellationToken ct = default);
    Task<bool> RevokeByIdAsync(int organizationId, int userId, long sessionId, CancellationToken ct = default);
    /// <summary>Stores (or clears, with null) this device's push token. The same token on any other session is cleared, so a phone never gets a push twice.</summary>
    Task<bool> SetPushTokenAsync(int organizationId, int userId, long sessionId, string? token, CancellationToken ct = default);
}

public sealed class MobileSessionService(IAppDbContext db, ITenantAuthService auth, IClock clock) : IMobileSessionService
{
    /// <summary>Unused for this long, a device must sign in again.</summary>
    public static readonly TimeSpan SlidingLifetime = TimeSpan.FromDays(30);
    /// <summary>However active, a device signs in again after this long.</summary>
    public static readonly TimeSpan AbsoluteLifetime = TimeSpan.FromDays(180);
    public const int MaxSessionsPerUser = 10;

    public static string Hash(string token) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes("mobile-refresh:" + token.Trim()))).ToLowerInvariant();

    private static string NewToken() =>
        Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static string? Clip(string? s, int max) => string.IsNullOrWhiteSpace(s) ? null : s.Trim().Length > max ? s.Trim()[..max] : s.Trim();

    public async Task<MobileSessionIssue> StartAsync(AuthenticatedPrincipal principal, string? deviceName, string? platform, string? ip, CancellationToken ct = default)
    {
        if (principal.OrganizationId is not int orgId) throw new InvalidOperationException("Mobile sessions are for company users only.");
        var now = clock.UtcNow;
        // Keep the newest sessions only, so a lost phone can't hold an unlimited number open.
        var open = await db.MobileSessions.Where(s => s.OrganizationId == orgId && s.UserId == principal.UserId && s.RevokedAtUtc == null)
            .OrderByDescending(s => s.LastUsedAtUtc).ToListAsync(ct);
        foreach (var old in open.Skip(MaxSessionsPerUser - 1)) { old.RevokedAtUtc = now; old.RevokedReason = "Too many devices"; }

        var token = NewToken();
        var session = new MobileSession
        {
            OrganizationId = orgId, UserId = principal.UserId, TokenHash = Hash(token), SecurityStamp = principal.SecurityStamp,
            DeviceName = Clip(deviceName, 100), Platform = Clip(platform, 20), CreatedAtUtc = now, LastUsedAtUtc = now,
            ExpiresAtUtc = now + SlidingLifetime, AbsoluteExpiresAtUtc = now + AbsoluteLifetime, LastIp = Clip(ip, 64)
        };
        db.MobileSessions.Add(session);
        await db.SaveChangesAsync(ct);
        return new MobileSessionIssue(token, session.ExpiresAtUtc, session.Id);
    }

    public async Task<MobileSessionRefresh?> RefreshAsync(string refreshToken, string? ip, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken) || refreshToken.Length > 200) return null;
        var hash = Hash(refreshToken);
        var now = clock.UtcNow;

        // An already-replaced token presented again: someone kept a copy. End that session for everyone holding it.
        var replayed = await db.MobileSessions.FirstOrDefaultAsync(s => s.PreviousTokenHash == hash && s.RevokedAtUtc == null, ct);
        if (replayed is not null)
        {
            replayed.RevokedAtUtc = now;
            replayed.RevokedReason = "Refresh token reused";
            await db.SaveChangesAsync(ct);
            return null;
        }

        var session = await db.MobileSessions.FirstOrDefaultAsync(s => s.TokenHash == hash, ct);
        if (session is null || session.RevokedAtUtc is not null) return null;
        if (session.ExpiresAtUtc <= now || session.AbsoluteExpiresAtUtc <= now)
        {
            session.RevokedAtUtc = now;
            session.RevokedReason = "Expired";
            await db.SaveChangesAsync(ct);
            return null;
        }

        // Same checks as a web session: still active, password unchanged, organization operating.
        var principal = await auth.RefreshAsync(session.OrganizationId, session.UserId, session.SecurityStamp, ct);
        if (principal is null)
        {
            session.RevokedAtUtc = now;
            session.RevokedReason = "Account changed";
            await db.SaveChangesAsync(ct);
            return null;
        }

        var token = NewToken();
        session.PreviousTokenHash = session.TokenHash;
        session.TokenHash = Hash(token);
        session.LastUsedAtUtc = now;
        session.LastIp = Clip(ip, 64);
        var sliding = now + SlidingLifetime;
        session.ExpiresAtUtc = sliding < session.AbsoluteExpiresAtUtc ? sliding : session.AbsoluteExpiresAtUtc;
        await db.SaveChangesAsync(ct);
        return new MobileSessionRefresh(principal, new MobileSessionIssue(token, session.ExpiresAtUtc, session.Id));
    }

    public async Task RevokeAsync(string refreshToken, string reason, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(refreshToken)) return;
        var hash = Hash(refreshToken);
        var session = await db.MobileSessions.FirstOrDefaultAsync(s => s.TokenHash == hash && s.RevokedAtUtc == null, ct);
        if (session is null) return;
        session.RevokedAtUtc = clock.UtcNow;
        session.RevokedReason = Clip(reason, 100);
        await db.SaveChangesAsync(ct);
    }

    public async Task<IReadOnlyList<MobileSessionRow>> ForUserAsync(int organizationId, int userId, long? currentSessionId, CancellationToken ct = default)
    {
        var now = clock.UtcNow;
        return await db.MobileSessions.AsNoTracking()
            .Where(s => s.OrganizationId == organizationId && s.UserId == userId && s.RevokedAtUtc == null && s.ExpiresAtUtc > now)
            .OrderByDescending(s => s.LastUsedAtUtc)
            .Select(s => new MobileSessionRow(s.Id, s.DeviceName, s.Platform, s.CreatedAtUtc, s.LastUsedAtUtc, s.Id == currentSessionId))
            .ToListAsync(ct);
    }

    public async Task<bool> RevokeByIdAsync(int organizationId, int userId, long sessionId, CancellationToken ct = default)
    {
        var session = await db.MobileSessions.FirstOrDefaultAsync(s => s.Id == sessionId && s.OrganizationId == organizationId && s.UserId == userId && s.RevokedAtUtc == null, ct);
        if (session is null) return false;
        session.RevokedAtUtc = clock.UtcNow;
        session.RevokedReason = "Signed out from another device";
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<bool> SetPushTokenAsync(int organizationId, int userId, long sessionId, string? token, CancellationToken ct = default)
    {
        var session = await db.MobileSessions.FirstOrDefaultAsync(s => s.Id == sessionId && s.OrganizationId == organizationId && s.UserId == userId && s.RevokedAtUtc == null, ct);
        if (session is null) return false;
        token = string.IsNullOrWhiteSpace(token) ? null : token.Trim();
        var now = clock.UtcNow;
        if (token is not null)
            foreach (var other in await db.MobileSessions.Where(s => s.PushToken == token && s.Id != sessionId).ToListAsync(ct))
            {
                other.PushToken = null;
                other.PushTokenUpdatedAtUtc = now;
            }
        session.PushToken = token;
        session.PushTokenUpdatedAtUtc = now;
        await db.SaveChangesAsync(ct);
        return true;
    }
}
