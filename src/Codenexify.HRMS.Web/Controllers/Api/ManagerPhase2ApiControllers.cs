using System.ComponentModel.DataAnnotations;
using Codenexify.HRMS.Application.Catalog;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Engagement;
using Codenexify.HRMS.Application.Performance;
using Codenexify.HRMS.Domain.Engagement;
using Codenexify.HRMS.Domain.Performance;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.Mvc;

namespace Codenexify.HRMS.Web.Controllers.Api;

// Mobile phase 2: manager tools (promotions, improvement plans, salary revisions) and more requests to decide (profile
// corrections), plus the employee's own profile-correction requests. Same services, feature gates and rules as the web
// pages; entities are mapped to the fields the app shows.

// ============================================================================ promotions

[Route("api/v1/me/promotions"), RequireFeature(FeatureCodes.Promotions)]
public sealed class PromotionsApiController(IEmployeeService employees, IPromotionService promotions, IStructureService structure, ISkillService skills) : Phase1ApiController(employees)
{
    private bool IsHr => User.HasPermission(TenantPermissions.PromotionsManage);

    /// <summary>Managers: proposals they made or about their reporting line. HR: every promotion.</summary>
    [HttpGet("")]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        if (!IsHr && me is null) return NotLinked();
        var rows = IsHr ? await promotions.ListAsync(null, ct) : await promotions.ForManagerAsync(me!.Value, ct);
        var canPropose = IsHr || (me is int m && (await skills.TeamAsync(m, ct)).Count > 0);
        return Ok(new { isHr = IsHr, canPropose, promotions = rows });
    }

    /// <summary>What the proposal form needs; with employeeId, also that person's recent released reviews.</summary>
    [HttpGet("form")]
    public async Task<IActionResult> Form(int? employeeId, CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        var people = IsHr ? await Employees.ManagersAsync(me, ct) : me is int m ? await skills.TeamAsync(m, ct) : [];
        var (_, _, designations) = await structure.LookupsAsync(ct);
        var reviews = employeeId is int e && people.Any(p => p.Id == e) ? await promotions.ReviewsForAsync(e, ct) : [];
        var today = DateOnly.FromDateTime(DateTime.Today);
        return Ok(new
        {
            people, designations, defaultEffectiveOn = new DateOnly(today.Year, today.Month, 1).AddMonths(1),
            reviews = reviews.Select(r => new { id = r.Id, name = r.Name, rating = r.Rating })
        });
    }

    [HttpPost("")]
    public async Task<IActionResult> Propose(PromotionInput proposal, CancellationToken ct)
    {
        if (Invalid(proposal) is { } bad) return bad;
        var r = await promotions.ProposeAsync(await MyEmployeeIdAsync(ct), IsHr, proposal, ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Case(int id, CancellationToken ct)
    {
        var v = await promotions.GetAsync(id, await MyEmployeeIdAsync(ct), IsHr, ct);
        if (v is null) return NotFound();
        var c = v.Case;
        return Ok(new
        {
            v.Row, c.Justification, c.DecidedByName, c.DecidedAtUtc, c.DecisionNote, c.AppliedAtUtc, v.ReviewName, v.ReviewRating,
            v.CanDecide, v.CanWithdraw, v.CanRetry, isHr = IsHr
        });
    }

    public sealed record Decision(bool Approve, [StringLength(1000)] string? Note);

    [HttpPost("{id:int}/decide")]
    public async Task<IActionResult> Decide(int id, Decision d, CancellationToken ct) =>
        IsHr ? FromResult(await promotions.DecideAsync(id, d.Approve, d.Note, ct)) : Denied();

    [HttpPost("{id:int}/withdraw")]
    public async Task<IActionResult> Withdraw(int id, CancellationToken ct) =>
        FromResult(await promotions.WithdrawAsync(id, await MyEmployeeIdAsync(ct), IsHr, ct));

    [HttpPost("{id:int}/apply")]
    public async Task<IActionResult> Apply(int id, CancellationToken ct) => IsHr ? FromResult(await promotions.ApplyAsync(id, ct)) : Denied();
}

// ============================================================================ improvement plans

[Route("api/v1/me/pips"), RequireFeature(FeatureCodes.Pip)]
public sealed class PipsApiController(IEmployeeService employees, IPipService pips, ISkillService skills) : Phase1ApiController(employees)
{
    private bool IsHr => User.HasPermission(TenantPermissions.PipManage);

    [HttpGet("")]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        if (me is null && !IsHr) return NotLinked();
        return Ok(new
        {
            isHr = IsHr,
            canCreate = IsHr || (me is int m && (await skills.TeamAsync(m, ct)).Count > 0),
            mine = me is int a ? await pips.MineAsync(a, ct) : [],
            team = IsHr ? await pips.ListAsync(null, ct) : me is int b ? await pips.ForManagerAsync(b, ct) : [],
            minDays = IPipService.MinDays, maxDays = IPipService.MaxDays
        });
    }

    [HttpGet("form")]
    public async Task<IActionResult> Form(CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        return Ok(new { people = IsHr ? await Employees.ManagersAsync(me, ct) : me is int m ? await skills.TeamAsync(m, ct) : [] });
    }

    [HttpPost("")]
    public async Task<IActionResult> Create(PipInput plan, CancellationToken ct)
    {
        if (Invalid(plan) is { } bad) return bad;
        var r = await pips.CreateAsync(await MyEmployeeIdAsync(ct), IsHr, plan, ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    [HttpGet("{id:int}/edit")]
    public async Task<IActionResult> GetForEdit(int id, CancellationToken ct)
    {
        var v = await pips.GetAsync(id, await MyEmployeeIdAsync(ct), IsHr, ct);
        if (v is null || !v.CanEditDraft) return NotFound();
        return Ok(await pips.GetForEditAsync(id, ct));
    }

    [HttpPost("{id:int}/edit")]
    public async Task<IActionResult> SaveDraft(int id, PipInput plan, CancellationToken ct)
    {
        if (Invalid(plan) is { } bad) return bad;
        return FromResult(await pips.SaveDraftAsync(id, await MyEmployeeIdAsync(ct), IsHr, plan, ct));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Plan(int id, CancellationToken ct)
    {
        var v = await pips.GetAsync(id, await MyEmployeeIdAsync(ct), IsHr, ct);
        if (v is null) return NotFound();
        var p = v.Plan;
        return Ok(new
        {
            p.Id, p.EmployeeId, v.EmployeeName, v.ManagerName, p.CreatedByName, p.StartsOn, p.EndsOn, p.Concerns, p.Support, status = p.Status.ToString(),
            p.Extensions, maxExtensions = IPipService.MaxExtensions, p.StartedAtUtc, p.AcknowledgedAtUtc, p.EmployeeComment, p.OutcomeNote, p.ClosedByName, p.ClosedAtUtc,
            objectives = p.Objectives.OrderBy(o => o.SortOrder).Select(o => new { o.Id, o.Description, o.Measure, status = o.Status.ToString() }),
            checkIns = p.CheckIns.OrderByDescending(c => c.AtUtc).Select(c => new { c.Id, c.OnDate, progress = c.Progress.ToString(), c.Note, c.ByName, c.AtUtc }),
            v.IsEmployee, v.CanManage, v.IsHr, v.CanEditDraft, v.CanAcknowledge
        });
    }

    public sealed record Comment([StringLength(2000)] string? Text);
    public sealed record CheckIn(PipProgress Progress, [Required, StringLength(2000)] string Note);
    public sealed record ObjectiveStatus(PipObjectiveStatus Status);
    public sealed record Extension(DateOnly NewEnd, [Required, StringLength(1000)] string Reason);
    public sealed record Closing(PipStatus Outcome, [Required, StringLength(2000)] string Note);

    [HttpPost("{id:int}/start")]
    public async Task<IActionResult> Start(int id, CancellationToken ct) => IsHr ? FromResult(await pips.StartAsync(id, ct)) : Denied();

    [HttpPost("{id:int}/acknowledge")]
    public async Task<IActionResult> Acknowledge(int id, Comment body, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await pips.AcknowledgeAsync(id, me, body.Text, ct));
    }

    [HttpPost("{id:int}/check-in")]
    public async Task<IActionResult> AddCheckIn(int id, CheckIn body, CancellationToken ct) =>
        FromResult(await pips.CheckInAsync(id, await MyEmployeeIdAsync(ct), IsHr, body.Progress, body.Note, ct));

    [HttpPost("objectives/{objectiveId:int}")]
    public async Task<IActionResult> Objective(int objectiveId, ObjectiveStatus body, CancellationToken ct) =>
        FromResult(await pips.SetObjectiveAsync(objectiveId, await MyEmployeeIdAsync(ct), IsHr, body.Status, ct));

    [HttpPost("{id:int}/extend")]
    public async Task<IActionResult> Extend(int id, Extension body, CancellationToken ct) =>
        IsHr ? FromResult(await pips.ExtendAsync(id, body.NewEnd, body.Reason, ct)) : Denied();

    [HttpPost("{id:int}/close")]
    public async Task<IActionResult> Close(int id, Closing body, CancellationToken ct) =>
        FromResult(await pips.CloseAsync(id, await MyEmployeeIdAsync(ct), IsHr, body.Outcome, body.Note, ct));
}

// ============================================================================ salary revisions (manager planning)

[Route("api/v1/me/compensation"), RequireFeature(FeatureCodes.CompensationPlans)]
public sealed class CompensationApiController(IEmployeeService employees, ICompensationService compensation) : Phase1ApiController(employees)
{
    /// <summary>Cycles in planning where the manager has raises to propose.</summary>
    [HttpGet("")]
    public async Task<IActionResult> Cycles(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return Ok(await compensation.ForPlannerAsync(me, ct));
    }

    /// <summary>The manager's own lines in a cycle (never other managers' people), with the budget and guidelines.</summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Cycle(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var v = await compensation.ViewAsync(id, me, ct);
        if (v is null || v.Cycle.Status == CompensationCycleStatus.Draft) return NotFound();
        var c = v.Cycle;
        return Ok(new
        {
            c.Id, c.Name, c.EffectiveOn, c.BudgetPercent, c.PlanningDueOn, status = c.Status.ToString(), v.ReviewCycleName,
            guidelines = c.Guidelines.OrderByDescending(g => g.Rating).Select(g => new { g.Rating, g.MinPercent, g.MaxPercent }),
            v.Budget, v.Planned, v.Remaining, v.Pending, v.OutsideGuidelines, v.Lines,
            canEdit = c.Status == CompensationCycleStatus.Planning
        });
    }

    public sealed record LineInput([Range(0, 100)] decimal? Percent, [StringLength(500)] string? Note);

    [HttpPost("lines/{lineId:int}")]
    public async Task<IActionResult> Line(int lineId, LineInput input, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await compensation.SetLineAsync(lineId, me, false, input.Percent, input.Note, ct));
    }
}

// ============================================================================ profile corrections (employee)

[Route("api/v1/me/profile"), RequireFeature(FeatureCodes.SelfService)]
public sealed class ProfileApiController(IEmployeeService employees, IProfileChangeService changes) : Phase1ApiController(employees)
{
    /// <summary>Current personal details the employee may ask HR to correct, and their recent requests.</summary>
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return Ok(new { current = await changes.CurrentAsync(me, ct), history = await changes.ForEmployeeAsync(me, ct) });
    }

    [HttpPost("")]
    public async Task<IActionResult> Submit(ProfileChangeInput input, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        if (Invalid(input) is { } bad) return bad;
        return FromResult(await changes.SubmitAsync(me, input, ct));
    }

    [HttpPost("cancel/{id:int}")]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await changes.CancelAsync(id, me, ct));
    }
}

// ============================================================================ profile corrections (HR decides)

[Route("api/v1/hr/profile-requests"), RequireFeature(FeatureCodes.CoreHr), RequirePermission(TenantPermissions.EmployeesManage)]
public sealed class ProfileRequestsApiController(IEmployeeService employees, IProfileChangeService changes) : Phase1ApiController(employees)
{
    /// <param name="status">Pending (default), Approved, Rejected, Cancelled or all.</param>
    [HttpGet("")]
    public async Task<IActionResult> List(string? status, int page, CancellationToken ct)
    {
        ProfileChangeStatus? filter = status == "all" ? null : Enum.TryParse<ProfileChangeStatus>(status, true, out var s) ? s : ProfileChangeStatus.Pending;
        return Ok(Page(await changes.ListAsync(filter, Math.Max(1, page), ct)));
    }

    public sealed record Decision([StringLength(1000)] string? Notes);

    [HttpPost("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id, Decision d, CancellationToken ct) => FromResult(await changes.ApproveAsync(id, d.Notes, ct));

    [HttpPost("{id:int}/reject")]
    public async Task<IActionResult> Reject(int id, Decision d, CancellationToken ct) =>
        string.IsNullOrWhiteSpace(d.Notes)
            ? Problem(statusCode: 422, title: "Request rejected", detail: "Say why, so the employee knows what to fix.")
            : FromResult(await changes.RejectAsync(id, d.Notes, ct));
}
