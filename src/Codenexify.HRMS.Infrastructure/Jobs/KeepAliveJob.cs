using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Codenexify.HRMS.Infrastructure.Jobs;

/// <summary>
/// Every 4 minutes: requests the site's own public ping. IIS stops a site's worker after about 20 idle minutes, and the
/// next visitor then waits several seconds while it starts again (the slow first screen in the app). A request through
/// the public address counts as traffic, so the worker stays up. Background timers alone don't: IIS only counts requests.
/// Off when Platform:PublicUrl isn't set (local development).
/// </summary>
public sealed class KeepAliveJob(IHttpClientFactory http, IConfiguration config, ILogger<KeepAliveJob> logger) : BackgroundService
{
    public const string HttpClientName = "keep-alive";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var baseUrl = config["Platform:PublicUrl"]?.TrimEnd('/');
        if (string.IsNullOrWhiteSpace(baseUrl) || !Uri.TryCreate($"{baseUrl}/api/v1/ping", UriKind.Absolute, out var ping)) return;
        await Task.Delay(TimeSpan.FromSeconds(45), stoppingToken);
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(4));
        do
        {
            try
            {
                using var res = await http.CreateClient(HttpClientName).GetAsync(ping, stoppingToken);
                if (!res.IsSuccessStatusCode) logger.LogWarning("Keep-alive ping returned {Status}.", (int)res.StatusCode);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) { logger.LogWarning(ex, "Keep-alive ping failed."); }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
