using System.Text.RegularExpressions;

namespace Mimisbrunnr.Web.Host.Middlewares;

internal static class BrandingValue
{
    public const string DefaultTitle = "Mimisbrunnr wiki";
    public const string DefaultHeaderColor = "#1974d9";
    public const string DefaultHeaderTextColor = "#ffffff";
    public const string DefaultThemeColor = "#f4f5f7";
    public const string DefaultBackgroundColor = "#f4f5f7";

    private static readonly Regex HexColor = new("^#[0-9a-fA-F]{6}$", RegexOptions.Compiled);

    public static string Title(string value)
        => string.IsNullOrWhiteSpace(value) ? DefaultTitle : value.Trim();

    public static string Color(string value, string fallback)
        => value is not null && HexColor.IsMatch(value) ? value : fallback;
}
