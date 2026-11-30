using System.ComponentModel.DataAnnotations;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Catalog;
using Codenexify.HRMS.Application.Common;
using Codenexify.HRMS.Domain.Time;
using Microsoft.EntityFrameworkCore;

namespace Codenexify.HRMS.Application.Time;

public sealed class RegularizationInput
{
    [Required] public DateOnly Date { get; set; }
    /// <summary>Present or HalfDay.</summary>
    public AttendanceStatus Status { get; set; } = AttendanceStatus.Present;
    public TimeOnly? InTime { get; set; }
    public TimeOnly? OutTime { get; set; }
    [Required, StringLength(500, MinimumLength = 5)] public string Reason { get; set; } = string.Empty;
}

public sealed record RegularizationRow(int Id, int EmployeeId, string EmployeeName, string EmployeeCode, DateOnly Date, AttendanceStatus RequestedStatus,
    TimeOnly? InTime, TimeOnly? OutTime, string Reason, RegularizationStatus Status, DateTime CreatedAtUtc, string? DecidedBy, string? DecisionNotes,
    // What the day looks like now, so the approver can compare (times are converted to org-local time before returning).
    AttendanceStatus? CurrentStatus, DateTime? CurrentFirstInUtc, DateTime? CurrentLastOutUtc);

/// <summary>Employees ask to correct a day (missed punch, wrong time); their manager, or HR, approves and the day is regularized.</summary>
public interface IRegularizationService
{
    Task<Result<int>> RequestAsync(int employeeId, RegularizationInput input, CancellationToken ct = default);
    Task<Result> CancelAsync(int employeeId, int id, CancellationToken ct = default);
    Task<Result> DecideAsync(int id, bool approve, string? notes, bool asHr, CancellationToken ct = default);
    Task<IReadOnlyList<RegularizationRow>> MineAsync(int employeeId, CancellationToken ct = default);
    Task<IReadOnlyList<RegularizationRow>> PendingForApproverAsync(int userId, CancellationToken ct = default);
    Task<IReadOnlyList<RegularizationRow>> PendingAllAsync(CancellationToken ct = default);
}

public sealed class RegularizationService(IAppDbContext db, ICurrentContext context, IClock clock, INotificationService notifications, IAttendanceService attendance)
    : IRegularizationService
{
    /// <summary>How far back a day can be corrected.</summary>
    public const int MaxDaysBack = 60;

    public async Task<Result<int>> RequestAsync(int employeeId, RegularizationInput input, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(input.Reason) || input.Reason.Trim().Length < 5) return Result<int>.Fail("Tell your manager what happened (at least 5 characters).");
        if (input.Status is not (AttendanceStatus.Present or AttendanceStatus.HalfDay)) return Result<int>.Fail("Ask for Present or Half day.");
        if (input.InTime is null && input.OutTime is null) return Result<int>.Fail("Give the correct in time, out time, or both.");
        if (input.InTime is { } i && input.OutTime is { } o && o <= i) return Result<int>.Fail("Out time must be after in time.");
        var org = await db.OrgClockAsync(context.OrgId(), clock, ct);
        if (input.Date > org.Today) return Result<int>.Fail("You can't correct a future day.");
        if (input.Date < org.Today.AddDays(-MaxDaysBack)) return Result<int>.Fail($"Days older than {MaxDaysBack} days can't be corrected from here. Please contact HR.");
        if (input.Date == org.Today && input.OutTime is { } outAt && outAt > TimeOnly.FromDateTime(org.ToLocal(clock.UtcNow))) return Result<int>.Fail("The out time is later than now.");
        var employee = await db.Employees.AsNoTracking().Where(e => e.Id == employeeId).Select(e => new { e.FirstName, e.LastName, e.DateOfJoining, e.DateOfExit }).FirstOrDefaultAsync(ct);
        if (employee is null) return Result<int>.Fail("Employee not found.");
        if (input.Date < employee.DateOfJoining || (employee.DateOfExit is { } x && input.Date > x)) return Result<int>.Fail("That day is outside your employment period.");
        if (await db.RegularizationRequests.AnyAsync(r => r.EmployeeId == employeeId && r.Date == input.Date && r.Status == RegularizationStatus.Pending, ct))
            return Result<int>.Fail("You already have a pending correction for this day.");

        var approver = await db.ApproverForAsync(employeeId, ct);
        var request = new RegularizationRequest
        {
            EmployeeId = employeeId, Date = input.Date, RequestedStatus = input.Status, InTime = input.InTime, OutTime = input.OutTime,
            Reason = input.Reason.Trim(), ApproverUserId = approver
        };
        db.RegularizationRequests.Add(request);
        var recipients = approver is int a ? [a] : await notifications.UsersWithPermissionAsync(TenantPermissions.AttendanceManage, ct);
        notifications.Queue(recipients.Where(u => u != context.UserId), "Attendance correction",
            $"{employee.FirstName} {employee.LastName} asked to correct {input.Date:ddd dd MMM}: {Times(input.InTime, input.OutTime)}.",
            approver is null ? "/org/attendance#corrections" : "/me/approvals");
        await db.SaveChangesAsync(ct);
        return Result<int>.Ok(request.Id);
    }

    private static string Times(TimeOnly? i, TimeOnly? o) =>
        string.Join(", ", new[] { i is { } a ? $"in {a:HH\\:mm}" : null, o is { } b ? $"out {b:HH\\:mm}" : null }.Where(s => s is not null));

    public async Task<Result> CancelAsync(int employeeId, int id, CancellationToken ct = default)
    {
        var r = await db.RegularizationRequests.FirstOrDefaultAsync(x => x.Id == id && x.EmployeeId == employeeId, ct);
        if (r is null) return Result.Fail("Request not found.");
        if (r.Status != RegularizationStatus.Pending) return Result.Fail("Only pending requests can be withdrawn.");
        r.Status = RegularizationStatus.Cancelled;
        await db.SaveChangesAsync(ct);
        return Result.Ok();
    }

    public async Task<Result> DecideAsync(int id, bool approve, string? notes, bool asHr, CancellationToken ct = default)
    {
        var r = await db.RegularizationRequests.Include(x => x.Employee).FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null) return Result.Fail("Request not found.");
        if (r.Status != RegularizationStatus.Pending) return Result.Fail("This request has already been decided.");
        if (!asHr && r.ApproverUserId != context.UserId) return Result.Fail("You are not the approver for this request.");
        if (r.Employee.UserId == context.UserId) return Result.Fail("You cannot decide your own request.");
        if (!approve && string.IsNullOrWhiteSpace(notes)) return Result.Fail("Please give a reason for rejecting.");

        if (approve)
        {
            var reason = $"Correction approved by {context.UserName}: {r.Reason}";
            var applied = await attendance.RegularizeAsync(r.EmployeeId, new RegularizeInput
            {
                Date = r.Date, Status = r.RequestedStatus, InTime = r.InTime, OutTime = r.OutTime, Remarks = reason.Length > 300 ? reason[..300] : reason
            }, ct);
            if (!applied.Succeeded) return applied;
        }
        r.Status = approve ? RegularizationStatus.Approved : RegularizationStatus.Rejected;
        r.DecidedBy = context.UserName;
        r.DecidedAtUtc = clock.UtcNow;
        r.DecisionNotes = string.IsNullOrWhiteSpace(notes) ? null : notes.Trim();
        if (r.Employee.UserId is int uid)
            notifications.Queue([uid], approve ? "Attendance corrected" : "Correction not approved",
                approve ? $"{r.Date:ddd dd MMM} is now {Label(r.RequestedStatus)} ({Times(r.InTime, r.OutTime)})." : $"{r.Date:ddd dd MMM}: {r.DecisionNotes}", "/me/attendance");
        await db.SaveChangesAsync(ct);
        return Result.Ok();
    }

    private static string Label(AttendanceStatus s) => s == AttendanceStatus.HalfDay ? "a half day" : "present";

    private IQueryable<RegularizationRow> Project(IQueryable<RegularizationRequest> q) =>
        q.Select(r => new RegularizationRow(r.Id, r.EmployeeId, r.Employee.FirstName + " " + r.Employee.LastName, r.Employee.EmployeeCode, r.Date, r.RequestedStatus,
            r.InTime, r.OutTime, r.Reason, r.Status, r.CreatedAtUtc, r.DecidedBy, r.DecisionNotes,
            db.Attendance.Where(a => a.EmployeeId == r.EmployeeId && a.Date == r.Date).Select(a => (AttendanceStatus?)a.Status).FirstOrDefault(),
            db.Attendance.Where(a => a.EmployeeId == r.EmployeeId && a.Date == r.Date).Select(a => a.FirstInUtc).FirstOrDefault(),
            db.Attendance.Where(a => a.EmployeeId == r.EmployeeId && a.Date == r.Date).Select(a => a.LastOutUtc).FirstOrDefault()));

    /// <summary>Runs the query and shows the day's current in/out in the organization's time zone.</summary>
    private async Task<IReadOnlyList<RegularizationRow>> RunAsync(IQueryable<RegularizationRequest> q, CancellationToken ct)
    {
        var org = await db.OrgClockAsync(context.OrgId(), clock, ct);
        return (await Project(q).ToListAsync(ct)).Select(r => r with
        {
            CurrentFirstInUtc = r.CurrentFirstInUtc is { } i ? org.ToLocal(i) : null,
            CurrentLastOutUtc = r.CurrentLastOutUtc is { } o ? org.ToLocal(o) : null
        }).ToList();
    }

    public Task<IReadOnlyList<RegularizationRow>> MineAsync(int employeeId, CancellationToken ct = default) =>
        RunAsync(db.RegularizationRequests.AsNoTracking().Where(r => r.EmployeeId == employeeId).OrderByDescending(r => r.Id).Take(50), ct);

    public Task<IReadOnlyList<RegularizationRow>> PendingForApproverAsync(int userId, CancellationToken ct = default) =>
        RunAsync(db.RegularizationRequests.AsNoTracking().Where(r => r.Status == RegularizationStatus.Pending && r.ApproverUserId == userId).OrderBy(r => r.Date), ct);

    public Task<IReadOnlyList<RegularizationRow>> PendingAllAsync(CancellationToken ct = default) =>
        RunAsync(db.RegularizationRequests.AsNoTracking().Where(r => r.Status == RegularizationStatus.Pending).OrderBy(r => r.Date).Take(100), ct);
}
