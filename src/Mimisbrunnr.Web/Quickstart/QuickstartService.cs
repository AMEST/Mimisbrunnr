using Mimisbrunnr.Users;
using Mimisbrunnr.Web.Infrastructure;
using Mimisbrunnr.Web.Mapping;
using Mimisbrunnr.Wiki.Contracts;

namespace Mimisbrunnr.Web.Quickstart;

internal class QuickstartService : IQuickstartService
{
    private readonly IApplicationConfigurationManager _applicationConfigurationService;
    private readonly IUserManager _userManager;

    public QuickstartService(
        IApplicationConfigurationManager applicationConfigurationService,
        IUserManager userManager
    )
    {
        _applicationConfigurationService = applicationConfigurationService;
        _userManager = userManager;
    }

    public async Task<QuickstartModel> Get()
    {
        var configuration = await _applicationConfigurationService.Get();
        return configuration.ToQuickStartModel();
    }

    public Task<bool> IsInitialized()
    {
        return _applicationConfigurationService.IsInitialized();
    }

    public async Task Initialize(QuickstartModel model, UserInfo user)
    {
        if (user == null)
            throw new InitializeException("Unknown user");
        
        var isInitialized = await _applicationConfigurationService.IsInitialized();
        if (isInitialized)
            throw new InitializeException("Application already initialized");
        
        var applicationUser = await _userManager.GetByEmail(user.Email);
        var configuration = model.ToEntity();
        configuration.HeaderColor ??= "#1974d9";
        configuration.HeaderTextColor ??= "#ffffff";
        configuration.ThemeColor ??= "#f4f5f7";
        configuration.BackgroundColor ??= "#f4f5f7";
        configuration.UserAutoCreation = true;
        await _applicationConfigurationService.Initialize(configuration, applicationUser);
    }
}