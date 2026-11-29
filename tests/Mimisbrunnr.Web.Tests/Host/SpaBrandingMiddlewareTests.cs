using System.Text.Json;
using FakeItEasy;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Mimisbrunnr.Web.Host.Middlewares;
using Mimisbrunnr.Web.Infrastructure;
using Mimisbrunnr.Web.Infrastructure.Contracts;

namespace Mimisbrunnr.Web.Tests.Host;

public class SpaBrandingMiddlewareTests : IDisposable
{
    private readonly string _rootPath;
    private IApplicationConfigurationManager _configuration;
    private BrandingState _state;

    public SpaBrandingMiddlewareTests()
    {
        _rootPath = Path.Combine(Path.GetTempPath(), "mimisbrunnr-spa-branding-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(_rootPath, "ClientApp", "dist"));
    }

    public void Dispose()
    {
        if (Directory.Exists(_rootPath))
            Directory.Delete(_rootPath, true);
    }

    [Fact]
    public async Task Should_PatchTitle_WhenIndexRequested()
    {
        WriteIndex("<!DOCTYPE html><html><head><title></title></head><body></body></html>");
        var middleware = Create(Configuration("My Wiki"));

        var context = await Invoke(middleware, "/");

        var body = await ReadBody(context);
        body.Should().Contain("<title>My Wiki</title>");
        context.Response.ContentType.Should().Be("text/html; charset=utf-8");
        context.Response.Headers["Cache-Control"].ToString().Should().Be("no-cache, no-store, must-revalidate");
        context.Response.Headers["Pragma"].ToString().Should().Be("no-cache");
        context.Response.Headers["Expires"].ToString().Should().Be("0");
    }

    [Fact]
    public async Task Should_PatchThemeColorAndCssVariables_WhenIndexRequested()
    {
        WriteIndex("<!DOCTYPE html><html><head><meta name=\"theme-color\" content=\"#000000\"><title></title></head><body></body></html>");
        var config = Configuration("My Wiki");
        config.ThemeColor = "#111111";
        config.HeaderColor = "#222222";
        config.HeaderTextColor = "#333333";
        var middleware = Create(config);

        var context = await Invoke(middleware, "/");

        var body = await ReadBody(context);
        body.Should().Contain("<meta name=\"theme-color\" content=\"#111111\">");
        body.Should().NotContain("#000000");
        body.Should().Contain("--header-color:#222222");
        body.Should().Contain("--header-text-color:#333333");
    }

    [Fact]
    public async Task Should_PatchManifestNameShortNameAndColors_WhenManifestRequested()
    {
        WriteManifest("{\"name\":\"mimisbrunnr\",\"short_name\":\"mimisbrunnr\",\"start_url\":\"./\",\"display\":\"standalone\",\"background_color\":\"#f4f5f7\",\"theme_color\":\"#f4f5f7\"}");
        var config = Configuration("My Wiki");
        config.ThemeColor = "#111111";
        config.BackgroundColor = "#222222";
        var middleware = Create(config);

        var context = await Invoke(middleware, "/manifest.json");

        var body = await ReadBody(context);
        using var document = JsonDocument.Parse(body);
        document.RootElement.GetProperty("name").GetString().Should().Be("My Wiki");
        document.RootElement.GetProperty("short_name").GetString().Should().Be("My Wiki");
        document.RootElement.GetProperty("start_url").GetString().Should().Be("./");
        document.RootElement.GetProperty("theme_color").GetString().Should().Be("#111111");
        document.RootElement.GetProperty("background_color").GetString().Should().Be("#222222");
        context.Response.ContentType.Should().Be("application/manifest+json; charset=utf-8");
        context.Response.Headers["Cache-Control"].ToString().Should().Be("no-cache, no-store, must-revalidate");
        context.Response.Headers["Pragma"].ToString().Should().Be("no-cache");
        context.Response.Headers["Expires"].ToString().Should().Be("0");
    }

    [Fact]
    public async Task Should_UseDefaults_WhenConfigurationIsMissing()
    {
        WriteIndex("<html><head><title></title></head></html>");
        WriteManifest("{\"name\":\"mimisbrunnr\"}");
        var middleware = Create(null);

        var indexContext = await Invoke(middleware, "/");
        var manifestContext = await Invoke(middleware, "/manifest.json");

        (await ReadBody(indexContext)).Should().Contain($"<title>{BrandingValue.DefaultTitle}</title>");
        using var document = JsonDocument.Parse(await ReadBody(manifestContext));
        document.RootElement.GetProperty("theme_color").GetString().Should().Be(BrandingValue.DefaultThemeColor);
        document.RootElement.GetProperty("background_color").GetString().Should().Be(BrandingValue.DefaultBackgroundColor);
    }

    [Fact]
    public async Task Should_InvokeNext_WhenPathIsNotBranded()
    {
        var nextCalled = false;
        WriteIndex("<html><head><title></title></head></html>");
        var middleware = Create(null, _ => { nextCalled = true; return Task.CompletedTask; });

        await middleware.InvokeAsync(Context("/js/app.js"));

        nextCalled.Should().BeTrue();
    }

    [Fact]
    public async Task Should_InvokeNext_WhenIndexFileIsMissing()
    {
        var nextCalled = false;
        var middleware = Create(Configuration("My Wiki"), _ => { nextCalled = true; return Task.CompletedTask; });

        await middleware.InvokeAsync(Context("/"));

        nextCalled.Should().BeTrue();
    }

    [Fact]
    public async Task Should_ReadConfigurationOnce_WhenArtifactIsCached()
    {
        WriteIndex("<html><head><title></title></head></html>");
        var middleware = Create(Configuration("My Wiki"));

        await Invoke(middleware, "/");
        await Invoke(middleware, "/");

        A.CallTo(() => _configuration.Get()).MustHaveHappenedOnceExactly();
    }

    [Fact]
    public async Task Should_RebuildArtifact_WhenConfigurationInvalidated()
    {
        WriteIndex("<html><head><title></title></head></html>");
        _configuration = A.Fake<IApplicationConfigurationManager>();
        A.CallTo(() => _configuration.Get())
            .ReturnsNextFromSequence(
                Task.FromResult(Configuration("Old title")),
                Task.FromResult(Configuration("New title")));
        var middleware = CreateMiddleware();

        var first = await Invoke(middleware, "/");
        _state.Invalidate();
        var second = await Invoke(middleware, "/");

        (await ReadBody(first)).Should().Contain("<title>Old title</title>");
        (await ReadBody(second)).Should().Contain("<title>New title</title>");
    }

    [Fact]
    public async Task Should_ReturnNotModified_WhenETagMatches()
    {
        WriteIndex("<html><head><title></title></head></html>");
        var middleware = Create(Configuration("My Wiki"));

        var first = await Invoke(middleware, "/");
        var etag = first.Response.Headers["ETag"].ToString();
        var second = await Invoke(middleware, "/", etag);

        second.Response.StatusCode.Should().Be(StatusCodes.Status304NotModified);
        (await ReadBody(second)).Should().BeEmpty();
    }

    private SpaBrandingMiddleware Create(ApplicationConfiguration configuration, RequestDelegate next = null)
    {
        _configuration = A.Fake<IApplicationConfigurationManager>();
        A.CallTo(() => _configuration.Get()).Returns(Task.FromResult(configuration));
        return CreateMiddleware(next);
    }

    private SpaBrandingMiddleware CreateMiddleware(RequestDelegate next = null)
    {
        _state = new BrandingState();
        var cache = new BrandingArtifactCache(_state, new BrandingArtifactBuilder(Environment()));
        var provider = new BrandingSnapshotProvider(_configuration, _state);
        return new SpaBrandingMiddleware(next ?? (_ => Task.CompletedTask), provider, cache);
    }

    private async Task<DefaultHttpContext> Invoke(
        SpaBrandingMiddleware middleware,
        string path,
        string etag = null)
    {
        var context = Context(path, etag);
        await middleware.InvokeAsync(context);
        return context;
    }

    private void WriteIndex(string content)
        => File.WriteAllText(Path.Combine(_rootPath, "ClientApp", "dist", "index.html"), content);

    private void WriteManifest(string content)
        => File.WriteAllText(Path.Combine(_rootPath, "ClientApp", "dist", "manifest.json"), content);

    private IWebHostEnvironment Environment()
    {
        var environment = A.Fake<IWebHostEnvironment>();
        A.CallTo(() => environment.ContentRootPath).Returns(_rootPath);
        return environment;
    }

    private static ApplicationConfiguration Configuration(string title)
        => new()
        {
            Title = title,
            HeaderColor = "#111111",
            HeaderTextColor = "#222222",
            ThemeColor = "#333333",
            BackgroundColor = "#444444"
        };

    private static DefaultHttpContext Context(string path, string etag = null)
    {
        var context = new DefaultHttpContext();
        context.Request.Method = HttpMethods.Get;
        context.Request.Path = path;
        context.Response.Body = new MemoryStream();
        if (etag is not null)
            context.Request.Headers["If-None-Match"] = etag;
        return context;
    }

    private static async Task<string> ReadBody(HttpContext context)
    {
        context.Response.Body.Seek(0, SeekOrigin.Begin);
        using var reader = new StreamReader(context.Response.Body);
        return await reader.ReadToEndAsync();
    }
}
