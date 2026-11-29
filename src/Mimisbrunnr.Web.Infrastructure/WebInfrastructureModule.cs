using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Skidbladnir.Modules;

namespace Mimisbrunnr.Web.Infrastructure;

public class WebInfrastructureModule : Module
{
    public override void Configure(IServiceCollection services)
    {
        services.AddSingleton<IApplicationConfigurationManager, ApplicationConfigurationManager>();
        services.TryAddSingleton<IApplicationConfigurationChangeNotifier>(NoopApplicationConfigurationChangeNotifier.Instance);
        services.AddSingleton<ITemplateRenderer, StubbleTemplateRenderer>();
    }
}