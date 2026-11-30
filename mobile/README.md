# Codenexify HRMS — mobile app

One app for **Android phones, iPhones, Android tablets and iPads**, portrait and landscape, light and dark mode.
Built with **Expo SDK 58** (React Native 0.88, TypeScript, Expo Router). It talks to the HRMS server's API
(`/api/v1`), so every rule, permission and module of the web portal applies here too.

| Who | What they get |
|---|---|
| Every employee | Clock in / out (location and selfie when the company requires them), leave balances, apply / cancel leave, payslips, holidays, notifications, tasks, people directory, social wall, signed-in devices, change password |
| Managers | Approvals tab: approve or reject their team's leave and overtime |
| HR / admins | Today's snapshot (headcount, present, on leave, pending), employees and profiles, attendance by day, everyone's leave requests, org-wide approvals |

Menus show only what the person's role and the company's plan allow (the server enforces it as well).

## Layout on different screens

- **Phones (portrait):** bottom tab bar, single column.
- **Large phones / small tablets:** two-column cards and grids.
- **Tablets, and phones turned landscape:** a sidebar on the left instead of the bottom bar, two-column home, multi-column lists,
  side-by-side sign-in. Content stops at a readable width on very large screens.
- Safe areas (notches, home indicator) are respected everywhere; the company's brand colour tints the app.

## Run it

Use **Node.js 24 LTS** (React Native 0.88 supports Node 22, 24 and 26+; Node 25 works but prints engine warnings).

```bash
cd mobile
npm install
npx expo start
```

- **On your phone:** install **Expo Go** (Play Store / App Store), scan the QR code. Phone and PC must be on the same Wi-Fi.
  The HRMS server must listen on your network: `dotnet run --project src/Codenexify.HRMS.Web --urls http://0.0.0.0:5080`,
  and in the app tap **Server** on the sign-in screen and enter `http://<your-PC-IP>:5080`.
- **In a browser (quick preview):** press `w`, or `npx expo start --web`. The server must allow the preview's address:
  `Cors:MobileWebOrigins` in `appsettings.Development.json` (already set for `http://localhost:8081`).
- **Android emulator / iOS simulator:** press `a` / `i` (needs Android Studio / Xcode).

Checks before committing:

```bash
npx tsc --noEmit      # types
npx expo-doctor       # dependency and config health
```

Always add libraries with `npx expo install <package>` so versions match SDK 58.

## Configure

- `app.json` → `expo.extra.apiUrl`: the server address for local development. Release APKs get the live address from
  `scripts/build-apk.ps1` (`-ApiUrl`, default `https://hrms.codenexifytechnologies.com`). Users can still change it on the
  sign-in screen (for self-hosted companies).
- App name, icons, bundle id (`com.codenexify.hrms`), permission texts: `app.json`.

## Build the Android APK (on this PC, no Expo account)

One-time setup: JDK 17 (`JAVA_HOME`), Android SDK at `E:\Android\Sdk` (`ANDROID_HOME`) with `platforms;android-37.0`,
`build-tools;37.0.0`, `ndk;27.1.12297006` and `cmake;3.22.1` (accept the licences with `sdkmanager --licenses`),
`GRADLE_USER_HOME=E:\Android\.gradle`, and Windows long paths enabled.

```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-apk.ps1
```

The APK is written to `build\Codenexify-HRMS-<version>.apk` (64-bit ARM phones; add `-AllArchitectures` for old 32-bit
devices). It is signed with the standard debug key: fine for testing; for the Play Store, create your own release key and
keep it safe. iPhone builds need a Mac with Xcode.

Live servers must use **HTTPS** (Android and iOS block plain HTTP in release builds).

## How it works

- **Sign-in:** company code + email + password → a short-lived access token and a long-lived refresh token.
  Tokens live in the device keychain / keystore (`expo-secure-store`; the browser preview uses sessionStorage).
  The app renews the access token in the background; every renewal replaces the refresh token, and reusing an old one ends the
  session (stolen-token protection). Sessions end after 30 days unused or 180 days in total, when the password changes, or when
  signed out from **More → Signed-in devices**. A temporary password set by HR must be changed first.
- **Clock-in:** location is read only when the company's plan has GPS attendance; a selfie is taken only when the server asks
  for one (front camera, resized to a small JPEG).
- **Data:** TanStack Query caches each screen, refreshes on pull-down and after actions, and retries only errors that can recover.

## Folder map

```
src/app/                 screens (Expo Router: every file is a route)
  sign-in.tsx, change-password.tsx
  (app)/(tabs)/          Home, Attendance, Leave, Approvals, More
  (app)/...              leave-apply, payslips, notifications, tasks, holidays, people, wall, devices, password, hr/*
src/components/          design system (ui.tsx), dialogs & toasts, date picker, page header
src/features/            clock-in, approvals, change-password
src/lib/                 API client (token renewal), typed queries, formatting (₹, dates), permissions
src/theme/               colours (light/dark, brand), spacing, type scale, screen-size classes
```
