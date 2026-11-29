using System.Collections.Concurrent;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal sealed record BrandingValues(
    string Title,
    string HeaderColor,
    string HeaderTextColor,
    string ThemeColor,
    string BackgroundColor);

internal sealed record BrandingSnapshot(BrandingValues Values, long Version);

internal sealed record BrandingArtifactKey(string Path, long Version);

internal sealed record BrandingArtifact(byte[] Content, string ContentType, string ETag);

internal sealed class BrandingState
{
    private readonly object _sync = new();
    private readonly ConcurrentDictionary<BrandingArtifactKey, BrandingArtifact> _artifacts = new();
    private volatile BrandingSnapshot _snapshot;
    private long _version;

    public BrandingSnapshot Snapshot => _snapshot;

    public BrandingSnapshot SetSnapshot(BrandingValues values)
    {
        lock (_sync)
        {
            var snapshot = new BrandingSnapshot(values, Interlocked.Increment(ref _version));
            _artifacts.Clear();
            _snapshot = snapshot;
            return snapshot;
        }
    }

    public void Invalidate()
    {
        lock (_sync)
        {
            Interlocked.Increment(ref _version);
            _artifacts.Clear();
            _snapshot = null;
        }
    }

    public bool TryGetArtifact(BrandingArtifactKey key, out BrandingArtifact artifact)
        => _artifacts.TryGetValue(key, out artifact);

    public void SetArtifact(BrandingArtifactKey key, BrandingArtifact artifact)
        => _artifacts[key] = artifact;
}
