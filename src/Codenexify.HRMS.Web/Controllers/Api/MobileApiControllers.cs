using Codenexify.HRMS.Application.Catalog;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Performance;
using Codenexify.HRMS.Application.Subscriptions;
using Codenexify.HRMS.Application.Time;
using Codenexify.HRMS.Domain.CoreHr;
using Codenexify.HRMS.Domain.Time;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.Mvc;

namespace Codenexify.HRMS.Web.Controllers.Api;

// Endpoints added for the mobile app: approvals (managers and HR), tasks, holidays and HR views.
// All reuse the same services, permission rules and tenant isolation as the web portal.

internal static class ApiShapes
{
    public static object Leave(LeaveRequestRow r) => new
    {
        r.Id, r.EmployeeId, r.EmployeeName, r.EmployeeCode, r.LeaveType, r.Color, r.From, r.To, r.IsHalfDay, session = r.Session?.ToString(),
        r.Days, r.Reason, status = r.Status.ToString(), r.AppliedAtUtc, r.DecidedBy, r.DecisionNotes
    };

    public static object Overtime(OvertimeRow r) => new
    {
        r.Id, r.EmployeeId, r.EmployeeName, r.EmployeeCode, r.Date, r.Minutes, r.ApprovedMinutes, r.Reason, status = r.Status.ToString(), r.DecidedBy, r.DecisionNotes
    };

    public static object Attendance(AttendanceRow r) => new
    {
        r.EmployeeId, r.Name, r.Code, r.Department, status = r.Status.ToString(), firstIn = r.FirstInLocal, lastOut = r.LastOutLocal,
        r.WorkedMinutes, r.LateMinutes, r.OvertimeMinutes, r.IsRegularized, r.Remarks
    };

    public static object Employee(EmployeeRow e) => new
    {
        e.Id, e.Code, e.Name, e.WorkEmail, e.Department, e.Designation, e.Branch, e.Manager, status = e.Status.ToString(), type = e.Type.ToString(), e.DateOfJoining, e.HasLogin
    };
}

public sealed record DecisionRequest(string? Notes, int? ApprovedMinutes = null);

/// <summary>
/// Requests waiting for the signed-in user's decision: as a reporting manager (requests routed to them), or org-wide for
/// HR with the leave / attendance management permission (scope=all).
/// </summary>
[Route("api/v1/approvals")]
public sealed class ApprovalsApiController(IEmployeeService employees, ILeaveService leave, IOvertimeService overtime, IRegularizationService regularizations,
    IFeatureAccessService features) : SelfServiceApiController(employees)
{
    private int UserId => User.GetUserId() ?? 0;
    private bool LeaveHr => User.HasPermission(TenantPermissions.LeaveManage);
    private bool AttendanceHr => User.HasPermission(TenantPermissions.AttendanceManage);
    private async Task<IReadOnlySet<string>> FeaturesAsync(CancellationToken ct) =>
        await features.GetEnabledFeaturesAsync(int.Parse(User.FindFirst(ClaimNames.OrganizationId)!.Value), ct);

    /// <param name="scope">"mine" (default): routed to me. "all": every pending request (HR only).</param>
    [HttpGet("")]
    public async Task<IActionResult> Pending(string? scope, CancellationToken ct)
    {
        // "all" only for HR; anyone else always gets their own list (and the response says so).
        var all = string.Equals(scope, "all", StringComparison.OrdinalIgnoreCase) && (LeaveHr || AttendanceHr);
        var f = await FeaturesAsync(ct);
        IEnumerable<object> leaveItems = [], overtimeItems = [];
        if (f.Contains(FeatureCodes.Leave))
            leaveItems = all && LeaveHr
                ? (await leave.RequestsAsync(new LeaveRequestQuery { Status = LeaveStatus.Pending, Page = 1 }, ct)).Items.Select(ApiShapes.Leave)
                : (await leave.PendingForApproverAsync(UserId, ct)).Select(ApiShapes.Leave);
        if (f.Contains(FeatureCodes.Overtime))
            overtimeItems = all && AttendanceHr
                ? (await overtime.ListAsync(OvertimeStatus.Pending, 1, ct)).Items.Select(ApiShapes.Overtime)
                : (await overtime.PendingForApproverAsync(UserId, ct)).Select(ApiShapes.Overtime);
        IEnumerable<object> corrections = [];
        if (f.Contains(FeatureCodes.Attendance))
            corrections = (all && AttendanceHr ? await regularizations.PendingAllAsync(ct) : await regularizations.PendingForApproverAsync(UserId, ct))
                .Select(AttendanceApiController.Regularization);
        return Ok(new { scope = all ? "all" : "mine", canSeeAll = LeaveHr || AttendanceHr, leave = leaveItems.ToList(), overtime = overtimeItems.ToList(), regularizations = corrections.ToList() });
    }

    [HttpPost("regularizations/{id:int}/approve"), RequireFeature(FeatureCodes.Attendance)]
    public async Task<IActionResult> ApproveRegularization(int id, DecisionRequest? request, CancellationToken ct) =>
        FromResult(await regularizations.DecideAsync(id, true, request?.Notes, AttendanceHr, ct));

    [HttpPost("regularizations/{id:int}/reject"), RequireFeature(FeatureCodes.Attendance)]
    public async Task<IActionResult> RejectRegularization(int id, DecisionRequest request, CancellationToken ct) =>
        FromResult(await regularizations.DecideAsync(id, false, request.Notes, AttendanceHr, ct));

    [HttpPost("leave/{id:int}/approve"), RequireFeature(FeatureCodes.Leave)]
    public async Task<IActionResult> ApproveLeave(int id, DecisionRequest? request, CancellationToken ct) =>
        FromResult(await leave.ApproveAsync(id, request?.Notes, LeaveHr, ct));

    [HttpPost("leave/{id:int}/reject"), RequireFeature(FeatureCodes.Leave)]
    public async Task<IActionResult> RejectLeave(int id, DecisionRequest request, CancellationToken ct) =>
        FromResult(await leave.RejectAsync(id, request.Notes ?? string.Empty, LeaveHr, ct));

    [HttpPost("overtime/{id:int}/approve"), RequireFeature(FeatureCodes.Overtime)]
    public async Task<IActionResult> ApproveOvertime(int id, DecisionRequest? request, CancellationToken ct) =>
        FromResult(await overtime.DecideAsync(id, true, request?.ApprovedMinutes, request?.Notes, AttendanceHr, ct));

    [HttpPost("overtime/{id:int}/reject"), RequireFeature(FeatureCodes.Overtime)]
    public async Task<IActionResult> RejectOvertime(int id, DecisionRequest request, CancellationToken ct) =>
        FromResult(await overtime.DecideAsync(id, false, null, request.Notes, AttendanceHr, ct));
}

/// <summary>To-dos assigned to the signed-in user by automation rules.</summary>
[Route("api/v1/me/tasks"), RequireFeature(FeatureCodes.WorkflowAutomation)]
public sealed class TasksApiController(IEmployeeService employees, IWorkflowService workflows) : SelfServiceApiController(employees)
{
    private int UserId => User.GetUserId() ?? 0;

    [HttpGet("")]
    public async Task<IActionResult> List(bool done, CancellationToken ct) => Ok(await workflows.TasksAsync(UserId, done, ct));

    [HttpPost("{id:int}/toggle")]
    public async Task<IActionResult> Toggle(int id, CancellationToken ct) => FromResult(await workflows.ToggleTaskAsync(id, UserId, ct));
}

[Route("api/v1/me/holidays"), RequireFeature(FeatureCodes.Leave)]
public sealed class HolidaysApiController(IEmployeeService employees, ILeaveService leave, IAttendanceService attendance) : SelfServiceApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> List(int? year, CancellationToken ct)
    {
        var y = year ?? (await attendance.TodayForOrganizationAsync(ct)).Year;
        return Ok((await leave.HolidaysAsync(y, ct)).OrderBy(h => h.Date).Select(h => new { h.Id, h.Date, h.Name, h.IsOptional, branch = h.Branch?.Name }));
    }
}

// ============================================================================================ HR

/// <summary>Today at a glance for HR / admins: headcount, attendance, who is on leave, what waits for a decision.</summary>
[Route("api/v1/hr/dashboard"), RequirePermission(TenantPermissions.DashboardView)]
public sealed class HrDashboardApiController(IEmployeeService employees, IAttendanceService attendance, ILeaveService leave, IOvertimeService overtime,
    IFeatureAccessService features) : SelfServiceApiController(employees)
{
    private readonly IEmployeeService _employees = employees;

    [HttpGet("")]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var f = await features.GetEnabledFeaturesAsync(int.Parse(User.FindFirst(ClaimNames.OrganizationId)!.Value), ct);
        var today = await attendance.TodayForOrganizationAsync(ct);
        var headcount = f.Contains(FeatureCodes.CoreHr) && User.HasPermission(TenantPermissions.EmployeesView)
            ? (await _employees.ListAsync(new EmployeeQuery(), ct)).TotalCount : (int?)null;
        object? day = null;
        if (f.Contains(FeatureCodes.Attendance) && User.HasPermission(TenantPermissions.AttendanceView))
        {
            var s = (await attendance.DayAsync(today, null, null, ct)).Summary;
            day = new { s.Present, s.HalfDay, s.Absent, s.OnLeave, s.Late, s.NotMarked, s.Off };
        }
        IReadOnlyList<LeaveRequestRow> onLeave = f.Contains(FeatureCodes.Leave) ? await leave.OnLeaveAsync(today, ct) : [];
        int? pendingLeave = f.Contains(FeatureCodes.Leave) && User.HasPermission(TenantPermissions.LeaveManage)
            ? (await leave.RequestsAsync(new LeaveRequestQuery { Status = LeaveStatus.Pending }, ct)).TotalCount : null;
        int? pendingOvertime = f.Contains(FeatureCodes.Overtime) && User.HasPermission(TenantPermissions.AttendanceManage)
            ? (await overtime.ListAsync(OvertimeStatus.Pending, 1, ct)).TotalCount : null;
        return Ok(new
        {
            date = today, headcount, attendance = day, pendingLeave, pendingOvertime,
            onLeaveToday = onLeave.Select(l => new { l.EmployeeId, l.EmployeeName, l.LeaveType, l.Color, l.From, l.To, l.IsHalfDay })
        });
    }
}

[Route("api/v1/hr/employees"), RequireFeature(FeatureCodes.CoreHr), RequirePermission(TenantPermissions.EmployeesView)]
public sealed class HrEmployeesApiController(IEmployeeService employees, IStructureService structure) : SelfServiceApiController(employees)
{
    private readonly IEmployeeService _employees = employees;

    [HttpGet("")]
    public async Task<IActionResult> List(string? search, int? departmentId, EmployeeStatus? status, int page, CancellationToken ct)
    {
        var p = await _employees.ListAsync(new EmployeeQuery { Search = search, DepartmentId = departmentId, Status = status, Page = Math.Max(1, page) }, ct);
        return Ok(new { items = p.Items.Select(ApiShapes.Employee), p.Page, p.PageSize, totalCount = p.TotalCount, totalPages = p.TotalPages });
    }

    /// <summary>Profile for HR. Sensitive data (PAN, bank account) is never sent to the app; only masked values.</summary>
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        var p = await _employees.GetProfileAsync(id, includeSensitive: false, ct);
        if (p is null) return NotFound();
        var e = p.Employee;
        return Ok(new
        {
            e.Id, code = e.EmployeeCode, name = e.FullName, e.WorkEmail, e.MobilePhone, e.PersonalEmail, gender = e.Gender?.ToString(), e.DateOfBirth,
            designation = e.Designation?.Name, department = e.Department?.Name, branch = e.Branch?.Name,
            manager = e.ReportingManager is null ? null : new { e.ReportingManager.Id, name = e.ReportingManager.FullName },
            type = e.EmploymentType.ToString(), status = e.Status.ToString(), e.DateOfJoining, e.ProbationEndDate, e.ConfirmationDate, e.DateOfExit,
            e.NoticePeriodDays, hasLogin = e.UserId != null, panMasked = e.PanMasked,
            bankAccountLast4 = e.BankDetail?.AccountNumberLast4,
            emergencyContact = e.EmergencyContactName is null ? null : new { name = e.EmergencyContactName, relation = e.EmergencyContactRelation, phone = e.EmergencyContactPhone },
            directReports = p.DirectReports.Select(ApiShapes.Employee)
        });
    }

    [HttpGet("lookups")]
    public async Task<IActionResult> Lookups(CancellationToken ct)
    {
        var (branches, departments, designations) = await structure.LookupsAsync(ct);
        return Ok(new { branches, departments, designations });
    }
}

[Route("api/v1/hr/attendance"), RequireFeature(FeatureCodes.Attendance), RequirePermission(TenantPermissions.AttendanceView)]
public sealed class HrAttendanceApiController(IEmployeeService employees, IAttendanceService attendance) : SelfServiceApiController(employees)
{
    [HttpGet("")]
    public async Task<IActionResult> Day(DateOnly? date, int? departmentId, string? search, CancellationToken ct)
    {
        var d = date ?? await attendance.TodayForOrganizationAsync(ct);
        var (rows, s) = await attendance.DayAsync(d, departmentId, search, ct);
        return Ok(new { date = d, summary = new { s.Present, s.HalfDay, s.Absent, s.OnLeave, s.Late, s.NotMarked, s.Off }, rows = rows.Select(ApiShapes.Attendance) });
    }
}

[Route("api/v1/hr/leave"), RequireFeature(FeatureCodes.Leave), RequirePermission(TenantPermissions.LeaveManage)]
public sealed class HrLeaveApiController(IEmployeeService employees, ILeaveService leave) : SelfServiceApiController(employees)
{
    /// <param name="status">Pending (default), Approved, Rejected, Cancelled, or "all".</param>
    [HttpGet("")]
    public async Task<IActionResult> Requests(string? status, string? search, DateOnly? from, DateOnly? to, int page, CancellationToken ct)
    {
        LeaveStatus? s = string.Equals(status, "all", StringComparison.OrdinalIgnoreCase) ? null
            : Enum.TryParse<LeaveStatus>(status, true, out var parsed) ? parsed : LeaveStatus.Pending;
        var p = await leave.RequestsAsync(new LeaveRequestQuery { Status = s, Search = search, From = from, To = to, Page = Math.Max(1, page) }, ct);
        return Ok(new { items = p.Items.Select(ApiShapes.Leave), p.Page, p.PageSize, totalCount = p.TotalCount, totalPages = p.TotalPages });
    }
}
