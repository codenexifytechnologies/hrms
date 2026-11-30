using System.ComponentModel.DataAnnotations;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Billing;
using Codenexify.HRMS.Application.Catalog;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Support;
using Codenexify.HRMS.Application.Tenancy;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.Mvc;

namespace Codenexify.HRMS.Web.Controllers.Api;

// Mobile phase 4: the administration area. On a phone: look things up (company profile, users, subscription, invoices,
// audit trail) and handle support tickets. Changing roles, users, settings and billing stays on the website.

[Route("api/v1/admin")]
public sealed class AdminApiController(IEmployeeService employees, ITenantAdminService admin) : Phase1ApiController(employees)
{
    [HttpGet("profile"), RequirePermission(TenantPermissions.ProfileView)]
    public async Task<IActionResult> Profile(CancellationToken ct)
    {
        var o = await admin.GetOrganizationAsync(ct);
        // PAN is shown masked: the full number stays on the website.
        var pan = string.IsNullOrEmpty(o.Pan) || o.Pan.Length < 4 ? o.Pan : new string('•', o.Pan.Length - 4) + o.Pan[^4..];
        return Ok(new
        {
            o.Code, o.Name, o.LegalName, o.Email, o.Phone, o.Website, o.Gstin, pan, o.AddressLine, o.City, o.State, o.Country, o.PostalCode,
            o.TimeZone, o.Industry, o.BrandColor, o.StorageUsedMb
        });
    }

    [HttpGet("users"), RequirePermission(TenantPermissions.UsersView)]
    public async Task<IActionResult> Users(string? search, bool? active, int page, CancellationToken ct) =>
        Ok(Page(await admin.ListUsersAsync(search, active, Math.Max(1, page), ct)));

    [HttpGet("subscription"), RequirePermission(TenantPermissions.SubscriptionView)]
    public async Task<IActionResult> Subscription(CancellationToken ct)
    {
        var s = await admin.GetSubscriptionOverviewAsync(ct);
        if (s is null) return Ok(new { hasSubscription = false });
        var sub = s.Subscription;
        return Ok(new
        {
            hasSubscription = true, s.PlanName, status = sub.Status.ToString(), billingCycle = sub.BillingCycle.ToString(), sub.StartDate, sub.EndDate, sub.TrialEndsOn,
            sub.GraceEndsOn, sub.AutoRenew, sub.Price, isTrial = sub.IsTrial, limits = s.Limits, s.UserCount,
            features = s.EnabledFeatures.OrderBy(f => f.Name).Select(f => f.Name)
        });
    }

    /// <summary>Who did what, newest first (the details text only; full before/after values are on the website).</summary>
    [HttpGet("audit"), RequirePermission(TenantPermissions.AuditView)]
    public async Task<IActionResult> Audit(int page, CancellationToken ct)
    {
        var p = await admin.AuditTrailAsync(Math.Max(1, page), ct);
        return Ok(new
        {
            items = p.Items.Select(a => new { a.Id, a.TimestampUtc, a.ActorName, actorType = a.ActorType?.ToString(), a.Action, a.EntityType, a.EntityId, a.Details, a.IpAddress }),
            p.Page, p.PageSize, totalCount = p.TotalCount, totalPages = p.TotalPages
        });
    }
}

[Route("api/v1/admin/billing"), RequirePermission(TenantPermissions.BillingManage)]
public sealed class AdminBillingApiController(IEmployeeService employees, IBillingService billing, ICurrentContext context) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Invoices(int page, CancellationToken ct) => Ok(Page(await billing.InvoicesAsync(new InvoiceQuery { Page = Math.Max(1, page) }, ct)));

    [HttpGet("invoices/{id:int}/pdf")]
    public async Task<IActionResult> Pdf(int id, [FromServices] Application.Documents.IPdfRenderer pdf, CancellationToken ct)
    {
        var invoice = await billing.GetInvoiceAsync(id, context.OrganizationId!.Value, ct);
        if (invoice is null) return NotFound();
        var model = Application.Documents.PdfModels.FromInvoice(invoice, await billing.SupplierAsync(ct), await billing.CreditNotesForAsync(id, ct));
        return File(pdf.Invoice(model), "application/pdf", $"Invoice-{invoice.Number.Replace('/', '-')}.pdf");
    }
}

[Route("api/v1/admin/support"), RequirePermission(TenantPermissions.SupportTickets)]
public sealed class AdminSupportApiController(IEmployeeService employees, ISupportTicketService tickets) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List(bool openOnly, int page, CancellationToken ct) =>
        Ok(Page(await tickets.ListAsync(new TicketQuery { OpenOnly = openOnly, Page = Math.Max(1, page) }, ct)));

    [HttpPost("")]
    public async Task<IActionResult> Create(TicketInput input, CancellationToken ct)
    {
        if (Invalid(input) is { } bad) return bad;
        var r = await tickets.CreateAsync(input, ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Ticket(int id, CancellationToken ct)
    {
        var v = await tickets.GetAsync(id, ct);
        if (v is null) return NotFound();
        var t = v.Ticket;
        return Ok(new
        {
            t.Id, t.Subject, category = t.Category.ToString(), priority = t.Priority.ToString(), status = t.Status.ToString(), t.RaisedByName, t.AssignedToName,
            t.CreatedAtUtc, t.LastActivityAtUtc,
            // Internal platform notes are never part of the customer's view.
            messages = v.Messages.Where(m => !m.IsInternal).OrderBy(m => m.Id).Select(m => new { m.Id, author = m.Author.ToString(), m.AuthorName, m.Body, m.CreatedAtUtc })
        });
    }

    public sealed record Reply([Required, StringLength(4000, MinimumLength = 2)] string Body);

    [HttpPost("{id:int}/reply")]
    public async Task<IActionResult> Answer(int id, Reply r, CancellationToken ct) => FromResult(await tickets.ReplyAsync(id, r.Body, ct: ct));

    [HttpPost("{id:int}/close")]
    public async Task<IActionResult> Close(int id, CancellationToken ct) => FromResult(await tickets.CloseAsync(id, ct));

    [HttpPost("{id:int}/reopen")]
    public async Task<IActionResult> Reopen(int id, CancellationToken ct) => FromResult(await tickets.ReopenAsync(id, ct));
}
