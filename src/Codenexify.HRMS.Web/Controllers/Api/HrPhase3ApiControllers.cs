using System.ComponentModel.DataAnnotations;
using Codenexify.HRMS.Application.Catalog;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Payroll;
using Codenexify.HRMS.Application.Strength;
using Codenexify.HRMS.Application.Time;
using Codenexify.HRMS.Domain.CoreHr;
using Codenexify.HRMS.Domain.Payroll;
using Codenexify.HRMS.Domain.Strength;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.Mvc;

namespace Codenexify.HRMS.Web.Controllers.Api;

// Mobile phase 3: HR operations that make sense on a phone — deciding and checking. Each controller has the same feature
// gate and permission as its web page (/org/...) and calls the same service. Setup and bulk work (payroll processing,
// templates, categories, settings) stay on the website.

// ============================================================================ expense claims (finance)

[Route("api/v1/hr/expenses"), RequireFeature(FeatureCodes.Expenses), RequirePermission(TenantPermissions.ExpensesManage)]
public sealed class HrExpensesApiController(IEmployeeService employees, IExpenseService expenses) : Phase1ApiController(employees)
{
    private static readonly Dictionary<string, ExpenseStatus[]> Tabs = new()
    {
        ["awaiting"] = [ExpenseStatus.Submitted, ExpenseStatus.ManagerApproved],
        ["topay"] = [ExpenseStatus.Approved],
        ["paid"] = [ExpenseStatus.Paid],
        ["closed"] = [ExpenseStatus.Rejected, ExpenseStatus.Cancelled],
    };

    /// <param name="tab">awaiting (default), topay, paid or closed.</param>
    [HttpGet("")]
    public async Task<IActionResult> List(string? tab, int page, CancellationToken ct) =>
        Ok(Page(await expenses.ListAsync(Tabs[tab is not null && Tabs.ContainsKey(tab) ? tab : "awaiting"], Math.Max(1, page), ct)));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Claim(int id, CancellationToken ct)
    {
        var v = await expenses.GetAsync(id, null, null, ct);
        return v is null ? NotFound() : Ok(new { v.Claim, v.Items, mode = "finance" });
    }

    public sealed record Approval(ExpensePayout Payout, [StringLength(500)] string? Notes);
    public sealed record Rejection([Required, StringLength(500)] string Notes);
    public sealed record Payment(DateOnly PaidOn, [Required, StringLength(100)] string Reference);

    [HttpPost("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, Approval a, CancellationToken ct) => FromResult(await expenses.FinanceApproveAsync(id, a.Payout, a.Notes, ct));

    [HttpPost("{id:int}/reject")]
    public async Task<IActionResult> Reject(int id, Rejection r, CancellationToken ct) => FromResult(await expenses.FinanceRejectAsync(id, r.Notes, ct));

    [HttpPost("{id:int}/paid")]
    public async Task<IActionResult> Paid(int id, Payment p, CancellationToken ct) => FromResult(await expenses.MarkPaidAsync(id, p.PaidOn, p.Reference, ct));

    [HttpGet("receipt/{itemId:int}")]
    public async Task<IActionResult> Receipt(int itemId, CancellationToken ct)
    {
        var f = await expenses.ReceiptAsync(itemId, null, null, ct);
        return f is null ? NotFound() : Download(f.Content, f.ContentType, f.FileName);
    }
}

// ============================================================================ travel desk

[Route("api/v1/hr/travel"), RequireFeature(FeatureCodes.TravelDesk), RequirePermission(TenantPermissions.TravelManage)]
public sealed class HrTravelApiController(IEmployeeService employees, ITravelService travel) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List(TravelStatus? status, CancellationToken ct) => Ok(await travel.DeskAsync(status, ct));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Trip(int id, CancellationToken ct)
    {
        var v = await travel.GetAsync(id, isDesk: true, await MyEmployeeIdAsync(ct), ct);
        if (v is null) return NotFound();
        var t = v.Request;
        return Ok(new
        {
            t.Id, t.EmployeeId, v.EmployeeName, v.EmployeeCode, t.Purpose, t.FromCity, t.ToCity, t.DepartOn, t.ReturnOn, mode = t.Mode.ToString(), t.NeedsAccommodation,
            t.EstimatedCost, t.AdvanceRequested, t.Notes, status = t.Status.ToString(), v.Approver, t.DecidedBy, t.DecidedAtUtc, t.DecisionNote,
            t.BookingDetails, t.BookedCost, t.BookedBy, t.BookedAtUtc, hasTicket = t.TicketStorageKey != null, t.TicketFileName, t.AdvancePaid, t.AdvancePaidOn,
            v.CanDecide, v.CanBook, v.CanCancel
        });
    }

    public sealed record Decision(bool Approve, [StringLength(500)] string? Note);
    public sealed record Booking([Required, StringLength(2000)] string Details, [Range(0, 10_000_000)] decimal? BookedCost);
    public sealed record Advance([Range(1, 10_000_000)] decimal Amount, DateOnly PaidOn);

    [HttpPost("{id:int}/decide")]
    public async Task<IActionResult> Decide(int id, Decision d, CancellationToken ct) => FromResult(await travel.DecideAsync(id, d.Approve, d.Note, isDesk: true, ct));

    /// <summary>Booking details and cost. (Attaching the ticket file stays on the website.)</summary>
    [HttpPost("{id:int}/book")]
    public async Task<IActionResult> Book(int id, Booking b, CancellationToken ct) => FromResult(await travel.BookAsync(id, b.Details, b.BookedCost, null, ct));

    [HttpPost("{id:int}/advance")]
    public async Task<IActionResult> RecordAdvance(int id, Advance a, CancellationToken ct) => FromResult(await travel.RecordAdvanceAsync(id, a.Amount, a.PaidOn, ct));

    [HttpPost("{id:int}/complete")]
    public async Task<IActionResult> Complete(int id, CancellationToken ct) => FromResult(await travel.CompleteAsync(id, ct));

    [HttpGet("{id:int}/ticket")]
    public async Task<IActionResult> Ticket(int id, CancellationToken ct)
    {
        var t = await travel.TicketAsync(id, isDesk: true, null, ct);
        return t is null ? NotFound() : Download(t.Content, t.ContentType, t.FileName);
    }
}

// ============================================================================ clock-in photos

[Route("api/v1/hr/selfies"), RequireFeature(FeatureCodes.SelfieClockIn), RequirePermission(TenantPermissions.AttendanceView)]
public sealed class HrSelfiesApiController(IEmployeeService employees, ISelfieService selfies, IAttendanceService attendance) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Day(DateOnly? date, CancellationToken ct)
    {
        var day = date ?? await attendance.TodayForOrganizationAsync(ct);
        return Ok(new { date = day, punches = await selfies.ForDayAsync(day, ct) });
    }

    /// <summary>The JPEG. Never cached by the device.</summary>
    [HttpGet("{punchId:int}")]
    public async Task<IActionResult> Photo(int punchId, CancellationToken ct)
    {
        var f = await selfies.OpenAsync(punchId, ct);
        if (f is null) return NotFound();
        Response.Headers.CacheControl = "private, no-store";
        return File(f.Content, "image/jpeg");
    }
}

// ============================================================================ anonymous feedback inbox

[Route("api/v1/hr/feedback"), RequireFeature(FeatureCodes.AnonymousFeedback), RequirePermission(TenantPermissions.FeedbackManage)]
public sealed class HrFeedbackApiController(IEmployeeService employees, IFeedbackService feedback) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List(bool all, CancellationToken ct) => Ok(await feedback.ListAsync(!all, ct));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Thread(int id, CancellationToken ct)
    {
        var v = await feedback.GetAsync(id, ct);
        if (v is null) return NotFound();
        // No sender identity exists to return: threads are anonymous by design.
        return Ok(new
        {
            v.Thread.Id, v.Thread.Category, v.Thread.Subject, status = v.Thread.Status.ToString(), v.Thread.CreatedOn,
            messages = v.Messages.OrderBy(m => m.Id).Select(m => new { m.FromHr, author = m.FromHr ? m.AuthorName ?? "HR" : "Employee", m.Body, m.SentOn })
        });
    }

    public sealed record Reply([StringLength(4000)] string? Body, bool Close);

    [HttpPost("{id:int}")]
    public async Task<IActionResult> Answer(int id, Reply r, CancellationToken ct) => FromResult(await feedback.ReplyAsync(id, r.Body ?? "", r.Close, ct));
}

// ============================================================================ survey results

[Route("api/v1/hr/surveys"), RequireFeature(FeatureCodes.PulseSurveys), RequirePermission(TenantPermissions.SurveysManage)]
public sealed class HrSurveysApiController(IEmployeeService employees, ISurveyService surveys) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List(CancellationToken ct) => Ok(await surveys.ListAsync(ct));

    /// <summary>Results only once the minimum number of responses is reached (protects anonymity).</summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Results(int id, CancellationToken ct)
    {
        var r = await surveys.ResultsAsync(id, ct);
        if (r is null) return NotFound();
        return Ok(new
        {
            r.Survey, r.Visible, r.MinResponses, r.EligibleCount,
            questions = r.Visible ? r.Questions.Select(q => new
            {
                q.QuestionId, q.Text, type = q.Type.ToString(), q.Answered, q.Average, q.Enps,
                distribution = q.Distribution.Select(d => new { label = d.Label, count = d.Count }), q.Comments
            }) : null,
            outline = r.Outline.Select(o => new { o.Text, type = o.Type.ToString(), o.Options, o.Required })
        });
    }

    [HttpPost("{id:int}/close")]
    public async Task<IActionResult> Close(int id, CancellationToken ct) => FromResult(await surveys.CloseAsync(id, ct));
}

// ============================================================================ asset register

[Route("api/v1/hr/assets"), RequireFeature(FeatureCodes.Assets), RequirePermission(TenantPermissions.AssetsManage)]
public sealed class HrAssetsApiController(IEmployeeService employees, IAssetService assets) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List([FromQuery] AssetQuery query, CancellationToken ct) =>
        Ok(new { categories = await assets.CategoriesAsync(ct), page = Page(await assets.ListAsync(query, ct)) });

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Asset(int id, CancellationToken ct)
    {
        var a = await assets.GetAsync(id, ct);
        if (a is null) return NotFound();
        var row = (await assets.ListAsync(new AssetQuery { Search = a.AssetTag }, ct)).Items.FirstOrDefault(r => r.Id == id);
        return Ok(new { id, asset = a, row, history = await assets.HistoryAsync(id, ct), people = await Employees.ManagersAsync(null, ct) });
    }

    public sealed record Assignment(int EmployeeId, DateOnly? ExpectedReturn, [StringLength(500)] string? Notes);
    public sealed record Return(AssetCondition Condition, [StringLength(500)] string? Notes);
    public sealed record StatusChange(AssetStatus Status);

    [HttpPost("{id:int}/assign")]
    public async Task<IActionResult> Assign(int id, Assignment a, CancellationToken ct) => FromResult(await assets.AssignAsync(id, a.EmployeeId, a.ExpectedReturn, a.Notes, ct));

    [HttpPost("{id:int}/return")]
    public async Task<IActionResult> TakeBack(int id, Return r, CancellationToken ct) => FromResult(await assets.ReturnAsync(id, r.Condition, r.Notes, ct));

    [HttpPost("{id:int}/status")]
    public async Task<IActionResult> Status(int id, StatusChange s, CancellationToken ct) => FromResult(await assets.SetStatusAsync(id, s.Status, ct));
}

// ============================================================================ onboarding (HR)

[Route("api/v1/hr/onboarding"), RequireFeature(FeatureCodes.OnboardingAdvanced), RequirePermission(TenantPermissions.OnboardingManage)]
public sealed class HrOnboardingApiController(IEmployeeService employees, IOnboardingService onboarding) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Plans(bool all, CancellationToken ct) =>
        Ok(new { plans = await onboarding.PlansAsync(!all, ct), candidates = await onboarding.CandidatesAsync(ct) });

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Plan(int id, CancellationToken ct)
    {
        var plan = await onboarding.PlanAsync(id, asHr: true, ct);
        return plan is null ? NotFound() : Ok(plan);
    }

    public sealed record Completion([StringLength(500)] string? Note);

    [HttpPost("tasks/{taskId:int}/complete")]
    public async Task<IActionResult> Complete(int taskId, Completion c, CancellationToken ct) => FromResult(await onboarding.CompleteTaskAsync(taskId, c.Note, asHr: true, ct));

    [HttpPost("tasks/{taskId:int}/reopen")]
    public async Task<IActionResult> Reopen(int taskId, CancellationToken ct) => FromResult(await onboarding.ReopenTaskAsync(taskId, ct));
}

// ============================================================================ exits

[Route("api/v1/hr/exits"), RequireFeature(FeatureCodes.EmployeeExit), RequirePermission(TenantPermissions.ExitManage)]
public sealed class HrExitsApiController(IEmployeeService employees, IExitService exits) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List(ExitStatus? status, int page, CancellationToken ct) => Ok(Page(await exits.ListAsync(status, Math.Max(1, page), ct)));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Exit(int id, CancellationToken ct)
    {
        var x = await exits.GetAsync(id, ct);
        if (x is null) return NotFound();
        var e = x.Employee;
        return Ok(new
        {
            x.Id, x.EmployeeId, employeeName = $"{e.FirstName} {e.LastName}".Trim(), employeeCode = e.EmployeeCode, department = e.Department?.Name, designation = e.Designation?.Name,
            dateOfJoining = e.DateOfJoining, type = x.Type.ToString(), x.Reason, x.InitiatedByEmployee, x.RequestedOn, x.RequestedLastWorkingDay, x.ApprovedLastWorkingDay,
            status = x.Status.ToString(), x.DecidedBy, x.DecidedAtUtc, x.DecisionNotes, x.ExitInterviewNotes, x.CompletedAtUtc,
            checklist = x.Checklist.OrderBy(c => c.SortOrder).Select(c => new { c.Id, c.Title, c.Owner, c.IsCompleted, c.CompletedBy, c.CompletedAtUtc })
        });
    }

    public sealed record Approval(DateOnly LastWorkingDay, [StringLength(1000)] string? Notes);
    public sealed record Rejection([Required, StringLength(1000)] string Notes);
    public sealed record ChecklistItem(int ItemId, bool Completed);
    public sealed record Interview([StringLength(4000)] string? Notes);

    [HttpPost("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, Approval a, CancellationToken ct) => FromResult(await exits.ApproveAsync(id, a.LastWorkingDay, a.Notes, ct));

    [HttpPost("{id:int}/reject")]
    public async Task<IActionResult> Reject(int id, Rejection r, CancellationToken ct) => FromResult(await exits.RejectAsync(id, r.Notes, ct));

    [HttpPost("{id:int}/checklist")]
    public async Task<IActionResult> Checklist(int id, ChecklistItem c, CancellationToken ct) => FromResult(await exits.SetChecklistItemAsync(id, c.ItemId, c.Completed, ct));

    [HttpPost("{id:int}/interview")]
    public async Task<IActionResult> SaveInterview(int id, Interview i, CancellationToken ct) => FromResult(await exits.SaveInterviewNotesAsync(id, i.Notes, ct));

    /// <summary>Completes the exit: the employee's login is disabled.</summary>
    [HttpPost("{id:int}/complete")]
    public async Task<IActionResult> Complete(int id, CancellationToken ct) => FromResult(await exits.CompleteAsync(id, ct));
}

// ============================================================================ payroll (view)

[Route("api/v1/hr/payroll"), RequireFeature(FeatureCodes.Payroll), RequirePermission(TenantPermissions.PayrollView)]
public sealed class HrPayrollApiController(IEmployeeService employees, IPayrollRunService runs) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Runs(CancellationToken ct) => Ok(await runs.RunsAsync(ct));

    /// <summary>A run's totals and per-employee lines (read-only on the phone; processing and finalizing are on the website).</summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Run(int id, CancellationToken ct)
    {
        var row = (await runs.RunsAsync(ct)).FirstOrDefault(r => r.Id == id);
        return row is null ? NotFound() : Ok(new { run = row, lines = await runs.DetailsAsync(id, ct) });
    }
}

// ============================================================================ org chart & people analytics

[Route("api/v1/hr")]
public sealed class HrInsightsApiController(IEmployeeService employees, IInsightsService insights) : Phase1ApiController(employees)
{
    [HttpGet("org-chart"), RequireFeature(FeatureCodes.CoreHr), RequirePermission(TenantPermissions.EmployeesView)]
    public async Task<IActionResult> OrgChart(CancellationToken ct) => Ok(await Employees.OrgChartAsync(ct));

    [HttpGet("analytics"), RequireFeature(FeatureCodes.PeopleAnalytics), RequirePermission(TenantPermissions.AnalyticsView)]
    public async Task<IActionResult> Analytics(CancellationToken ct)
    {
        var d = await insights.DashboardAsync(ct);
        static object Pairs(IReadOnlyList<(string Label, int Count)> p) => p.Select(x => new { label = x.Label, count = x.Count });
        return Ok(new
        {
            d.Headcount, d.Joiners12M, d.Leavers12M, d.AttritionPercent, d.AttendanceRate30D, d.AverageTenureYears, d.Trend,
            byDepartment = Pairs(d.ByDepartment), byGender = Pairs(d.ByGender), byTenure = Pairs(d.ByTenure), byAge = Pairs(d.ByAge), d.UnknownAge
        });
    }
}
