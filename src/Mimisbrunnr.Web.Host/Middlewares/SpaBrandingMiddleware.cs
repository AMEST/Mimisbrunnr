using Microsoft.Net.Http.Headers;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal class SpaBrandingMiddleware
{
    private readonly RequestDelegate _next;
    private readonly BrandingSnapshotProvider _snapshotProvider;
    private readonly BrandingArtifactCache _artifactCache;

    public SpaBrandingMiddleware(
        RequestDelegate next,
        BrandingSnapshotProvider snapshotProvider,
        BrandingArtifactCache artifactCache)
    {
        _next = next;
        _snapshotProvider = snapshotProvider;
        _artifactCache = artifactCache;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        if (!HttpMethods.IsGet(context.Request.Method))
        {
            await _next(context);
            return;
        }

        var fileName = GetArtifactFileName(context.Request.Path.Value ?? string.Empty);
        if (fileName is null)
        {
            await _next(context);
            return;
        }

        var snapshot = await _snapshotProvider.GetAsync(context.RequestAborted);
        var artifact = await _artifactCache.GetOrBuildAsync(fileName, snapshot, context.RequestAborted);
        if (artifact is null)
        {
            await _next(context);
            return;
        }

        await WriteAsync(context, artifact);
    }

    private static string GetArtifactFileName(string path)
    {
        if (path == "/" || path.Equals("/index.html", StringComparison.OrdinalIgnoreCase))
            return BrandingPaths.IndexHtmlFileName;

        return path.Equals("/manifest.json", StringComparison.OrdinalIgnoreCase)
            ? BrandingPaths.ManifestFileName
            : null;
    }

    private static async Task WriteAsync(HttpContext context, BrandingArtifact artifact)
    {
        var headers = context.Response.Headers;
        headers[HeaderNames.CacheControl] = "no-cache, no-store, must-revalidate";
        headers[HeaderNames.Pragma] = "no-cache";
        headers[HeaderNames.Expires] = "0";
        headers[HeaderNames.ETag] = artifact.ETag;

        if (context.Request.Headers.TryGetValue(HeaderNames.IfNoneMatch, out var ifNoneMatch) &&
            ifNoneMatch == artifact.ETag)
        {
            context.Response.StatusCode = StatusCodes.Status304NotModified;
            return;
        }

        context.Response.ContentType = artifact.ContentType;
        context.Response.ContentLength = artifact.Content.Length;
        await context.Response.Body.WriteAsync(artifact.Content, 0, artifact.Content.Length, context.RequestAborted);
    }
}
