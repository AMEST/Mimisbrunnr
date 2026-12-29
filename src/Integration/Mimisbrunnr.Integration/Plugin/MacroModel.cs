using System.ComponentModel.DataAnnotations;
using System.Text.RegularExpressions;

namespace Mimisbrunnr.Integration.Plugin;
/// <summary>
/// Represents a macro model used for defining and validating macros in the system.
/// </summary>
public class MacroModel : IValidatableObject
{
    /// <summary>
    /// Gets or sets the unique identifier for the macro.
    /// </summary>
    [Required]
    [MaxLength(255)]
    public string MacroIdentifier { get; set; }
    /// <summary>
    /// Gets or sets the name of the macro.
    /// </summary>
    [Required]
    [MaxLength(255)]
    public string Name { get; set; }
    /// <summary>
    /// Gets or sets the description of the macro.
    /// </summary>
    [MaxLength(1024)]
    public string Description { get; set; }
    /// <summary>
    /// Icon link or data string (data:image/png;base64,....)
    /// </summary>
    public string Icon { get; set; }
    /// <summary>
    /// Gets or sets the parameters for the macro.
    /// </summary>
    public string[] Params { get; set; }
    /// <summary>
    /// Optional schema describing how macro params are edited.
    /// Keys match parameter names.
    /// </summary>
    public MacroParamDefinitionModel[] ParamDefinitions { get; set; } = [];
    /// <summary>
    /// Default values for params
    /// </summary>
    public IDictionary<string, string> DefaultValues { get; set; } = new Dictionary<string, string>();
    /// <summary>
    /// Gets or sets the URL for rendering the macro externally.
    /// </summary>
    public string RenderUrl { get; set; }
    /// <summary>
    /// Gets or sets the template for rendering the macro internally.
    /// </summary>
    public string Template { get; set; }
    /// <summary>
    /// Gets or sets a value indicating whether to send the user token with the macro request.
    /// </summary>
    public bool SendUserToken { get; set; }
    /// <summary>
    /// Gets or sets a value indicating whether to store macro parameters in the database.
    /// </summary>
    public bool StoreParamsInDatabase { get; set; }
    /// <summary>
    /// Custom params editor HTML
    /// </summary>
    public string CustomParamsEditor { get; set; }
    /// <summary>
    /// Shared JavaScript injected into both the custom params editor and the rendered macro.
    /// </summary>
    public string SharedCode { get; set; }

    /// <summary>
    /// Validates the macro model to ensure it is configured correctly.
    /// </summary>
    /// <param name="validationContext">The validation context.</param>
    /// <returns>A collection of validation results.</returns>
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if ((!string.IsNullOrWhiteSpace(RenderUrl) && !string.IsNullOrWhiteSpace(Template))
            || (string.IsNullOrWhiteSpace(RenderUrl) && string.IsNullOrWhiteSpace(Template)))
            yield return new ValidationResult("Only one field must be configured", [nameof(RenderUrl), nameof(Template)]);
        if (!string.IsNullOrWhiteSpace(RenderUrl) && !RenderUrl.ToLowerInvariant().StartsWith("https://") && !RenderUrl.ToLowerInvariant().StartsWith("http://"))
            yield return new ValidationResult("RenderUrl must be a url to external render api", [nameof(RenderUrl)]);
        char[] paramsSymbolsBlackList = ['\'', '"', '>', '<', '|', '=', '&'];
        if (Params is not null && Params.Any(x => string.IsNullOrWhiteSpace(x) || x.IndexOfAny(paramsSymbolsBlackList) >= 0))
            yield return new ValidationResult("Any params contains restricted symbols", [nameof(Params)]);
        if (ParamDefinitions is not null)
        {
            const int maxNameLength = 255;
            const int maxLabelLength = 255;
            const int maxHelpLength = 1024;
            const int maxGroupLength = 255;
            const int maxPatternLength = 1024;
            const int maxOptionLength = 255;
            const int maxDefaultValueLength = 4096;
            const int minRows = 1;
            const int maxRows = 100;

            if (ParamDefinitions.Any(x => x is null || string.IsNullOrWhiteSpace(x.Name) || x.Name.IndexOfAny(paramsSymbolsBlackList) >= 0))
                yield return new ValidationResult("Any param definition name is empty or contains restricted symbols", [nameof(ParamDefinitions)]);
            var definitions = ParamDefinitions.Where(x => x is not null).ToArray();
            if (definitions.Select(x => x.Name).Distinct().Count() != definitions.Length)
                yield return new ValidationResult("Param definition names must be unique", [nameof(ParamDefinitions)]);
            if (definitions.Any(x => x.Name?.Length > maxNameLength))
                yield return new ValidationResult($"Param definition names must be at most {maxNameLength} characters", [nameof(ParamDefinitions)]);
            if (definitions.Any(x => x.Label?.Length > maxLabelLength))
                yield return new ValidationResult($"Param definition labels must be at most {maxLabelLength} characters", [nameof(ParamDefinitions)]);
            if (definitions.Any(x => x.Help?.Length > maxHelpLength))
                yield return new ValidationResult($"Param definition help texts must be at most {maxHelpLength} characters", [nameof(ParamDefinitions)]);
            if (definitions.Any(x => x.Group?.Length > maxGroupLength))
                yield return new ValidationResult($"Param definition groups must be at most {maxGroupLength} characters", [nameof(ParamDefinitions)]);
            if (definitions.Any(x => x.DefaultValue?.Length > maxDefaultValueLength))
                yield return new ValidationResult($"Param definition default values must be at most {maxDefaultValueLength} characters", [nameof(ParamDefinitions)]);
            string[] allowedTypes = ["text", "textarea", "code", "json", "number", "boolean", "select", "date", "attachment"];
            var invalidTypes = definitions
                .Where(x => !string.IsNullOrWhiteSpace(x.Type) && !allowedTypes.Contains(x.Type.ToLowerInvariant()))
                .Select(x => x.Type)
                .Distinct()
                .ToArray();
            if (invalidTypes.Length > 0)
                yield return new ValidationResult($"Unsupported param types: {string.Join(", ", invalidTypes)}", [nameof(ParamDefinitions)]);
            var selectDefinitions = definitions.Where(x => x.Type?.ToLowerInvariant() == "select").ToArray();
            if (selectDefinitions.Any(x => x.Options is null || x.Options.Length == 0))
                yield return new ValidationResult("Select params must define options", [nameof(ParamDefinitions)]);
            if (selectDefinitions.Any(x => x.Options is not null && x.Options.Any(option => string.IsNullOrWhiteSpace(option) || option.Length > maxOptionLength)))
                yield return new ValidationResult($"Select param options must be non-empty strings of at most {maxOptionLength} characters", [nameof(ParamDefinitions)]);
            if (selectDefinitions.Any(x => x.Options is not null && x.Options.Distinct().Count() != x.Options.Length))
                yield return new ValidationResult("Select param options must be unique", [nameof(ParamDefinitions)]);
            var invalidPatterns = definitions
                .Where(x => !string.IsNullOrWhiteSpace(x.Pattern)
                    && (x.Pattern.Length > maxPatternLength || !IsValidRegex(x.Pattern)))
                .Select(x => x.Name)
                .ToArray();
            if (invalidPatterns.Length > 0)
                yield return new ValidationResult($"Param definitions contain invalid validation patterns or patterns longer than {maxPatternLength} characters: {string.Join(", ", invalidPatterns)}", [nameof(ParamDefinitions)]);
            var invalidRows = definitions
                .Where(x => x.Rows.HasValue && (x.Rows.Value < minRows || x.Rows.Value > maxRows))
                .Select(x => x.Name)
                .ToArray();
            if (invalidRows.Length > 0)
                yield return new ValidationResult($"Param definition rows must be between {minRows} and {maxRows}: {string.Join(", ", invalidRows)}", [nameof(ParamDefinitions)]);
        }
    }

    private static bool IsValidRegex(string pattern)
    {
        try
        {
            _ = new Regex(pattern, RegexOptions.None, TimeSpan.FromMilliseconds(100));
            return true;
        }
        catch (ArgumentException)
        {
            return false;
        }
    }
}
