using System.ComponentModel.DataAnnotations;
using FluentAssertions;
using Mimisbrunnr.Integration.Plugin;

namespace Mimisbrunnr.Web.Tests.Plugin;

public class MacroModelTests
{
    [Theory]
    [InlineData("bogus")]
    [InlineData("secret")]
    public void Should_Throw_ValidationError_WhenParamDefinitionTypeIsUnsupported(string type)
    {
        var model = CreateValidMacro();
        model.ParamDefinitions = [new MacroParamDefinitionModel { Name = "name", Type = type }];

        Validate(model).Should().Contain(x => x.ErrorMessage.Contains("Unsupported param types"));
    }

    [Fact]
    public void Should_Throw_ValidationError_WhenParamDefinitionNamesAreDuplicated()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions =
        [
            new MacroParamDefinitionModel { Name = "name" },
            new MacroParamDefinitionModel { Name = "name" }
        ];

        Validate(model).Should().Contain(x => x.ErrorMessage.Contains("must be unique"));
    }

    [Fact]
    public void Should_Throw_ValidationError_WhenSelectParamHasNoOptions()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions = [new MacroParamDefinitionModel { Name = "mode", Type = "select" }];

        Validate(model).Should().Contain(x => x.ErrorMessage.Contains("must define options"));
    }

    [Fact]
    public void Should_Throw_ValidationError_WhenParamDefinitionPatternIsInvalid()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions = [new MacroParamDefinitionModel { Name = "name", Type = "text", Pattern = "([a-z" }];

        Validate(model).Should().Contain(x => x.ErrorMessage.Contains("invalid validation patterns"));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(101)]
    public void Should_Throw_ValidationError_WhenParamDefinitionRowsAreOutOfRange(int rows)
    {
        var model = CreateValidMacro();
        model.ParamDefinitions = [new MacroParamDefinitionModel { Name = "text", Type = "textarea", Rows = rows }];

        Validate(model).Should().Contain(x => x.ErrorMessage.Contains("rows must be between"));
    }

    [Fact]
    public void Should_NotThrow_ValidationError_WhenParamDefinitionRowsAreWithinRange()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions = [new MacroParamDefinitionModel { Name = "text", Type = "textarea", Rows = 10, Pattern = "^[a-z]+$" }];

        Validate(model).Should().BeEmpty();
    }

    [Fact]
    public void Should_Throw_ValidationError_WhenParamDefinitionStringsExceedLengthLimits()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions =
        [
            new MacroParamDefinitionModel
            {
                Name = new string('n', 256),
                Label = new string('l', 256),
                Help = new string('h', 1025),
                Group = new string('g', 256),
                DefaultValue = new string('d', 4097)
            }
        ];

        var errors = Validate(model);

        errors.Should().Contain(x => x.ErrorMessage.Contains("names must be at most"));
        errors.Should().Contain(x => x.ErrorMessage.Contains("labels must be at most"));
        errors.Should().Contain(x => x.ErrorMessage.Contains("help texts must be at most"));
        errors.Should().Contain(x => x.ErrorMessage.Contains("groups must be at most"));
        errors.Should().Contain(x => x.ErrorMessage.Contains("default values must be at most"));
    }

    [Fact]
    public void Should_Throw_ValidationError_WhenSelectOptionsAreInvalid()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions =
        [
            new MacroParamDefinitionModel { Name = "mode", Type = "select", Options = ["view", ""] },
            new MacroParamDefinitionModel { Name = "other", Type = "select", Options = ["a", "a"] }
        ];

        var errors = Validate(model);

        errors.Should().Contain(x => x.ErrorMessage.Contains("options must be non-empty strings"));
        errors.Should().Contain(x => x.ErrorMessage.Contains("options must be unique"));
    }

    [Fact]
    public void Should_Throw_ValidationError_WhenParamDefinitionPatternIsTooLong()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions = [new MacroParamDefinitionModel { Name = "name", Type = "text", Pattern = new string('a', 1025) }];

        Validate(model).Should().Contain(x => x.ErrorMessage.Contains("invalid validation patterns"));
    }

    [Fact]
    public void Should_NotThrow_ValidationError_WhenParamDefinitionsAreValid()
    {
        var model = CreateValidMacro();
        model.ParamDefinitions =
        [
            new MacroParamDefinitionModel { Name = "name", Type = "text", Required = true },
            new MacroParamDefinitionModel { Name = "mode", Type = "select", Options = ["view", "edit"] }
        ];

        Validate(model).Should().BeEmpty();
    }

    private static MacroModel CreateValidMacro()
        => new()
        {
            MacroIdentifier = "mm.test.macro",
            RenderUrl = "https://example.com/render"
        };

    private static ValidationResult[] Validate(MacroModel model)
        => model.Validate(new ValidationContext(model)).ToArray();
}
