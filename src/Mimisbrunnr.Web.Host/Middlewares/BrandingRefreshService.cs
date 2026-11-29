using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Mimisbrunnr.Web.Infrastructure;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal sealed class BrandingCacheInvalidator : IApplicationConfigurationChangeNotifier
{
    private readonly BrandingState _state;

    public BrandingCacheInvalidator(BrandingState state)
    {
        _state = state;
    }

    public void NotifyConfigurationChanged() => _state.Invalidate();
}

internal sealed class BrandingRefreshService : BackgroundService
{
    private static readonly TimeSpan RefreshInterval = TimeSpan.FromMinutes(1);

    private readonly BrandingSnapshotProvider _snapshotProvider;
    private readonly BrandingArtifactCache _artifactCache;
    private readonly ILogger<BrandingRefreshService> _logger;

    public BrandingRefreshService(
        BrandingSnapshotProvider snapshotProvider,
        BrandingArtifactCache artifactCache,
        ILogger<BrandingRefreshService> logger)
    {
        _snapshotProvider = snapshotProvider;
        _artifactCache = artifactCache;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await RefreshAsync(stoppingToken);
        using var timer = new PeriodicTimer(RefreshInterval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
            await RefreshAsync(stoppingToken);
    }

    private async Task RefreshAsync(CancellationToken cancellationToken)
    {
        try
        {
            var snapshot = await _snapshotProvider.RefreshAsync(cancellationToken);
            await _artifactCache.PrewarmAsync(snapshot, cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Failed to refresh branding artifacts");
        }
    }
}
