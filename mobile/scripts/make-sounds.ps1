param([string] $Out = (Join-Path $PSScriptRoot '..\assets\sounds'))
# Synthesizes the app's notification sounds (16-bit PCM WAV, mono, 44.1 kHz): bell-like tones, so no third-party audio.
#   cnx_chime.wav  - updates: a warm three-note rising chime (C6 E6 G6)
#   cnx_action.wav - needs your action: a brighter two-tone "ding-ding" (G5 -> D6), played twice
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$rate = 44100

function Write-Wav([string]$path, [double[]]$samples) {
  $peak = ($samples | Measure-Object -Maximum -Minimum | ForEach-Object { [Math]::Max([Math]::Abs($_.Maximum), [Math]::Abs($_.Minimum)) })
  $gain = 0.85 / [Math]::Max($peak, 1e-9)
  $ms = New-Object System.IO.MemoryStream
  $w = New-Object System.IO.BinaryWriter $ms
  $data = $samples.Length * 2
  $w.Write([Text.Encoding]::ASCII.GetBytes('RIFF')); $w.Write([int](36 + $data)); $w.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt '))
  $w.Write([int]16); $w.Write([int16]1); $w.Write([int16]1); $w.Write([int]$rate); $w.Write([int]($rate * 2)); $w.Write([int16]2); $w.Write([int16]16)
  $w.Write([Text.Encoding]::ASCII.GetBytes('data')); $w.Write([int]$data)
  foreach ($s in $samples) { $w.Write([int16][Math]::Round([Math]::Max(-1, [Math]::Min(1, $s * $gain)) * 32767)) }
  $w.Flush(); [IO.File]::WriteAllBytes($path, $ms.ToArray()); $w.Dispose()
}

# A struck bell: fundamental plus soft inharmonic partials, fast attack, exponential decay.
function Add-Bell([double[]]$buf, [double]$freq, [double]$start, [double]$decay, [double]$amp) {
  $partials = @(@(1.0, 1.0), @(2.0, 0.32), @(2.76, 0.14), @(4.07, 0.05))
  $from = [int]($start * $rate); $len = [int](($decay * 6) * $rate)
  for ($i = 0; $i -lt $len -and ($from + $i) -lt $buf.Length; $i++) {
    $t = $i / $rate
    $env = [Math]::Min(1, $t / 0.004) * [Math]::Exp(-$t / $decay)
    $v = 0.0
    foreach ($p in $partials) { $v += $p[1] * [Math]::Sin(2 * [Math]::PI * $freq * $p[0] * $t) * [Math]::Exp(-$t * ($p[0] - 1) * 2.2) }
    $buf[$from + $i] += $amp * $env * $v
  }
}

$chime = New-Object double[] ([int](1.3 * $rate))
Add-Bell $chime 1046.50 0.00 0.30 0.8
Add-Bell $chime 1318.51 0.09 0.30 0.75
Add-Bell $chime 1567.98 0.18 0.38 0.9
Write-Wav (Join-Path $Out 'cnx_chime.wav') $chime

$action = New-Object double[] ([int](1.2 * $rate))
Add-Bell $action 783.99 0.00 0.16 0.9
Add-Bell $action 1174.66 0.13 0.2 0.9
Add-Bell $action 783.99 0.46 0.16 0.8
Add-Bell $action 1174.66 0.59 0.26 0.85
Write-Wav (Join-Path $Out 'cnx_action.wav') $action
"Wrote cnx_chime.wav and cnx_action.wav to $Out"
