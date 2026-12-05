using System.ComponentModel.DataAnnotations;
using System.Globalization;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Common;
using Codenexify.HRMS.Domain.CoreHr;
using Microsoft.EntityFrameworkCore;

namespace Codenexify.HRMS.Application.CoreHr;

/// <summary>
/// Excel template download and bulk upload of new employees. Every row goes through the same rules as "Add employee"
/// (plan limit, unique work email, valid branch/department/designation, reporting line, login). Branch, department and
/// designation are matched by name (branch also by code); the reporting manager by employee ID or work email, which can
/// be another row of the same file. All-or-nothing: if any row has a problem, nobody is added and every problem is listed.
/// </summary>
public interface IEmployeeImportService
{
    (byte[] Content, string FileName) Template();
    Task<Result<int>> ImportAsync(Stream content, CancellationToken ct = default);
}

public sealed class EmployeeImportService(IAppDbContext db, IEmployeeService employees, ISpreadsheetTemplates sheets) : IEmployeeImportService
{
    public const int MaxRows = 500;
    private const int MaxErrorsShown = 15;

    private static readonly string[] DateFormats =
        ["dd-MM-yyyy", "d-M-yyyy", "dd/MM/yyyy", "d/M/yyyy", "dd.MM.yyyy", "d.M.yyyy", "yyyy-MM-dd", "dd-MMM-yyyy", "d-MMM-yyyy", "dd MMM yyyy", "d MMM yyyy"];

    private static readonly TemplateColumn[] Columns =
    [
        new("First name", true, "Up to 100 characters."),
        new("Middle name", false, "Optional."),
        new("Last name", true, "Up to 100 characters."),
        new("Work email", true, "Official email; must not be used by another current employee. Also how other rows can name this person as their manager."),
        new("Mobile", false, "Mobile number, e.g. 9876543210."),
        new("Date of joining", true, "Day-month-year, e.g. 15-01-2026."),
        new("Employment type", false, "Full-time, Part-time, Contract, Intern or Consultant. Blank means Full-time."),
        new("Branch", false, "Branch code or name, as on Organization Structure."),
        new("Department", false, "Department name, as on Organization Structure."),
        new("Designation", false, "Designation name, as on Organization Structure."),
        new("Reporting manager", false, "Manager's employee ID (e.g. EMP0003) or work email. Can be someone in another row of this file."),
        new("Notice period (days)", false, "0 to 365. Blank uses the company default."),
        new("Probation ends on", false, "Day-month-year. Blank uses the company's default probation; No means no probation."),
        new("Gender", false, "Male, Female, Other or Prefer not to say."),
        new("Date of birth", false, "Day-month-year. The employee must be at least 14 on the joining date."),
        new("Personal email", false, "Optional."),
        new("Login password", false, "Fill to give the employee a login (at least 8 characters; they must change it at first sign-in). Blank adds them without a login, which you can create later from their profile."),
    ];

    public (byte[] Content, string FileName) Template() => (sheets.Template("Employees", Columns,
    [
        ["Asha", "", "Verma", "asha.verma@yourcompany.com", "9876543210", "15-01-2026", "Full-time", "MUM-HO", "Engineering", "Engineering Manager", "", "60", "", "Female", "12-08-1990", "", ""],
        ["Rahul", "K", "Shah", "rahul.shah@yourcompany.com", "9123456780", "01-02-2026", "Full-time", "MUM-HO", "Engineering", "Software Engineer", "asha.verma@yourcompany.com", "", "31-07-2026", "Male", "", "rahul@example.com", ""],
    ], "Every row adds a new employee; their employee ID is given automatically. Existing employees are not changed."), "employees-template.xlsx");

    public async Task<Result<int>> ImportAsync(Stream content, CancellationToken ct = default)
    {
        var rows = sheets.Read(content, MaxRows);
        if (rows is null) return Result<int>.Fail("The file couldn't be read. Upload the Excel template (.xlsx) downloaded from this screen.");
        if (rows.Count == 0) return Result<int>.Fail("The file has no rows to import. Fill the first sheet of the template, one row per employee.");
        if (rows.Count > MaxRows) return Result<int>.Fail($"A file can have at most {MaxRows} rows. Split it into smaller files.");
        var missing = Columns.Where(c => c.Required && !rows.Any(r => r.Cells.ContainsKey(c.Header))).Select(c => c.Header).ToList();
        if (missing.Count > 0) return Result<int>.Fail($"The file has no {string.Join(", ", missing)} column. Use the employees template from this screen.");

        var errors = new List<string>();
        foreach (var g in rows.Where(r => Text(r, "Work email") is not null).GroupBy(r => Text(r, "Work email")!, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1))
            errors.Add($"Rows {string.Join(", ", g.Select(r => r.Number))}: the same work email {g.Key} appears more than once.");

        // Lookups, all through the tenant filter.
        var branches = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var b in await db.Branches.AsNoTracking().Select(b => new { b.Id, b.Code, b.Name }).ToListAsync(ct))
        {
            branches.TryAdd(b.Code, b.Id);
            branches.TryAdd(b.Name, b.Id);
        }
        var departments = ByName(await db.Departments.AsNoTracking().Select(d => new KeyValuePair<string, int>(d.Name, d.Id)).ToListAsync(ct));
        var designations = ByName(await db.Designations.AsNoTracking().Select(d => new KeyValuePair<string, int>(d.Name, d.Id)).ToListAsync(ct));
        var people = await db.Employees.AsNoTracking().Where(e => e.Status != EmployeeStatus.Exited)
            .Select(e => new { e.Id, e.EmployeeCode, e.WorkEmail }).ToListAsync(ct);
        var managers = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in people) { managers.TryAdd(p.EmployeeCode, p.Id); managers.TryAdd(p.WorkEmail, p.Id); }
        var probationMonths = await db.OrganizationSettings.AsNoTracking().Select(s => (int?)s.DefaultProbationMonths).FirstOrDefaultAsync(ct) ?? 0;
        var inFile = rows.Select(r => Text(r, "Work email")).OfType<string>().ToHashSet(StringComparer.OrdinalIgnoreCase);

        // Read every row first, so every problem is reported before anything is saved.
        var plans = new List<(SheetRow Row, EmployeeCreateInput Input, PersonalInput? Personal, string? ManagerInFile)>();
        foreach (var row in rows)
        {
            var before = errors.Count;
            var e = new EmploymentInput
            {
                FirstName = Text(row, "First name") ?? "",
                MiddleName = Text(row, "Middle name"),
                LastName = Text(row, "Last name") ?? "",
                WorkEmail = Text(row, "Work email") ?? "",
                MobilePhone = Text(row, "Mobile"),
            };
            if (Text(row, "Date of joining") is { } doj)
            {
                if (Date(doj) is { } d) e.DateOfJoining = d;
                else errors.Add($"Row {row.Number}: Date of joining {doj} isn't a date. Write it as day-month-year, e.g. 15-01-2026.");
            }
            else errors.Add($"Row {row.Number}: Date of joining is required.");

            if (Text(row, "Employment type") is { } type)
            {
                if (EmploymentTypeOf(type) is { } t) e.EmploymentType = t;
                else errors.Add($"Row {row.Number}: Employment type must be Full-time, Part-time, Contract, Intern or Consultant.");
            }
            e.BranchId = Lookup(row, "Branch", branches, "branch", errors);
            e.DepartmentId = Lookup(row, "Department", departments, "department", errors);
            e.DesignationId = Lookup(row, "Designation", designations, "designation", errors);

            string? managerInFile = null;
            if (Text(row, "Reporting manager") is { } manager)
            {
                if (string.Equals(manager, e.WorkEmail, StringComparison.OrdinalIgnoreCase)) errors.Add($"Row {row.Number}: an employee cannot report to themselves.");
                else if (inFile.Contains(manager)) managerInFile = manager; // set once everyone in the file exists
                else if (managers.TryGetValue(manager, out var m)) e.ReportingManagerId = m;
                else errors.Add($"Row {row.Number}: reporting manager {manager} isn't a current employee's ID or work email, or a work email in this file.");
            }
            if (Text(row, "Notice period (days)") is { } notice)
            {
                if (int.TryParse(notice, out var n)) e.NoticePeriodDays = n;
                else errors.Add($"Row {row.Number}: Notice period must be a whole number of days from 0 to 365.");
            }
            if (Text(row, "Probation ends on") is { } probation)
            {
                if (probation.ToLowerInvariant() is "no" or "none" or "n/a" or "-") e.ProbationEndDate = null;
                else if (Date(probation) is { } p) e.ProbationEndDate = p;
                else errors.Add($"Row {row.Number}: Probation ends on {probation} isn't a date. Write day-month-year, or No for no probation.");
            }
            else if (probationMonths > 0 && e.DateOfJoining != default) e.ProbationEndDate = e.DateOfJoining.AddMonths(probationMonths).AddDays(-1);

            PersonalInput? personal = null;
            var gender = Text(row, "Gender");
            var dob = Text(row, "Date of birth");
            var personalEmail = Text(row, "Personal email");
            if (gender is not null || dob is not null || personalEmail is not null)
            {
                personal = new PersonalInput { PersonalEmail = personalEmail };
                if (gender is not null)
                {
                    if (GenderOf(gender) is { } gv) personal.Gender = gv;
                    else errors.Add($"Row {row.Number}: Gender must be Male, Female, Other or Prefer not to say.");
                }
                if (dob is not null)
                {
                    if (Date(dob) is { } d) personal.DateOfBirth = d;
                    else errors.Add($"Row {row.Number}: Date of birth {dob} isn't a date. Write it as day-month-year.");
                }
                Valid(row, personal, errors);
            }

            var password = Text(row, "Login password");
            var input = new EmployeeCreateInput { Employment = e, CreateLogin = password is not null, InitialPassword = password };
            Valid(row, e, errors);
            if (password is { Length: < 8 }) errors.Add($"Row {row.Number}: Login password must be at least 8 characters (or leave it blank for no login).");
            if (errors.Count == before) plans.Add((row, input, personal, managerInFile));
        }
        if (errors.Count > 0) return Failed(errors);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var created = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var (row, input, personal, _) in plans)
        {
            var r = await employees.CreateAsync(input, ct);
            if (!r.Succeeded) { errors.Add($"Row {row.Number}: {r.Error}"); continue; }
            created[input.Employment.WorkEmail.Trim()] = r.Value;
            if (personal is not null && await employees.UpdatePersonalAsync(r.Value, personal, canEditSensitive: false, ct) is { Succeeded: false } p)
                errors.Add($"Row {row.Number}: {p.Error}");
        }
        // Managers who are rows of this file, now that everyone exists (the reporting-line loop check runs here too).
        if (errors.Count == 0)
            foreach (var (row, input, _, manager) in plans.Where(p => p.ManagerInFile is not null))
            {
                input.Employment.ReportingManagerId = created[manager!];
                if (await employees.UpdateEmploymentAsync(created[input.Employment.WorkEmail.Trim()], input.Employment, ct) is { Succeeded: false } u)
                    errors.Add($"Row {row.Number}: {u.Error}");
            }
        if (errors.Count > 0)
        {
            await tx.RollbackAsync(ct);
            return Failed(errors);
        }
        await tx.CommitAsync(ct);
        return Result<int>.Ok(created.Count);
    }

    private static Result<int> Failed(List<string> errors) =>
        Result<int>.Fail($"Nothing was imported. Fix these and upload again: {string.Join(" · ", errors.Take(MaxErrorsShown))}{(errors.Count > MaxErrorsShown ? $" · and {errors.Count - MaxErrorsShown} more" : "")}");

    private static Dictionary<string, int> ByName(IEnumerable<KeyValuePair<string, int>> items)
    {
        var map = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        foreach (var (name, id) in items) map.TryAdd(name, id);
        return map;
    }

    private static int? Lookup(SheetRow row, string column, Dictionary<string, int> map, string what, List<string> errors)
    {
        if (Text(row, column) is not { } v) return null;
        if (map.TryGetValue(v, out var id)) return id;
        errors.Add($"Row {row.Number}: {what} {v} doesn't exist. Add it on Organization Structure first.");
        return null;
    }

    private static string? Text(SheetRow row, string column) => row.Cells.TryGetValue(column, out var v) && v.Length > 0 ? v : null;

    private static DateOnly? Date(string v) =>
        DateOnly.TryParseExact(v, DateFormats, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out var d) ? d : null;

    private static string Key(string v) => new(v.Where(char.IsLetter).Select(char.ToLowerInvariant).ToArray());

    private static EmploymentType? EmploymentTypeOf(string v) => Key(v) switch
    {
        "fulltime" or "permanent" => EmploymentType.FullTime,
        "parttime" => EmploymentType.PartTime,
        "contract" or "contractual" => EmploymentType.Contract,
        "intern" or "internship" or "trainee" => EmploymentType.Intern,
        "consultant" => EmploymentType.Consultant,
        _ => null,
    };

    private static Gender? GenderOf(string v) => Key(v) switch
    {
        "male" or "m" => Gender.Male,
        "female" or "f" => Gender.Female,
        "other" => Gender.Other,
        "prefernottosay" or "notsay" => Gender.PreferNotToSay,
        _ => null,
    };

    private static void Valid(SheetRow row, object input, List<string> errors)
    {
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(input, new ValidationContext(input), results, validateAllProperties: true)) return;
        errors.AddRange(results.Select(r => $"Row {row.Number}: {(r.ErrorMessage ?? "invalid value.").Replace("WorkEmail", "Work email").Replace("FirstName", "First name").Replace("LastName", "Last name").Replace("MobilePhone", "Mobile").Replace("PersonalEmail", "Personal email").Replace("NoticePeriodDays", "Notice period")}"));
    }
}
