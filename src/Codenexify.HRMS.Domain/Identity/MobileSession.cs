namespace Codenexify.HRMS.Domain.Identity;

/// <summary>
/// A signed-in mobile app (one per device). The app holds a long-lived refresh token and exchanges it for short-lived
/// access tokens; only SHA-256 hashes are stored. Each refresh replaces the token (rotation): presenting an old token
/// again means it was copied, so the whole session is revoked. A password change (new security stamp), sign-out,
/// or the user being disabled ends the session.
/// Not a tenant entity: refresh requests arrive without a signed-in user and the row itself names the organization.
/// </summary>
public class MobileSession
{
    public long Id { get; set; }
    public int OrganizationId { get; set; }
    public int UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    /// <summary>The token this one replaced; seeing it again means a stolen token is being replayed.</summary>
    public string? PreviousTokenHash { get; set; }
    /// <summary>The user's security stamp when the session started; a password change makes it stale.</summary>
    public string SecurityStamp { get; set; } = string.Empty;
    public string? DeviceName { get; set; }
    public string? Platform { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime LastUsedAtUtc { get; set; }
    /// <summary>Sliding expiry: pushed forward on every refresh, never past <see cref="AbsoluteExpiresAtUtc"/>.</summary>
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime AbsoluteExpiresAtUtc { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
    public string? RevokedReason { get; set; }
    public string? LastIp { get; set; }
    /// <summary>The device's Firebase Cloud Messaging token (push notifications), sent by the app after sign-in.</summary>
    public string? PushToken { get; set; }
    public DateTime? PushTokenUpdatedAtUtc { get; set; }
}
