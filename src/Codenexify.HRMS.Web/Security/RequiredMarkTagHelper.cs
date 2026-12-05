using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc.ViewFeatures;
using Microsoft.AspNetCore.Razor.TagHelpers;

namespace Codenexify.HRMS.Web.Security;

/// <summary>
/// Marks the label of every mandatory field with a red *: any <c>&lt;label asp-for&gt;</c> whose property the server
/// requires ([Required], or a non-nullable string, which MVC also treats as required). Labels of fields that are only
/// marked required in the markup (the <c>required</c> attribute) are marked by app.js.
/// </summary>
[HtmlTargetElement("label", Attributes = "asp-for")]
public sealed class RequiredMarkTagHelper : TagHelper
{
    public const string Mark = "<span class=\"req\" aria-hidden=\"true\">*</span>";

    [HtmlAttributeName("asp-for")] public ModelExpression For { get; set; } = null!;

    public override int Order => 1000; // after the built-in label helper fills the text

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        var meta = For.Metadata;
        var type = Nullable.GetUnderlyingType(meta.ModelType) ?? meta.ModelType;
        if (type == typeof(bool) || !meta.ValidatorMetadata.OfType<RequiredAttribute>().Any()) return;
        output.PostContent.AppendHtml(Mark);
    }
}
