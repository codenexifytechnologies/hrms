using System.Threading.RateLimiting;
using Codenexify.HRMS.Application;
using Codenexify.HRMS.Application.Abstractions;
using Codenexify.HRMS.Infrastructure;
using Codenexify.HRMS.Infrastructure.Persistence;
using Codenexify.HRMS.Web.Security;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

builder.Services.AddApplication();
builder.Services.AddInfrastructure(config, runBackgroundJobs: config.GetValue("BackgroundJobs:Enabled", true));
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<HttpCurrentContext>();
builder.Services.AddScoped<ICurrentContext>(sp => sp.GetRequiredService<HttpCurrentContext>());

// Keys persist on disk so cookies and protected secrets (TOTP keys) survive restarts / app-pool recycles.
var keysPath = config["DataProtection:KeysPath"] ?? Path.Combine(builder.Environment.ContentRootPath, "App_Data", "keys");
builder.Services.AddDataProtection().SetApplicationName("Codenexify.HRMS").PersistKeysToFileSystem(new DirectoryInfo(keysPath));

builder.Services.AddHrmsAuthentication(config, builder.Environment);

builder.Services.AddControllersWithViews(o =>
{
    o.Filters.Add(new AutoValidateAntiforgeryTokenAttribute());
    o.Filters.Add<MustChangePasswordFilter>();
})
// API clients get enum names ("Announcement"), not numbers; numbers are still accepted on input.
.AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new System.Text.Json.Serialization.JsonStringEnumConverter()));
builder.Services.AddAntiforgery(o =>
{
    o.Cookie.Name = "cnx.af";
    o.HeaderName = "X-CSRF-TOKEN";
    o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
});

// Browser origins allowed to call the API (e.g. the mobile app's web preview, http://localhost:8081). Native apps don't
// need this. Bearer tokens only: no cookies are allowed cross-origin, so the web portal's sessions can't be used from them.
var mobileWebOrigins = config.GetSection("Cors:MobileWebOrigins").Get<string[]>() ?? [];
if (mobileWebOrigins.Length > 0)
    builder.Services.AddCors(o => o.AddPolicy("mobile-web", p => p.WithOrigins(mobileWebOrigins).AllowAnyHeader().WithMethods("GET", "POST", "PUT", "DELETE")));

builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // API callers (the mobile app) get a JSON answer, not the website's HTML error page (which, re-executed for a
    // bearer-token caller, even redirected to the sign-in page).
    o.OnRejected = async (ctx, ct) =>
    {
        if (!ctx.HttpContext.Request.Path.StartsWithSegments("/api")) return;
        if (ctx.HttpContext.Features.Get<Microsoft.AspNetCore.Diagnostics.IStatusCodePagesFeature>() is { } pages) pages.Enabled = false;
        if (ctx.Lease.TryGetMetadata(System.Threading.RateLimiting.MetadataName.RetryAfter, out var retry))
            ctx.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(retry.TotalSeconds)).ToString(System.Globalization.CultureInfo.InvariantCulture);
        await ctx.HttpContext.Response.WriteAsJsonAsync(new { status = 429, title = "Too many requests", detail = "Too many requests. Please wait a minute and try again." }, ct);
    };
    // Password sign-ins per IP per minute (RateLimiting:LoginPerMinute; default 10).
    var loginPerMinute = Math.Max(1, config.GetValue("RateLimiting:LoginPerMinute", 10));
    o.AddPolicy("login", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = loginPerMinute, Window = TimeSpan.FromMinutes(1) }));
    // Mobile session renewals: refresh tokens are long random values (nothing to guess), and many phones can share one
    // office IP, so this is looser than password sign-in.
    o.AddPolicy("refresh", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = Math.Max(30, loginPerMinute), Window = TimeSpan.FromMinutes(1) }));
    // New hires' secure welcome link (no sign-in): enough for a form and several uploads, too few to guess tokens.
    o.AddPolicy("preboarding", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 40, Window = TimeSpan.FromMinutes(1) }));
    // Per signed-in user (organization + user id: names aren't unique), else per IP.
    o.AddPolicy("api", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.User.Identity?.IsAuthenticated == true && ctx.User.GetUserId() is int uid
            ? $"u:{ctx.User.FindFirst(Codenexify.HRMS.Web.Security.ClaimNames.OrganizationId)?.Value}:{uid}"
            : ctx.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 120, Window = TimeSpan.FromMinutes(1) }));
});

// Compress pages, JSON (the mobile API) and CSS/JS: typically 70–85% fewer bytes, which is most of the wait on mobile
// networks. Brotli for browsers, gzip for everything else (Android's HTTP client asks for gzip on its own). Fastest level:
// on small dynamic responses the CPU cost of a higher level outweighs the extra saving. Pages stay BREACH-safe: their
// antiforgery tokens are re-encrypted with a fresh random IV on every response.
builder.Services.AddResponseCompression(o =>
{
    o.EnableForHttps = true;
    o.Providers.Add<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProvider>();
    o.Providers.Add<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProvider>();
    o.MimeTypes = Microsoft.AspNetCore.ResponseCompression.ResponseCompressionDefaults.MimeTypes
        .Concat(["image/svg+xml", "application/manifest+json", "application/problem+json"]);
});
builder.Services.Configure<Microsoft.AspNetCore.ResponseCompression.BrotliCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Fastest);
builder.Services.Configure<Microsoft.AspNetCore.ResponseCompression.GzipCompressionProviderOptions>(o => o.Level = System.IO.Compression.CompressionLevel.Fastest);

builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});

var app = builder.Build();

// Database:SeedOnStartup=false is only for hosts that build and seed the database themselves (integration tests).
if (config.GetValue("Database:SeedOnStartup", true))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (config.GetValue("Database:AutoMigrate", true))
    {
        await db.Database.MigrateAsync();
    }
    else
    {
        // DBAs deploy the schema with the scripts in /database; refuse to run against an older schema.
        var pending = (await db.Database.GetPendingMigrationsAsync()).ToList();
        if (pending.Count > 0)
            throw new InvalidOperationException(
                $"The database is missing {pending.Count} migration(s): {string.Join(", ", pending)}. " +
                "Run database/000_FullDatabase.sql (or the numbered scripts) against it, or set Database__AutoMigrate=true.");
    }
    // Starting data (features, permissions, plans, statutory rates, first Super Admin, policy drafts). Data only, idempotent.
    await scope.ServiceProvider.GetRequiredService<DbSeeder>().SeedAsync();
}

app.UseForwardedHeaders();
if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error");
    app.UseHsts();
}
app.UseStatusCodePagesWithReExecute("/error/{0}");
app.UseHttpsRedirection();
app.UseResponseCompression();

app.Use(async (ctx, next) =>
{
    var h = ctx.Response.Headers;
    h["X-Content-Type-Options"] = "nosniff";
    h["X-Frame-Options"] = "DENY";
    h["Referrer-Policy"] = "strict-origin-when-cross-origin";
    // Location only on self-service (clock-in) and HR's office-location setup pages.
    var geo = ctx.Request.Path.StartsWithSegments("/me") || ctx.Request.Path.StartsWithSegments("/org/attendance/locations");
    // Camera only on self-service pages (selfie clock-in).
    var camera = ctx.Request.Path.StartsWithSegments("/me");
    h["Permissions-Policy"] = $"camera={(camera ? "(self)" : "()")}, microphone=(), geolocation={(geo ? "(self)" : "()")}";
    // Only the organization payment page may load Razorpay Checkout (its script, frames and API calls).
    var checkout = ctx.Request.Path.StartsWithSegments("/org/billing");
    var rzpScript = checkout ? " https://checkout.razorpay.com" : "";
    var rzpFrame = checkout ? "frame-src https://api.razorpay.com https://checkout.razorpay.com; " : "";
    var rzpConnect = checkout ? " https://api.razorpay.com https://lumberjack.razorpay.com" : "";
    h["Content-Security-Policy"] =
        $"default-src 'self'; script-src 'self' https://cdn.jsdelivr.net https://code.jquery.com{rzpScript}; " +
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; " +
        "font-src 'self' https://cdn.jsdelivr.net https://fonts.gstatic.com; img-src 'self' data: https:; " +
        $"{rzpFrame}connect-src 'self'{rzpConnect}; frame-ancestors 'none'; form-action 'self'; base-uri 'self'";
    await next();
});

var contentTypes = new Microsoft.AspNetCore.StaticFiles.FileExtensionContentTypeProvider();
contentTypes.Mappings[".webmanifest"] = "application/manifest+json";
app.UseStaticFiles(new StaticFileOptions
{
    ContentTypeProvider = contentTypes,
    // Let browsers keep CSS/JS/images instead of asking again on every page. Files linked with asp-append-version
    // carry ?v=<content hash>, so they can be cached for a year: a changed file gets a new URL.
    OnPrepareResponse = ctx =>
    {
        var versioned = ctx.Context.Request.Query.ContainsKey("v");
        ctx.Context.Response.Headers.CacheControl = versioned ? "public, max-age=31536000, immutable" : "public, max-age=604800";
    }
});
app.UseMiddleware<Codenexify.HRMS.Web.Security.MaintenanceMiddleware>();
app.UseRouting();
if (mobileWebOrigins.Length > 0) app.UseCors("mobile-web");
app.UseAuthentication();
// After authentication, so per-user limits ("api") see who is calling; before it, every caller looked anonymous and
// everyone behind one office IP shared a single allowance. Sign-in limits are per IP either way.
app.UseRateLimiter();
app.UseMiddleware<Codenexify.HRMS.Web.Security.SupportSessionMiddleware>();
app.UseAuthorization();

app.MapAreaControllerRoute("superadmin", "SuperAdmin", "superadmin/{controller=Dashboard}/{action=Index}/{id?}");
app.MapAreaControllerRoute("orgadmin", "OrgAdmin", "org/{controller=Dashboard}/{action=Index}/{id?}");
app.MapAreaControllerRoute("employee", "Employee", "me/{controller=Home}/{action=Index}/{id?}");
app.MapControllers();
app.MapControllerRoute("default", "{controller=Home}/{action=Index}/{id?}");

app.Run();

public partial class Program;
