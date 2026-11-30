"""
Generates the app's icon images from the Codenexify brand mark (the hexagonal "C" with a connector dot, as in
src/Codenexify.HRMS.Web/wwwroot/img/brand/codenexify-mark.svg) with "H R M S" below it, each letter in its own square.

    python scripts/make-icons.py          (run from the mobile folder)

Writes into assets/:
    icon.png                      1024x1024, full-bleed navy (iOS and the stores round the corners themselves)
    android-icon-foreground.png   adaptive icon foreground, transparent, content inside Android's safe circle
    android-icon-background.png   adaptive icon background (navy)
    android-icon-monochrome.png   themed-icon silhouette (white on transparent)
    splash-icon.png               full logo (mark + HRMS) on transparent, for marketing / store graphics
    splash-mark.png               native launch splash image (mark only, matches the animated splash's first frame)
    favicon.png                   48x48 for the web build (mark only: letters are unreadable that small)
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

NAVY = (11, 31, 58, 255)
BLUE = (31, 94, 255, 255)
BLUE_ON_DARK = (91, 140, 255, 255)
WHITE = (255, 255, 255, 255)
SS = 4  # supersampling for smooth edges

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
FONT = ROOT / "node_modules/@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf"

# Brand mark geometry, in the SVG's own coordinates (viewBox 120 80 820 864).
C_PATH = [(832, 327), (512, 142), (192, 327), (192, 697), (512, 882), (832, 697)]
C_STROKE = 92
BAR = ((512, 512), (840, 512), 52)
DOTS = (((512, 512), 76), ((840, 512), 76))
MARK_BOX = (146, 96, 886, 928)  # outer bounds incl. stroke


def draw_mark(d: ImageDraw.ImageDraw, x: float, y: float, height: float, stroke_col, dot_col, accent_col, box=MARK_BOX):
    """Draws the C mark with `box`'s top-left at (x, y), scaled so `box` is `height` px tall."""
    x0, y0, x1, y1 = box
    s = height / (y1 - y0)
    P = lambda p: (x + (p[0] - x0) * s, y + (p[1] - y0) * s)
    w = round(C_STROKE * s)
    pts = [P(p) for p in C_PATH]
    # Each side as its own straight stroke, plus a disc at every vertex: round caps and round joins, like the SVG
    # (stroke-linecap/linejoin="round"). Pillow's own polyline joints leave small bumps at sharp corners.
    for a, b in zip(pts, pts[1:]):
        d.line([a, b], fill=stroke_col, width=w)
    for p in pts:
        d.ellipse([p[0] - w / 2, p[1] - w / 2, p[0] + w / 2, p[1] + w / 2], fill=stroke_col)
    a, b, bw = BAR
    d.line([P(a), P(b)], fill=accent_col, width=round(bw * s))
    (c1, r1), (c2, r2) = DOTS
    for c, r, col in ((c1, r1, dot_col), (c2, r2, accent_col)):
        cx, cy = P(c)
        rr = r * s
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=col)
    return (x1 - x0) * s


def draw_letters(d: ImageDraw.ImageDraw, cx: float, top: float, box: float, gap: float, box_col, text_col, font_path=FONT):
    """H R M S, each letter centred in its own rounded square; the row is centred on cx."""
    letters = "HRMS"
    total = len(letters) * box + (len(letters) - 1) * gap
    left = cx - total / 2
    font = ImageFont.truetype(str(font_path), int(box * 0.62))
    for i, ch in enumerate(letters):
        x = left + i * (box + gap)
        d.rounded_rectangle([x, top, x + box, top + box], radius=box * 0.2, fill=box_col)
        l, t, r, b = d.textbbox((0, 0), ch, font=font)
        d.text((x + (box - (r - l)) / 2 - l, top + (box - (b - t)) / 2 - t), ch, font=font, fill=text_col)
    return total


def lockup(size: int, row_width: float, background, stroke_col, dot_col, accent_col, box_col, text_col) -> Image.Image:
    """
    Mark above the HRMS row, centred in a `size` canvas. The letter row is `row_width` px wide; the mark is sized
    so its width matches about 70% of the row, which keeps the lockup a compact, balanced block.
    """
    S = size * SS
    img = Image.new("RGBA", (S, S), background)
    d = ImageDraw.Draw(img)
    row = row_width * SS
    gap_x_ratio = 0.16
    box = row / (4 + 3 * gap_x_ratio)
    gap_x = box * gap_x_ratio
    mark_aspect = (MARK_BOX[2] - MARK_BOX[0]) / (MARK_BOX[3] - MARK_BOX[1])
    mark_h = row * 0.70 / mark_aspect
    gap_y = box * 0.42
    h = mark_h + gap_y + box
    top = (S - h) / 2
    mark_w = (MARK_BOX[2] - MARK_BOX[0]) * mark_h / (MARK_BOX[3] - MARK_BOX[1])
    draw_mark(d, (S - mark_w) / 2, top, mark_h, stroke_col, dot_col, accent_col)
    draw_letters(d, S / 2, top + mark_h + gap_y, box, gap_x, box_col, text_col)
    return img.resize((size, size), Image.LANCZOS)


def mark_only(size: int, content: float, background, stroke_col, dot_col, accent_col) -> Image.Image:
    S = size * SS
    img = Image.new("RGBA", (S, S), background)
    d = ImageDraw.Draw(img)
    h = content * SS
    w = (MARK_BOX[2] - MARK_BOX[0]) * h / (MARK_BOX[3] - MARK_BOX[1])
    draw_mark(d, (S - w) / 2, (S - h) / 2, h, stroke_col, dot_col, accent_col)
    return img.resize((size, size), Image.LANCZOS)


# Native launch splash: the mark alone, laid out exactly like the app's <AnimatedBrandMark> (whose SVG uses the full
# viewBox, padding included), so the animated splash can take over without a jump. Keep in sync with
# src/features/launch/LaunchSplash.tsx: SPLASH_IMAGE_WIDTH (dp, app.json "imageWidth") and MARK_DP (mark height in dp).
SPLASH_IMAGE_WIDTH = 140
MARK_DP = 78
VIEWBOX = (120, 80, 940, 944)


def splash_mark(size: int = 1024) -> Image.Image:
    S = size * SS
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    h = MARK_DP * size / SPLASH_IMAGE_WIDTH * SS  # viewBox height in pixels
    w = h * (VIEWBOX[2] - VIEWBOX[0]) / (VIEWBOX[3] - VIEWBOX[1])
    draw_mark(d, (S - w) / 2, (S - h) / 2, h, WHITE, WHITE, BLUE_ON_DARK, box=VIEWBOX)
    return img.resize((size, size), Image.LANCZOS)


def main():
    if not FONT.exists():
        raise SystemExit(f"Font not found: {FONT}. Run npm install in the mobile folder first.")
    ASSETS.mkdir(exist_ok=True)
    # App icon: full-bleed navy; the letter row spans ~56% of the width, clear of iOS / Play Store corner rounding.
    lockup(1024, 570, NAVY, WHITE, WHITE, BLUE_ON_DARK, BLUE, WHITE).convert("RGB").save(ASSETS / "icon.png", optimize=True)
    # Android adaptive: launchers crop to a circle / squircle about 66% of the canvas wide, so the lockup stays smaller.
    lockup(1024, 470, (0, 0, 0, 0), WHITE, WHITE, BLUE_ON_DARK, BLUE, WHITE).save(ASSETS / "android-icon-foreground.png", optimize=True)
    Image.new("RGB", (1024, 1024), NAVY[:3]).save(ASSETS / "android-icon-background.png", optimize=True)
    # Monochrome (Android 13+ themed icons): one colour the system tints; letters are cut out of their squares.
    lockup(1024, 470, (0, 0, 0, 0), WHITE, WHITE, WHITE, WHITE, (0, 0, 0, 0)).save(ASSETS / "android-icon-monochrome.png", optimize=True)
    # Splash: transparent logo on the navy launch screen (the splash plugin shows it at a fixed width).
    lockup(1024, 860, (0, 0, 0, 0), WHITE, WHITE, BLUE_ON_DARK, BLUE, WHITE).save(ASSETS / "splash-icon.png", optimize=True)
    # Native launch splash (expo-splash-screen "image"): mark only; the animated splash continues from it.
    splash_mark().save(ASSETS / "splash-mark.png", optimize=True)
    # Favicon: mark only on navy.
    mark_only(48, 34, NAVY, WHITE, WHITE, BLUE_ON_DARK).save(ASSETS / "favicon.png", optimize=True)
    print("Icons written to", ASSETS)


if __name__ == "__main__":
    main()
