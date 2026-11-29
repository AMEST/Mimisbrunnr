using Mimisbrunnr.Web.Infrastructure;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal sealed class BrandingSnapshotProvider
{
    private readonly IApplicationConfigurationManager _configurationManager;
    private readonly BrandingState _state;
    private readonly SemaphoreSlim _refreshLock = new(1, 1);

    public BrandingSnapshotProvider(
        IApplicationConfigurationManager configurationManager,
        BrandingState state)
    {
        _configurationManager = configurationManager;
        _state = state;
    }

    public async Task<BrandingSnapshot> GetAsync(CancellationToken cancellationToken = default)
        => _state.Snapshot ?? await RefreshAsync(cancellationToken);

    public async Task<BrandingSnapshot> RefreshAsync(CancellationToken cancellationToken = default)
    {
        await _refreshLock.WaitAsync(cancellationToken);
        try
        {
            var current = _state.Snapshot;
            var configuration = await _configurationManager.Get();
            var values = new BrandingValues(
                BrandingValue.Title(configuration?.Title),
                BrandingValue.Color(configuration?.HeaderColor, BrandingValue.DefaultHeaderColor),
                BrandingValue.Color(configuration?.HeaderTextColor, BrandingValue.DefaultHeaderTextColor),
                BrandingValue.Color(configuration?.ThemeColor, BrandingValue.DefaultThemeColor),
                BrandingValue.Color(configuration?.BackgroundColor, BrandingValue.DefaultBackgroundColor));

            return current is not null && current.Values == values
                ? current
                : _state.SetSnapshot(values);
        }
        finally
        {
            _refreshLock.Release();
        }
    }
}
