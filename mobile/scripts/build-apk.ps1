<#
.SYNOPSIS
  Builds the Android APK on this PC (no Expo account, no cloud).

.DESCRIPTION
  1. Regenerates the native android/ project from app.json (icons, splash, permissions): npx expo prebuild.
  2. Builds a release APK with Gradle; the JavaScript is bundled in with the live API address.
  3. Copies the result to mobile\build\Codenexify-HRMS-<version>.apk.

  Needs (one-time setup): JDK 17 (JAVA_HOME), Android SDK at E:\Android\Sdk (ANDROID_HOME) with platform 37,
  build-tools 37.0.0, NDK 27.1.12297006 and CMake 3.22.1, and Windows long paths enabled.

.PARAMETER ApiUrl
  Server the app talks to. Default: the live site.

.PARAMETER AllArchitectures
  Also build for old 32-bit and x86 devices (bigger APK, slower build). Default: arm64-v8a only (all phones since ~2017).

.PARAMETER SkipPrebuild
  Reuse the existing android/ folder (faster, only when app.json and native packages didn't change).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
#>
param(
  [string]$ApiUrl = 'https://hrms.codenexifytechnologies.com',
  [switch]$AllArchitectures,
  [switch]$SkipPrebuild
)

$ErrorActionPreference = 'Stop'
$mobile = Split-Path -Parent $PSScriptRoot
Set-Location $mobile

# Environment: use the user variables even in a terminal opened before they were set.
foreach ($name in 'JAVA_HOME', 'ANDROID_HOME', 'GRADLE_USER_HOME') {
  if (-not [Environment]::GetEnvironmentVariable($name, 'Process')) {
    $value = [Environment]::GetEnvironmentVariable($name, 'User')
    if ($value) { [Environment]::SetEnvironmentVariable($name, $value, 'Process') }
  }
}
if (-not $env:JAVA_HOME -or -not (Test-Path "$env:JAVA_HOME\bin\java.exe")) { throw 'JAVA_HOME is not set to a JDK 17 folder.' }
if (-not $env:ANDROID_HOME -or -not (Test-Path $env:ANDROID_HOME)) { throw 'ANDROID_HOME is not set to the Android SDK folder.' }
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:EXPO_PUBLIC_API_URL = $ApiUrl
$env:NODE_ENV = 'production'

Write-Host "API address baked into the app: $ApiUrl" -ForegroundColor Cyan

if (-not $SkipPrebuild -or -not (Test-Path "$mobile\android")) {
  Write-Host 'Generating the native Android project (expo prebuild)...' -ForegroundColor Cyan
  npx expo prebuild --platform android --clean --no-install
  if ($LASTEXITCODE -ne 0) { throw 'expo prebuild failed.' }
}

# Windows long paths: native libraries (e.g. react-native-worklets) create build paths over 260 characters. Building needs
# the Windows setting on AND a CMake whose Ninja understands long paths (3.31+; the 3.22.1 React Native asks for doesn't).
$longPaths = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem' -Name LongPathsEnabled -ErrorAction SilentlyContinue).LongPathsEnabled
if ($longPaths -ne 1) {
  throw ('Windows long paths are off, so the native build will fail with "No such file or directory". In an Administrator PowerShell run: ' +
    'New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force')
}
$cmake = Get-ChildItem "$env:ANDROID_HOME\cmake" -Directory -ErrorAction SilentlyContinue |
  Where-Object { [version]$_.Name -ge [version]'3.31' } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $cmake) { throw "Install a long-path-aware CMake: sdkmanager ""cmake;3.31.6""" }

# Tell Gradle where the SDK and that CMake are (prebuild doesn't write local.properties).
@(
  "sdk.dir=$($env:ANDROID_HOME -replace '\\', '\\')"
  "cmake.dir=$($cmake.FullName -replace '\\', '\\')"
) | Set-Content -Encoding ascii "$mobile\android\local.properties"
Write-Host "Using CMake $($cmake.Name) (long-path aware)" -ForegroundColor Cyan

$arch = if ($AllArchitectures) { 'armeabi-v7a,arm64-v8a,x86,x86_64' } else { 'arm64-v8a' }
Write-Host "Building the release APK for $arch (first build takes 15-30 minutes)..." -ForegroundColor Cyan
Push-Location "$mobile\android"
try {
  .\gradlew.bat assembleRelease "-PreactNativeArchitectures=$arch" --no-daemon
  if ($LASTEXITCODE -ne 0) { throw 'Gradle build failed (see the output above).' }
} finally {
  Pop-Location
}

$apk = "$mobile\android\app\build\outputs\apk\release\app-release.apk"
if (-not (Test-Path $apk)) { throw "Build finished but $apk was not found." }
$version = (Get-Content "$mobile\app.json" -Raw | ConvertFrom-Json).expo.version
New-Item -ItemType Directory -Force "$mobile\build" | Out-Null
$out = "$mobile\build\Codenexify-HRMS-$version.apk"
Copy-Item $apk $out -Force
Write-Host ("APK ready: {0} ({1:N1} MB)" -f $out, ((Get-Item $out).Length / 1MB)) -ForegroundColor Green
Write-Host 'Uninstall any Expo-built copy of the app from the phone first (different signing key).' -ForegroundColor Yellow
