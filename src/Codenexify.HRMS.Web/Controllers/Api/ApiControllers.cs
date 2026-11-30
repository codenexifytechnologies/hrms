using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Identity;
using Codenexify.HRMS.Application.Subscriptions;
using Codenexify.HRMS.Application.Tenancy;
using Codenexify.HRMS.Application.Time;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace Codenexify.HRMS.Web.Controllers.Api;

/// <param name="DeviceName">Optional, e.g. "Priya's Pixel 8"; shown in the user's list of signed-in devices.</param>
/// <param name="Platform">Optional: android, ios or web.</param>
public sealed record TokenRequest([Required] string CompanyCode, [Required, EmailAddress] string Email, [Required] string Password,
    string? DeviceName = null, string? Platform = null);

/// <summary>
/// AccessToken is short-lived (Jwt:LifetimeMinutes). RefreshToken (mobile apps) lasts up to 30 days unused / 180 days in total;
/// exchange it at /api/v1/auth/refresh for new tokens. Every refresh returns a NEW refresh token: store it and drop the old one.
/// </summary>
public sealed record TokenResponse(string AccessToken, DateTime ExpiresAtUtc, string? RefreshToken = null, DateTime? RefreshExpiresAtUtc = null,
    bool MustChangePassword = false, string TokenType = "Bearer");

public sealed record RefreshRequest([Required] string RefreshToken);

/// <summary>Mobile / integration API. Bearer tokens only — cookies are never accepted here, so no CSRF surface.</summary>
[ApiController]
[IgnoreAntiforgeryToken]
[Route("api/v1/auth")]
public sealed class AuthApiController(ITenantAuthService auth, IMobileSessionService sessions, TokenService tokens) : ControllerBase
{
    private string? Ip => HttpContext.Connection.RemoteIpAddress?.ToString();

    /// <summary>Exchanges organization user credentials for an access token and a refresh token.</summary>
    [HttpPost("token"), AllowAnonymous, EnableRateLimiting("login")]
    [ProducesResponseType<TokenResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Token(TokenRequest request, CancellationToken ct)
    {
        var result = await auth.SignInAsync(request.CompanyCode, request.Email, request.Password, Ip, Request.Headers.UserAgent.ToString(), ct);
        if (!result.Succeeded)
            return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Authentication failed", detail: result.Message);
        var session = await sessions.StartAsync(result.Principal!, request.DeviceName, request.Platform, Ip, ct);
        var (token, expires) = tokens.Issue(result.Principal!, session.SessionId);
        return Ok(new TokenResponse(token, expires, session.RefreshToken, session.RefreshExpiresAtUtc, result.Principal!.MustChangePassword));
    }

    /// <summary>New access + refresh tokens for a valid refresh token. 401 means the app must sign in again.</summary>
    [HttpPost("refresh"), AllowAnonymous, EnableRateLimiting("refresh")]
    [ProducesResponseType<TokenResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Refresh(RefreshRequest request, CancellationToken ct)
    {
        var r = await sessions.RefreshAsync(request.RefreshToken, Ip, ct);
        if (r is null)
            return Problem(statusCode: StatusCodes.Status401Unauthorized, title: "Session ended", detail: "Please sign in again.");
        var (token, expires) = tokens.Issue(r.Principal, r.Session.SessionId);
        return Ok(new TokenResponse(token, expires, r.Session.RefreshToken, r.Session.RefreshExpiresAtUtc, r.Principal.MustChangePassword));
    }

    /// <summary>Signs this device out (its refresh token stops working). Always succeeds.</summary>
    [HttpPost("logout"), AllowAnonymous]
    public async Task<IActionResult> Logout(RefreshRequest request, CancellationToken ct)
    {
        await sessions.RevokeAsync(request.RefreshToken, "Signed out", ct);
        return Ok(new { ok = true });
    }

    /// <summary>
    /// Emails a password reset link (valid 30 minutes, single use) when the company code and email match an active login.
    /// Always answers 202 with the same body, so it never reveals whether an account exists.
    /// </summary>
    [HttpPost("forgot-password"), AllowAnonymous, EnableRateLimiting("login")]
    [ProducesResponseType(StatusCodes.Status202Accepted)]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request, [FromServices] IPasswordResetService resets,
        [FromServices] IConfiguration config, [FromServices] IHostEnvironment env, [FromServices] ILogger<AuthApiController> logger, CancellationToken ct)
    {
        var baseUrl = PublicUrl.For(Request, config, env);
        if (baseUrl is null) logger.LogError("Password reset email not sent: set Platform:PublicUrl so emailed links point at this site.");
        else await resets.RequestForCompanyUserAsync(request.CompanyCode, request.Email, baseUrl, Ip, ct);
        return Accepted(new { message = "If an account matches, a password reset link is on its way. Check your inbox and spam folder." });
    }

    /// <summary>Cheap, anonymous liveness check. The app calls it at launch so a sleeping server starts while the splash plays.</summary>
    [HttpGet("/api/v1/ping"), AllowAnonymous]
    public IActionResult Ping() => Ok(new { ok = true });
}

public sealed record ForgotPasswordRequest([Required, StringLength(30)] string CompanyCode, [Required, EmailAddress, StringLength(200)] string Email);

public sealed record ChangePasswordRequest([Required] string CurrentPassword, [Required, StringLength(100, MinimumLength = 10)] string NewPassword,
    string? RefreshToken = null, string? DeviceName = null, string? Platform = null);

[ApiController]
[IgnoreAntiforgeryToken]
[Authorize(Policy = Policies.TenantApi)]
[EnableRateLimiting("api")]
[Route("api/v1/me")]
public sealed class MeApiController(ITenantAdminService admin, IFeatureAccessService features, ISelfServiceNav nav, IEmployeeService employees,
    ITenantAuthService auth, IMobileSessionService sessions, TokenService tokens) : ControllerBase
{
    private int UserId => User.GetUserId() ?? 0;
    private int OrgId => int.TryParse(User.FindFirstValue(ClaimNames.OrganizationId), out var o) ? o : 0;
    private long? SessionId => long.TryParse(User.FindFirstValue(ClaimNames.MobileSession), out var s) ? s : null;

    /// <summary>
    /// Everything the app's home screen needs in one call: the user, their employee record, the organization and its brand
    /// colour, permissions, enabled modules and badge counts.
    /// </summary>
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var me = await admin.GetMeAsync(ct);
        if (me is null) return NotFound();
        var canSeeProfileChanges = User.HasPermission(Application.Catalog.TenantPermissions.EmployeesManage);
        var info = await nav.GetAsync(canSeeProfileChanges, ct);
        var enabled = await features.GetEnabledFeaturesAsync(info.OrganizationId, ct);
        object? employee = null;
        if (info.EmployeeId is int eid && await employees.GetProfileAsync(eid, includeSensitive: false, ct) is { } p)
        {
            var e = p.Employee;
            employee = new
            {
                e.Id, code = e.EmployeeCode, name = e.FullName, e.FirstName, designation = e.Designation?.Name, department = e.Department?.Name,
                branch = e.Branch?.Name, manager = e.ReportingManager?.FullName, e.DateOfJoining, status = e.Status.ToString(), isManager = info.IsManager
            };
        }
        return Ok(new
        {
            user = new { me.Id, me.FullName, me.Email, me.Roles, mustChangePassword = User.HasClaim(c => c.Type == ClaimNames.MustChangePassword) },
            employee,
            organization = new { id = info.OrganizationId, code = User.FindFirstValue(ClaimNames.OrganizationCode), name = info.OrganizationName, status = info.OrganizationStatus.ToString(), brandColor = info.BrandColor },
            permissions = User.FindAll(ClaimNames.Permission).Select(c => c.Value).Order(),
            features = enabled.Order(),
            badges = new { pendingApprovals = info.PendingApprovals, unreadNotifications = info.UnreadNotifications, pendingProfileChanges = info.PendingProfileChanges }
        });
    }

    /// <summary>
    /// Changes the password. Every other session (web and mobile) ends; when the app sends its refresh token, this device
    /// gets fresh tokens in the response so it stays signed in.
    /// </summary>
    [HttpPost("password")]
    public async Task<IActionResult> ChangePassword(ChangePasswordRequest request, CancellationToken ct)
    {
        var r = await admin.ChangeOwnPasswordAsync(request.CurrentPassword, request.NewPassword, ct);
        if (!r.Succeeded) return Problem(statusCode: StatusCodes.Status422UnprocessableEntity, title: "Request rejected", detail: r.Error);
        if (request.RefreshToken is { Length: > 0 } old) await sessions.RevokeAsync(old, "Password changed", ct);
        var signIn = await auth.SignInAsync(User.FindFirstValue(ClaimNames.OrganizationCode) ?? "", User.FindFirstValue(ClaimTypes.Email) ?? (await admin.GetMeAsync(ct))?.Email ?? "",
            request.NewPassword, HttpContext.Connection.RemoteIpAddress?.ToString(), Request.Headers.UserAgent.ToString(), ct);
        if (!signIn.Succeeded) return Ok(new { ok = true, signInAgain = true });
        var session = await sessions.StartAsync(signIn.Principal!, request.DeviceName, request.Platform, HttpContext.Connection.RemoteIpAddress?.ToString(), ct);
        var (token, expires) = tokens.Issue(signIn.Principal!, session.SessionId);
        return Ok(new TokenResponse(token, expires, session.RefreshToken, session.RefreshExpiresAtUtc, false));
    }

    /// <summary>Devices where this user is signed in to the app.</summary>
    [HttpGet("sessions")]
    public async Task<IActionResult> Sessions(CancellationToken ct) => Ok(await sessions.ForUserAsync(OrgId, UserId, SessionId, ct));

    public sealed record PushTokenRequest([System.ComponentModel.DataAnnotations.StringLength(512)] string? Token);

    /// <summary>Registers this phone for push notifications (the Firebase token), or turns them off with an empty token.</summary>
    [HttpPut("push-token")]
    public async Task<IActionResult> PushToken(PushTokenRequest request, CancellationToken ct)
    {
        if (SessionId is not long sid) return Problem(statusCode: StatusCodes.Status422UnprocessableEntity, title: "Request rejected", detail: "Push notifications need the mobile app's sign-in.");
        return await sessions.SetPushTokenAsync(OrgId, UserId, sid, request.Token, ct) ? Ok(new { ok = true }) : NotFound();
    }

    [HttpPost("sessions/{id:long}/revoke")]
    public async Task<IActionResult> RevokeSession(long id, CancellationToken ct) =>
        await sessions.RevokeByIdAsync(OrgId, UserId, id, ct) ? Ok(new { ok = true }) : NotFound();
}
