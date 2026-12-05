using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Common;
using Microsoft.EntityFrameworkCore;

namespace Codenexify.HRMS.Application.Engagement;

// ====================================================================== push copies of notifications (mobile app)

public enum PushOutcome { Sent, InvalidToken, Failed }

/// <param name="Data">Small string payload the app reads when the notification is tapped (e.g. the link to open).</param>
/// <param name="Channel">Android notification channel the app created (its sound and vibration); see <see cref="PushStyle"/>.</param>
/// <param name="Sound">"default": the phone's own notification sound, as chosen in its settings.</param>
/// <param name="Badge">Unread count shown on the app icon.</param>
public sealed record PushMessage(string Token, string Title, string Body, IReadOnlyDictionary<string, string> Data,
    string Channel = PushStyle.General, string Sound = PushStyle.DefaultSound, int Badge = 0);

/// <summary>
/// Gives every push the HRMS look: a channel per kind of event (each playing the phone's own notification sound and vibration,
/// so it follows the user's sound settings and can be tuned per kind in Android settings), and a small emoji on the title that says at a glance what happened. Decided from the notification's link and title,
/// so every existing and future event is styled without touching the module that raised it.
/// </summary>
public static class PushStyle
{
    // "hrms-*" replaced the "cnx-*" channels, which played the app's own chime: an Android channel's sound can't change once created.
    public const string Action = "hrms-action", Money = "hrms-money", Attendance = "hrms-attendance", People = "hrms-people", General = "hrms-general";
    public const string DefaultSound = "default";

    public sealed record Style(string Channel, string Emoji, string Sound);

    public static Style For(string title, string? link)
    {
        var l = (link ?? "").ToLowerInvariant();
        var t = title.ToLowerInvariant();
        bool Has(params string[] words) => words.Any(w => t.Contains(w, StringComparison.Ordinal));
        bool Under(params string[] prefixes) => prefixes.Any(p => l.StartsWith(p, StringComparison.Ordinal));

        var negative = Has("not approved", "rejected", "declined", "ending");
        var positive = !negative && Has("approved", "corrected", "booked", "enrolled", "signed", "complete", "revised", "available", "published");
        var celebrate = Has("congratulations", "shout-out", "appreciation", "welcome", "promotion");

        // Someone is waiting for this person: approvals, HR queues, letters to sign, tasks, reviews to write.
        if (!positive && !negative && (Under("/me/approvals", "/org/", "/me/sign", "/me/tasks") || Has("to approve", "to review", "to book", "to sign", "to write", "requested", "plan your", "correction", "claim", "request")))
            return new(Action, "⏳", DefaultSound);
        var emoji = negative ? "❌" : celebrate ? "🎉" : positive ? "✅" : "";
        if (Under("/me/payslips", "/me/expenses", "/me/benefits", "/me/compensation")) return new(Money, emoji is "" or "✅" ? "💰" : emoji, DefaultSound);
        if (Under("/me/attendance", "/me/leave", "/me/travel")) return new(Attendance, emoji is "" ? "🕘" : emoji, DefaultSound);
        if (Under("/me/wall")) return new(People, t.StartsWith("announcement", StringComparison.Ordinal) ? "📣" : "💬", DefaultSound);
        if (Under("/me/values", "/me/feedback-hub", "/me/goals", "/me/reviews", "/me/one-on-ones", "/me/onboarding", "/me/promotions", "/me/pips", "/me/assets"))
            return new(People, emoji is "" ? "🌟" : emoji, DefaultSound);
        return new(General, emoji is "" ? "🔔" : emoji, DefaultSound);
    }

    /// <summary>"⏳ Overtime claim" (no double emoji when the title already starts with one).</summary>
    public static string Title(Style s, string title) => s.Emoji.Length == 0 || char.IsSurrogate(title, 0) ? title : $"{s.Emoji} {title}";
}

/// <summary>Delivers a push notification to one device (Firebase Cloud Messaging in production).</summary>
public interface IPushSender
{
    /// <summary>False until the Firebase service account is set in configuration; nothing is sent then.</summary>
    bool IsConfigured { get; }
    Task<PushOutcome> SendAsync(PushMessage message, CancellationToken ct = default);
}

public interface IPushDispatcher
{
    /// <summary>Pushes pending in-app notifications to the users' signed-in phones (platform scope). Returns how many were delivered.</summary>
    Task<int> RunAsync(CancellationToken ct = default);
}

public sealed class PushDispatcher(IAppDbContext db, ICurrentContext context, IClock clock, IPushSender push) : IPushDispatcher
{
    /// <summary>Older notifications are not pushed (no burst of stale alerts when push is first configured).</summary>
    private static readonly TimeSpan MaxAge = TimeSpan.FromHours(12);

    public async Task<int> RunAsync(CancellationToken ct = default)
    {
        if (!context.IsPlatform) throw new TenantIsolationException("The push dispatcher runs in platform scope.");
        var pending = await db.Notifications.Where(n => n.PushPending).OrderBy(n => n.Id).Take(300).ToListAsync(ct);
        if (pending.Count == 0) return 0;

        var now = clock.UtcNow;
        var userIds = pending.Select(n => n.UserId).Distinct().ToList();
        // Only live sessions: a phone that signed out, was revoked or expired gets nothing.
        var devices = !push.IsConfigured ? [] : await db.MobileSessions
            .Where(s => userIds.Contains(s.UserId) && s.PushToken != null && s.RevokedAtUtc == null && s.ExpiresAtUtc > now)
            .ToListAsync(ct);
        var active = (await db.Users.AsNoTracking().Where(u => userIds.Contains(u.Id) && u.IsActive).Select(u => u.Id).ToListAsync(ct)).ToHashSet();
        var unread = new Dictionary<int, int>();

        var sent = 0;
        foreach (var n in pending)
        {
            n.PushPending = false;
            if (n.CreatedAtUtc < now - MaxAge || !active.Contains(n.UserId)) continue;
            var targets = devices.Where(d => d.UserId == n.UserId && d.OrganizationId == n.OrganizationId && d.PushToken != null).ToList();
            if (targets.Count == 0) continue;
            if (!unread.TryGetValue(n.UserId, out var count))
                unread[n.UserId] = count = await db.Notifications.CountAsync(x => x.UserId == n.UserId && !x.IsRead, ct);
            var style = PushStyle.For(n.Title, n.Link);
            var data = new Dictionary<string, string>
            {
                ["notificationId"] = n.Id.ToString(System.Globalization.CultureInfo.InvariantCulture), ["badge"] = count.ToString(System.Globalization.CultureInfo.InvariantCulture),
                ["category"] = style.Channel
            };
            if (n.Link is { Length: > 0 } link) data["link"] = link;
            foreach (var d in targets)
            {
                var outcome = await push.SendAsync(new PushMessage(d.PushToken!, PushStyle.Title(style, n.Title), n.Message, data, style.Channel, style.Sound, count), ct);
                if (outcome == PushOutcome.Sent) sent++;
                else if (outcome == PushOutcome.InvalidToken) { d.PushToken = null; d.PushTokenUpdatedAtUtc = now; } // app uninstalled or token rotated
            }
        }
        await db.SaveChangesAsync(ct);
        return sent;
    }
}
