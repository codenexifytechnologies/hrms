param([Parameter(Mandatory)] [string] $Out)
# Generates the app icon set from the Codenexify mark geometry (viewBox 120 80 820 864, same as BrandLogo.tsx).
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Out | Out-Null

function C([int]$a, [string]$hex) { $c = [System.Drawing.ColorTranslator]::FromHtml($hex); [System.Drawing.Color]::FromArgb($a, $c.R, $c.G, $c.B) }
$navy = '#0B1F3A'; $deep = '#071430'; $blue = '#2563FF'; $amber = '#F5B841'; $amberHi = '#FFE08A'

function New-Canvas([int]$size) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'; $g.InterpolationMode = 'HighQualityBicubic'; $g.PixelOffsetMode = 'HighQuality'; $g.CompositingQuality = 'HighQuality'
  return @($bmp, $g)
}

function Radial($g, [float]$cx, [float]$cy, [float]$r, $inner, $outer) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddEllipse($cx - $r, $cy - $r, 2 * $r, 2 * $r)
  $b = New-Object System.Drawing.Drawing2D.PathGradientBrush $p
  $b.CenterPoint = New-Object System.Drawing.PointF $cx, $cy
  $b.CenterColor = $inner; $b.SurroundColors = @($outer)
  $g.FillPath($b, $p); $b.Dispose(); $p.Dispose()
}

# Mark bounding box in viewBox units: x 146..916, y 96..928 -> centre (531, 512), height 832.
function Map([float]$s, [float]$cx, [float]$cy) { return @{ S = $s; X = $cx - 531 * $s; Y = $cy - 512 * $s } }
function P($m, [float]$x, [float]$y) { New-Object System.Drawing.PointF ($m.X + $x * $m.S), ($m.Y + $y * $m.S) }

function Hex-Path($m) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $pts = @((P $m 832 327), (P $m 512 142), (P $m 192 327), (P $m 192 697), (P $m 512 882), (P $m 832 697))
  $path.AddLines([System.Drawing.PointF[]]$pts)
  return $path
}
function Round-Pen($color, [float]$w) {
  $pen = New-Object System.Drawing.Pen $color, $w
  $pen.StartCap = 'Round'; $pen.EndCap = 'Round'; $pen.LineJoin = 'Round'
  return $pen
}
function Dot($g, $m, [float]$x, [float]$y, [float]$r, $brush) { $c = P $m $x $y; $rr = $r * $m.S; $g.FillEllipse($brush, $c.X - $rr, $c.Y - $rr, 2 * $rr, 2 * $rr) }

# The mark. $mono = single colour (themed / notification icons); otherwise white C, amber "sun" node with halo.
function Draw-Mark($g, $m, [bool]$mono, $monoColor, [bool]$shadow) {
  $hex = Hex-Path $m
  if ($shadow) {
    # Soft drop shadow: stacked wide, faint strokes shifted down.
    foreach ($i in 1..10) {
      $sm = @{ S = $m.S; X = $m.X; Y = $m.Y + $i * 2.2 * $m.S * 1.4 }
      $sp = Hex-Path $sm
      $pen = Round-Pen (C 9 '#000000') ((92 + $i * 7) * $m.S)
      $g.DrawPath($pen, $sp); $pen.Dispose(); $sp.Dispose()
    }
  }
  $white = if ($mono) { $monoColor } else { C 255 '#FFFFFF' }
  $pen = Round-Pen $white (92 * $m.S); $g.DrawPath($pen, $hex); $pen.Dispose()

  if ($mono) {
    $bar = New-Object System.Drawing.Pen $monoColor, (52 * $m.S)
    $g.DrawLine($bar, (P $m 512 512), (P $m 840 512)); $bar.Dispose()
    $b = New-Object System.Drawing.SolidBrush $monoColor
    Dot $g $m 512 512 76 $b; Dot $g $m 840 512 76 $b; $b.Dispose()
  } else {
    # Halo rings around the sun node.
    $c = P $m 840 512
    Radial $g $c.X $c.Y (190 * $m.S) (C 150 $amber) (C 0 $amber)
    $ring = New-Object System.Drawing.Pen (C 110 $amberHi), (10 * $m.S)
    $rr = 122 * $m.S; $g.DrawEllipse($ring, $c.X - $rr, $c.Y - $rr, 2 * $rr, 2 * $rr); $ring.Dispose()
    # Link: white fading into amber.
    $a = P $m 512 512; $z = P $m 840 512
    $lg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $a, $z, (C 255 '#FFFFFF'), (C 255 $amber)
    $bar = New-Object System.Drawing.Pen $lg, (52 * $m.S); $g.DrawLine($bar, $a, $z); $bar.Dispose(); $lg.Dispose()
    $wb = New-Object System.Drawing.SolidBrush (C 255 '#FFFFFF'); Dot $g $m 512 512 76 $wb; $wb.Dispose()
    # Sun node: amber with a bright core.
    $sb = New-Object System.Drawing.SolidBrush (C 255 $amber); Dot $g $m 840 512 80 $sb; $sb.Dispose()
    Radial $g ($c.X - 18 * $m.S) ($c.Y - 20 * $m.S) (62 * $m.S) (C 255 '#FFF6D6') (C 0 $amberHi)
  }
  $hex.Dispose()
}

# Background: blue-to-navy diagonal, amber glow where the sun node sits, glossy highlight top-left, darker rim.
function Draw-Background($g, [int]$size, $m) {
  $rect = New-Object System.Drawing.Rectangle 0, 0, $size, $size
  $lg = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, (C 255 $blue), (C 255 $navy), 55.0
  $blend = New-Object System.Drawing.Drawing2D.ColorBlend 3
  $blend.Colors = @((C 255 '#3A74FF'), (C 255 '#1740C8'), (C 255 '#0B2370'), (C 255 $deep)); $blend.Positions = @(0.0, 0.38, 0.72, 1.0)
  $lg.InterpolationColors = $blend
  $g.FillRectangle($lg, $rect); $lg.Dispose()
  $c = P $m 840 512
  Radial $g $c.X $c.Y ($size * 0.2) (C 60 $amber) (C 0 $amber)
  Radial $g ($size * 0.2) ($size * 0.1) ($size * 0.5) (C 34 '#FFFFFF') (C 0 '#FFFFFF')
  Radial $g ($size * 0.5) ($size * 1.08) ($size * 0.62) (C 80 '#000000') (C 0 '#000000')
}

function Save($bmp, [string]$name) { $bmp.Save((Join-Path $Out $name), [System.Drawing.Imaging.ImageFormat]::Png); $bmp.Dispose() }

# 1. icon.png (iOS + legacy Android): full bleed, mark ~55% tall.
$bmp, $g = New-Canvas 1024; $m = Map 0.66 512 512
Draw-Background $g 1024 $m; Draw-Mark $g $m $false $null $true; $g.Dispose(); Save $bmp 'icon.png'

# 2. Adaptive icon layers (Android crops to a circle/squircle; keep the mark inside the 66% safe zone).
$mA = Map 0.52 512 512
$bmp, $g = New-Canvas 1024; Draw-Background $g 1024 $mA; $g.Dispose(); Save $bmp 'android-icon-background.png'
$bmp, $g = New-Canvas 1024; Draw-Mark $g $mA $false $null $true; $g.Dispose(); Save $bmp 'android-icon-foreground.png'
$bmp, $g = New-Canvas 1024; Draw-Mark $g $mA $true (C 255 '#FFFFFF') $false; $g.Dispose(); Save $bmp 'android-icon-monochrome.png'

# 3. Notification small icon: white silhouette on transparent (Android tints it).
$bmp, $g = New-Canvas 192; Draw-Mark $g (Map 0.19 96 96) $true (C 255 '#FFFFFF') $false; $g.Dispose(); Save $bmp 'notification-icon.png'

# 4. Favicon (48) and a preview of the adaptive icon as Android shows it (circle mask).
$src = [System.Drawing.Image]::FromFile((Join-Path $Out 'icon.png'))
$bmp, $g = New-Canvas 48; $g.DrawImage($src, 0, 0, 48, 48); $g.Dispose(); Save $bmp 'favicon.png'
$bmp, $g = New-Canvas 512
$clip = New-Object System.Drawing.Drawing2D.GraphicsPath; $clip.AddEllipse(0, 0, 512, 512); $g.SetClip($clip)
$g.DrawImage($src, 0, 0, 512, 512); $g.Dispose(); Save $bmp 'preview-round.png'
$src.Dispose()
"done"
