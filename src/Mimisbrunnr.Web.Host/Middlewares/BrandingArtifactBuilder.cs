using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal static class BrandingPaths
{
    public const string StaticRootRelativePath = "ClientApp/dist";
    public const string IndexHtmlFileName = "index.html";
    public const string ManifestFileName = "manifest.json";
}

internal sealed class BrandingArtifactBuilder
{
    private static readonly Regex TitleTag = new(
        @"<title[^>]*>.*?</title>",
        RegexOptions.IgnoreCase | RegexOptions.Compiled | RegexOptions.Singleline);
    private static readonly Regex ThemeColorTag = new(
        @"<meta\b[^>]*name\s*=\s*[""']theme-color[""'][^>]*>",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);
    private static readonly Regex BrandingStyleTag = new(
        @"<style\s+id=[""']mimisbrunnr-branding[""'][^>]*>.*?</style>",
        RegexOptions.IgnoreCase | RegexOptions.Compiled | RegexOptions.Singleline);
    private static readonly Regex HeadCloseTag = new(
        @"</head\s*>",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private readonly IWebHostEnvironment _environment;

    public BrandingArtifactBuilder(IWebHostEnvironment environment)
    {
        _environment = environment;
    }

    public async Task<BrandingArtifact> BuildAsync(
        string fileName,
        BrandingSnapshot snapshot,
        CancellationToken cancellationToken = default)
    {
        var (assetVersion, content) = await ReadFileAsync(fileName, cancellationToken);
        if (content is null)
            return null;

        var patched = fileName == BrandingPaths.IndexHtmlFileName
            ? PatchIndex(content, snapshot.Values)
            : PatchManifest(content, snapshot.Values);
        var bytes = Encoding.UTF8.GetBytes(patched);
        var hash = Convert.ToHexString(SHA256.HashData(bytes))[..16];
        var contentType = fileName == BrandingPaths.IndexHtmlFileName
            ? "text/html; charset=utf-8"
            : "application/manifest+json; charset=utf-8";

        return new BrandingArtifact(bytes, contentType, $"\"{hash}-{snapshot.Version}-{assetVersion}\"");
    }

    private async Task<(string AssetVersion, string Content)> ReadFileAsync(
        string fileName,
        CancellationToken cancellationToken)
    {
        var filePath = Path.Combine(_environment.ContentRootPath, BrandingPaths.StaticRootRelativePath, fileName);
        if (!File.Exists(filePath))
            return (null, null);

        var fileInfo = new FileInfo(filePath);
        var assetVersion = $"{fileInfo.LastWriteTimeUtc.Ticks}-{fileInfo.Length}";
        using var reader = new StreamReader(filePath);
        return (assetVersion, await reader.ReadToEndAsync(cancellationToken));
    }

    private static string PatchIndex(string html, BrandingValues values)
    {
        html = TitleTag.Replace(html, $"<title>{WebUtility.HtmlEncode(values.Title)}</title>");
        var themeColorTag = $"<meta name=\"theme-color\" content=\"{values.ThemeColor}\">";
        var styleTag = $"<style id=\"mimisbrunnr-branding\">:root{{--header-color:{values.HeaderColor};--header-text-color:{values.HeaderTextColor};--theme-color:{values.ThemeColor};--background-color:{values.BackgroundColor}}}</style>";

        if (!HeadCloseTag.IsMatch(html))
            return html + themeColorTag + styleTag;

        if (ThemeColorTag.IsMatch(html))
            html = ThemeColorTag.Replace(html, themeColorTag, 1);
        else
            html = HeadCloseTag.Replace(html, $"{themeColorTag}\n  </head>", 1);

        if (BrandingStyleTag.IsMatch(html))
            return BrandingStyleTag.Replace(html, styleTag, 1);

        return HeadCloseTag.Replace(html, $"{styleTag}\n  </head>", 1);
    }

    private static string PatchManifest(string manifest, BrandingValues values)
    {
        if (JsonNode.Parse(manifest) is not JsonObject json)
            return manifest;

        json["name"] = values.Title;
        json["short_name"] = values.Title;
        json["theme_color"] = values.ThemeColor;
        json["background_color"] = values.BackgroundColor;
        return json.ToJsonString();
    }
}
