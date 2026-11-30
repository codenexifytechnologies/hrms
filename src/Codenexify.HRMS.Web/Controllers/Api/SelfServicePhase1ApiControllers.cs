using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using Codenexify.HRMS.Application.Benefits;
using Codenexify.HRMS.Application.Catalog;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Payroll;
using Codenexify.HRMS.Application.Performance;
using Codenexify.HRMS.Application.Strength;
using Codenexify.HRMS.Application.Time;
using Codenexify.HRMS.Domain.Performance;
using Codenexify.HRMS.Web.Areas.Employee.Controllers;
using Codenexify.HRMS.Web.Areas.OrgAdmin.Controllers;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ModelBinding;
using AnonFeedback = Codenexify.HRMS.Application.Strength;
using PerfFeedback = Codenexify.HRMS.Application.Performance;

namespace Codenexify.HRMS.Web.Controllers.Api;

// Mobile self-service, phase 1: the employee pages of the web portal (/me/...) as JSON.
// Every endpoint calls the same application service as its web page, with the same feature gate and the same rules
// (the services decide who may see or change what). Responses never contain database entities: each is mapped to the
// fields the app shows, so private notes, storage keys and hashes cannot leak.

/// <summary>Helpers shared by the phase-1 controllers.</summary>
public abstract class Phase1ApiController(IEmployeeService employees) : SelfServiceApiController(employees)
{
    protected IEmployeeService Employees { get; } = employees;
    protected int MeUser => User.GetUserId() ?? 0;

    /// <summary>The first validation message (DataAnnotations), as the web pages show it.</summary>
    protected IActionResult? Invalid(object model)
    {
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(model, new ValidationContext(model), results, validateAllProperties: true)) return null;
        return Problem(statusCode: StatusCodes.Status422UnprocessableEntity, title: "Request rejected",
            detail: string.Join(" ", results.Select(r => r.ErrorMessage).Distinct()));
    }

    protected IActionResult Download(Stream content, string contentType, string fileName) => File(content, contentType, fileName);

    /// <summary>
    /// 403 as JSON. (Forbid() would challenge the default cookie scheme, which answers an API call with a redirect to the
    /// website's sign-in page.)
    /// </summary>
    protected ObjectResult Denied(string detail = "Only HR can do this.") =>
        Problem(statusCode: StatusCodes.Status403Forbidden, title: "Not allowed", detail: detail);
}

// ============================================================================ leaderboard

[Route("api/v1/me/leaderboard"), RequireFeature(FeatureCodes.AttendanceGamification), RequireFeature(FeatureCodes.Attendance)]
public sealed class LeaderboardApiController(IEmployeeService employees, IGamificationService gamification, IAttendanceService attendance) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var today = await attendance.TodayForOrganizationAsync(ct);
        var mine = await MyEmployeeIdAsync(ct) is int me ? await gamification.ForEmployeeAsync(me, ct) : null;
        return Ok(new { today.Year, today.Month, mine, top = await gamification.LeaderboardAsync(today.Year, today.Month, 10, ct) });
    }
}

// ============================================================================ tax

[Route("api/v1/me/tax"), RequireFeature(FeatureCodes.EmployeeTax)]
public sealed class TaxApiController(IEmployeeService employees, ITaxDeclarationService declarations, ITaxReturnService returns) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var (d, fy) = await declarations.MineAsync(me, ct);
        return Ok(new
        {
            financialYear = fy,
            status = d?.Status.ToString(),
            reviewedBy = d?.ReviewedBy,
            declaration = new
            {
                regime = (d?.Regime ?? Domain.Payroll.TaxRegime.New).ToString(),
                section80C = d?.Section80C ?? 0, section80D = d?.Section80D ?? 0, section80CCD1B = d?.Section80CCD1B ?? 0,
                homeLoanInterest = d?.HomeLoanInterest ?? 0, otherDeductions = d?.OtherDeductions ?? 0, monthlyRentPaid = d?.MonthlyRentPaid ?? 0,
                metroCity = d?.MetroCity ?? false, previousEmployerIncome = d?.PreviousEmployerIncome ?? 0, previousEmployerTds = d?.PreviousEmployerTds ?? 0
            },
            estimates = await declarations.CompareRegimesAsync(me, ct),
            form16Years = await returns.YearsAsync(me, ct)
        });
    }

    /// <summary>Save a draft, or submit (Submit = true) so TDS follows it from the next payroll.</summary>
    [HttpPost("")]
    public async Task<IActionResult> Save(DeclarationInput input, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await declarations.SaveAsync(me, input, ct));
    }

    /// <summary>Own Form 16 Part B (with the employee's own full PAN).</summary>
    [HttpGet("form16/{year:int}")]
    public async Task<IActionResult> Form16(int year, [FromServices] Application.Documents.IPdfRenderer pdf, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var model = await returns.Form16Async(me, year, revealPan: true, ct);
        return model is null ? NotFound() : File(pdf.Form16(model), "application/pdf", $"Form16-PartB-AY{model.AssessmentYear}.pdf");
    }
}

// ============================================================================ expenses

[Route("api/v1/me/expenses"), RequireFeature(FeatureCodes.Expenses)]
public sealed class ExpensesApiController(IEmployeeService employees, IExpenseService expenses) : Phase1ApiController(employees)
{
    public const int MaxItems = 10;
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new System.Text.Json.Serialization.JsonStringEnumConverter() } };

    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        return Ok(new
        {
            categories = await expenses.CategoriesAsync(true, ct),
            mine = me is int id ? await expenses.MineAsync(id, ct) : [],
            toReview = await expenses.AwaitingManagerAsync(MeUser, ct)
        });
    }

    /// <summary>
    /// multipart/form-data: <c>claim</c> = JSON <see cref="ExpenseClaimInput"/>, and optional receipts <c>receipt_0</c>…
    /// matching the item positions (PDF, PNG or JPEG, up to 5 MB each).
    /// </summary>
    [HttpPost(""), Consumes("multipart/form-data"), RequestSizeLimit(30 * 1024 * 1024)]
    public async Task<IActionResult> Submit([FromForm] string claim, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        ExpenseClaimInput? input;
        try { input = JsonSerializer.Deserialize<ExpenseClaimInput>(claim, Json); }
        catch (JsonException) { input = null; }
        if (input is null) return Problem(statusCode: 400, title: "Bad request", detail: "The claim could not be read.");
        if (input.Items.Count > MaxItems) return Problem(statusCode: 422, title: "Request rejected", detail: $"A claim can have at most {MaxItems} items.");
        if (Invalid(input) is { } bad) return bad;

        var receipts = new Dictionary<int, UploadedFile>();
        for (var i = 0; i < input.Items.Count; i++)
            if (Request.Form.Files.GetFile($"receipt_{i}") is { Length: > 0 } f) receipts[i] = new UploadedFile(f.OpenReadStream(), f.FileName, f.Length);
        try
        {
            var r = await expenses.SubmitAsync(me, input, receipts, ct);
            return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
        }
        finally
        {
            foreach (var f in receipts.Values) await f.Content.DisposeAsync();
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Claim(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var v = await expenses.GetAsync(id, me, null, ct);
        return v is null ? NotFound() : Ok(new { v.Claim, v.Items, mode = "mine" });
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await expenses.CancelAsync(id, me, ct));
    }

    /// <summary>A claim from someone the signed-in user manages (null when it isn't theirs to review).</summary>
    [HttpGet("review/{id:int}")]
    public async Task<IActionResult> Review(int id, CancellationToken ct)
    {
        var v = await expenses.GetAsync(id, null, MeUser, ct);
        return v is null ? NotFound() : Ok(new { v.Claim, v.Items, mode = "manager" });
    }

    public sealed record ExpenseDecision(bool Approve, [StringLength(500)] string? Notes);

    [HttpPost("review/{id:int}")]
    public async Task<IActionResult> Decide(int id, ExpenseDecision decision, CancellationToken ct) =>
        FromResult(await expenses.ManagerDecideAsync(id, MeUser, decision.Approve, decision.Notes, ct));

    [HttpGet("receipt/{itemId:int}")]
    public async Task<IActionResult> Receipt(int itemId, CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        var file = (me is int id ? await expenses.ReceiptAsync(itemId, id, null, ct) : null) ?? await expenses.ReceiptAsync(itemId, null, MeUser, ct);
        return file is null ? NotFound() : Download(file.Content, file.ContentType, file.FileName);
    }
}

// ============================================================================ benefits

[Route("api/v1/me/benefits"), RequireFeature(FeatureCodes.Benefits)]
public sealed class BenefitsApiController(IEmployeeService employees, IBenefitService benefits) : Phase1ApiController(employees)
{
    private static object Map(MyBenefit b) => new
    {
        planId = b.Plan.Id, b.Plan.Name, category = b.Plan.Category.ToString(), b.Plan.Description, b.Plan.Provider, b.Plan.PolicyNumber,
        b.Plan.CoverageAmount, b.Plan.PolicyRenewsOn, b.Plan.EmployeeContributionPerMonth, b.Plan.DependentContributionPerMonth, b.Plan.AllowancePerMonth,
        enrollmentMode = b.Plan.EnrollmentMode.ToString(), b.Plan.CoversDependents, b.Plan.MaxDependents, b.Plan.EnrollmentOpensOn, b.Plan.EnrollmentClosesOn,
        hasDocument = b.Plan.DocumentStorageKey != null,
        enrollment = b.Enrollment is null ? null : new
        {
            id = b.Enrollment.Id, status = b.Enrollment.Status.ToString(), b.Enrollment.StartsOn, b.Enrollment.EndsOn, b.Enrollment.EnrolledBy,
            dependents = b.Enrollment.Dependents.Select(d => new { d.Name, relation = d.Relation.ToString(), d.DateOfBirth })
        },
        b.CanJoin, b.CanLeave, b.CanEditDependents, b.Note, b.MonthlyDeduction
    };

    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return Ok(Array.Empty<object>());
        return Ok((await benefits.MineAsync(me, ct)).Select(Map));
    }

    [HttpPost("{planId:int}/join")]
    public async Task<IActionResult> Join(int planId, List<DependentInput>? dependents, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await benefits.JoinAsync(planId, me, BenefitsController.Filled(dependents ?? []), ct));
    }

    [HttpPost("{planId:int}/leave")]
    public async Task<IActionResult> Leave(int planId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await benefits.LeaveAsync(planId, me, ct));
    }

    [HttpPost("enrollments/{enrollmentId:int}/dependents")]
    public async Task<IActionResult> Dependents(int enrollmentId, List<DependentInput>? dependents, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await benefits.SaveDependentsAsync(enrollmentId, me, BenefitsController.Filled(dependents ?? []), ct));
    }

    [HttpGet("{planId:int}/document")]
    public async Task<IActionResult> Document(int planId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotFound();
        var doc = await benefits.DocumentAsync(planId, me, ct);
        return doc is null ? NotFound() : Download(doc.Content, "application/pdf", doc.FileName);
    }
}

// ============================================================================ reviews

[Route("api/v1/me/reviews"), RequireFeature(FeatureCodes.PerformanceReviews)]
public sealed class ReviewsApiController(IEmployeeService employees, IReviewService reviews) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        return Ok(new { mine = me is int id ? await reviews.MineAsync(id, ct) : [], toWrite = me is int m ? await reviews.ToWriteAsync(m, false, ct) : [] });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Review(int id, CancellationToken ct)
    {
        // Same as the web page: the employee's and the manager's views only (HR uses the admin screen).
        var v = await reviews.GetAsync(id, await MyEmployeeIdAsync(ct), false, ct);
        if (v is null) return NotFound();
        static object Answers(IReadOnlyList<ReviewAnswer> a) => a.Select(x => new { questionId = x.ReviewQuestionId, x.Rating, x.Text });
        return Ok(new
        {
            id = v.Review.Id, status = v.Review.Status.ToString(), cycle = new { v.Cycle.Id, v.Cycle.Name, v.Cycle.PeriodStart, v.Cycle.PeriodEnd, v.Cycle.SelfReviewDue, v.Cycle.ManagerReviewDue, status = v.Cycle.Status.ToString() },
            v.EmployeeName, v.ReviewerName, labels = v.Labels, rating = v.EffectiveRating, v.Review.AdjustmentNote, v.Review.EmployeeComment, v.Review.AcknowledgedAtUtc,
            questions = v.Questions.OrderBy(q => q.SortOrder).Select(q => new { q.Id, q.Text, type = q.Type.ToString(), audience = q.Audience.ToString(), q.Required }),
            selfAnswers = v.ShowSelf ? Answers(v.SelfAnswers) : Array.Empty<object>(),
            managerAnswers = v.ShowManager ? Answers(v.ManagerAnswers) : Array.Empty<object>(),
            v.Goals, v.Feedback, v.Values,
            v.IsEmployee, v.IsReviewer, v.CanEditSelf, v.CanEditManager, v.ShowSelf, v.ShowManager, v.CanAcknowledge
        });
    }

    public sealed record SelfReview(List<AnswerInput> Answers, bool Submit);
    public sealed record ManagerReview(List<AnswerInput> Answers, int? OverallRating, bool Submit);
    public sealed record Acknowledgement([StringLength(2000)] string? Comment);

    [HttpPost("{id:int}/self")]
    public async Task<IActionResult> Self(int id, SelfReview body, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await reviews.SaveSelfAsync(id, me, body.Answers, body.Submit, ct));
    }

    [HttpPost("{id:int}/manager")]
    public async Task<IActionResult> Manager(int id, ManagerReview body, CancellationToken ct) =>
        FromResult(await reviews.SaveManagerAsync(id, await MyEmployeeIdAsync(ct), false, body.Answers, body.OverallRating, body.Submit, ct));

    [HttpPost("{id:int}/acknowledge")]
    public async Task<IActionResult> Acknowledge(int id, Acknowledgement body, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await reviews.AcknowledgeAsync(id, me, body.Comment, ct));
    }
}

// ============================================================================ continuous feedback

[Route("api/v1/me/feedback-hub"), RequireFeature(FeatureCodes.ContinuousFeedback)]
public sealed class FeedbackHubApiController(IEmployeeService employees, PerfFeedback.IFeedbackService feedback) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var team = await feedback.TeamAsync(me, ct);
        return Ok(new
        {
            me,
            received = await feedback.ReceivedAsync(me, ct),
            given = await feedback.GivenAsync(me, ct),
            aboutTeam = team.Count > 0 ? await feedback.AboutMyTeamAsync(me, ct) : [],
            toAnswer = await feedback.ToAnswerAsync(me, ct),
            myRequests = (await feedback.MyRequestsAsync(me, ct)).Select(r => new
            {
                r.Id, r.AboutId, r.AboutName, r.Question, r.DueOn, r.AtUtc,
                recipients = r.Recipients.Select(x => new { name = x.Name, status = x.Status.ToString() })
            }),
            team,
            colleagues = (await Employees.ManagersAsync(me, ct)).ToList()
        });
    }

    [HttpPost("give")]
    public async Task<IActionResult> Give(PerfFeedback.FeedbackInput note, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await feedback.GiveAsync(me, note, ct));
    }

    [HttpPost("request")]
    public async Task<IActionResult> Request(FeedbackRequestInput ask, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        if (ask.AboutEmployeeId == 0) ask.AboutEmployeeId = me;
        var r = await feedback.RequestAsync(me, ask, ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    [HttpPost("requests/{rowId:int}/decline")]
    public async Task<IActionResult> Decline(int rowId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await feedback.DeclineAsync(rowId, me, ct));
    }
}

// ============================================================================ one-on-ones

[Route("api/v1/me/one-on-ones"), RequireFeature(FeatureCodes.OneOnOne)]
public sealed class OneOnOnesApiController(IEmployeeService employees, IOneOnOneService meetings) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return Ok(new { me, meetings = await meetings.MineAsync(me, ct), partners = await meetings.PartnersAsync(me, ct) });
    }

    [HttpPost("")]
    public async Task<IActionResult> Schedule(OneOnOneInput meeting, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var r = await meetings.ScheduleAsync(me, meeting, ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    private static object Item(MeetingItemView i) => new
    {
        i.Item.Id, kind = i.Item.Kind.ToString(), i.Item.Text, i.AddedByName, i.OwnerName, ownerId = i.Item.OwnerEmployeeId, i.Item.DueOn, i.Item.IsDone, i.MeetingDate
    };

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Meeting(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var v = await meetings.GetAsync(id, me, ct);
        if (v is null) return NotFound();
        var m = v.Meeting;
        // Only the shared notes and the viewer's own private notes (never the other person's).
        return Ok(new
        {
            m.Id, managerId = m.ManagerEmployeeId, employeeId = m.EmployeeId, v.ManagerName, v.EmployeeName, v.IAmManager, m.OnDate, m.StartsAt, m.DurationMinutes,
            repeat = m.Repeat.ToString(), status = m.Status.ToString(), v.IsOpen, m.SharedNotes, v.MyPrivateNotes,
            agenda = v.Agenda.Select(Item), actions = v.Actions.Select(Item), carriedOver = v.CarriedOver.Select(Item), v.PreviousId, v.NextId
        });
    }

    public sealed record Notes(string? Shared, string? Mine);
    public sealed record NewItem(MeetingItemKind Kind, [Required, StringLength(500)] string Text, int? OwnerId, DateOnly? DueOn);
    public sealed record NewTime(DateOnly OnDate, TimeOnly StartsAt);

    [HttpPost("{id:int}/notes")]
    public async Task<IActionResult> SaveNotes(int id, Notes notes, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await meetings.SaveNotesAsync(id, me, notes.Shared, notes.Mine, ct));
    }

    [HttpPost("{id:int}/items")]
    public async Task<IActionResult> AddItem(int id, NewItem item, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await meetings.AddItemAsync(id, me, item.Kind, item.Text, item.OwnerId, item.DueOn, ct));
    }

    [HttpPost("items/{itemId:int}/toggle")]
    public async Task<IActionResult> Toggle(int itemId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await meetings.ToggleItemAsync(itemId, me, ct));
    }

    [HttpPost("items/{itemId:int}/remove")]
    public async Task<IActionResult> Remove(int itemId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await meetings.RemoveItemAsync(itemId, me, ct));
    }

    [HttpPost("{id:int}/reschedule")]
    public async Task<IActionResult> Reschedule(int id, NewTime when, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await meetings.RescheduleAsync(id, me, when.OnDate, when.StartsAt, ct));
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await meetings.CancelAsync(id, me, ct));
    }

    [HttpPost("{id:int}/complete")]
    public async Task<IActionResult> Complete(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var r = await meetings.CompleteAsync(id, me, ct);
        return r.Succeeded ? Ok(new { nextId = r.Value }) : FromResult(r);
    }
}

// ============================================================================ skills

[Route("api/v1/me/skills"), RequireFeature(FeatureCodes.Skills)]
public sealed class SkillsApiController(IEmployeeService employees, ISkillService skills) : Phase1ApiController(employees)
{
    private bool IsHr => User.HasPermission(TenantPermissions.SkillsManage);

    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return Ok(new
        {
            levels = SkillService.Levels,
            profile = await skills.ProfileAsync(me, me, IsHr, ct),
            catalog = await skills.CatalogAsync(false, ct),
            team = await skills.TeamAsync(me, ct)
        });
    }

    public sealed record LevelInput(int SkillId, [Range(0, 5)] int Level, [StringLength(500)] string? Note = null);

    /// <summary>Own self-rating (1–5; 0 removes it).</summary>
    [HttpPost("")]
    public async Task<IActionResult> SetLevel(LevelInput input, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await skills.SetSelfLevelAsync(me, input.SkillId, input.Level, ct));
    }

    /// <summary>A team member's profile (managers above them, or HR).</summary>
    [HttpGet("people/{employeeId:int}")]
    public async Task<IActionResult> Person(int employeeId, CancellationToken ct)
    {
        var profile = await skills.ProfileAsync(employeeId, await MyEmployeeIdAsync(ct), IsHr, ct);
        return profile is null ? NotFound() : Ok(profile);
    }

    [HttpPost("people/{employeeId:int}")]
    public async Task<IActionResult> Assess(int employeeId, LevelInput input, CancellationToken ct) =>
        FromResult(await skills.AssessAsync(await MyEmployeeIdAsync(ct), IsHr, employeeId, input.SkillId, input.Level, input.Note, ct));
}

// ============================================================================ core values

[Route("api/v1/me/values"), RequireFeature(FeatureCodes.CoreValues)]
public sealed class ValuesApiController(IEmployeeService employees, ICoreValueService values) : Phase1ApiController(employees)
{
    private bool IsHr => User.HasPermission(TenantPermissions.ValuesManage);

    [HttpGet("")]
    public async Task<IActionResult> Get(int? value, CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        return Ok(new
        {
            me, isHr = IsHr,
            values = await values.ValuesAsync(false, 90, ct),
            top = await values.TopRecognisedAsync(90, 5, ct),
            feed = await values.FeedAsync(value, null, 60, ct),
            colleagues = await Employees.ManagersAsync(me, ct)
        });
    }

    [HttpPost("")]
    public async Task<IActionResult> Shout(ShoutoutInput shout, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await values.ShoutAsync(me, shout, ct));
    }

    [HttpPost("{id:int}/remove")]
    public async Task<IActionResult> Remove(int id, CancellationToken ct) =>
        FromResult(await values.RemoveAsync(id, await MyEmployeeIdAsync(ct), IsHr, ct));
}

// ============================================================================ goals

[Route("api/v1/me/goals"), RequireFeature(FeatureCodes.Okrs)]
public sealed class GoalsApiController(IEmployeeService employees, IGoalService goals, IStructureService structure) : Phase1ApiController(employees)
{
    private bool IsHr => User.HasPermission(TenantPermissions.GoalsManage);

    /// <param name="tab">mine (default), team, company, or all (HR).</param>
    /// <param name="fy">Financial year start (April), e.g. 2026 for 2026-27.</param>
    [HttpGet("")]
    public async Task<IActionResult> List(string? tab, int? fy, CancellationToken ct)
    {
        var viewer = await goals.ViewerAsync(IsHr, ct);
        var start = fy ?? GoalsController.CurrentFyStart(DateOnly.FromDateTime(DateTime.Today));
        var (from, to) = GoalsController.FinancialYear(start);
        tab = tab is "team" or "company" or "all" ? tab : viewer.EmployeeId is null ? "company" : "mine";
        if (tab == "team" && viewer.Reports.Count == 0 && !viewer.IsHr) tab = "mine";
        if (tab == "all" && !viewer.IsHr) tab = "mine";
        IReadOnlyList<GoalRow> rows = tab switch
        {
            "company" => await goals.SharedAsync(from, to, ct),
            "team" => await goals.TeamAsync(viewer with { IsHr = false }, from, to, ct),
            "all" => await goals.TeamAsync(viewer, from, to, ct),
            _ => viewer.EmployeeId is int me ? await goals.IndividualAsync(me, viewer, from, to, ct) : []
        };
        return Ok(new { tab, fy = start, hasTeam = viewer.Reports.Count > 0, isHr = viewer.IsHr, hasEmployee = viewer.EmployeeId is not null, goals = rows });
    }

    /// <summary>What the goal form needs: parent goals, departments and whose goal it can be.</summary>
    [HttpGet("form")]
    public async Task<IActionResult> Form(CancellationToken ct)
    {
        var viewer = await goals.ViewerAsync(IsHr, ct);
        var (_, departments, _) = await structure.LookupsAsync(ct);
        var people = await Employees.ManagersAsync(null, ct);
        var fy = GoalsController.FinancialYear(GoalsController.CurrentFyStart(DateOnly.FromDateTime(DateTime.Today)));
        return Ok(new
        {
            parents = await goals.ParentOptionsAsync(ct),
            departments,
            owners = people.Where(p => viewer.IsHr || p.Id == viewer.EmployeeId || viewer.Reports.Contains(p.Id)).ToList(),
            me = viewer.EmployeeId, isHr = viewer.IsHr, defaultStart = DateOnly.FromDateTime(DateTime.Today), defaultDue = fy.To
        });
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Goal(int id, CancellationToken ct)
    {
        var v = await goals.GetAsync(id, await goals.ViewerAsync(IsHr, ct), ct);
        if (v is null) return NotFound();
        var g = v.Goal;
        return Ok(new
        {
            g.Id, g.Title, g.Description, level = g.Level.ToString(), ownerId = g.OwnerEmployeeId, v.OwnerName, departmentId = g.DepartmentId, v.DepartmentName,
            parentGoalId = g.ParentGoalId, g.StartsOn, g.DueOn, status = g.Status.ToString(), g.Progress, g.CreatedByName, v.CanEdit, v.Parent, v.Children,
            keyResults = v.KeyResults.Select(k => new
            {
                k.KeyResult.Id, k.KeyResult.Title, type = k.KeyResult.Type.ToString(), k.KeyResult.StartValue, k.KeyResult.TargetValue,
                k.KeyResult.CurrentValue, k.KeyResult.Unit, k.Progress
            }),
            checkIns = v.CheckIns.OrderByDescending(c => c.AtUtc).Select(c => new { c.Id, c.Progress, status = c.Status.ToString(), c.Note, c.ByName, c.AtUtc })
        });
    }

    [HttpPost("")]
    public async Task<IActionResult> Create(GoalInput input, CancellationToken ct) => await SaveAsync(null, input, ct);

    [HttpPost("{id:int}")]
    public async Task<IActionResult> Update(int id, GoalInput input, CancellationToken ct) => await SaveAsync(id, input, ct);

    private async Task<IActionResult> SaveAsync(int? id, GoalInput input, CancellationToken ct)
    {
        if (Invalid(input) is { } bad) return bad;
        var r = await goals.SaveAsync(id, input, await goals.ViewerAsync(IsHr, ct), ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    [HttpPost("{id:int}/delete")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct) => FromResult(await goals.DeleteAsync(id, await goals.ViewerAsync(IsHr, ct), ct));

    [HttpPost("{id:int}/key-results")]
    public async Task<IActionResult> AddKeyResult(int id, KeyResultInput keyResult, CancellationToken ct) =>
        FromResult(await goals.AddKeyResultAsync(id, keyResult, await goals.ViewerAsync(IsHr, ct), ct));

    [HttpPost("key-results/{krId:int}/remove")]
    public async Task<IActionResult> RemoveKeyResult(int krId, CancellationToken ct) =>
        FromResult(await goals.RemoveKeyResultAsync(krId, await goals.ViewerAsync(IsHr, ct), ct));

    [HttpPost("{id:int}/check-in")]
    public async Task<IActionResult> CheckIn(int id, CheckInInput checkIn, CancellationToken ct) =>
        FromResult(await goals.CheckInAsync(id, checkIn, await goals.ViewerAsync(IsHr, ct), ct));
}

// ============================================================================ onboarding tasks

[Route("api/v1/me/onboarding"), RequireFeature(FeatureCodes.OnboardingAdvanced)]
public sealed class OnboardingApiController(IEmployeeService employees, IOnboardingService onboarding) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct) => Ok(await onboarding.MyTasksAsync(ct));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Plan(int id, CancellationToken ct)
    {
        var plan = await onboarding.PlanAsync(id, asHr: false, ct);
        return plan is null ? NotFound() : Ok(plan);
    }

    public sealed record Completion([StringLength(500)] string? Note);

    /// <summary>Self-service completes only tasks assigned to the user, even for HR staff (as on the website).</summary>
    [HttpPost("tasks/{taskId:int}/complete")]
    public async Task<IActionResult> Complete(int taskId, Completion body, CancellationToken ct) =>
        FromResult(await onboarding.CompleteTaskAsync(taskId, body.Note, asHr: false, ct));
}

// ============================================================================ letters to sign

[Route("api/v1/me/sign"), RequireFeature(FeatureCodes.ESignature)]
public sealed class SignaturesApiController(IEmployeeService employees, ISignatureService signatures, IDocumentService documents) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return Ok(await signatures.MineAsync(me, ct));
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Letter(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var v = await signatures.ViewAsync(id, me, ct);
        if (v is null) return NotFound();
        var r = v.Request;
        return Ok(new
        {
            r.Id, status = r.Status.ToString(), v.LetterNumber, v.Subject, v.BodyHtml, v.EmployeeName, r.RequestedBy, r.Message, v.TextChanged,
            v.CodeSent, v.MaskedEmail, r.OtpExpiresAtUtc, r.SignedName, r.SignedAtUtc, r.DeclineReason, r.SignedDocumentId
        });
    }

    [HttpPost("{id:int}/code")]
    public async Task<IActionResult> Code(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await signatures.SendCodeAsync(id, me, ct));
    }

    public sealed record SignInput([StringLength(10)] string? Code, [StringLength(150)] string? TypedName, bool Agree);
    public sealed record DeclineInput([StringLength(1000)] string? Reason);

    [HttpPost("{id:int}")]
    public async Task<IActionResult> Sign(int id, SignInput input, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await signatures.SignAsync(id, me, input.Code ?? "", input.TypedName ?? "", input.Agree,
            HttpContext.Connection.RemoteIpAddress?.ToString(), Request.Headers.UserAgent.ToString(), ct));
    }

    [HttpPost("{id:int}/decline")]
    public async Task<IActionResult> Decline(int id, DeclineInput input, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await signatures.DeclineAsync(id, me, input.Reason ?? "", ct));
    }

    [HttpGet("signed/{documentId:int}")]
    public async Task<IActionResult> Signed(int documentId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var doc = await documents.OpenAsync(documentId, me, ct);
        return doc is null ? NotFound() : Download(doc.Content, doc.ContentType, doc.FileName);
    }
}

// ============================================================================ travel

[Route("api/v1/me/travel"), RequireFeature(FeatureCodes.TravelDesk)]
public sealed class TravelApiController(IEmployeeService employees, ITravelService travel) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var me = await MyEmployeeIdAsync(ct);
        return Ok(new { mine = me is int id ? await travel.MineAsync(id, ct) : [], toApprove = await travel.ToApproveAsync(ct) });
    }

    [HttpPost("")]
    public async Task<IActionResult> Submit(TravelInput trip, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        var r = await travel.SubmitAsync(me, trip, ct);
        return r.Succeeded ? Ok(new { id = r.Value }) : FromResult(r);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Trip(int id, CancellationToken ct)
    {
        var v = await travel.GetAsync(id, isDesk: false, await MyEmployeeIdAsync(ct), ct);
        if (v is null) return NotFound();
        var t = v.Request;
        return Ok(new
        {
            t.Id, t.EmployeeId, v.EmployeeName, v.EmployeeCode, t.Purpose, t.FromCity, t.ToCity, t.DepartOn, t.ReturnOn, mode = t.Mode.ToString(), t.NeedsAccommodation,
            t.EstimatedCost, t.AdvanceRequested, t.Notes, status = t.Status.ToString(), v.Approver, t.DecidedBy, t.DecidedAtUtc, t.DecisionNote,
            t.BookingDetails, t.BookedCost, t.BookedBy, t.BookedAtUtc, hasTicket = t.TicketStorageKey != null, t.TicketFileName, t.AdvancePaid, t.AdvancePaidOn,
            v.CanDecide, v.CanCancel
        });
    }

    public sealed record TravelDecision(bool Approve, [StringLength(500)] string? Note);

    /// <summary>The traveller's manager approves or rejects (the travel desk then books).</summary>
    [HttpPost("{id:int}/decide")]
    public async Task<IActionResult> Decide(int id, TravelDecision decision, CancellationToken ct) =>
        FromResult(await travel.DecideAsync(id, decision.Approve, decision.Note, isDesk: false, ct));

    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await travel.CancelAsync(id, me, ct));
    }

    [HttpGet("{id:int}/ticket")]
    public async Task<IActionResult> Ticket(int id, CancellationToken ct)
    {
        var t = await travel.TicketAsync(id, isDesk: false, await MyEmployeeIdAsync(ct), ct);
        return t is null ? NotFound() : Download(t.Content, t.ContentType, t.FileName);
    }
}

// ============================================================================ assets

[Route("api/v1/me/assets"), RequireFeature(FeatureCodes.Assets)]
public sealed class AssetsApiController(IEmployeeService employees, IAssetService assets) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return Ok(await assets.ForEmployeeAsync(me, ct));
    }

    [HttpPost("{assignmentId:int}/acknowledge")]
    public async Task<IActionResult> Acknowledge(int assignmentId, CancellationToken ct)
    {
        if (await MyEmployeeIdAsync(ct) is not int me) return NotLinked();
        return FromResult(await assets.AcknowledgeAsync(assignmentId, me, ct));
    }
}

// ============================================================================ surveys

[Route("api/v1/me/surveys"), RequireFeature(FeatureCodes.PulseSurveys)]
public sealed class SurveysApiController(IEmployeeService employees, ISurveyService surveys) : Phase1ApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct) => Ok(await surveys.PendingForMeAsync(ct));

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Take(int id, CancellationToken ct)
    {
        var s = await surveys.ToTakeAsync(id, ct);
        if (s is null) return Problem(statusCode: StatusCodes.Status410Gone, title: "Not available", detail: "This survey is closed or already answered.");
        return Ok(new
        {
            s.Id, s.Title, s.Description, kind = s.Kind.ToString(), s.IsAnonymous, s.ClosesAtUtc,
            questions = s.Questions.OrderBy(q => q.SortOrder).Select(q => new
            {
                q.Id, q.Text, type = q.Type.ToString(), q.Required,
                // Same split as the service uses when checking a choice answer (one option per line).
                options = (q.Options ?? "").Split('\n', StringSplitOptions.RemoveEmptyEntries)
            })
        });
    }

    /// <summary>Answers by question id (ratings and eNPS as numbers in text, choices as the option text).</summary>
    [HttpPost("{id:int}")]
    public async Task<IActionResult> Submit(int id, Dictionary<int, string?> answers, CancellationToken ct) =>
        FromResult(await surveys.SubmitAsync(id, answers, ct));
}

// ============================================================================ anonymous feedback

[Route("api/v1/me/feedback"), RequireFeature(FeatureCodes.AnonymousFeedback)]
public sealed class AnonymousFeedbackApiController(IEmployeeService employees, AnonFeedback.IFeedbackService feedback) : Phase1ApiController(employees)
{
    [HttpGet("categories")]
    public IActionResult Categories() => Ok(feedback.Categories);

    /// <summary>Returns the private access code, shown to the sender once (it is never stored in plain text).</summary>
    [HttpPost("")]
    public async Task<IActionResult> Send(AnonFeedback.FeedbackInput input, CancellationToken ct)
    {
        var r = await feedback.SendAsync(input, ct);
        return r.Succeeded ? Ok(new { code = r.Value }) : FromResult(r);
    }

    public sealed record OpenInput([Required, StringLength(40)] string Code, [StringLength(4000)] string? Reply);

    /// <summary>Opens a thread by its code (sent in the body only, never in a URL); with a reply, adds it anonymously first.</summary>
    [HttpPost("open")]
    public async Task<IActionResult> Open(OpenInput input, CancellationToken ct)
    {
        if (!string.IsNullOrWhiteSpace(input.Reply))
        {
            var r = await feedback.FollowUpAsync(input.Code, input.Reply, ct);
            if (!r.Succeeded) return FromResult(r);
        }
        var v = await feedback.OpenByCodeAsync(input.Code, ct);
        if (v is null) return NotFound(new { detail = "That code doesn't match any feedback." });
        return Ok(new
        {
            v.Thread.Category, v.Thread.Subject, status = v.Thread.Status.ToString(), v.Thread.CreatedOn,
            messages = v.Messages.OrderBy(m => m.Id).Select(m => new { m.FromHr, author = m.FromHr ? m.AuthorName ?? "HR" : "You", m.Body, m.SentOn })
        });
    }
}
