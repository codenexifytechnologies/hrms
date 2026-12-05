using Microsoft.AspNetCore.Razor.TagHelpers;

namespace Codenexify.HRMS.Web.Security;

/// <summary>
/// Browser autocomplete is off on every form and field in the portal, so a shared or office computer never offers
/// another person's names, emails, PANs, bank details or sign-in. Runs after every other tag helper and replaces any
/// autocomplete value a view set. Browsers ignore "off" on password fields and fill saved passwords anyway; for those,
/// "new-password" is the value they respect.
/// </summary>
[HtmlTargetElement("form")]
[HtmlTargetElement("input")]
[HtmlTargetElement("textarea")]
[HtmlTargetElement("select")]
public sealed class NoAutocompleteTagHelper : TagHelper
{
    public override int Order => int.MaxValue;

    public override void Process(TagHelperContext context, TagHelperOutput output)
    {
        var type = output.Attributes.TryGetAttribute("type", out var t) ? t.Value?.ToString() : null;
        if (output.TagName == "input" && type is "hidden" or "submit" or "button" or "reset" or "image" or "checkbox" or "radio" or "file")
        {
            output.Attributes.RemoveAll("autocomplete");
            return;
        }
        output.Attributes.SetAttribute("autocomplete", string.Equals(type, "password", StringComparison.OrdinalIgnoreCase) ? "new-password" : "off");
    }
}
