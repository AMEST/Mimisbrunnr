using Skidbladnir.Repository.Abstractions;

namespace Mimisbrunnr.Web.Infrastructure.Contracts;

public class ApplicationConfiguration : IHasId<string>
{
    public string Id { get; set; }

    public string Title { get; set; } = "Mimisbrunnr wiki";

    public string HeaderColor { get; set; } = "#1974d9";

    public string HeaderTextColor { get; set; } = "#ffffff";

    public string ThemeColor { get; set; } = "#f4f5f7";

    public string BackgroundColor { get; set; } = "#f4f5f7";

    public bool AllowAnonymous { get; set; }

    public bool UserAutoCreation { get; set; }

    public bool SwaggerEnabled { get; set; }

    public bool McpEnabled { get; set; }

    public bool AllowHtml { get; set; }

    public string CustomCss { get; set; }

    public bool CustomHomepageEnabled { get; set; }

    public string CustomHomepageSpaceKey { get; set; }
}