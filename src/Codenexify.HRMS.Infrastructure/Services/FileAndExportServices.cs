using System.Text.RegularExpressions;
using ClosedXML.Excel;
using Codenexify.HRMS.Application.Abstractions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace Codenexify.HRMS.Infrastructure.Services;

/// <summary>
/// Stores tenant files on local disk outside the web root (served only through authorized controllers).
/// Keys look like "{orgId}/{yyyy}/{MM}/{guid}.ext"; they are generated here and validated on every read.
/// </summary>
public sealed partial class LocalFileStorage : IFileStorage
{
    private readonly string _root;

    /// <summary>Absolute folder holding every uploaded file (used by the Control Center data reset).</summary>
    public string Root => _root;

    public LocalFileStorage(IConfiguration config, IHostEnvironment env)
        : this(config["Storage:LocalRoot"] ?? Path.Combine(env.ContentRootPath, "App_Data", "uploads")) { }

    public LocalFileStorage(string root)
    {
        _root = Path.GetFullPath(root);
        Directory.CreateDirectory(_root);
    }

    public async Task<string> SaveAsync(int organizationId, Stream content, string extension, CancellationToken ct = default)
    {
        if (!ExtensionRegex().IsMatch(extension)) throw new ArgumentException("Invalid file extension.", nameof(extension));
        var now = DateTime.UtcNow;
        var key = $"{organizationId}/{now:yyyy}/{now:MM}/{Guid.NewGuid():N}{extension.ToLowerInvariant()}";
        var path = PathFor(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await using var file = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None);
        await content.CopyToAsync(file, ct);
        return key;
    }

    public Task<Stream?> OpenReadAsync(string key, CancellationToken ct = default)
    {
        var path = PathFor(key);
        return Task.FromResult<Stream?>(File.Exists(path) ? new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read) : null);
    }

    public Task DeleteAsync(string key, CancellationToken ct = default)
    {
        var path = PathFor(key);
        if (File.Exists(path)) File.Delete(path);
        return Task.CompletedTask;
    }

    private string PathFor(string key)
    {
        if (!KeyRegex().IsMatch(key)) throw new ArgumentException("Invalid storage key.", nameof(key));
        var full = Path.GetFullPath(Path.Combine(_root, key.Replace('/', Path.DirectorySeparatorChar)));
        if (!full.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Storage key escapes the storage root.", nameof(key));
        return full;
    }

    [GeneratedRegex(@"^\d+/\d{4}/\d{2}/[0-9a-f]{32}\.[a-z0-9]{1,5}$")]
    private static partial Regex KeyRegex();

    [GeneratedRegex(@"^\.[A-Za-z0-9]{1,5}$")]
    private static partial Regex ExtensionRegex();
}

public sealed class ClosedXmlExporter : IExcelExporter
{
    public byte[] Export(string sheetName, IReadOnlyList<string> headers, IEnumerable<IReadOnlyList<object?>> rows)
    {
        using var wb = new XLWorkbook();
        var ws = wb.Worksheets.Add(sheetName);
        for (var c = 0; c < headers.Count; c++) ws.Cell(1, c + 1).Value = headers[c];
        var header = ws.Range(1, 1, 1, headers.Count);
        header.Style.Font.Bold = true;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#E2E8F0");

        var r = 2;
        foreach (var row in rows)
        {
            for (var c = 0; c < row.Count; c++)
            {
                var cell = ws.Cell(r, c + 1);
                switch (row[c])
                {
                    case null: break;
                    case DateTime d: cell.Value = d; cell.Style.DateFormat.Format = "dd-mmm-yyyy"; break;
                    case int i: cell.Value = i; break;
                    case decimal m: cell.Value = m; break;
                    // Text is written as text: prevents spreadsheet formula injection ("=HYPERLINK(...)").
                    default: cell.SetValue(Sanitize(row[c]!.ToString()!)); break;
                }
            }
            r++;
        }
        ws.SheetView.FreezeRows(1);
        ws.Columns().AdjustToContents(1, Math.Min(r, 500));
        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    private static string Sanitize(string s) => s.Length > 0 && "=+-@\t\r".Contains(s[0]) ? "'" + s : s;
}

public sealed class ClosedXmlTemplates : ISpreadsheetTemplates
{
    public byte[] Template(string sheetName, IReadOnlyList<TemplateColumn> columns, IReadOnlyList<IReadOnlyList<string>> examples, string? rule = null)
    {
        using var wb = new XLWorkbook();
        // Sheet 1 is the one read back: headers only, every cell formatted as text (codes like 007 and PIN codes keep their zeros).
        var ws = wb.Worksheets.Add(sheetName);
        for (var c = 0; c < columns.Count; c++)
        {
            var cell = ws.Cell(1, c + 1);
            cell.Value = columns[c].Header + (columns[c].Required ? " *" : "");
            cell.CreateComment().AddText(columns[c].Help);
            ws.Column(c + 1).Style.NumberFormat.Format = "@";
            ws.Column(c + 1).Width = Math.Max(16, columns[c].Header.Length + 6);
        }
        var header = ws.Range(1, 1, 1, columns.Count);
        header.Style.Font.Bold = true;
        header.Style.Fill.BackgroundColor = XLColor.FromHtml("#E2E8F0");
        ws.SheetView.FreezeRows(1);

        var help = wb.Worksheets.Add("How to fill");
        help.Cell(1, 1).Value = "Fill the first sheet, one row per entry, and upload it on the same screen. Columns marked * are required.";
        help.Cell(2, 1).Value = (rule ?? "A row that matches an existing entry updates it; blank cells keep its current values.") + " Nothing is imported if any row has a problem.";
        help.Range(1, 1, 2, 1).Style.Font.Italic = true;
        help.Cell(4, 1).Value = "Column"; help.Cell(4, 2).Value = "Required"; help.Cell(4, 3).Value = "What to enter";
        for (var c = 0; c < columns.Count; c++)
        {
            help.Cell(5 + c, 1).Value = columns[c].Header;
            help.Cell(5 + c, 2).Value = columns[c].Required ? "Yes" : "No";
            help.Cell(5 + c, 3).Value = columns[c].Help;
        }
        var top = 6 + columns.Count;
        help.Cell(top, 1).Value = "Example rows";
        for (var c = 0; c < columns.Count; c++) help.Cell(top + 1, c + 1).Value = columns[c].Header;
        for (var r = 0; r < examples.Count; r++)
            for (var c = 0; c < examples[r].Count; c++) help.Cell(top + 2 + r, c + 1).SetValue(examples[r][c]);
        foreach (var row in new[] { 4, top, top + 1 }) help.Row(row).Style.Font.Bold = true;
        help.Columns().AdjustToContents(4, top + 2 + examples.Count);
        help.Column(3).Width = Math.Min(help.Column(3).Width, 90);

        using var ms = new MemoryStream();
        wb.SaveAs(ms);
        return ms.ToArray();
    }

    public IReadOnlyList<SheetRow>? Read(Stream content, int maxRows)
    {
        XLWorkbook wb;
        try { wb = new XLWorkbook(content); }
        catch (Exception) { return null; } // not an .xlsx workbook (or a damaged one)
        using (wb)
        {
            var ws = wb.Worksheets.FirstOrDefault();
            var used = ws?.RangeUsed();
            if (ws is null || used is null) return [];
            var lastCol = used.LastColumn().ColumnNumber();
            var lastRow = Math.Min(used.LastRow().RowNumber(), maxRows + 2); // one past the limit, so the caller can tell it was exceeded
            var headers = new Dictionary<int, string>();
            for (var c = 1; c <= lastCol; c++)
            {
                var h = ws.Cell(1, c).GetFormattedString().Trim().TrimEnd('*').Trim();
                if (h.Length > 0) headers[c] = h;
            }
            var rows = new List<SheetRow>();
            for (var r = 2; r <= lastRow; r++)
            {
                var cells = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                foreach (var (c, h) in headers)
                {
                    var cell = ws.Cell(r, c);
                    // A cell Excel turned into a date reads back the same whatever the PC's date format.
                    var v = (cell.DataType == XLDataType.DateTime ? cell.GetDateTime().ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture) : cell.GetFormattedString()).Trim();
                    if (v.Length > 0) cells[h] = v;
                }
                if (cells.Count > 0) rows.Add(new SheetRow(r, cells));
            }
            return rows;
        }
    }
}
