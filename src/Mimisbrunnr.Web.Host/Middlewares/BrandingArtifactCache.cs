using System.Collections.Concurrent;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal sealed class BrandingArtifactCache
{
    private readonly BrandingState _state;
    private readonly BrandingArtifactBuilder _builder;
    private readonly ConcurrentDictionary<string, SemaphoreSlim> _buildLocks = new();

    public BrandingArtifactCache(BrandingState state, BrandingArtifactBuilder builder)
    {
        _state = state;
        _builder = builder;
    }

    public async Task<BrandingArtifact> GetOrBuildAsync(
        string fileName,
        BrandingSnapshot snapshot,
        CancellationToken cancellationToken = default)
    {
        var key = new BrandingArtifactKey(fileName, snapshot.Version);
        if (_state.TryGetArtifact(key, out var artifact))
            return artifact;

        var buildLock = _buildLocks.GetOrAdd(key.Path + ":" + key.Version, _ => new SemaphoreSlim(1, 1));
        await buildLock.WaitAsync(cancellationToken);
        try
        {
            if (_state.TryGetArtifact(key, out artifact))
                return artifact;

            artifact = await _builder.BuildAsync(fileName, snapshot, cancellationToken);
            if (artifact is not null)
                _state.SetArtifact(key, artifact);
            return artifact;
        }
        finally
        {
            buildLock.Release();
        }
    }

    public async Task PrewarmAsync(BrandingSnapshot snapshot, CancellationToken cancellationToken = default)
    {
        await GetOrBuildAsync(BrandingPaths.IndexHtmlFileName, snapshot, cancellationToken);
        await GetOrBuildAsync(BrandingPaths.ManifestFileName, snapshot, cancellationToken);
    }
}
