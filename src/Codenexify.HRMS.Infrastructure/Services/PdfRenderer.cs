using System.Globalization;
using Codenexify.HRMS.Application.Documents;
using MigraDoc.DocumentObjectModel;
using MigraDoc.DocumentObjectModel.Tables;
using MigraDoc.Rendering;
using PdfSharp.Fonts;

namespace Codenexify.HRMS.Infrastructure.Services;

/// <summary>
/// PDF output with PDFsharp/MigraDoc. A4, Unicode text (₹ and Indian names render correctly).
/// Licence: keep the package pinned to 6.1.x (MIT). Releases from 6.5 are AGPL-3.0, which is not acceptable for this commercial SaaS.
/// </summary>
public sealed class MigraDocPdfRenderer : IPdfRenderer
{
    private const string Font = "Arial";
    private static readonly object FontLock = new();
    private static bool _fontsReady;

    public MigraDocPdfRenderer() => EnsureFonts();

    private static void EnsureFonts()
    {
        lock (FontLock)
        {
            if (_fontsReady) return;
            GlobalFontSettings.FontResolver ??= new SystemFontResolver();
            _fontsReady = true;
        }
    }

    // ------------------------------------------------------------------ shared layout

    private static Color Brand(string hex)
    {
        hex = (hex ?? "").TrimStart('#');
        return hex.Length == 6 && int.TryParse(hex, NumberStyles.HexNumber, null, out var v)
            ? new Color((byte)(v >> 16), (byte)((v >> 8) & 0xFF), (byte)(v & 0xFF))
            : new Color(31, 94, 255); // Codenexify blue
    }

    private static Document NewDocument(string title)
    {
        var doc = new Document();
        doc.Info.Title = title;
        doc.Info.Author = "Codenexify HRMS";
        var normal = doc.Styles[StyleNames.Normal]!;
        normal.Font.Name = Font;
        normal.Font.Size = 10;
        normal.ParagraphFormat.SpaceAfter = Unit.FromPoint(4);
        var section = doc.AddSection();
        section.PageSetup = doc.DefaultPageSetup.Clone();
        section.PageSetup.PageFormat = PageFormat.A4;
        section.PageSetup.TopMargin = Unit.FromCentimeter(2);
        section.PageSetup.BottomMargin = Unit.FromCentimeter(2.2);
        section.PageSetup.LeftMargin = Unit.FromCentimeter(2.2);
        section.PageSetup.RightMargin = Unit.FromCentimeter(2.2);
        return doc;
    }

    private static void Head(Section s, Letterhead h, string? rightTitle = null, IEnumerable<string>? rightLines = null)
    {
        var t = s.AddTable();
        t.AddColumn(Unit.FromCentimeter(10.6));
        t.AddColumn(Unit.FromCentimeter(6));
        var row = t.AddRow();
        var left = row.Cells[0];
        var name = left.AddParagraph(h.Name);
        name.Format.Font.Size = 16;
        name.Format.Font.Bold = true;
        name.Format.Font.Color = Brand(h.BrandColor);
        if (!string.IsNullOrWhiteSpace(h.AddressLines)) Small(left.AddParagraph(h.AddressLines));
        if (!string.IsNullOrWhiteSpace(h.ContactLine)) Small(left.AddParagraph(h.ContactLine));
        var right = row.Cells[1];
        right.Format.Alignment = ParagraphAlignment.Right;
        if (rightTitle is not null)
        {
            var p = right.AddParagraph(rightTitle);
            p.Format.Font.Bold = true;
            p.Format.Font.Size = 13;
        }
        foreach (var l in rightLines ?? []) Small(right.AddParagraph(l));
        var rule = s.AddParagraph();
        rule.Format.Borders.Bottom.Width = 1.2;
        rule.Format.Borders.Bottom.Color = Brand(h.BrandColor);
        rule.Format.SpaceAfter = Unit.FromPoint(12);
    }

    private static Paragraph Small(Paragraph p)
    {
        p.Format.Font.Size = 8.5;
        p.Format.Font.Color = new Color(71, 85, 105);
        p.Format.SpaceAfter = 0;
        return p;
    }

    private static void Footer(Section s, string text)
    {
        var p = s.Footers.Primary.AddParagraph(text);
        p.Format.Font.Size = 7.5;
        p.Format.Font.Color = new Color(100, 116, 139);
        p.Format.Alignment = ParagraphAlignment.Center;
        p.AddText("   ·   Page ");
        p.AddPageField();
        p.AddText(" of ");
        p.AddNumPagesField();
    }

    private static byte[] Render(Document doc)
    {
        var renderer = new PdfDocumentRenderer { Document = doc };
        renderer.RenderDocument();
        using var ms = new MemoryStream();
        renderer.PdfDocument.Save(ms, false);
        return ms.ToArray();
    }

    private static Table AmountTable(Section s, params double[] widthsCm)
    {
        var t = s.AddTable();
        t.Borders.Width = 0.5;
        t.Borders.Color = new Color(203, 213, 225);
        t.Format.Font.Size = 9;
        foreach (var w in widthsCm) t.AddColumn(Unit.FromCentimeter(w));
        return t;
    }

    private static Row HeaderRow(Table t, params string[] titles)
    {
        var r = t.AddRow();
        r.HeadingFormat = true;
        r.Shading.Color = new Color(241, 245, 249);
        r.Format.Font.Bold = true;
        for (var i = 0; i < titles.Length; i++) r.Cells[i].AddParagraph(titles[i]);
        return r;
    }

    private static void Cell(Row r, int i, string text, bool right = false, bool bold = false)
    {
        var p = r.Cells[i].AddParagraph(text);
        if (right) p.Format.Alignment = ParagraphAlignment.Right;
        if (bold) p.Format.Font.Bold = true;
    }

    // ------------------------------------------------------------------ letter

    public byte[] Letter(LetterPdf l)
    {
        var doc = NewDocument(l.Subject);
        var s = doc.LastSection!;
        Head(s, l.Head);
        var meta = s.AddTable();
        meta.AddColumn(Unit.FromCentimeter(8.3));
        meta.AddColumn(Unit.FromCentimeter(8.3));
        var mr = meta.AddRow();
        mr.Cells[0].AddParagraph($"Ref: {l.Number}");
        var date = mr.Cells[1].AddParagraph($"Date: {l.Date.ToString("dd MMMM yyyy", CultureInfo.InvariantCulture)}");
        date.Format.Alignment = ParagraphAlignment.Right;
        s.AddParagraph().Format.SpaceAfter = Unit.FromPoint(6);
        var subject = s.AddParagraph(l.Subject);
        subject.Format.Font.Bold = true;
        subject.Format.Font.Size = 11.5;
        subject.Format.SpaceAfter = Unit.FromPoint(10);

        foreach (var block in LetterMarkup.Parse(l.Body))
        {
            var p = s.AddParagraph();
            p.Format.SpaceAfter = Unit.FromPoint(block.Bullet ? 3 : 8);
            p.Format.Alignment = block.Bullet ? ParagraphAlignment.Left : ParagraphAlignment.Justify;
            p.Format.LineSpacingRule = LineSpacingRule.OnePtFive;
            if (block.Bullet)
            {
                p.Format.LeftIndent = Unit.FromCentimeter(0.8);
                p.Format.FirstLineIndent = Unit.FromCentimeter(-0.4);
                p.AddText("•  ");
            }
            foreach (var run in block.Runs)
            {
                var parts = run.Text.Split('\n');
                for (var i = 0; i < parts.Length; i++)
                {
                    if (i > 0) p.AddLineBreak();
                    if (run.Bold) p.AddFormattedText(parts[i], TextFormat.Bold); else p.AddText(parts[i]);
                }
            }
        }

        if (!string.IsNullOrWhiteSpace(l.SignatoryName))
        {
            var sig = s.AddParagraph();
            sig.Format.SpaceBefore = Unit.FromPoint(28);
            sig.AddText($"For {l.Head.Name}");
            sig.AddLineBreak(); sig.AddLineBreak(); sig.AddLineBreak();
            sig.AddFormattedText(l.SignatoryName, TextFormat.Bold);
            if (!string.IsNullOrWhiteSpace(l.SignatoryDesignation)) { sig.AddLineBreak(); sig.AddText(l.SignatoryDesignation); }
        }
        if (l.Acceptance is { } a)
        {
            var accepted = s.AddParagraph();
            accepted.Format.SpaceBefore = Unit.FromPoint(22);
            accepted.AddText("Accepted electronically by");
            accepted.AddLineBreak();
            accepted.AddFormattedText(a.TypedName, TextFormat.Bold);
            accepted.AddLineBreak();
            accepted.AddText($"{a.SignerName} ({a.EmployeeCode}) · {a.SignedAt}");

            var cert = s.AddTable();
            cert.Format.Font.Size = 8;
            cert.Borders.Width = 0.5;
            cert.Borders.Color = Colors.LightGray;
            cert.TopPadding = cert.BottomPadding = Unit.FromPoint(2);
            cert.AddColumn(Unit.FromCentimeter(4));
            cert.AddColumn(Unit.FromCentimeter(12.6));
            var title = cert.AddRow();
            title.Cells[0].MergeRight = 1;
            title.Cells[0].Shading.Color = Colors.WhiteSmoke;
            title.Cells[0].AddParagraph("Electronic acceptance certificate").Format.Font.Bold = true;
            foreach (var (k, v) in new[]
            {
                ("Signer", $"{a.SignerName} ({a.EmployeeCode})"), ("Name typed", a.TypedName), ("Signed at", a.SignedAt), ("IP address", a.IpAddress ?? "—"),
                ("Verification", a.Method), ("Document SHA-256", a.DocumentHash), ("Reference", a.Reference)
            })
            {
                var r = cert.AddRow();
                r.Cells[0].AddParagraph(k);
                r.Cells[1].AddParagraph(v);
            }
            s.AddParagraph().Format.SpaceBefore = Unit.FromPoint(4);
            var note = s.AddParagraph("The SHA-256 fingerprint is of the letter's subject and text as issued. Any change to the text produces a different fingerprint.");
            note.Format.Font.Size = 7.5;
            note.Format.Font.Color = Colors.Gray;
        }
        Footer(s, l.Footer ?? $"{l.Head.Name} · {l.Number}");
        return Render(doc);
    }

    // ------------------------------------------------------------------ payslip

    public byte[] Payslip(PayslipPdf p)
    {
        var doc = NewDocument($"Payslip {p.Period}");
        var s = doc.LastSection!;
        Wide(s);
        var brand = Brand(p.Head.BrandColor);
        Band(s, p.Head, "PAYSLIP", $"for {p.Period}", p.IsDraft ? "DRAFT · NOT FINAL" : null);

        // Employee details: label over value, three to a row, on a soft tinted card.
        DetailCard(s, p.Details, brand, 3);
        Gap(s, 10);

        Tiles(s, brand,
        [
            ("GROSS EARNINGS", Money.Inr(p.Gross), false),
            ("TOTAL DEDUCTIONS", Money.Inr(p.TotalDeductions), false),
            ("NET PAY", Money.Inr(p.NetPay), true),
        ]);
        Gap(s, 12);

        // Earnings and deductions side by side.
        var t = s.AddTable();
        t.Format.Font.Size = 9;
        t.TopPadding = t.BottomPadding = Unit.FromPoint(4);
        t.LeftPadding = t.RightPadding = Unit.FromPoint(6);
        t.Rows.LeftIndent = Unit.FromPoint(3);
        foreach (var w in new[] { 5.6, 3.0, 0.4, 5.8, 3.0 }) t.AddColumn(Unit.FromCentimeter(w));
        var hr = t.AddRow();
        hr.HeadingFormat = true;
        hr.Height = Unit.FromPoint(20);
        hr.VerticalAlignment = VerticalAlignment.Center;
        foreach (var (c, text, right) in new[] { (0, "EARNINGS", false), (1, "AMOUNT (₹)", true), (3, "DEDUCTIONS", false), (4, "AMOUNT (₹)", true) })
        {
            hr.Cells[c].Shading.Color = brand;
            var hp = hr.Cells[c].AddParagraph(text);
            hp.Format.Font.Bold = true;
            hp.Format.Font.Size = 8;
            hp.Format.Font.Color = OnBrand(brand);
            if (right) hp.Format.Alignment = ParagraphAlignment.Right;
        }
        var rows = Math.Max(Math.Max(p.Earnings.Count, p.Deductions.Count), 1);
        for (var i = 0; i < rows; i++)
        {
            var r = t.AddRow();
            var zebra = i % 2 == 1 ? new Color(248, 250, 252) : Colors.White;
            foreach (var c in new[] { 0, 1, 3, 4 })
            {
                r.Cells[c].Shading.Color = zebra;
                r.Cells[c].Borders.Bottom.Width = 0.4;
                r.Cells[c].Borders.Bottom.Color = new Color(226, 232, 240);
            }
            if (i < p.Earnings.Count) { Cell(r, 0, p.Earnings[i].Name); Cell(r, 1, Money.N(p.Earnings[i].Amount), right: true); }
            if (i < p.Deductions.Count) { Cell(r, 3, p.Deductions[i].Name); Cell(r, 4, Money.N(p.Deductions[i].Amount), right: true); }
        }
        var tot = t.AddRow();
        tot.Height = Unit.FromPoint(20);
        tot.VerticalAlignment = VerticalAlignment.Center;
        foreach (var c in new[] { 0, 1, 3, 4 })
        {
            tot.Cells[c].Shading.Color = Tint(brand, 0.9);
            tot.Cells[c].Borders.Top.Width = 1;
            tot.Cells[c].Borders.Top.Color = brand;
        }
        Cell(tot, 0, "Gross earnings", bold: true); Cell(tot, 1, Money.N(p.Gross), true, true);
        Cell(tot, 3, "Total deductions", bold: true); Cell(tot, 4, Money.N(p.TotalDeductions), true, true);
        Gap(s, 14);

        // Net pay, with the amount in words.
        var net = s.AddTable();
        net.AddColumn(Unit.FromCentimeter(11.3));
        net.AddColumn(Unit.FromCentimeter(6.5));
        net.TopPadding = net.BottomPadding = Unit.FromPoint(8);
        net.LeftPadding = net.RightPadding = Unit.FromPoint(10);
        net.Rows.LeftIndent = Unit.FromPoint(5);
        var nr = net.AddRow();
        nr.VerticalAlignment = VerticalAlignment.Center;
        nr.Cells[0].Shading.Color = nr.Cells[1].Shading.Color = Tint(brand, 0.9);
        nr.Cells[0].Borders.Left.Width = 4;
        nr.Cells[0].Borders.Left.Color = brand;
        var nl = nr.Cells[0].AddParagraph("NET PAY FOR " + p.Period.ToUpperInvariant());
        nl.Format.Font.Size = 8; nl.Format.Font.Bold = true; nl.Format.Font.Color = Shade(brand, 0.7);
        var words = nr.Cells[0].AddParagraph(Money.Words(p.NetPay));
        words.Format.Font.Size = 8.5; words.Format.Font.Italic = true; words.Format.Font.Color = new Color(51, 65, 85);
        words.Format.SpaceBefore = Unit.FromPoint(2);
        var na = nr.Cells[1].AddParagraph(Money.Inr(p.NetPay));
        na.Format.Alignment = ParagraphAlignment.Right;
        na.Format.Font.Size = 18; na.Format.Font.Bold = true; na.Format.Font.Color = Shade(brand, 0.7);

        if (p.EmployerContributions.Count > 0)
        {
            Gap(s, 12);
            SectionTitle(s, "Paid by the company (not part of take-home pay)", brand);
            var e = s.AddTable();
            e.Format.Font.Size = 9;
            e.TopPadding = e.BottomPadding = Unit.FromPoint(3);
            e.LeftPadding = e.RightPadding = Unit.FromPoint(6);
            e.Rows.LeftIndent = Unit.FromPoint(3);
            e.AddColumn(Unit.FromCentimeter(14.8)); e.AddColumn(Unit.FromCentimeter(3));
            foreach (var c in p.EmployerContributions)
            {
                var r = e.AddRow();
                r.Borders.Bottom.Width = 0.4; r.Borders.Bottom.Color = new Color(226, 232, 240);
                Cell(r, 0, c.Name); Cell(r, 1, Money.N(c.Amount), right: true);
            }
        }
        if (p.ProjectedAnnualTax > 0)
        {
            Gap(s, 8);
            Note(s, $"Projected income tax for the full year: {Money.Inr(p.ProjectedAnnualTax)} (spread across the remaining months' TDS).");
        }
        BrandFooter(s, brand, $"{p.Head.Name} · Payslip for {p.Period}", "This is a computer-generated payslip and does not need a signature.");
        return Render(doc);
    }

    // ------------------------------------------------------------------ branded layout pieces (payslip, Form 16)

    private const double WideWidth = 17.8; // cm of usable width with the wider margins below

    private static void Wide(Section s)
    {
        s.PageSetup.TopMargin = Unit.FromCentimeter(1.4);
        s.PageSetup.LeftMargin = s.PageSetup.RightMargin = Unit.FromCentimeter(1.6);
        s.PageSetup.BottomMargin = Unit.FromCentimeter(2);
        s.PageSetup.FooterDistance = Unit.FromCentimeter(0.9);
    }

    private static Color Tint(Color c, double toWhite) =>
        new((byte)(c.R + (255 - c.R) * toWhite), (byte)(c.G + (255 - c.G) * toWhite), (byte)(c.B + (255 - c.B) * toWhite));

    private static Color Shade(Color c, double keep) => new((byte)(c.R * keep), (byte)(c.G * keep), (byte)(c.B * keep));

    /// <summary>White on dark brand colours, near-black on light ones.</summary>
    private static Color OnBrand(Color c) => 0.299 * c.R + 0.587 * c.G + 0.114 * c.B > 170 ? new Color(15, 23, 42) : Colors.White;

    private static void Gap(Section s, double points)
    {
        var p = s.AddParagraph();
        p.Format.SpaceAfter = 0;
        p.Format.LineSpacingRule = LineSpacingRule.Exactly;
        p.Format.LineSpacing = Unit.FromPoint(points);
    }

    /// <summary>A full-width colour band: company on the left, document title on the right, with a darker strip under it.</summary>
    private static void Band(Section s, Letterhead h, string title, string subtitle, string? badge)
    {
        var brand = Brand(h.BrandColor);
        var fore = OnBrand(brand);
        var soft = fore == Colors.White ? Tint(brand, 0.75) : new Color(51, 65, 85);
        var t = s.AddTable();
        t.AddColumn(Unit.FromCentimeter(11.3));
        t.AddColumn(Unit.FromCentimeter(6.5));
        t.TopPadding = t.BottomPadding = Unit.FromPoint(12);
        t.LeftPadding = t.RightPadding = Unit.FromPoint(14);
        t.Rows.LeftIndent = Unit.FromPoint(7);
        var r = t.AddRow();
        r.VerticalAlignment = VerticalAlignment.Center;
        r.Cells[0].Shading.Color = r.Cells[1].Shading.Color = brand;
        var name = r.Cells[0].AddParagraph(h.Name);
        name.Format.Font.Size = 16; name.Format.Font.Bold = true; name.Format.Font.Color = fore;
        foreach (var line in new[] { h.AddressLines, h.ContactLine }.Where(x => !string.IsNullOrWhiteSpace(x)))
        {
            var a = r.Cells[0].AddParagraph(line!);
            a.Format.Font.Size = 8; a.Format.Font.Color = soft; a.Format.SpaceBefore = Unit.FromPoint(2);
        }
        var right = r.Cells[1];
        right.Format.Alignment = ParagraphAlignment.Right;
        var tp = right.AddParagraph(title);
        tp.Format.Font.Size = title.Length > 10 ? 14 : 17; tp.Format.Font.Bold = true; tp.Format.Font.Color = fore;
        tp.Format.SpaceAfter = Unit.FromPoint(2);
        foreach (var line in subtitle.Split('\n'))
        {
            var sp = right.AddParagraph(line);
            sp.Format.Font.Size = 9; sp.Format.Font.Color = soft;
        }
        if (badge is not null)
        {
            var b = right.AddParagraph();
            b.Format.SpaceBefore = Unit.FromPoint(4);
            var bt = b.AddFormattedText("● " + badge);
            bt.Font.Size = 8; bt.Font.Bold = true;
            bt.Font.Color = fore == Colors.White ? new Color(253, 230, 138) : new Color(154, 52, 18);
        }
        var strip = t.AddRow();
        strip.Height = Unit.FromPoint(4);
        strip.HeightRule = RowHeightRule.Exactly;
        strip.TopPadding = strip.BottomPadding = 0;
        strip.Cells[0].Shading.Color = Shade(brand, 0.65);
        strip.Cells[1].Shading.Color = new Color(245, 184, 65); // a warm accent at the right end
        Gap(s, 12);
    }

    /// <summary>Label-over-value pairs on a tinted card, <paramref name="perRow"/> to a row.</summary>
    private static void DetailCard(Section s, IReadOnlyList<(string Label, string Value)> pairs, Color brand, int perRow)
    {
        var t = s.AddTable();
        var w = WideWidth / perRow;
        for (var i = 0; i < perRow; i++) t.AddColumn(Unit.FromCentimeter(w));
        t.TopPadding = Unit.FromPoint(5); t.BottomPadding = Unit.FromPoint(5);
        t.LeftPadding = t.RightPadding = Unit.FromPoint(10);
        t.Rows.LeftIndent = Unit.FromPoint(5);
        t.Borders.Width = 0.6;
        t.Borders.Color = Tint(brand, 0.8);
        t.Borders.Left.Visible = t.Borders.Right.Visible = false;
        for (var i = 0; i < pairs.Count; i += perRow)
        {
            var r = t.AddRow();
            for (var c = 0; c < perRow; c++)
            {
                var cell = r.Cells[c];
                cell.Shading.Color = Tint(brand, 0.95);
                cell.Borders.Left.Visible = cell.Borders.Right.Visible = false;
                if (i + c >= pairs.Count) continue;
                var l = cell.AddParagraph(pairs[i + c].Label.ToUpperInvariant());
                l.Format.Font.Size = 6.8; l.Format.Font.Color = new Color(100, 116, 139); l.Format.SpaceAfter = Unit.FromPoint(1);
                var v = cell.AddParagraph(string.IsNullOrWhiteSpace(pairs[i + c].Value) ? "—" : pairs[i + c].Value);
                v.Format.Font.Size = 9.5; v.Format.Font.Bold = true; v.Format.Font.Color = new Color(15, 23, 42);
            }
        }
    }

    /// <summary>A row of figure tiles; the highlighted one is filled with the brand colour.</summary>
    private static void Tiles(Section s, Color brand, IReadOnlyList<(string Label, string Value, bool Highlight)> tiles)
    {
        const double gap = 0.35;
        var t = s.AddTable();
        var w = (WideWidth - gap * (tiles.Count - 1)) / tiles.Count;
        for (var i = 0; i < tiles.Count; i++)
        {
            if (i > 0) t.AddColumn(Unit.FromCentimeter(gap));
            t.AddColumn(Unit.FromCentimeter(w));
        }
        t.TopPadding = t.BottomPadding = Unit.FromPoint(8);
        t.LeftPadding = t.RightPadding = Unit.FromPoint(10);
        t.Rows.LeftIndent = Unit.FromPoint(5);
        var r = t.AddRow();
        for (var i = 0; i < tiles.Count; i++)
        {
            var cell = r.Cells[i * 2];
            var (label, value, hi) = tiles[i];
            cell.Shading.Color = hi ? brand : Colors.White;
            cell.Borders.Width = 0.6;
            cell.Borders.Color = hi ? brand : Tint(brand, 0.75);
            cell.Borders.Top.Width = 2.5;
            cell.Borders.Top.Color = hi ? Shade(brand, 0.65) : brand;
            var fore = hi ? OnBrand(brand) : new Color(15, 23, 42);
            var l = cell.AddParagraph(label);
            l.Format.Font.Size = 7; l.Format.Font.Bold = true;
            l.Format.Font.Color = hi ? (fore == Colors.White ? Tint(brand, 0.75) : new Color(51, 65, 85)) : new Color(100, 116, 139);
            var v = cell.AddParagraph(value);
            v.Format.Font.Size = 14; v.Format.Font.Bold = true; v.Format.Font.Color = fore; v.Format.SpaceBefore = Unit.FromPoint(3);
        }
    }

    private static void BrandHeader(Table t, Color brand, params (string Text, bool Right)[] cols)
    {
        var r = t.AddRow();
        r.HeadingFormat = true;
        r.Height = Unit.FromPoint(19);
        r.VerticalAlignment = VerticalAlignment.Center;
        for (var i = 0; i < cols.Length; i++)
        {
            r.Cells[i].Shading.Color = brand;
            var p = r.Cells[i].AddParagraph(cols[i].Text);
            p.Format.Font.Size = 8; p.Format.Font.Bold = true; p.Format.Font.Color = OnBrand(brand);
            if (cols[i].Right) p.Format.Alignment = ParagraphAlignment.Right;
        }
    }

    private static void SectionTitle(Section s, string text, Color brand)
    {
        var p = s.AddParagraph(text);
        p.Format.Font.Size = 10.5; p.Format.Font.Bold = true; p.Format.Font.Color = Shade(brand, 0.75);
        p.Format.Borders.Left.Width = 3;
        p.Format.Borders.Left.Color = brand;
        p.Format.Borders.Distance = Unit.FromPoint(5);
        p.Format.LeftIndent = Unit.FromPoint(5);
        p.Format.SpaceAfter = Unit.FromPoint(7);
    }

    private static void Note(Section s, string text)
    {
        var p = s.AddParagraph(text);
        p.Format.Font.Size = 8;
        p.Format.Font.Color = new Color(71, 85, 105);
        p.Format.Shading.Color = new Color(248, 250, 252);
        p.Format.Borders.Width = 0.5;
        p.Format.Borders.Color = new Color(226, 232, 240);
        p.Format.Borders.Distance = Unit.FromPoint(6);
        p.Format.LeftIndent = p.Format.RightIndent = Unit.FromPoint(6);
    }

    private static void BrandFooter(Section s, Color brand, string left, string centre)
    {
        var f = s.Footers.Primary;
        var p = f.AddParagraph(centre);
        p.Format.Font.Size = 7.5; p.Format.Font.Color = new Color(100, 116, 139);
        p.Format.Alignment = ParagraphAlignment.Center;
        p.Format.Borders.Top.Width = 0.8;
        p.Format.Borders.Top.Color = Tint(brand, 0.6);
        p.Format.Borders.Distance = Unit.FromPoint(5);
        var q = f.AddParagraph(left + "   ·   Page ");
        q.Format.Font.Size = 7; q.Format.Font.Color = new Color(148, 163, 184);
        q.Format.Alignment = ParagraphAlignment.Center;
        q.AddPageField(); q.AddText(" of "); q.AddNumPagesField();
    }

    // ------------------------------------------------------------------ invoice

    public byte[] Invoice(InvoicePdf i)
    {
        var doc = NewDocument($"Invoice {i.Number}");
        var s = doc.LastSection!;
        var supplierIds = string.Join("   ", new[] { i.SupplierGstin is null ? null : $"GSTIN: {i.SupplierGstin}", i.SupplierPan is null ? null : $"PAN: {i.SupplierPan}" }.Where(x => x is not null));
        Head(s, i.Supplier with { ContactLine = string.Join(" · ", new[] { supplierIds, i.Supplier.ContactLine }.Where(x => !string.IsNullOrWhiteSpace(x))) },
            "TAX INVOICE", [$"No. {i.Number}", $"Date: {i.Date:dd MMM yyyy}", $"Due: {i.Due:dd MMM yyyy}", i.Status]);

        var parties = s.AddTable();
        parties.Format.Font.Size = 9;
        parties.AddColumn(Unit.FromCentimeter(9.6)); parties.AddColumn(Unit.FromCentimeter(7));
        var pr = parties.AddRow();
        var bill = pr.Cells[0];
        Small(bill.AddParagraph("BILL TO"));
        bill.AddParagraph(i.BillToName).Format.Font.Bold = true;
        if (!string.IsNullOrWhiteSpace(i.BillToAddress)) bill.AddParagraph(i.BillToAddress);
        bill.AddParagraph($"GSTIN: {i.BillToGstin ?? "Unregistered"}");
        var pos = pr.Cells[1];
        Small(pos.AddParagraph("PLACE OF SUPPLY"));
        pos.AddParagraph(i.PlaceOfSupply ?? "—");
        if (i.ServicePeriod is not null) { Small(pos.AddParagraph("SERVICE PERIOD")); pos.AddParagraph(i.ServicePeriod); }
        s.AddParagraph().Format.SpaceAfter = Unit.FromPoint(8);

        var t = AmountTable(s, 0.8, 7.4, 1.6, 1.4, 2.6, 2.8);
        var hr = HeaderRow(t, "#", "Description", "SAC", "Qty", "Rate (₹)", "Taxable (₹)");
        for (var c = 3; c <= 5; c++) hr.Cells[c].Format.Alignment = ParagraphAlignment.Right;
        var n = 0;
        foreach (var l in i.Lines)
        {
            var r = t.AddRow();
            Cell(r, 0, (++n).ToString()); Cell(r, 1, l.Description); Cell(r, 2, l.Sac);
            Cell(r, 3, l.Quantity.ToString("0.##", CultureInfo.InvariantCulture), true); Cell(r, 4, Money.N(l.Rate), true); Cell(r, 5, Money.N(l.Amount), true);
        }
        void Total(string label, string value, bool bold = false)
        {
            var r = t.AddRow();
            r.Cells[0].MergeRight = 4;
            Cell(r, 0, label, right: true, bold: bold);
            Cell(r, 5, value, right: true, bold: bold);
        }
        Total("Taxable value", Money.N(i.Taxable));
        foreach (var (label, amount) in i.Taxes) Total(label, Money.N(amount));
        Total("Invoice total", Money.Inr(i.Total), bold: true);
        if (i.Credited > 0) Total("Less: credit notes", "− " + Money.N(i.Credited));
        if (i.Paid > 0) Total("Less: received", "− " + Money.N(i.Paid));
        if (i.Status != "CANCELLED") Total("Balance due", Money.Inr(i.Balance), bold: true);

        if (i.CreditNotes is not null) { var p = s.AddParagraph("Credit notes: " + i.CreditNotes); p.Format.SpaceBefore = Unit.FromPoint(8); p.Format.Font.Size = 9; }
        if (i.Notes is not null) { var p = s.AddParagraph("Notes: " + i.Notes); p.Format.SpaceBefore = Unit.FromPoint(6); p.Format.Font.Size = 9; }
        if (i.BankDetails is not null && i.Balance > 0)
        {
            var p = s.AddParagraph($"Pay by bank transfer: {i.BankDetails}. Quote invoice number {i.Number} as reference.");
            p.Format.SpaceBefore = Unit.FromPoint(8);
            p.Format.Font.Size = 9;
            p.Format.Borders.Width = 0.5;
            p.Format.Borders.Distance = Unit.FromPoint(4);
        }
        Footer(s, "Tax is not payable on reverse charge basis. This is a computer-generated invoice and does not require a signature.");
        return Render(doc);
    }

    // ------------------------------------------------------------------ Form 16 Part B

    public byte[] Form16(Form16Pdf f)
    {
        var doc = NewDocument($"Form 16 Part B — {f.EmployeeName} — AY {f.AssessmentYear}");
        var s = doc.LastSection!;
        Wide(s);
        var brand = Brand(f.Employer.BrandColor);
        Band(s, f.Employer, "FORM 16 · PART B", $"Assessment year {f.AssessmentYear}\nFinancial year {f.FinancialYear}", f.Provisional ? "PROVISIONAL" : null);
        var cap = s.AddParagraph("Certificate under section 203 of the Income-tax Act, 1961 for tax deducted at source on salary");
        cap.Format.Font.Size = 8; cap.Format.Font.Italic = true; cap.Format.Font.Color = new Color(100, 116, 139);
        cap.Format.Alignment = ParagraphAlignment.Center;
        cap.Format.SpaceAfter = Unit.FromPoint(10);

        // Employer and employee side by side.
        var parties = s.AddTable();
        parties.AddColumn(Unit.FromCentimeter(8.75)); parties.AddColumn(Unit.FromCentimeter(0.3)); parties.AddColumn(Unit.FromCentimeter(8.75));
        parties.TopPadding = parties.BottomPadding = Unit.FromPoint(8);
        parties.LeftPadding = parties.RightPadding = Unit.FromPoint(10);
        parties.Rows.LeftIndent = Unit.FromPoint(5);
        var pr = parties.AddRow();
        void Party(Cell cell, string heading, (string Label, string? Value)[] rows)
        {
            cell.Shading.Color = Tint(brand, 0.95);
            cell.Borders.Top.Width = 2.5;
            cell.Borders.Top.Color = brand;
            var h = cell.AddParagraph(heading);
            h.Format.Font.Size = 7.5; h.Format.Font.Bold = true; h.Format.Font.Color = Shade(brand, 0.75); h.Format.SpaceAfter = Unit.FromPoint(5);
            foreach (var (label, value) in rows)
            {
                var p = cell.AddParagraph();
                p.Format.SpaceAfter = Unit.FromPoint(3);
                p.Format.TabStops.AddTabStop(Unit.FromCentimeter(2.9));
                var l = p.AddFormattedText(label);
                l.Font.Size = 8; l.Font.Color = new Color(100, 116, 139);
                p.AddTab();
                var v = p.AddFormattedText(string.IsNullOrWhiteSpace(value) ? "—" : value);
                v.Font.Size = 9; v.Font.Bold = true; v.Font.Color = new Color(15, 23, 42);
            }
        }
        Party(pr.Cells[0], "EMPLOYER (DEDUCTOR)", [("Name", f.Employer.Name), ("PAN", f.EmployerPan), ("TAN", f.EmployerTan)]);
        Party(pr.Cells[2], "EMPLOYEE (DEDUCTEE)", [("Name", f.EmployeeName), ("Employee ID", f.EmployeeCode), ("PAN", f.EmployeePan), ("Designation", f.Designation)]);
        Gap(s, 8);
        DetailCard(s, [("Period of employment", f.Period), ("Tax regime", f.Regime), ("Assessment year", f.AssessmentYear)], brand, 3);
        Gap(s, 10);

        decimal Pick(string prefix) => f.Computation.FirstOrDefault(c => c.Label.TrimStart().StartsWith(prefix, StringComparison.Ordinal)).Amount;
        Tiles(s, brand,
        [
            ("GROSS SALARY", Money.Inr(Pick("1.")), false),
            ("TAXABLE INCOME", Money.Inr(Pick("3.")), false),
            ("TAX PAYABLE", Money.Inr(Pick("4.")), false),
            ("TDS DEDUCTED", Money.Inr(f.TotalTds), true),
        ]);
        Gap(s, 14);

        SectionTitle(s, "Details of salary paid and tax deducted", brand);
        var t = s.AddTable();
        t.Format.Font.Size = 9;
        t.TopPadding = t.BottomPadding = Unit.FromPoint(4);
        t.LeftPadding = t.RightPadding = Unit.FromPoint(8);
        t.Rows.LeftIndent = Unit.FromPoint(4);
        t.AddColumn(Unit.FromCentimeter(13.8)); t.AddColumn(Unit.FromCentimeter(4));
        BrandHeader(t, brand, ("PARTICULARS", false), ("AMOUNT (₹)", true));
        foreach (var (label, amount, bold) in f.Computation)
        {
            var r = t.AddRow();
            var indent = label.Length - label.TrimStart().Length > 0;
            r.Cells[0].Shading.Color = r.Cells[1].Shading.Color = bold ? Tint(brand, 0.92) : Colors.White;
            r.Cells[0].Borders.Bottom.Width = r.Cells[1].Borders.Bottom.Width = 0.4;
            r.Cells[0].Borders.Bottom.Color = r.Cells[1].Borders.Bottom.Color = new Color(226, 232, 240);
            var lp = r.Cells[0].AddParagraph(label.Trim());
            var ap = r.Cells[1].AddParagraph(Money.N(amount));
            ap.Format.Alignment = ParagraphAlignment.Right;
            if (bold) { lp.Format.Font.Bold = ap.Format.Font.Bold = true; lp.Format.Font.Color = ap.Format.Font.Color = Shade(brand, 0.6); }
            else { lp.Format.Font.Color = new Color(51, 65, 85); if (indent) lp.Format.LeftIndent = Unit.FromCentimeter(0.5); }
        }
        Gap(s, 14);

        SectionTitle(s, "Month-wise salary and tax deducted at source", brand);
        var m = s.AddTable();
        m.Format.Font.Size = 9;
        m.TopPadding = m.BottomPadding = Unit.FromPoint(3.5);
        m.LeftPadding = m.RightPadding = Unit.FromPoint(8);
        m.Rows.LeftIndent = Unit.FromPoint(4);
        m.AddColumn(Unit.FromCentimeter(7.8)); m.AddColumn(Unit.FromCentimeter(5)); m.AddColumn(Unit.FromCentimeter(5));
        BrandHeader(m, brand, ("MONTH", false), ("AMOUNT PAID (₹)", true), ("TDS (₹)", true));
        var n = 0;
        foreach (var (month, paid, tds) in f.Monthly)
        {
            var r = m.AddRow();
            for (var c = 0; c < 3; c++)
            {
                r.Cells[c].Shading.Color = n % 2 == 1 ? new Color(248, 250, 252) : Colors.White;
                r.Cells[c].Borders.Bottom.Width = 0.4; r.Cells[c].Borders.Bottom.Color = new Color(226, 232, 240);
            }
            Cell(r, 0, month); Cell(r, 1, Money.N(paid), true); Cell(r, 2, Money.N(tds), true);
            n++;
        }
        var tr = m.AddRow();
        for (var c = 0; c < 3; c++) { tr.Cells[c].Shading.Color = Tint(brand, 0.9); tr.Cells[c].Borders.Top.Width = 1; tr.Cells[c].Borders.Top.Color = brand; }
        Cell(tr, 0, "Total", bold: true); Cell(tr, 1, Money.N(f.Monthly.Sum(x => x.Paid)), true, true); Cell(tr, 2, Money.N(f.TotalTds), true, true);
        Gap(s, 12);

        Note(s, "Part A of Form 16 (TDS deposited and the TRACES certificate number) must be downloaded from the TRACES portal and issued together with this Part B." +
            (f.Provisional ? " This statement is provisional: the financial year is not complete or some months are not finalised." : ""));

        // Verification and signature block.
        Gap(s, 18);
        var sig = s.AddTable();
        sig.AddColumn(Unit.FromCentimeter(10.8)); sig.AddColumn(Unit.FromCentimeter(7));
        sig.KeepTogether = true;
        var sr = sig.AddRow();
        var vp = sr.Cells[0].AddParagraph($"Verified from the payroll records of {f.Employer.Name}.");
        vp.Format.Font.Size = 8; vp.Format.Font.Color = new Color(100, 116, 139);
        var sp = sr.Cells[1].AddParagraph();
        sp.Format.Alignment = ParagraphAlignment.Center;
        sp.Format.SpaceBefore = Unit.FromPoint(26);
        sp.Format.Borders.Top.Width = 0.8;
        sp.Format.Borders.Top.Color = new Color(148, 163, 184);
        sp.Format.Borders.Distance = Unit.FromPoint(3);
        var st = sp.AddFormattedText($"For {f.Employer.Name}");
        st.Font.Size = 8.5; st.Font.Bold = true;
        sp.AddLineBreak();
        var sa = sp.AddFormattedText("Authorised signatory");
        sa.Font.Size = 8; sa.Font.Color = new Color(100, 116, 139);

        BrandFooter(s, brand, $"{f.Employer.Name} · Form 16 Part B · AY {f.AssessmentYear} · {f.EmployeeCode}", "Computer-generated statement from Codenexify HRMS.");
        return Render(doc);
    }

    /// <summary>Loads a sans-serif TrueType font from the server: Arial on Windows, DejaVu Sans on Linux.</summary>
    private sealed class SystemFontResolver : IFontResolver
    {
        private static readonly string WinFonts = Environment.GetFolderPath(Environment.SpecialFolder.Fonts);
        private static readonly string[] Regular = [Path.Combine(WinFonts, "arial.ttf"), "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans.ttf", "/usr/share/fonts/TTF/DejaVuSans.ttf"];
        private static readonly string[] Bold = [Path.Combine(WinFonts, "arialbd.ttf"), "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf"];
        private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, byte[]> Cache = new();

        public FontResolverInfo ResolveTypeface(string familyName, bool isBold, bool isItalic) => new(isBold ? "sans-bold" : "sans");

        public byte[] GetFont(string faceName) => Cache.GetOrAdd(faceName, name =>
        {
            var path = (name == "sans-bold" ? Bold : Regular).FirstOrDefault(p => !string.IsNullOrEmpty(p) && File.Exists(p))
                ?? throw new InvalidOperationException("No TrueType font found for PDF output. On Windows Arial is used; on Linux install DejaVu Sans (fonts-dejavu-core).");
            return File.ReadAllBytes(path);
        });
    }
}
