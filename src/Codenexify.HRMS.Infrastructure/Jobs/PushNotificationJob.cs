using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Engagement;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Codenexify.HRMS.Infrastructure.Jobs;

/// <summary>Every 15 seconds: pushes new in-app notifications to the users' phones (every event goes through the notification service).</summary>
public sealed class PushNotificationJob(IServiceScopeFactory scopes, ILogger<PushNotificationJob> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken);
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(15));
        do
        {
            try
            {
                await using var scope = scopes.CreateAsyncScope();
                using var platform = scope.ServiceProvider.GetRequiredService<ICurrentContext>().BeginPlatformScope();
                var sent = await scope.ServiceProvider.GetRequiredService<IPushDispatcher>().RunAsync(stoppingToken);
                if (sent > 0) logger.LogInformation("Pushed {Count} notification(s).", sent);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex) { logger.LogError(ex, "Push notification job failed."); }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
