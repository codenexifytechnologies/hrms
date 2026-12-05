using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.RegularExpressions;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Application.Organizations;
using Codenexify.HRMS.Infrastructure.Persistence;
using Codenexify.HRMS.Tests.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Codenexify.HRMS.Tests;

/// <summary>Runs the real web host (in memory, SQLite) to verify the two administration levels stay separate.</summary>
public sealed class HrmsWebFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        _connection.Open();
        builder.UseEnvironment("Development");
        builder.ConfigureAppConfiguration(c => c.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Database:AutoMigrate"] = "false",
            ["Database:SeedOnStartup"] = "false", // the fixture creates and seeds the in-memory database itself
            ["RateLimiting:LoginPerMinute"] = "1000", // every test signs in from the same address within seconds
            ["BackgroundJobs:Enabled"] = "false",
            ["Seed:SuperAdminEmail"] = "owner@cnx.test",
            ["Seed:SuperAdminPassword"] = "Owner#Pass123"
        }));
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.RemoveAll<AppDbContext>();
            var options = new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_connection).Options;
            services.AddScoped<AppDbContext>(sp => new TestAppDbContext(options, sp.GetRequiredService<ICurrentContext>(), sp.GetRequiredService<IClock>()));
            services.RemoveAll<Application.Billing.IEmailSender>();
            services.AddSingleton<Application.Billing.IEmailSender>(Email);
            services.RemoveAll<Application.Engagement.IPushSender>();
            services.AddSingleton<Application.Engagement.IPushSender>(Push);
        });
    }

    /// <summary>Push notifications the app "sent" to phones.</summary>
    public FakePushSender Push { get; } = new();

    /// <summary>Emails the app "sent" (password reset links etc.).</summary>
    public FakeEmailSender Email { get; } = new();

    public async Task<int> InitialiseAsync()
    {
        using var scope = Services.CreateScope();
        var sp = scope.ServiceProvider;
        await sp.GetRequiredService<AppDbContext>().Database.EnsureCreatedAsync();
        await sp.GetRequiredService<DbSeeder>().SeedAsync();
        using var platform = sp.GetRequiredService<ICurrentContext>().BeginPlatformScope();
        var planId = await sp.GetRequiredService<AppDbContext>().SubscriptionPlans.Where(p => p.Code == "FOUNDATION").Select(p => p.Id).SingleAsync();
        var result = await sp.GetRequiredService<IProvisioningService>().ProvisionAsync(new OrganizationRegistrationInput
        {
            CompanyName = "Acme Corp", Code = "acme", CompanyEmail = "hr@acme.test", PlanId = planId,
            AdminName = "Asha Admin", AdminEmail = "admin@acme.test", AdminPassword = "Passw0rd!x"
        }, startAsTrial: true);
        Assert.True(result.Succeeded, result.Error);
        return result.Value;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing) _connection.Dispose();
    }
}

public sealed class PortalSeparationTests : IClassFixture<HrmsWebFactory>, IAsyncLifetime
{
    private readonly HrmsWebFactory _factory;
    private static bool _initialised;
    private static readonly SemaphoreSlim Gate = new(1, 1);

    public PortalSeparationTests(HrmsWebFactory factory) => _factory = factory;

    public async Task InitializeAsync()
    {
        await Gate.WaitAsync();
        try { if (!_initialised) { await _factory.InitialiseAsync(); _initialised = true; } }
        finally { Gate.Release(); }
    }

    public Task DisposeAsync() => Task.CompletedTask;

    private HttpClient NewClient() => _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false, HandleCookies = true });

    private static async Task<string> AntiforgeryTokenAsync(HttpClient client, string url)
    {
        var html = await client.GetStringAsync(url);
        var m = Regex.Match(html, "name=\"__RequestVerificationToken\" type=\"hidden\" value=\"([^\"]+)\"");
        Assert.True(m.Success, "antiforgery token not found on " + url);
        return m.Groups[1].Value;
    }

    private async Task<HttpClient> TenantClientAsync()
    {
        var client = NewClient();
        var token = await AntiforgeryTokenAsync(client, "/login");
        var resp = await client.PostAsync("/login", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["CompanyCode"] = "acme", ["Email"] = "admin@acme.test", ["Password"] = "Passw0rd!x", ["__RequestVerificationToken"] = token
        }));
        Assert.Equal(HttpStatusCode.Redirect, resp.StatusCode);
        Assert.Equal("/org", resp.Headers.Location?.OriginalString);
        return client;
    }

    [Fact]
    public async Task Anonymous_users_are_sent_to_the_right_login_page()
    {
        var client = NewClient();
        var sa = await client.GetAsync("/superadmin/dashboard");
        Assert.Equal(HttpStatusCode.Redirect, sa.StatusCode);
        Assert.StartsWith("http://localhost/superadmin/account/login", sa.Headers.Location!.ToString());

        var org = await client.GetAsync("/org/dashboard");
        Assert.Equal(HttpStatusCode.Redirect, org.StatusCode);
        Assert.StartsWith("http://localhost/login", org.Headers.Location!.ToString());
    }

    [Fact]
    public async Task Organization_admin_can_use_org_portal_but_never_super_admin()
    {
        var client = await TenantClientAsync();

        var dashboard = await client.GetAsync("/org/dashboard");
        Assert.Equal(HttpStatusCode.OK, dashboard.StatusCode);
        Assert.Contains("Acme Corp", await dashboard.Content.ReadAsStringAsync());

        foreach (var url in new[] { "/superadmin", "/superadmin/dashboard", "/superadmin/organizations", "/superadmin/plans", "/superadmin/users" })
        {
            var resp = await client.GetAsync(url);
            Assert.Equal(HttpStatusCode.Redirect, resp.StatusCode);
            Assert.Contains("/superadmin/account/login", resp.Headers.Location!.ToString());
        }
    }

    [Fact]
    public async Task Core_hr_pages_render_for_organization_admin()
    {
        var client = await TenantClientAsync();
        foreach (var url in new[] { "/org/employees", "/org/employees/create", "/org/employees/orgchart", "/org/structure", "/org/exits", "/org/reports", "/me",
                     "/org/leave", "/org/leave/type", "/org/attendance", "/org/attendance/register", "/org/shifts", "/org/shifts/edit",
                     "/me/notifications", "/me/approvals", "/me/leaderboard",
                     "/org/payroll", "/org/payroll/salaries", "/org/payroll/structures", "/org/payroll/structure", "/org/payroll/component",
                     "/org/payroll/settings", "/org/payroll/loans", "/org/payroll/declarations", "/org/payroll/gratuity", "/org/payroll/settlements" })
        {
            var resp = await client.GetAsync(url);
            Assert.True(resp.StatusCode == HttpStatusCode.OK, $"{url} returned {(int)resp.StatusCode}");
        }
        var export = await client.GetAsync("/org/employees/export");
        Assert.Equal("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", export.Content.Headers.ContentType?.MediaType);
    }

    [Fact]
    public async Task Post_without_antiforgery_token_is_rejected()
    {
        var client = await TenantClientAsync();
        var resp = await client.PostAsync("/org/profile", new FormUrlEncodedContent(new Dictionary<string, string> { ["Name"] = "Hacked" }));
        Assert.Equal(HttpStatusCode.BadRequest, resp.StatusCode);
    }

    [Fact]
    public async Task Super_admin_can_sign_in_to_control_center()
    {
        var client = NewClient();
        var loginHtml = await client.GetStringAsync("/superadmin/account/login");
        Assert.Contains("action=\"/superadmin/account/login\"", loginHtml); // never posts to the tenant /login
        var token = await AntiforgeryTokenAsync(client, "/superadmin/account/login");
        var resp = await client.PostAsync("/superadmin/account/login", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["Email"] = "owner@cnx.test", ["Password"] = "Owner#Pass123", ["__RequestVerificationToken"] = token
        }));
        Assert.Equal(HttpStatusCode.Redirect, resp.StatusCode);
        // Seeded owner must change the initial password first.
        Assert.Contains("/superadmin/account/changepassword", resp.Headers.Location!.ToString(), StringComparison.OrdinalIgnoreCase);

        var orgs = await client.GetAsync("/superadmin/organizations");
        Assert.Equal(HttpStatusCode.Redirect, orgs.StatusCode); // still forced to change password
        Assert.Contains("changepassword", orgs.Headers.Location!.ToString(), StringComparison.OrdinalIgnoreCase);

        // The platform cookie is path-scoped and is not accepted by the organization portal.
        var orgPortal = await client.GetAsync("/org/dashboard");
        Assert.Equal(HttpStatusCode.Redirect, orgPortal.StatusCode);
        Assert.StartsWith("http://localhost/login", orgPortal.Headers.Location!.ToString());
    }

    [Fact]
    public async Task Api_requires_bearer_token_and_returns_tenant_scoped_profile()
    {
        var client = NewClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/me")).StatusCode);

        var bad = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email = "admin@acme.test", password = "nope" });
        Assert.Equal(HttpStatusCode.Unauthorized, bad.StatusCode);

        var tokenResp = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email = "admin@acme.test", password = "Passw0rd!x" });
        Assert.Equal(HttpStatusCode.OK, tokenResp.StatusCode);
        var token = (await tokenResp.Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString();

        var req = new HttpRequestMessage(HttpMethod.Get, "/api/v1/me");
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var me = await client.SendAsync(req);
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        var body = await me.Content.ReadAsStringAsync();
        Assert.Contains("\"code\":\"acme\"", body);
        Assert.Contains("PAYROLL", body);

        // A tenant cookie is not accepted by the API.
        var cookieClient = await TenantClientAsync();
        Assert.Equal(HttpStatusCode.Unauthorized, (await cookieClient.GetAsync("/api/v1/me")).StatusCode);
    }

    [Fact]
    public async Task Mobile_phase1_self_service_modules_work_over_the_api()
    {
        // A company on the plan with every module, and an employee with a login.
        int orgId;
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
            {
                var plan = await sp.GetRequiredService<AppDbContext>().SubscriptionPlans.Where(p => p.Code == "ENTERPRISE").Select(p => p.Id).SingleAsync();
                var provisioned = await sp.GetRequiredService<IProvisioningService>().ProvisionAsync(new OrganizationRegistrationInput
                {
                    CompanyName = "Phase One Ltd", Code = "phase1", CompanyEmail = "hr@phase1.test", PlanId = plan,
                    AdminName = "Pat Admin", AdminEmail = "admin@phase1.test", AdminPassword = "Passw0rd!x"
                }, startAsTrial: true);
                Assert.True(provisioned.Succeeded, provisioned.Error);
                orgId = provisioned.Value;
            }
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var created = await sp.GetRequiredService<Application.CoreHr.IEmployeeService>().CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Mia", LastName = "Mobile", WorkEmail = "mia@phase1.test", DateOfJoining = new DateOnly(2025, 6, 2) },
                CreateLogin = true, InitialPassword = "Mia-Passw0rd!"
            });
            Assert.True(created.Succeeded, created.Error);
            Assert.True((await sp.GetRequiredService<Application.Payroll.IExpenseService>().SaveCategoryAsync(null, "Local travel", 5000, false, true)).Succeeded);
        }
        var client = NewClient();
        var signIn = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "phase1", email = "mia@phase1.test", password = "Mia-Passw0rd!" });
        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        var token = (await signIn.Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        async Task<string> GetOk(string url)
        {
            var res = await CallAsync(client, HttpMethod.Get, url, token);
            var text = await res.Content.ReadAsStringAsync();
            Assert.True(res.StatusCode == HttpStatusCode.OK, $"{url} → {(int)res.StatusCode}: {text}");
            return text;
        }
        async Task<string> PostOk(string url, object? body = null)
        {
            var res = await CallAsync(client, HttpMethod.Post, url, token, body ?? new { });
            var text = await res.Content.ReadAsStringAsync();
            Assert.True(res.StatusCode == HttpStatusCode.OK, $"POST {url} → {(int)res.StatusCode}: {text}");
            return text;
        }

        // Every phase-1 module answers for an employee.
        Assert.Contains("\"top\"", await GetOk("/api/v1/me/leaderboard"));
        Assert.Contains("\"estimates\"", await GetOk("/api/v1/me/tax"));
        Assert.Contains("Local travel", await GetOk("/api/v1/me/expenses"));
        await GetOk("/api/v1/me/benefits");
        Assert.Contains("\"toWrite\"", await GetOk("/api/v1/me/reviews"));
        Assert.Contains("\"received\"", await GetOk("/api/v1/me/feedback-hub"));
        Assert.Contains("\"partners\"", await GetOk("/api/v1/me/one-on-ones"));
        Assert.Contains("\"levels\"", await GetOk("/api/v1/me/skills"));
        Assert.Contains("\"feed\"", await GetOk("/api/v1/me/values"));
        Assert.Contains("\"goals\"", await GetOk("/api/v1/me/goals"));
        Assert.Contains("\"owners\"", await GetOk("/api/v1/me/goals/form"));
        await GetOk("/api/v1/me/onboarding");
        await GetOk("/api/v1/me/sign");
        Assert.Contains("\"toApprove\"", await GetOk("/api/v1/me/travel"));
        await GetOk("/api/v1/me/assets");
        // Attendance calendar: last month is fully recorded (one row per day since joining), and a bad month is refused.
        var lastMonth = DateTime.UtcNow.AddMonths(-1);
        using (var cal = JsonDocument.Parse(await GetOk($"/api/v1/me/attendance/month?year={lastMonth.Year}&month={lastMonth.Month}")))
        {
            Assert.Equal(DateTime.DaysInMonth(lastMonth.Year, lastMonth.Month), cal.RootElement.GetProperty("days").GetArrayLength());
            Assert.True(cal.RootElement.TryGetProperty("totalWorkedMinutes", out _));
        }
        Assert.Equal(HttpStatusCode.BadRequest, (await CallAsync(client, HttpMethod.Get, "/api/v1/me/attendance/month?year=2026&month=13", token)).StatusCode);
        await GetOk("/api/v1/me/surveys");
        Assert.Contains("Workplace", await GetOk("/api/v1/me/feedback/categories"));

        // Expense claim with a receipt photo (multipart), then cancel it.
        var categoryId = System.Text.Json.JsonDocument.Parse(await GetOk("/api/v1/me/expenses")).RootElement.GetProperty("categories")[0].GetProperty("id").GetInt32();
        using (var form = new MultipartFormDataContent())
        {
            form.Add(new StringContent(System.Text.Json.JsonSerializer.Serialize(new
            {
                title = "Client visit", items = new[] { new { categoryId, date = "2026-11-20", description = "Cab to client office", amount = 640m } }
            })), "claim");
            var png = new ByteArrayContent([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]);
            png.Headers.ContentType = new MediaTypeHeaderValue("image/png");
            form.Add(png, "receipt_0", "receipt.png");
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/me/expenses") { Content = form };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            var submitted = await client.SendAsync(req);
            Assert.True(submitted.StatusCode == HttpStatusCode.OK, await submitted.Content.ReadAsStringAsync());
            var claimId = (await submitted.Content.ReadFromJsonAsync<Dictionary<string, int>>())!["id"];
            var claim = await GetOk($"/api/v1/me/expenses/{claimId}");
            Assert.Contains("\"hasReceipt\":true", claim);
            Assert.DoesNotContain("managerUserId", claim);
            var itemId = System.Text.Json.JsonDocument.Parse(claim).RootElement.GetProperty("items")[0].GetProperty("id").GetInt32();
            Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Get, $"/api/v1/me/expenses/receipt/{itemId}", token)).StatusCode);
            await PostOk($"/api/v1/me/expenses/{claimId}/cancel");
        }

        // Tax: a draft declaration is saved and read back.
        await PostOk("/api/v1/me/tax", new { regime = "Old", section80C = 150000, monthlyRentPaid = 20000, metroCity = true, submit = false });
        var tax = await GetOk("/api/v1/me/tax");
        Assert.Contains("\"status\":\"Draft\"", tax);
        Assert.Contains("\"regime\":\"Old\"", tax);

        // Travel: request, read, cancel.
        var tripId = System.Text.Json.JsonDocument.Parse(await PostOk("/api/v1/me/travel", new
        {
            purpose = "Customer workshop", fromCity = "Pune", toCity = "Mumbai", departOn = "2026-12-10", returnOn = "2026-12-11", mode = "Train", needsAccommodation = true
        })).RootElement.GetProperty("id").GetInt32();
        var trip = await GetOk($"/api/v1/me/travel/{tripId}");
        Assert.Contains("\"status\":\"Submitted\"", trip);
        Assert.DoesNotContain("ticketStorageKey", trip, StringComparison.OrdinalIgnoreCase);
        await PostOk($"/api/v1/me/travel/{tripId}/cancel");

        // Goals: create my goal, check in, read progress.
        var form2 = System.Text.Json.JsonDocument.Parse(await GetOk("/api/v1/me/goals/form")).RootElement;
        var goalId = System.Text.Json.JsonDocument.Parse(await PostOk("/api/v1/me/goals", new
        {
            title = "Close 10 customer tickets", level = "Individual", ownerEmployeeId = form2.GetProperty("me").GetInt32(),
            startsOn = "2026-11-01", dueOn = "2027-03-31"
        })).RootElement.GetProperty("id").GetInt32();
        await PostOk($"/api/v1/me/goals/{goalId}/check-in", new { status = "OnTrack", progress = 40, note = "Good start" });
        var goal = await GetOk($"/api/v1/me/goals/{goalId}");
        Assert.Contains("\"progress\":40", goal);
        Assert.Contains("Good start", goal);

        // Anonymous feedback: send, open with the code, reply; a wrong code is refused.
        var code = System.Text.Json.JsonDocument.Parse(await PostOk("/api/v1/me/feedback", new { category = "Ideas", subject = "Standing desks", body = "Could we try standing desks?" }))
            .RootElement.GetProperty("code").GetString()!;
        var thread = await PostOk("/api/v1/me/feedback/open", new { code, reply = "Even two would help." });
        Assert.Contains("Standing desks", thread);
        Assert.Contains("Even two would help.", thread);
        Assert.Equal(HttpStatusCode.NotFound, (await CallAsync(client, HttpMethod.Post, "/api/v1/me/feedback/open", token, new { code = "WRONG-CODE" })).StatusCode);
    }

    [Fact]
    public async Task Mobile_phase2_manager_tools_and_profile_requests_work_over_the_api()
    {
        // A company on the full plan: HR admin, a manager, and the manager's report.
        int reportId;
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            int orgId;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
            {
                var plan = await sp.GetRequiredService<AppDbContext>().SubscriptionPlans.Where(p => p.Code == "ENTERPRISE").Select(p => p.Id).SingleAsync();
                var provisioned = await sp.GetRequiredService<IProvisioningService>().ProvisionAsync(new OrganizationRegistrationInput
                {
                    CompanyName = "Phase Two Ltd", Code = "phase2", CompanyEmail = "hr@phase2.test", PlanId = plan,
                    AdminName = "Hana HR", AdminEmail = "admin@phase2.test", AdminPassword = "Passw0rd!x"
                }, startAsTrial: true);
                Assert.True(provisioned.Succeeded, provisioned.Error);
                orgId = provisioned.Value;
            }
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var people = sp.GetRequiredService<Application.CoreHr.IEmployeeService>();
            var manager = await people.CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Max", LastName = "Manager", WorkEmail = "max@phase2.test", DateOfJoining = new DateOnly(2024, 1, 8) },
                CreateLogin = true, InitialPassword = "Max-Passw0rd!"
            });
            Assert.True(manager.Succeeded, manager.Error);
            var report = await people.CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Rae", LastName = "Report", WorkEmail = "rae@phase2.test", DateOfJoining = new DateOnly(2025, 3, 3), ReportingManagerId = manager.Value },
                CreateLogin = true, InitialPassword = "Rae-Passw0rd!"
            });
            Assert.True(report.Succeeded, report.Error);
            reportId = report.Value;
        }
        var client = NewClient();
        async Task<string> TokenFor(string email, string password)
        {
            var res = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "phase2", email, password });
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            return (await res.Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        }
        var max = await TokenFor("max@phase2.test", "Max-Passw0rd!");
        var rae = await TokenFor("rae@phase2.test", "Rae-Passw0rd!");
        var hr = await TokenFor("admin@phase2.test", "Passw0rd!x");
        async Task<(HttpStatusCode Code, string Body)> Send(string token, HttpMethod m, string url, object? body = null)
        {
            var res = await CallAsync(client, m, url, token, body ?? (m == HttpMethod.Post ? new { } : null));
            return (res.StatusCode, await res.Content.ReadAsStringAsync());
        }

        // Promotions: the manager may propose for their report; the employee isn't in anyone else's list.
        var promos = await Send(max, HttpMethod.Get, "/api/v1/me/promotions");
        Assert.Equal(HttpStatusCode.OK, promos.Code);
        Assert.Contains("\"canPropose\":true", promos.Body);
        var form = await Send(max, HttpMethod.Get, $"/api/v1/me/promotions/form?employeeId={reportId}");
        Assert.Contains("Rae Report", form.Body);
        Assert.Contains("\"canPropose\":false", (await Send(rae, HttpMethod.Get, "/api/v1/me/promotions")).Body);

        // Improvement plan: the manager drafts it; the employee can't see a draft; HR starts it; the employee acknowledges.
        var created = await Send(max, HttpMethod.Post, "/api/v1/me/pips", new
        {
            employeeId = reportId, startsOn = DateOnly.FromDateTime(DateTime.Today).ToString("yyyy-MM-dd"), endsOn = DateOnly.FromDateTime(DateTime.Today.AddDays(60)).ToString("yyyy-MM-dd"),
            concerns = "Customer tickets are often answered after the agreed two-day window.", support = "Weekly coaching with the team lead.",
            objectives = new[] { new { description = "Answer tickets within two working days", measure = "95% of tickets in the weekly report" } }
        });
        Assert.True(created.Code == HttpStatusCode.OK, created.Body);
        var pipId = System.Text.Json.JsonDocument.Parse(created.Body).RootElement.GetProperty("id").GetInt32();
        var draft = await Send(max, HttpMethod.Get, $"/api/v1/me/pips/{pipId}");
        Assert.Contains("\"status\":\"Draft\"", draft.Body);
        Assert.Contains("\"canEditDraft\":true", draft.Body);
        Assert.Equal(HttpStatusCode.NotFound, (await Send(rae, HttpMethod.Get, $"/api/v1/me/pips/{pipId}")).Code);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(max, HttpMethod.Post, $"/api/v1/me/pips/{pipId}/start")).Code);
        var started = await Send(hr, HttpMethod.Post, $"/api/v1/me/pips/{pipId}/start");
        Assert.True(started.Code == HttpStatusCode.OK, started.Body);
        var raeView = await Send(rae, HttpMethod.Get, $"/api/v1/me/pips/{pipId}");
        Assert.Contains("\"canAcknowledge\":true", raeView.Body);
        Assert.Equal(HttpStatusCode.OK, (await Send(rae, HttpMethod.Post, $"/api/v1/me/pips/{pipId}/acknowledge", new { text = "Understood." })).Code);
        var checkIn = await Send(max, HttpMethod.Post, $"/api/v1/me/pips/{pipId}/check-in", new { progress = "OnTrack", note = "Good first week." });
        Assert.True(checkIn.Code == HttpStatusCode.OK, checkIn.Body);
        Assert.Contains("Good first week.", (await Send(rae, HttpMethod.Get, $"/api/v1/me/pips/{pipId}")).Body);

        // Profile correction: the employee asks, HR sees it pending and approves, the employee's details change.
        Assert.Equal(HttpStatusCode.OK, (await Send(rae, HttpMethod.Get, "/api/v1/me/profile")).Code);
        var asked = await Send(rae, HttpMethod.Post, "/api/v1/me/profile", new { mobilePhone = "9876501234", note = "New number" });
        Assert.True(asked.Code == HttpStatusCode.OK, asked.Body);
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(max, HttpMethod.Get, "/api/v1/hr/profile-requests")).Code);
        var pending = await Send(hr, HttpMethod.Get, "/api/v1/hr/profile-requests");
        Assert.Contains("Rae Report", pending.Body);
        var requestId = System.Text.Json.JsonDocument.Parse(pending.Body).RootElement.GetProperty("items")[0].GetProperty("id").GetInt32();
        Assert.Equal((HttpStatusCode)422, (await Send(hr, HttpMethod.Post, $"/api/v1/hr/profile-requests/{requestId}/reject", new { notes = "" })).Code);
        Assert.Equal(HttpStatusCode.OK, (await Send(hr, HttpMethod.Post, $"/api/v1/hr/profile-requests/{requestId}/approve", new { notes = "Thanks" })).Code);
        Assert.Contains("9876501234", (await Send(rae, HttpMethod.Get, "/api/v1/me/profile")).Body);

        // Salary revisions: the manager's planning list answers (no cycle yet).
        Assert.Equal("[]", (await Send(max, HttpMethod.Get, "/api/v1/me/compensation")).Body);
    }

    [Fact]
    public async Task Mobile_phase3_hr_operations_work_over_the_api_and_are_refused_to_managers()
    {
        int categoryId;
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            int orgId;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
            {
                var plan = await sp.GetRequiredService<AppDbContext>().SubscriptionPlans.Where(p => p.Code == "ENTERPRISE").Select(p => p.Id).SingleAsync();
                var provisioned = await sp.GetRequiredService<IProvisioningService>().ProvisionAsync(new OrganizationRegistrationInput
                {
                    CompanyName = "Phase Three Ltd", Code = "phase3", CompanyEmail = "hr@phase3.test", PlanId = plan,
                    AdminName = "Hari HR", AdminEmail = "admin@phase3.test", AdminPassword = "Passw0rd!x"
                }, startAsTrial: true);
                Assert.True(provisioned.Succeeded, provisioned.Error);
                orgId = provisioned.Value;
            }
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var people = sp.GetRequiredService<Application.CoreHr.IEmployeeService>();
            var manager = await people.CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Mona", LastName = "Manager", WorkEmail = "mona@phase3.test", DateOfJoining = new DateOnly(2024, 1, 8) },
                CreateLogin = true, InitialPassword = "Mona-Passw0rd!"
            });
            Assert.True(manager.Succeeded, manager.Error);
            Assert.True((await people.CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Ravi", LastName = "Report", WorkEmail = "ravi@phase3.test", DateOfJoining = new DateOnly(2025, 3, 3), ReportingManagerId = manager.Value },
                CreateLogin = true, InitialPassword = "Ravi-Passw0rd!"
            })).Succeeded);
            var expenses = sp.GetRequiredService<Application.Payroll.IExpenseService>();
            Assert.True((await expenses.SaveCategoryAsync(null, "Meals", null, false, true)).Succeeded);
            categoryId = (await expenses.CategoriesAsync(true)).Single(c => c.Name == "Meals").Id;
        }
        var client = NewClient();
        async Task<string> TokenFor(string email, string password)
        {
            var res = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "phase3", email, password });
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            return (await res.Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        }
        var hr = await TokenFor("admin@phase3.test", "Passw0rd!x");
        var mona = await TokenFor("mona@phase3.test", "Mona-Passw0rd!");
        var ravi = await TokenFor("ravi@phase3.test", "Ravi-Passw0rd!");
        async Task<(HttpStatusCode Code, string Body)> Send(string token, HttpMethod m, string url, object? body = null)
        {
            var res = await CallAsync(client, m, url, token, body ?? (m == HttpMethod.Post ? new { } : null));
            return (res.StatusCode, await res.Content.ReadAsStringAsync());
        }

        // HR reaches every phase-3 module; a manager without the HR permissions is refused each of them.
        string[] urls = ["/api/v1/hr/expenses", "/api/v1/hr/travel", "/api/v1/hr/selfies", "/api/v1/hr/feedback", "/api/v1/hr/surveys", "/api/v1/hr/assets",
            "/api/v1/hr/onboarding", "/api/v1/hr/exits", "/api/v1/hr/payroll", "/api/v1/hr/org-chart", "/api/v1/hr/analytics"];
        foreach (var url in urls)
        {
            var ok = await Send(hr, HttpMethod.Get, url);
            Assert.True(ok.Code == HttpStatusCode.OK, $"{url} → {(int)ok.Code}: {ok.Body}");
            Assert.Equal(HttpStatusCode.Forbidden, (await Send(mona, HttpMethod.Get, url)).Code);
        }
        var chart = (await Send(hr, HttpMethod.Get, "/api/v1/hr/org-chart")).Body;
        Assert.Contains("Mona Manager", chart);
        Assert.Contains("Ravi Report", chart);
        Assert.Contains("\"headcount\"", (await Send(hr, HttpMethod.Get, "/api/v1/hr/analytics")).Body);

        // Expense claim end to end: employee submits → manager approves → finance approves (direct) → marked paid.
        using (var form = new MultipartFormDataContent())
        {
            form.Add(new StringContent(System.Text.Json.JsonSerializer.Serialize(new { title = "Team lunch", items = new[] { new { categoryId, date = "2026-11-20", description = "Client lunch", amount = 1800m } } })), "claim");
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/v1/me/expenses") { Content = form };
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", ravi);
            var submitted = await client.SendAsync(req);
            Assert.True(submitted.StatusCode == HttpStatusCode.OK, await submitted.Content.ReadAsStringAsync());
            var claimId = (await submitted.Content.ReadFromJsonAsync<Dictionary<string, int>>())!["id"];
            Assert.Equal(HttpStatusCode.OK, (await Send(mona, HttpMethod.Post, $"/api/v1/me/expenses/review/{claimId}", new { approve = true })).Code);
            Assert.Contains($"\"id\":{claimId}", (await Send(hr, HttpMethod.Get, "/api/v1/hr/expenses?tab=awaiting")).Body);
            var approved = await Send(hr, HttpMethod.Post, $"/api/v1/hr/expenses/{claimId}/approve", new { payout = "Direct", notes = "OK" });
            Assert.True(approved.Code == HttpStatusCode.OK, approved.Body);
            var paid = await Send(hr, HttpMethod.Post, $"/api/v1/hr/expenses/{claimId}/paid", new { paidOn = "2026-11-25", reference = "UTR123" });
            Assert.True(paid.Code == HttpStatusCode.OK, paid.Body);
            Assert.Contains("\"status\":\"Paid\"", (await Send(hr, HttpMethod.Get, $"/api/v1/hr/expenses/{claimId}")).Body);
        }
    }

    [Fact]
    public async Task Mobile_phase4_admin_lookups_and_support_tickets_work_over_the_api()
    {
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            int orgId;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
                orgId = await sp.GetRequiredService<AppDbContext>().Organizations.Where(o => o.Code == "acme").Select(o => o.Id).SingleAsync();
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var created = await sp.GetRequiredService<Application.CoreHr.IEmployeeService>().CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Ed", LastName = "Employee", WorkEmail = "ed4@acme.test", DateOfJoining = new DateOnly(2026, 2, 2) },
                CreateLogin = true, InitialPassword = "Ed4-Passw0rd!"
            });
            Assert.True(created.Succeeded || created.Error!.Contains("already"), created.Error);
        }
        var client = NewClient();
        async Task<string> TokenFor(string email, string password) =>
            (await (await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email, password })).Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        var admin = await TokenFor("admin@acme.test", "Passw0rd!x");
        var employee = await TokenFor("ed4@acme.test", "Ed4-Passw0rd!");
        async Task<(HttpStatusCode Code, string Body)> Send(string token, HttpMethod m, string url, object? body = null)
        {
            var res = await CallAsync(client, m, url, token, body ?? (m == HttpMethod.Post ? new { } : null));
            return (res.StatusCode, await res.Content.ReadAsStringAsync());
        }

        Assert.Contains("Acme Corp", (await Send(admin, HttpMethod.Get, "/api/v1/admin/profile")).Body);
        Assert.Contains("admin@acme.test", (await Send(admin, HttpMethod.Get, "/api/v1/admin/users")).Body);
        Assert.Contains("\"planName\"", (await Send(admin, HttpMethod.Get, "/api/v1/admin/subscription")).Body);
        Assert.Contains("\"items\"", (await Send(admin, HttpMethod.Get, "/api/v1/admin/audit")).Body);
        Assert.Equal(HttpStatusCode.OK, (await Send(admin, HttpMethod.Get, "/api/v1/admin/billing")).Code);
        foreach (var url in new[] { "/api/v1/admin/profile", "/api/v1/admin/users", "/api/v1/admin/subscription", "/api/v1/admin/audit", "/api/v1/admin/billing", "/api/v1/admin/support" })
            Assert.Equal(HttpStatusCode.Forbidden, (await Send(employee, HttpMethod.Get, url)).Code);

        // Support ticket: raise, read, reply, close, reopen.
        var raised = await Send(admin, HttpMethod.Post, "/api/v1/admin/support", new { subject = "Payslip PDF looks cut off", category = "Payroll", priority = "Normal", body = "The last column of the payslip PDF is cut off on A4." });
        Assert.True(raised.Code == HttpStatusCode.OK, raised.Body);
        var ticketId = System.Text.Json.JsonDocument.Parse(raised.Body).RootElement.GetProperty("id").GetInt32();
        Assert.Contains("cut off on A4", (await Send(admin, HttpMethod.Get, $"/api/v1/admin/support/{ticketId}")).Body);
        Assert.Equal(HttpStatusCode.OK, (await Send(admin, HttpMethod.Post, $"/api/v1/admin/support/{ticketId}/reply", new { body = "Also happens on Letter size." })).Code);
        Assert.Equal(HttpStatusCode.OK, (await Send(admin, HttpMethod.Post, $"/api/v1/admin/support/{ticketId}/close")).Code);
        Assert.Contains("\"status\":\"Closed\"", (await Send(admin, HttpMethod.Get, $"/api/v1/admin/support/{ticketId}")).Body);
        Assert.Equal(HttpStatusCode.OK, (await Send(admin, HttpMethod.Post, $"/api/v1/admin/support/{ticketId}/reopen")).Code);
        Assert.Contains($"\"id\":{ticketId}", (await Send(admin, HttpMethod.Get, "/api/v1/admin/support")).Body);
    }

    [Fact]
    public async Task Pages_api_and_static_files_are_compressed_for_clients_that_accept_it()
    {
        var client = _factory.CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });
        foreach (var (url, encoding) in new[] { ("/login", "br"), ("/css/app.css", "br"), ("/api/v1/ping", "gzip") })
        {
            var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.AcceptEncoding.ParseAdd(encoding == "br" ? "br, gzip" : "gzip");
            var res = await client.SendAsync(req);
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            // The ping body is tiny (below the size where compressing pays off), so only check pages and CSS strictly.
            if (url != "/api/v1/ping") Assert.Contains(encoding, res.Content.Headers.ContentEncoding);
        }
    }

    [Fact]
    public async Task Every_notification_is_pushed_to_the_users_signed_in_phones()
    {
        int orgId, userId;
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
                orgId = await sp.GetRequiredService<AppDbContext>().Organizations.Where(o => o.Code == "acme").Select(o => o.Id).SingleAsync();
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var created = await sp.GetRequiredService<Application.CoreHr.IEmployeeService>().CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Pia", LastName = "Push", WorkEmail = "pia@acme.test", DateOfJoining = new DateOnly(2026, 2, 2) },
                CreateLogin = true, InitialPassword = "Pia-Passw0rd!"
            });
            Assert.True(created.Succeeded, created.Error);
            userId = await sp.GetRequiredService<AppDbContext>().Users.Where(u => u.Email == "pia@acme.test").Select(u => u.Id).SingleAsync();
        }
        var client = NewClient();
        async Task<string> SignIn() =>
            (await (await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email = "pia@acme.test", password = "Pia-Passw0rd!", deviceName = "Pixel", platform = "android" }))
                .Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        var phone = await SignIn();
        var tablet = await SignIn();
        var registered = await CallAsync(client, HttpMethod.Put, "/api/v1/me/push-token", phone, new { token = "fcm-phone" });
        Assert.True(registered.StatusCode == HttpStatusCode.OK, await registered.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Put, "/api/v1/me/push-token", tablet, new { token = "fcm-tablet" })).StatusCode);

        async Task<int> Notify(string title)
        {
            using var scope = _factory.Services.CreateScope();
            var sp = scope.ServiceProvider;
            using (sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId))
            {
                sp.GetRequiredService<Application.Time.INotificationService>().Queue([userId], title, "Your casual leave was approved.", "/me/leave");
                await sp.GetRequiredService<AppDbContext>().SaveChangesAsync();
            }
            using var platform = sp.GetRequiredService<ICurrentContext>().BeginPlatformScope();
            return await sp.GetRequiredService<Application.Engagement.IPushDispatcher>().RunAsync();
        }

        // Both phones get it, with the link to open, styled as an approved attendance/leave update.
        Assert.Equal(2, await Notify("Leave approved"));
        var pushed = _factory.Push.Sent.Where(m => m.Title == "✅ Leave approved").ToList();
        Assert.Equal(["fcm-phone", "fcm-tablet"], pushed.Select(m => m.Token).Order());
        Assert.All(pushed, m => { Assert.Equal("/me/leave", m.Data["link"]); Assert.Equal(Application.Engagement.PushStyle.Attendance, m.Channel); });

        // Every kind of event gets its own channel and marker.
        var style = Application.Engagement.PushStyle.For;
        Assert.Equal(("hrms-action", "⏳"), (style("Overtime claim", "/me/approvals").Channel, style("Overtime claim", "/me/approvals").Emoji));
        Assert.Equal(("hrms-money", "💰"), (style("Payslip available", "/me/payslips").Channel, style("Payslip available", "/me/payslips").Emoji));
        Assert.Equal(("hrms-attendance", "❌"), (style("Correction not approved", "/me/attendance").Channel, style("Correction not approved", "/me/attendance").Emoji));
        Assert.Equal(("hrms-people", "📣"), (style("Announcement: Diwali party", "/me/wall/post/4").Channel, style("Announcement: Diwali party", "/me/wall/post/4").Emoji));
        Assert.Equal("default", style("Letter to sign", "/me/sign/3").Sound);

        // A phone whose app was uninstalled loses its token; a signed-out phone gets nothing.
        _factory.Push.Dead.Add("fcm-tablet");
        Assert.Equal(1, await Notify("Second"));
        Assert.Equal(1, await Notify("Third")); // the dead token is gone, only the phone is tried
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Put, "/api/v1/me/push-token", phone, new { token = "" })).StatusCode);
        Assert.Equal(0, await Notify("Fourth"));
    }

    [Fact]
    public async Task Employee_requests_an_attendance_correction_and_hr_approves_it_from_the_app()
    {
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            int orgId;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
                orgId = await sp.GetRequiredService<AppDbContext>().Organizations.Where(o => o.Code == "acme").Select(o => o.Id).SingleAsync();
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var created = await sp.GetRequiredService<Application.CoreHr.IEmployeeService>().CreateAsync(new Application.CoreHr.EmployeeCreateInput
            {
                Employment = new Application.CoreHr.EmploymentInput { FirstName = "Rita", LastName = "Reg", WorkEmail = "rita@acme.test", DateOfJoining = new DateOnly(2026, 2, 2) },
                CreateLogin = true, InitialPassword = "Rita-Passw0rd!"
            });
            Assert.True(created.Succeeded, created.Error);
            // Skip the first-sign-in password change so the web part of the test can use the portal directly.
            var db = sp.GetRequiredService<AppDbContext>();
            var ritaUser = await db.Users.SingleAsync(u => u.Email == "rita@acme.test");
            ritaUser.MustChangePassword = false;
            await db.SaveChangesAsync();
        }
        var client = NewClient();
        async Task<string> Token(string email, string password) =>
            (await (await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email, password })).Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        var rita = await Token("rita@acme.test", "Rita-Passw0rd!");
        var hr = await Token("admin@acme.test", "Passw0rd!x");
        async Task<(HttpStatusCode Code, string Body)> Send(string token, HttpMethod m, string url, object? body = null)
        {
            var res = await CallAsync(client, m, url, token, body);
            return (res.StatusCode, await res.Content.ReadAsStringAsync());
        }

        // Rita forgot to clock in yesterday and asks for a correction; a second request for the same day and a future day are refused.
        var day = DateOnly.FromDateTime(DateTime.UtcNow.AddMinutes(330)).AddDays(-1);
        var asked = await Send(rita, HttpMethod.Post, "/api/v1/me/attendance/regularizations", new { date = day.ToString("yyyy-MM-dd"), inTime = "09:30", outTime = "18:00", reason = "Forgot to clock in, phone was off." });
        Assert.True(asked.Code == HttpStatusCode.OK, asked.Body);
        var id = JsonDocument.Parse(asked.Body).RootElement.GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await Send(rita, HttpMethod.Post, "/api/v1/me/attendance/regularizations", new { date = day.ToString("yyyy-MM-dd"), inTime = "10:00", reason = "Again please" })).Code);
        Assert.Equal(HttpStatusCode.UnprocessableEntity, (await Send(rita, HttpMethod.Post, "/api/v1/me/attendance/regularizations", new { date = day.AddDays(3).ToString("yyyy-MM-dd"), inTime = "10:00", reason = "Future day" })).Code);
        Assert.Contains("\"status\":\"Pending\"", (await Send(rita, HttpMethod.Get, "/api/v1/me/attendance/regularizations")).Body);

        // No manager, so it is HR's: it shows in HR's approvals and HR approves it. Rita can't approve her own.
        Assert.Contains($"\"id\":{id}", (await Send(hr, HttpMethod.Get, "/api/v1/approvals?scope=all")).Body);
        Assert.NotEqual(HttpStatusCode.OK, (await Send(rita, HttpMethod.Post, $"/api/v1/approvals/regularizations/{id}/approve", new { })).Code);
        var approved = await Send(hr, HttpMethod.Post, $"/api/v1/approvals/regularizations/{id}/approve", new { });
        Assert.True(approved.Code == HttpStatusCode.OK, approved.Body);

        // The day is now regularized with 8.5 hours, and Rita is told.
        using var month = JsonDocument.Parse((await Send(rita, HttpMethod.Get, $"/api/v1/me/attendance/month?year={day.Year}&month={day.Month}")).Body);
        var d = month.RootElement.GetProperty("days").EnumerateArray().Single(x => x.GetProperty("date").GetString()!.StartsWith(day.ToString("yyyy-MM-dd")));
        Assert.True(d.GetProperty("isRegularized").GetBoolean());
        Assert.Equal(510, d.GetProperty("workedMinutes").GetInt32());
        Assert.Contains("\"status\":\"Approved\"", (await Send(rita, HttpMethod.Get, "/api/v1/me/attendance/regularizations")).Body);
        Assert.Contains("Attendance corrected", (await Send(rita, HttpMethod.Get, "/api/v1/me/notifications?page=1")).Body);

        // Web portal: Rita raises one from "My attendance"; HR sees it under Attendance → Correction requests and rejects it there.
        var web = NewClient();
        var login = await web.PostAsync("/login", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["CompanyCode"] = "acme", ["Email"] = "rita@acme.test", ["Password"] = "Rita-Passw0rd!", ["__RequestVerificationToken"] = await AntiforgeryTokenAsync(web, "/login")
        }));
        Assert.Equal(HttpStatusCode.Redirect, login.StatusCode);
        var earlier = day.AddDays(-1);
        var probe = await web.GetAsync($"/me/attendance?year={earlier.Year}&month={earlier.Month}");
        Assert.True(probe.StatusCode == HttpStatusCode.OK, $"login → {login.Headers.Location}; attendance → {(int)probe.StatusCode} {probe.Headers.Location}");
        var page = await web.GetStringAsync($"/me/attendance?year={earlier.Year}&month={earlier.Month}");
        Assert.Contains("data-bs-target=\"#corrModal\"", page);
        var posted = await web.PostAsync("/me/attendance/requestcorrection", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["Date"] = earlier.ToString("yyyy-MM-dd"), ["Status"] = "HalfDay", ["InTime"] = "10:00", ["OutTime"] = "14:00", ["Reason"] = "Doctor visit in the afternoon",
            ["__RequestVerificationToken"] = await AntiforgeryTokenAsync(web, "/me/attendance")
        }));
        Assert.Equal(HttpStatusCode.Redirect, posted.StatusCode);
        Assert.Contains("Correction pending", await web.GetStringAsync($"/me/attendance?year={earlier.Year}&month={earlier.Month}"));

        var hrWeb = await TenantClientAsync();
        var hrPage = await hrWeb.GetStringAsync("/org/attendance");
        Assert.Contains("Doctor visit in the afternoon", hrPage);
        var webId = (await Send(rita, HttpMethod.Get, "/api/v1/me/attendance/regularizations")).Body;
        var pendingId = JsonDocument.Parse(webId).RootElement.EnumerateArray().First(x => x.GetProperty("status").GetString() == "Pending").GetProperty("id").GetInt32();
        var rejected = await hrWeb.PostAsync($"/org/attendance/correction?id={pendingId}&approve=false", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["notes"] = "Please apply half-day leave instead", ["__RequestVerificationToken"] = await AntiforgeryTokenAsync(hrWeb, "/org/attendance")
        }));
        Assert.Equal(HttpStatusCode.Redirect, rejected.StatusCode);
        var afterReject = (await Send(rita, HttpMethod.Get, "/api/v1/me/attendance/regularizations")).Body;
        Assert.True(afterReject.Contains("\"status\":\"Rejected\""), afterReject[..Math.Min(1500, afterReject.Length)]);
    }

    [Fact]
    public async Task Api_rate_limit_is_per_user_not_shared_by_everyone_on_one_network()
    {
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            int orgId;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
                orgId = await sp.GetRequiredService<AppDbContext>().Organizations.Where(o => o.Code == "acme").Select(o => o.Id).SingleAsync();
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            foreach (var (first, email) in new[] { ("Lia", "lia@acme.test"), ("Bo", "busy@acme.test") })
            {
                var created = await sp.GetRequiredService<Application.CoreHr.IEmployeeService>().CreateAsync(new Application.CoreHr.EmployeeCreateInput
                {
                    Employment = new Application.CoreHr.EmploymentInput { FirstName = first, LastName = "Limit", WorkEmail = email, DateOfJoining = new DateOnly(2026, 2, 2) },
                    CreateLogin = true, InitialPassword = "Lia-Passw0rd!"
                });
                Assert.True(created.Succeeded || created.Error!.Contains("already"), created.Error);
            }
        }
        var client = NewClient();
        async Task<string> TokenFor(string email, string password) =>
            (await (await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email, password })).Content.ReadFromJsonAsync<Dictionary<string, object>>())!["accessToken"].ToString()!;
        var busy = await TokenFor("busy@acme.test", "Lia-Passw0rd!");
        var colleague = await TokenFor("lia@acme.test", "Lia-Passw0rd!");

        // One user uses up their allowance (120 a minute)…
        HttpStatusCode last = HttpStatusCode.OK;
        for (var i = 0; i < 125 && last != HttpStatusCode.TooManyRequests; i++)
            last = (await CallAsync(client, HttpMethod.Get, "/api/v1/me/attendance/today", busy)).StatusCode;
        Assert.Equal(HttpStatusCode.TooManyRequests, last);
        // …and a colleague on the same network address is not affected.
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Get, "/api/v1/me", colleague)).StatusCode);
    }

    [Fact]
    public async Task Mobile_forgot_password_api_never_reveals_accounts_and_emails_a_working_link()
    {
        var client = NewClient();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/v1/ping")).StatusCode);

        var before = _factory.Email.Sent.Count;
        var known = await client.PostAsJsonAsync("/api/v1/auth/forgot-password", new { companyCode = "ACME", email = "admin@acme.test" });
        var unknown = await client.PostAsJsonAsync("/api/v1/auth/forgot-password", new { companyCode = "acme", email = "nobody@acme.test" });
        var wrongCompany = await client.PostAsJsonAsync("/api/v1/auth/forgot-password", new { companyCode = "nope", email = "admin@acme.test" });
        Assert.Equal(HttpStatusCode.Accepted, known.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.Accepted, wrongCompany.StatusCode);
        var body = await known.Content.ReadAsStringAsync();
        Assert.Equal(body, await unknown.Content.ReadAsStringAsync());
        Assert.Equal(body, await wrongCompany.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/v1/auth/forgot-password", new { companyCode = "acme", email = "not-an-email" })).StatusCode);

        // Exactly one email, to the real account, with a single-use link that opens the reset page.
        var sent = _factory.Email.Sent.Skip(before).ToList();
        var mail = Assert.Single(sent);
        Assert.Equal("admin@acme.test", mail.To);
        var token = Regex.Match(mail.HtmlBody, @"reset-password\?token=([A-Za-z0-9_\-]+)").Groups[1].Value;
        Assert.True(token.Length >= 40);
        var page = await client.GetAsync($"/reset-password?token={token}");
        Assert.Equal(HttpStatusCode.OK, page.StatusCode);
        Assert.Contains("NewPassword", await page.Content.ReadAsStringAsync());
        Assert.DoesNotContain("NewPassword", await (await client.GetAsync("/reset-password?token=forged-token")).Content.ReadAsStringAsync());
    }

    private static async Task<HttpResponseMessage> CallAsync(HttpClient client, HttpMethod method, string url, string token, object? body = null)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        if (body is not null) req.Content = JsonContent.Create(body);
        return await client.SendAsync(req);
    }

    [Fact]
    public async Task Mobile_app_api_sessions_home_summary_and_role_checks()
    {
        var client = NewClient();

        // Sign-in returns a refresh token; refreshing rotates it and the old one stops working.
        var signIn = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email = "admin@acme.test", password = "Passw0rd!x", deviceName = "Test phone", platform = "android" });
        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        var first = (await signIn.Content.ReadFromJsonAsync<Dictionary<string, object>>())!;
        var refresh1 = first["refreshToken"].ToString()!;
        var refreshed = await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = refresh1 });
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var second = (await refreshed.Content.ReadFromJsonAsync<Dictionary<string, object>>())!;
        var token = second["accessToken"].ToString()!;
        Assert.NotEqual(refresh1, second["refreshToken"].ToString());
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = "not-a-token" })).StatusCode);

        // Home summary: organization, permissions, badges.
        var me = await (await CallAsync(client, HttpMethod.Get, "/api/v1/me", token)).Content.ReadAsStringAsync();
        Assert.Contains("\"badges\"", me);
        Assert.Contains("\"brandColor\"", me);
        Assert.Contains("org.dashboard.view", me);

        // The admin can use the HR endpoints and approvals; the device list shows this phone as current.
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Get, "/api/v1/hr/dashboard", token)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Get, "/api/v1/hr/employees", token)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await CallAsync(client, HttpMethod.Get, "/api/v1/approvals?scope=all", token)).StatusCode);
        var devices = await (await CallAsync(client, HttpMethod.Get, "/api/v1/me/sessions", token)).Content.ReadAsStringAsync();
        Assert.Contains("\"isCurrent\":true", devices);
        Assert.Contains("Test phone", devices);

        // A plain employee: self-service works, HR endpoints are refused.
        using (var scope = _factory.Services.CreateScope())
        {
            var sp = scope.ServiceProvider;
            int orgId;
            using (sp.GetRequiredService<ICurrentContext>().BeginPlatformScope())
                orgId = await sp.GetRequiredService<AppDbContext>().Organizations.Where(o => o.Code == "acme").Select(o => o.Id).SingleAsync();
            using var org = sp.GetRequiredService<ICurrentContext>().BeginOrganizationScope(orgId);
            var employees = sp.GetRequiredService<Application.CoreHr.IEmployeeService>();
            if (await employees.GetMyEmployeeIdAsync() is null || true)
            {
                var created = await employees.CreateAsync(new Application.CoreHr.EmployeeCreateInput
                {
                    Employment = new Application.CoreHr.EmploymentInput { FirstName = "Eli", LastName = "Employee", WorkEmail = "eli@acme.test", DateOfJoining = new DateOnly(2026, 1, 5) },
                    CreateLogin = true, InitialPassword = "Eli-Passw0rd!"
                });
                Assert.True(created.Succeeded || created.Error!.Contains("already"), created.Error);
            }
        }
        var eliSignIn = await client.PostAsJsonAsync("/api/v1/auth/token", new { companyCode = "acme", email = "eli@acme.test", password = "Eli-Passw0rd!" });
        Assert.Equal(HttpStatusCode.OK, eliSignIn.StatusCode);
        var eli = (await eliSignIn.Content.ReadFromJsonAsync<Dictionary<string, object>>())!;
        Assert.Equal("True", eli["mustChangePassword"].ToString(), ignoreCase: true);
        var eliToken = eli["accessToken"].ToString()!;
        var eliMe = await (await CallAsync(client, HttpMethod.Get, "/api/v1/me", eliToken)).Content.ReadAsStringAsync();
        Assert.Contains("\"employee\":{", eliMe);
        Assert.Equal(HttpStatusCode.Forbidden, (await CallAsync(client, HttpMethod.Get, "/api/v1/hr/dashboard", eliToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await CallAsync(client, HttpMethod.Get, "/api/v1/hr/employees", eliToken)).StatusCode);
        var eliApprovals = await (await CallAsync(client, HttpMethod.Get, "/api/v1/approvals?scope=all", eliToken)).Content.ReadAsStringAsync();
        Assert.Contains("\"scope\":\"mine\"", eliApprovals); // not HR: never the org-wide list

        // Changing the password keeps this device signed in with new tokens; the old refresh token stops working.
        var changed = await CallAsync(client, HttpMethod.Post, "/api/v1/me/password", eliToken,
            new { currentPassword = "Eli-Passw0rd!", newPassword = "Eli-N3w-Passw0rd!", refreshToken = eli["refreshToken"].ToString() });
        Assert.Equal(HttpStatusCode.OK, changed.StatusCode);
        var afterChange = (await changed.Content.ReadFromJsonAsync<Dictionary<string, object>>())!;
        Assert.False(string.IsNullOrEmpty(afterChange["refreshToken"].ToString()));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = eli["refreshToken"].ToString() })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = afterChange["refreshToken"].ToString() })).StatusCode);

        // Sign out.
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/v1/auth/logout", new { refreshToken = second["refreshToken"].ToString() })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync("/api/v1/auth/refresh", new { refreshToken = second["refreshToken"].ToString() })).StatusCode);
    }
}
