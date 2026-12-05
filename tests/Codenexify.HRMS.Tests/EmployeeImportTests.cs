using ClosedXML.Excel;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Domain.CoreHr;
using Codenexify.HRMS.Infrastructure.Persistence;
using Codenexify.HRMS.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Codenexify.HRMS.Tests;

/// <summary>Excel template download and bulk upload of new employees.</summary>
public sealed class EmployeeImportTests : IAsyncLifetime
{
    private TestHost _host = null!;

    private static readonly string[] H =
    [
        "First name *", "Middle name", "Last name *", "Work email *", "Mobile", "Date of joining *", "Employment type", "Branch", "Department",
        "Designation", "Reporting manager", "Notice period (days)", "Probation ends on", "Gender", "Date of birth", "Personal email", "Login password"
    ];

    public async Task InitializeAsync()
    {
        _host = await TestHost.CreateAsync();
        var org = await _host.ProvisionAsync("alpha", "STRENGTH");
        _host.Context.AsTenant(org);
        await _host.RunAsync(async sp =>
        {
            var s = sp.GetRequiredService<IStructureService>();
            Assert.True((await s.SaveBranchAsync(null, new BranchInput { Code = "MUM-HO", Name = "Mumbai Head Office" })).Succeeded);
            Assert.True((await s.SaveDepartmentAsync(null, new DepartmentInput { Name = "Engineering" })).Succeeded);
            Assert.True((await s.SaveDesignationAsync(null, new DesignationInput { Name = "Software Engineer", Level = 2 })).Succeeded);
            return 0;
        });
    }

    public async Task DisposeAsync() => await _host.DisposeAsync();

    private static MemoryStream Xlsx(params string[][] rows)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Employees");
        for (var c = 0; c < H.Length; c++) ws.Cell(1, c + 1).Value = H[c];
        for (var r = 0; r < rows.Length; r++)
            for (var c = 0; c < rows[r].Length; c++) ws.Cell(r + 2, c + 1).SetValue(rows[r][c]);
        var ms = new MemoryStream();
        wb.SaveAs(ms);
        ms.Position = 0;
        return ms;
    }

    private Task<Application.Common.Result<int>> Import(Stream file) =>
        _host.RunAsync(sp => sp.GetRequiredService<IEmployeeImportService>().ImportAsync(file));

    private Task<List<Employee>> Employees() =>
        _host.RunAsync(sp => sp.GetRequiredService<AppDbContext>().Employees.Include(e => e.User).OrderBy(e => e.EmployeeCode).ToListAsync());

    [Fact]
    public async Task Template_downloads_and_a_blank_one_imports_nothing()
    {
        var (content, name) = await _host.RunAsync(sp => Task.FromResult(sp.GetRequiredService<IEmployeeImportService>().Template()));
        Assert.Equal("employees-template.xlsx", name);
        using var wb = new XLWorkbook(new MemoryStream(content));
        Assert.Equal(2, wb.Worksheets.Count);
        Assert.Equal("Work email *", wb.Worksheets.First().Search("Work email *").Single().GetString());
        var r = await Import(new MemoryStream(content));
        Assert.Contains("no rows", r.Error);
    }

    [Fact]
    public async Task Employees_are_added_with_lookups_logins_and_a_manager_from_the_same_file()
    {
        var r = await Import(Xlsx(
            // The report comes before the manager in the file.
            ["Rahul", "K", "Shah", "rahul@alpha.test", "9123456780", "01-02-2026", "full time", "Mumbai Head Office", "engineering", "Software Engineer", "ASHA@alpha.test", "", "No", "M", "12-08-1995", "rahul@example.com", "Temp-Pass-123"],
            ["Asha", "", "Verma", "asha@alpha.test", "", "2026-01-15", "", "mum-ho", "", "", "", "60", "", "", "", "", ""]));
        Assert.True(r.Succeeded, r.Error);
        Assert.Equal(2, r.Value);

        var all = await Employees();
        var asha = all.Single(e => e.WorkEmail == "asha@alpha.test");
        var rahul = all.Single(e => e.WorkEmail == "rahul@alpha.test");
        Assert.Equal(asha.Id, rahul.ReportingManagerId);
        Assert.Equal(new DateOnly(2026, 2, 1), rahul.DateOfJoining);
        Assert.Equal(EmploymentType.FullTime, rahul.EmploymentType);
        Assert.NotNull(rahul.BranchId);
        Assert.Equal(asha.BranchId, rahul.BranchId);
        Assert.NotNull(rahul.DepartmentId);
        Assert.Null(rahul.ProbationEndDate);
        Assert.Equal(Gender.Male, rahul.Gender);
        Assert.Equal(new DateOnly(1995, 8, 12), rahul.DateOfBirth);
        Assert.NotNull(rahul.User);
        Assert.True(rahul.User!.MustChangePassword);
        Assert.Null(asha.UserId);
        Assert.Equal(60, asha.NoticePeriodDays);
        Assert.Equal(new DateOnly(2026, 1, 15), asha.DateOfJoining);
        Assert.NotEqual(asha.EmployeeCode, rahul.EmployeeCode);

        // Existing employees can be named as managers by their employee ID.
        r = await Import(Xlsx(["Neha", "", "Rao", "neha@alpha.test", "", "15/03/2026", "Intern", "", "", "", rahul.EmployeeCode.ToLowerInvariant(), "", "", "", "", "", ""]));
        Assert.True(r.Succeeded, r.Error);
        Assert.Equal(rahul.Id, (await Employees()).Single(e => e.WorkEmail == "neha@alpha.test").ReportingManagerId);
    }

    [Fact]
    public async Task A_file_with_any_bad_row_adds_nobody_and_lists_every_problem()
    {
        var r = await Import(Xlsx(
            ["Good", "", "Row", "good@alpha.test", "", "01-02-2026", "", "", "", "", "", "", "", "", "", "", ""],
            ["", "", "Nofirst", "bad-email", "", "31-02-2026", "Freelancer", "Pune", "Sales", "CEO", "nobody@x.test", "", "", "", "", "", "short"],
            ["Dup", "", "One", "GOOD@alpha.test", "", "01-02-2026", "", "", "", "", "", "", "", "", "", "", ""]));
        Assert.False(r.Succeeded);
        Assert.Contains("Nothing was imported", r.Error);
        Assert.Contains("Rows 2, 4: the same work email", r.Error);
        foreach (var part in new[] { "Row 3: Date of joining 31-02-2026 isn't a date", "Row 3: Employment type", "Row 3: branch Pune doesn't exist",
                     "Row 3: department Sales", "Row 3: designation CEO", "Row 3: reporting manager nobody@x.test", "Row 3: Login password" })
            Assert.Contains(part, r.Error);
        Assert.Empty(await Employees());
    }

    [Fact]
    public async Task A_problem_found_while_saving_rolls_back_the_whole_file()
    {
        // Each row passes the sheet checks, but the two managers report to each other: a loop, found only when saving.
        var r = await Import(Xlsx(
            ["A", "", "One", "a@alpha.test", "", "01-02-2026", "", "", "", "", "b@alpha.test", "", "", "", "", "", ""],
            ["B", "", "Two", "b@alpha.test", "", "01-02-2026", "", "", "", "", "a@alpha.test", "", "", "", "", "", ""]));
        Assert.False(r.Succeeded);
        Assert.Contains("loop", r.Error);
        Assert.Empty(await Employees());
        // The employee number sequence was rolled back too: the next employee still gets the first ID.
        r = await Import(Xlsx(["C", "", "Three", "c@alpha.test", "", "01-02-2026", "", "", "", "", "", "", "", "", "", "", ""]));
        Assert.True(r.Succeeded, r.Error);
        Assert.EndsWith("0001", (await Employees()).Single().EmployeeCode);
    }

    [Fact]
    public async Task A_non_excel_file_or_another_template_is_refused()
    {
        Assert.Contains("couldn't be read", (await Import(new MemoryStream("a,b"u8.ToArray()))).Error);
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("x");
        ws.Cell(1, 1).Value = "Name"; ws.Cell(2, 1).Value = "Engineering";
        var ms = new MemoryStream(); wb.SaveAs(ms); ms.Position = 0;
        Assert.Contains("no First name, Last name, Work email, Date of joining column", (await Import(ms)).Error);
    }
}
