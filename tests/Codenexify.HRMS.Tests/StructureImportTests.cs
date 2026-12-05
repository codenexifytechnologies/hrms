using System.Text;
using ClosedXML.Excel;
using Codenexify.HRMS.Application.CoreHr;
using Codenexify.HRMS.Application.Organizations;
using Codenexify.HRMS.Infrastructure.Persistence;
using Codenexify.HRMS.Tests.Infrastructure;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Codenexify.HRMS.Tests;

/// <summary>Excel template download and bulk upload for branches, departments and designations.</summary>
public sealed class StructureImportTests : IAsyncLifetime
{
    private TestHost _host = null!;
    private int _org;

    public async Task InitializeAsync()
    {
        _host = await TestHost.CreateAsync();
        _org = await _host.ProvisionAsync("alpha", "STRENGTH");
        _host.Context.AsTenant(_org);
    }

    public async Task DisposeAsync() => await _host.DisposeAsync();

    /// <summary>A workbook like a filled template: headers in row 1 (with the template's " *"), data below.</summary>
    private static MemoryStream Xlsx(string[] headers, params string[][] rows)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add("Data");
        for (var c = 0; c < headers.Length; c++) ws.Cell(1, c + 1).Value = headers[c];
        for (var r = 0; r < rows.Length; r++)
            for (var c = 0; c < rows[r].Length; c++) ws.Cell(r + 2, c + 1).SetValue(rows[r][c]);
        var ms = new MemoryStream();
        wb.SaveAs(ms);
        ms.Position = 0;
        return ms;
    }

    private Task<Application.Common.Result<StructureImportSummary>> Import(StructureSheet sheet, Stream file) =>
        _host.RunAsync(sp => sp.GetRequiredService<IStructureImportService>().ImportAsync(sheet, file));

    [Fact]
    public async Task Templates_download_with_headers_only_and_a_blank_one_imports_nothing()
    {
        foreach (var sheet in Enum.GetValues<StructureSheet>())
        {
            var (content, name) = await _host.RunAsync(sp => Task.FromResult(sp.GetRequiredService<IStructureImportService>().Template(sheet)));
            Assert.EndsWith("-template.xlsx", name);
            using var wb = new XLWorkbook(new MemoryStream(content));
            Assert.Equal(2, wb.Worksheets.Count); // the sheet to fill + "How to fill"
            Assert.Equal("Name *", wb.Worksheets.First().Search("Name *").Single().GetString());
            var r = await Import(sheet, new MemoryStream(content));
            Assert.False(r.Succeeded);
            Assert.Contains("no rows", r.Error);
        }
    }

    [Fact]
    public async Task Branches_are_added_then_updated_by_code_keeping_blank_cells()
    {
        string[] h = ["Code *", "Name *", "Address", "City", "State", "Country", "PIN code", "Phone", "Head office", "Active"];
        var first = await Import(StructureSheet.Branches, Xlsx(h,
            ["MUM-HO", "Mumbai Head Office", "Andheri East", "Mumbai", "Maharashtra", "", "400069", "", "Yes", ""],
            ["pun-01", "Pune Office", "", "Pune", "Maharashtra", "India", "411057", "", "No", "Yes"]));
        Assert.True(first.Succeeded, first.Error);
        Assert.Equal(new StructureImportSummary(2, 0), first.Value);

        // Same code (any case) updates; blank cells keep what was there.
        var second = await Import(StructureSheet.Branches, Xlsx(["Code", "Name", "City", "Active"], ["mum-ho", "Mumbai HQ", "", "No"]));
        Assert.True(second.Succeeded, second.Error);
        Assert.Equal(new StructureImportSummary(0, 1), second.Value);

        var mum = await _host.RunAsync(sp => sp.GetRequiredService<AppDbContext>().Branches.SingleAsync(b => b.Code == "MUM-HO"));
        Assert.Equal("Mumbai HQ", mum.Name);
        Assert.Equal("Mumbai", mum.City);
        Assert.Equal("India", mum.Country);
        Assert.Equal("400069", mum.PostalCode);
        Assert.True(mum.IsHeadOffice);
        Assert.False(mum.IsActive);
        Assert.Equal("PUN-01", await _host.RunAsync(sp => sp.GetRequiredService<AppDbContext>().Branches.Where(b => b.Name == "Pune Office").Select(b => b.Code).SingleAsync()));
    }

    [Fact]
    public async Task A_file_with_any_bad_row_imports_nothing_and_lists_every_problem()
    {
        var r = await Import(StructureSheet.Branches, Xlsx(["Code", "Name", "Head office", "Active"],
            ["BLR", "Bengaluru", "Yes", "Yes"],
            ["bad code!", "Somewhere", "", ""],
            ["CHN", "", "", "maybe"],
            ["blr", "Duplicate", "", ""]));
        Assert.False(r.Succeeded);
        Assert.Contains("Nothing was imported", r.Error);
        Assert.Contains("Rows 2, 5", r.Error); // duplicate code, found before anything is saved

        r = await Import(StructureSheet.Branches, Xlsx(["Code", "Name", "Active"],
            ["BLR", "Bengaluru", "Yes"],
            ["bad code!", "Somewhere", ""],
            ["CHN", "", "maybe"]));
        Assert.False(r.Succeeded);
        Assert.Contains("Row 3", r.Error);
        Assert.Contains("Row 4: Active must be Yes or No", r.Error);
        Assert.Contains("Row 4: The Name field is required", r.Error);
        Assert.Equal(0, await _host.RunAsync(sp => sp.GetRequiredService<AppDbContext>().Branches.CountAsync()));
    }

    [Fact]
    public async Task Branch_upload_respects_the_plan_limit_as_a_whole()
    {
        _host.Context.AsPlatform();
        Assert.True((await _host.RunAsync(sp => sp.GetRequiredService<IOrganizationService>().UpdateLimitsAsync(_org, new OrganizationLimitsInput { MaxEmployees = 10, MaxBranches = 1 }))).Succeeded);
        _host.Context.AsTenant(_org);
        var r = await Import(StructureSheet.Branches, Xlsx(["Code", "Name"], ["A1", "One"], ["A2", "Two"]));
        Assert.False(r.Succeeded);
        Assert.Contains("Row 3", r.Error);
        Assert.Contains("allows 1 branch", r.Error);
        Assert.Equal(0, await _host.RunAsync(sp => sp.GetRequiredService<AppDbContext>().Branches.CountAsync()));
    }

    [Fact]
    public async Task Departments_take_parents_from_the_same_file_and_heads_by_employee_id()
    {
        var emp = await _host.RunAsync(sp => sp.GetRequiredService<IEmployeeService>().CreateAsync(new EmployeeCreateInput
        {
            Employment = new EmploymentInput { FirstName = "Hema", LastName = "Rao", WorkEmail = "hema@alpha.test", DateOfJoining = _host.Clock.Today },
            CreateLogin = false
        }));
        Assert.True(emp.Succeeded, emp.Error);

        string[] h = ["Name *", "Code", "Description", "Parent department", "Head employee ID", "Active"];
        // The child comes before its parent in the file.
        var r = await Import(StructureSheet.Departments, Xlsx(h,
            ["Quality Assurance", "QA", "", "engineering", "", ""],
            ["Engineering", "ENG", "Builds the product", "", "emp0001", "Yes"]));
        Assert.True(r.Succeeded, r.Error);
        Assert.Equal(new StructureImportSummary(2, 0), r.Value);
        var rows = await _host.RunAsync(sp => sp.GetRequiredService<IStructureService>().DepartmentsAsync());
        Assert.Equal("Engineering", rows.Single(d => d.Name == "Quality Assurance").ParentName);
        Assert.Equal("Hema Rao", rows.Single(d => d.Name == "Engineering").HeadName);

        // A loop, an unknown parent and an unknown employee: nothing changes.
        var bad = await Import(StructureSheet.Departments, Xlsx(h,
            ["Engineering", "", "", "Quality Assurance", "", ""],
            ["Sales", "", "", "Marketing", "", ""],
            ["Support", "", "", "", "EMP9999", ""]));
        Assert.False(bad.Succeeded);
        Assert.Contains("Row 4: no employee has the ID EMP9999", bad.Error);
        bad = await Import(StructureSheet.Departments, Xlsx(h,
            ["Engineering", "", "", "Quality Assurance", "", ""],
            ["Sales", "", "", "Marketing", "", ""]));
        Assert.False(bad.Succeeded);
        Assert.Contains("Row 3: parent department Marketing doesn't exist", bad.Error);
        Assert.Contains("Row 2: A department cannot sit under itself or one of its sub-departments", bad.Error);
        rows = await _host.RunAsync(sp => sp.GetRequiredService<IStructureService>().DepartmentsAsync());
        Assert.Equal(2, rows.Count);
        Assert.Null(rows.Single(d => d.Name == "Engineering").ParentName);
    }

    [Fact]
    public async Task Designations_check_levels_and_update_by_name()
    {
        string[] h = ["Name *", "Level", "Description", "Active"];
        var r = await Import(StructureSheet.Designations, Xlsx(h, ["Software Engineer", "2", "Builds features", ""], ["Engineering Manager", "5", "", ""]));
        Assert.True(r.Succeeded, r.Error);

        var bad = await Import(StructureSheet.Designations, Xlsx(h, ["Intern", "junior", "", ""], ["Director", "80", "", ""]));
        Assert.False(bad.Succeeded);
        Assert.Contains("Row 2: Level must be a whole number", bad.Error);
        Assert.Contains("Row 3:", bad.Error);

        r = await Import(StructureSheet.Designations, Xlsx(["Name", "Level"], ["software engineer", "3"]));
        Assert.True(r.Succeeded, r.Error);
        Assert.Equal(new StructureImportSummary(0, 1), r.Value);
        var se = (await _host.RunAsync(sp => sp.GetRequiredService<IStructureService>().DesignationsAsync())).Single(d => d.Name == "Software Engineer");
        Assert.Equal(3, se.Level);
        Assert.Equal("Builds features", se.Description);
    }

    [Fact]
    public async Task Wrong_files_are_refused()
    {
        var notExcel = await Import(StructureSheet.Branches, new MemoryStream(Encoding.UTF8.GetBytes("Code,Name\nX,Y")));
        Assert.Contains("couldn't be read", notExcel.Error);
        var wrongTemplate = await Import(StructureSheet.Branches, Xlsx(["Name", "Level"], ["Engineer", "2"]));
        Assert.Contains("no Code column", wrongTemplate.Error);
    }
}
