using System.ComponentModel.DataAnnotations;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Common;
using Microsoft.EntityFrameworkCore;

namespace Codenexify.HRMS.Application.CoreHr;

public enum StructureSheet { Branches, Departments, Designations }

public sealed record StructureImportSummary(int Created, int Updated);

/// <summary>
/// Excel template download and bulk upload for branches, departments and designations. Each row goes through the same
/// save rules as the Add/Edit forms (plan limits, unique codes and names, department loops). A row matching an existing
/// entry (branch code, department or designation name) updates it, and its blank cells keep the current values. The
/// upload is all-or-nothing: if any row has a problem, nothing is saved and every problem found is listed.
/// </summary>
public interface IStructureImportService
{
    (byte[] Content, string FileName) Template(StructureSheet sheet);
    Task<Result<StructureImportSummary>> ImportAsync(StructureSheet sheet, Stream content, CancellationToken ct = default);
}

public sealed class StructureImportService(IAppDbContext db, IStructureService structure, ISpreadsheetTemplates sheets) : IStructureImportService
{
    public const int MaxRows = 500;
    private const int MaxErrorsShown = 15;

    private static readonly TemplateColumn[] BranchColumns =
    [
        new("Code", true, "Short unique code, letters, digits, - and _ only (e.g. MUM-HO). An existing code updates that branch."),
        new("Name", true, "Branch or office name, up to 150 characters."),
        new("Address", false, "Street address, up to 300 characters."),
        new("City", false, "City."),
        new("State", false, "State."),
        new("Country", false, "Country. Blank means India for a new branch."),
        new("PIN code", false, "Postal code, up to 10 characters."),
        new("Phone", false, "Office phone number."),
        new("Head office", false, "Yes or No. Only one branch can be the head office."),
        new("Active", false, "Yes or No. Blank means Yes for a new branch."),
    ];

    private static readonly TemplateColumn[] DepartmentColumns =
    [
        new("Name", true, "Department name, up to 150 characters. An existing name updates that department."),
        new("Code", false, "Optional short code, up to 20 characters."),
        new("Description", false, "Up to 500 characters."),
        new("Parent department", false, "Name of the department this one sits under: an existing one, or another row in this file."),
        new("Head employee ID", false, "Employee ID of the department head (e.g. EMP0007)."),
        new("Active", false, "Yes or No. Blank means Yes for a new department."),
    ];

    private static readonly TemplateColumn[] DesignationColumns =
    [
        new("Name", true, "Designation name, up to 150 characters. An existing name updates that designation."),
        new("Level", false, "Grade or level, a whole number from 1 to 50 (1 is the most junior)."),
        new("Description", false, "Up to 500 characters."),
        new("Active", false, "Yes or No. Blank means Yes for a new designation."),
    ];

    public (byte[] Content, string FileName) Template(StructureSheet sheet) => sheet switch
    {
        StructureSheet.Branches => (sheets.Template("Branches", BranchColumns,
        [
            ["MUM-HO", "Mumbai Head Office", "4th Floor, Example Towers, Andheri East", "Mumbai", "Maharashtra", "India", "400069", "+91 22 4000 0000", "Yes", "Yes"],
            ["PUN-01", "Pune Office", "", "Pune", "Maharashtra", "India", "411057", "", "No", "Yes"],
        ]), "branches-template.xlsx"),
        StructureSheet.Departments => (sheets.Template("Departments", DepartmentColumns,
        [
            ["Engineering", "ENG", "Product development", "", "", "Yes"],
            ["Quality Assurance", "QA", "Testing", "Engineering", "", "Yes"],
        ]), "departments-template.xlsx"),
        _ => (sheets.Template("Designations", DesignationColumns,
        [
            ["Software Engineer", "2", "Builds and maintains features", "Yes"],
            ["Engineering Manager", "5", "", "Yes"],
        ]), "designations-template.xlsx"),
    };

    public async Task<Result<StructureImportSummary>> ImportAsync(StructureSheet sheet, Stream content, CancellationToken ct = default)
    {
        var rows = sheets.Read(content, MaxRows);
        if (rows is null) return Fail("The file couldn't be read. Upload the Excel template (.xlsx) downloaded from this screen.");
        if (rows.Count == 0) return Fail("The file has no rows to import. Fill the first sheet of the template, one row per entry.");
        if (rows.Count > MaxRows) return Fail($"A file can have at most {MaxRows} rows. Split it into smaller files.");
        var columns = sheet switch { StructureSheet.Branches => BranchColumns, StructureSheet.Departments => DepartmentColumns, _ => DesignationColumns };
        // Recognise the right template: at least one row must carry the required columns' headers.
        var missing = columns.Where(c => c.Required && !rows.Any(r => r.Cells.ContainsKey(c.Header))).Select(c => c.Header).ToList();
        if (missing.Count > 0) return Fail($"The file has no {string.Join(", ", missing)} column. Use the {sheet.ToString().ToLowerInvariant()} template from this screen.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var errors = new List<string>();
        var summary = sheet switch
        {
            StructureSheet.Branches => await BranchesAsync(rows, errors, ct),
            StructureSheet.Departments => await DepartmentsAsync(rows, errors, ct),
            _ => await DesignationsAsync(rows, errors, ct),
        };
        if (errors.Count > 0)
        {
            await tx.RollbackAsync(ct);
            var shown = string.Join(" · ", errors.Take(MaxErrorsShown));
            return Fail($"Nothing was imported. Fix these and upload again: {shown}{(errors.Count > MaxErrorsShown ? $" · and {errors.Count - MaxErrorsShown} more" : "")}");
        }
        await tx.CommitAsync(ct);
        return Result<StructureImportSummary>.Ok(summary);
    }

    private static Result<StructureImportSummary> Fail(string message) => Result<StructureImportSummary>.Fail(message);

    // ------------------------------------------------------------------ branches

    private async Task<StructureImportSummary> BranchesAsync(IReadOnlyList<SheetRow> rows, List<string> errors, CancellationToken ct)
    {
        var existing = (await db.Branches.AsNoTracking().Select(b => new { b.Id, b.Code }).ToListAsync(ct))
            .ToDictionary(b => b.Code, b => b.Id, StringComparer.OrdinalIgnoreCase);
        CheckDuplicates(rows, "Code", "branch code", errors);
        if (rows.Count(r => Bool(r, "Head office", errors, report: false) == true) > 1) errors.Add("Only one row can be the head office.");
        if (errors.Count > 0) return new(0, 0);

        int created = 0, updated = 0;
        foreach (var row in rows)
        {
            var code = Text(row, "Code");
            int? id = code is not null && existing.TryGetValue(code, out var found) ? found : null;
            var input = id is int i ? await structure.GetBranchAsync(i, ct) ?? new BranchInput() : new BranchInput();
            input.Code = code ?? input.Code;
            input.Name = Text(row, "Name") ?? input.Name;
            input.AddressLine = Text(row, "Address") ?? input.AddressLine;
            input.City = Text(row, "City") ?? input.City;
            input.State = Text(row, "State") ?? input.State;
            input.Country = Text(row, "Country") ?? input.Country;
            input.PostalCode = Text(row, "PIN code") ?? input.PostalCode;
            input.Phone = Text(row, "Phone") ?? input.Phone;
            input.IsHeadOffice = Bool(row, "Head office", errors) ?? input.IsHeadOffice;
            input.IsActive = Bool(row, "Active", errors) ?? input.IsActive;
            if (!Valid(row, input, errors)) continue;
            if (Report(row, await structure.SaveBranchAsync(id, input, ct), errors)) { if (id is null) created++; else updated++; }
        }
        return new(created, updated);
    }

    // ------------------------------------------------------------------ departments

    private async Task<StructureImportSummary> DepartmentsAsync(IReadOnlyList<SheetRow> rows, List<string> errors, CancellationToken ct)
    {
        CheckDuplicates(rows, "Name", "department", errors);
        if (errors.Count > 0) return new(0, 0);
        var employees = (await db.Employees.AsNoTracking().Select(e => new { e.Id, e.EmployeeCode }).ToListAsync(ct))
            .GroupBy(e => e.EmployeeCode, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First().Id, StringComparer.OrdinalIgnoreCase);

        // Pass 1: create or update every row (parents set in pass 2, once every department in the file exists).
        int created = 0, updated = 0;
        var ids = await DepartmentIdsAsync(ct);
        var saved = new List<(SheetRow Row, DepartmentInput Input, string Parent)>();
        foreach (var row in rows)
        {
            var name = Text(row, "Name");
            int? id = name is not null && ids.TryGetValue(name, out var found) ? found : null;
            var input = id is int i ? await structure.GetDepartmentAsync(i, ct) ?? new DepartmentInput() : new DepartmentInput();
            if (id is null) input.Name = name ?? input.Name; // the name is the match key: an existing entry keeps its spelling
            input.Code = Text(row, "Code") ?? input.Code;
            input.Description = Text(row, "Description") ?? input.Description;
            input.IsActive = Bool(row, "Active", errors) ?? input.IsActive;
            if (Text(row, "Head employee ID") is { } head)
            {
                if (employees.TryGetValue(head, out var headId)) input.HeadEmployeeId = headId;
                else { errors.Add($"Row {row.Number}: no employee has the ID {head}."); continue; }
            }
            var parent = Text(row, "Parent department");
            if (parent is not null && string.Equals(parent, input.Name, StringComparison.OrdinalIgnoreCase))
            {
                errors.Add($"Row {row.Number}: a department cannot sit under itself.");
                continue;
            }
            if (!Valid(row, input, errors)) continue;
            var keepParent = input.ParentDepartmentId;
            if (parent is not null) input.ParentDepartmentId = null;
            if (!Report(row, await structure.SaveDepartmentAsync(id, input, ct), errors)) continue;
            if (id is null) created++; else updated++;
            input.ParentDepartmentId = keepParent;
            if (parent is not null) saved.Add((row, input, parent));
        }
        if (errors.Count > 0) return new(created, updated);

        // Pass 2: parents, by name, from existing departments or rows of this file.
        ids = await DepartmentIdsAsync(ct);
        foreach (var (row, input, parent) in saved)
        {
            if (!ids.TryGetValue(parent, out var parentId))
            {
                errors.Add($"Row {row.Number}: parent department {parent} doesn't exist. Add it to the file or create it first.");
                continue;
            }
            input.ParentDepartmentId = parentId;
            Report(row, await structure.SaveDepartmentAsync(ids[input.Name.Trim()], input, ct), errors);
        }
        return new(created, updated);
    }

    private async Task<Dictionary<string, int>> DepartmentIdsAsync(CancellationToken ct) =>
        (await db.Departments.AsNoTracking().Select(d => new { d.Id, d.Name }).ToListAsync(ct))
            .GroupBy(d => d.Name, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First().Id, StringComparer.OrdinalIgnoreCase);

    // ------------------------------------------------------------------ designations

    private async Task<StructureImportSummary> DesignationsAsync(IReadOnlyList<SheetRow> rows, List<string> errors, CancellationToken ct)
    {
        CheckDuplicates(rows, "Name", "designation", errors);
        if (errors.Count > 0) return new(0, 0);
        var existing = (await db.Designations.AsNoTracking().Select(d => new { d.Id, d.Name }).ToListAsync(ct))
            .GroupBy(d => d.Name, StringComparer.OrdinalIgnoreCase).ToDictionary(g => g.Key, g => g.First().Id, StringComparer.OrdinalIgnoreCase);

        int created = 0, updated = 0;
        foreach (var row in rows)
        {
            var name = Text(row, "Name");
            int? id = name is not null && existing.TryGetValue(name, out var found) ? found : null;
            var input = id is int i ? await structure.GetDesignationAsync(i, ct) ?? new DesignationInput() : new DesignationInput();
            if (id is null) input.Name = name ?? input.Name; // the name is the match key: an existing entry keeps its spelling
            input.Description = Text(row, "Description") ?? input.Description;
            input.IsActive = Bool(row, "Active", errors) ?? input.IsActive;
            if (Text(row, "Level") is { } level)
            {
                if (int.TryParse(level, out var n)) input.Level = n;
                else { errors.Add($"Row {row.Number}: Level must be a whole number from 1 to 50."); continue; }
            }
            if (!Valid(row, input, errors)) continue;
            if (Report(row, await structure.SaveDesignationAsync(id, input, ct), errors)) { if (id is null) created++; else updated++; }
        }
        return new(created, updated);
    }

    // ------------------------------------------------------------------ helpers

    private static string? Text(SheetRow row, string column) => row.Cells.TryGetValue(column, out var v) && v.Length > 0 ? v : null;

    private static bool? Bool(SheetRow row, string column, List<string> errors, bool report = true)
    {
        if (Text(row, column) is not { } v) return null;
        switch (v.ToLowerInvariant())
        {
            case "yes" or "y" or "true" or "1" or "active": return true;
            case "no" or "n" or "false" or "0" or "inactive": return false;
            default:
                if (report) errors.Add($"Row {row.Number}: {column} must be Yes or No.");
                return null;
        }
    }

    private static void CheckDuplicates(IReadOnlyList<SheetRow> rows, string column, string what, List<string> errors)
    {
        foreach (var g in rows.Where(r => Text(r, column) is not null).GroupBy(r => Text(r, column)!, StringComparer.OrdinalIgnoreCase).Where(g => g.Count() > 1))
            errors.Add($"Rows {string.Join(", ", g.Select(r => r.Number))}: the same {what} {g.Key} appears more than once.");
    }

    /// <summary>The same field checks as the forms ([Required], lengths, formats, ranges).</summary>
    private static bool Valid(SheetRow row, object input, List<string> errors)
    {
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(input, new ValidationContext(input), results, validateAllProperties: true)) return true;
        errors.AddRange(results.Select(r => $"Row {row.Number}: {Friendly(r)}"));
        return false;
    }

    private static string Friendly(ValidationResult r) =>
        (r.ErrorMessage ?? "invalid value.").Replace("AddressLine", "Address").Replace("PostalCode", "PIN code").Replace("IsHeadOffice", "Head office");

    private static bool Report(SheetRow row, Result result, List<string> errors)
    {
        if (result.Succeeded) return true;
        errors.Add($"Row {row.Number}: {result.Error}");
        return false;
    }
}
