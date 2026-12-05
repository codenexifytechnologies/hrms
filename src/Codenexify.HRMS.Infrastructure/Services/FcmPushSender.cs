using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Engagement;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Codenexify.HRMS.Infrastructure.Services;

/// <summary>
/// Sends push notifications through the Firebase Cloud Messaging HTTP v1 API.
/// Configuration (appsettings.json, nothing hard-coded): <c>Push:FcmServiceAccountFile</c> = path to the Firebase
/// service-account JSON key (Firebase console → Project settings → Service accounts → Generate new private key).
/// A relative path is resolved from the application folder. Keep the file outside source control.
/// </summary>
public sealed class FcmPushSender : IPushSender
{
    public const string HttpClientName = "fcm";
    private const string Scope = "https://www.googleapis.com/auth/firebase.messaging";

    private readonly IHttpClientFactory _http;
    private readonly IClock _clock;
    private readonly ILogger<FcmPushSender> _logger;
    private readonly ServiceAccount? _account;
    private readonly SemaphoreSlim _tokenLock = new(1, 1);
    private string? _accessToken;
    private DateTime _accessTokenExpiresUtc;

    private sealed record ServiceAccount(string ProjectId, string ClientEmail, string PrivateKey, string TokenUri);

    public FcmPushSender(IHttpClientFactory http, IConfiguration config, IClock clock, ILogger<FcmPushSender> logger)
    {
        _http = http;
        _clock = clock;
        _logger = logger;
        var path = config["Push:FcmServiceAccountFile"];
        if (string.IsNullOrWhiteSpace(path)) return;
        if (!Path.IsPathRooted(path)) path = Path.Combine(AppContext.BaseDirectory, path);
        try
        {
            using var doc = JsonDocument.Parse(File.ReadAllText(path));
            var r = doc.RootElement;
            _account = new ServiceAccount(r.GetProperty("project_id").GetString()!, r.GetProperty("client_email").GetString()!, r.GetProperty("private_key").GetString()!,
                r.TryGetProperty("token_uri", out var t) ? t.GetString()! : "https://oauth2.googleapis.com/token");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or KeyNotFoundException or InvalidOperationException)
        {
            logger.LogError("Push notifications are off: the Firebase service account file in Push:FcmServiceAccountFile could not be read ({Error}).", ex.Message);
        }
    }

    public bool IsConfigured => _account is not null;

    public async Task<PushOutcome> SendAsync(PushMessage message, CancellationToken ct = default)
    {
        if (_account is null) return PushOutcome.Failed;
        try
        {
            var token = await AccessTokenAsync(ct);
            if (token is null) return PushOutcome.Failed;
            var http = _http.CreateClient(HttpClientName);
            using var request = new HttpRequestMessage(HttpMethod.Post, $"https://fcm.googleapis.com/v1/projects/{_account.ProjectId}/messages:send");
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            request.Content = JsonContent.Create(new
            {
                message = new
                {
                    token = message.Token,
                    notification = new { title = Clip(message.Title, 200), body = Clip(message.Body, 1000) },
                    data = message.Data,
                    // The channel (created by the app) plays the phone's default sound and vibration; amber accent; high priority wakes the phone.
                    android = new
                    {
                        priority = "high",
                        notification = new { channel_id = message.Channel, sound = message.Sound, color = "#F5B841", notification_count = message.Badge }
                    },
                    apns = new { payload = new { aps = new { sound = message.Sound, badge = message.Badge } } }
                }
            });
            using var response = await http.SendAsync(request, ct);
            if (response.IsSuccessStatusCode) return PushOutcome.Sent;
            var body = await response.Content.ReadAsStringAsync(ct);
            // 404 UNREGISTERED / 400 INVALID_ARGUMENT on the token: the app was uninstalled or the token is stale.
            if (response.StatusCode == HttpStatusCode.NotFound || body.Contains("UNREGISTERED", StringComparison.Ordinal)
                || (response.StatusCode == HttpStatusCode.BadRequest && body.Contains("registration token", StringComparison.OrdinalIgnoreCase)))
                return PushOutcome.InvalidToken;
            if (response.StatusCode == HttpStatusCode.Unauthorized) _accessToken = null;
            _logger.LogWarning("FCM rejected a push: HTTP {Status}.", (int)response.StatusCode);
            return PushOutcome.Failed;
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or CryptographicException or JsonException)
        {
            _logger.LogWarning(ex, "Push notification could not be sent.");
            return PushOutcome.Failed;
        }
    }

    private static string Clip(string s, int max) => s.Length > max ? s[..(max - 1)] + "…" : s;

    /// <summary>OAuth access token for FCM: a JWT signed with the service account's key, exchanged at Google (cached ~55 min).</summary>
    private async Task<string?> AccessTokenAsync(CancellationToken ct)
    {
        if (_accessToken is not null && _clock.UtcNow < _accessTokenExpiresUtc) return _accessToken;
        await _tokenLock.WaitAsync(ct);
        try
        {
            if (_accessToken is not null && _clock.UtcNow < _accessTokenExpiresUtc) return _accessToken;
            var a = _account!;
            var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            static string B64(byte[] b) => Convert.ToBase64String(b).TrimEnd('=').Replace('+', '-').Replace('/', '_');
            var header = B64(JsonSerializer.SerializeToUtf8Bytes(new { alg = "RS256", typ = "JWT" }));
            var claims = B64(JsonSerializer.SerializeToUtf8Bytes(new { iss = a.ClientEmail, scope = Scope, aud = a.TokenUri, iat = now, exp = now + 3600 }));
            using var rsa = RSA.Create();
            rsa.ImportFromPem(a.PrivateKey);
            var signature = B64(rsa.SignData(Encoding.ASCII.GetBytes($"{header}.{claims}"), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1));

            var http = _http.CreateClient(HttpClientName);
            using var response = await http.PostAsync(a.TokenUri, new FormUrlEncodedContent(new Dictionary<string, string>
            {
                ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer",
                ["assertion"] = $"{header}.{claims}.{signature}"
            }), ct);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogError("Google refused the Firebase service account (HTTP {Status}). Check Push:FcmServiceAccountFile.", (int)response.StatusCode);
                return null;
            }
            using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            _accessToken = json.RootElement.GetProperty("access_token").GetString();
            var lifetime = json.RootElement.TryGetProperty("expires_in", out var e) ? e.GetInt32() : 3600;
            _accessTokenExpiresUtc = _clock.UtcNow.AddSeconds(Math.Max(60, lifetime - 300));
            return _accessToken;
        }
        finally { _tokenLock.Release(); }
    }
}
