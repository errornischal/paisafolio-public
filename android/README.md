# Paisafolio Android app

A thin native shell around the website (`https://paisafolio.vercel.app/`) in a WebView,
plus the native pieces a website can't do: splash, Google account sheet, push
notifications, biometric lock, haptics, home-screen shortcuts.

Almost every feature lives in the website (`app.js`, `index.html`, `styles.css`) and
reaches users without a new APK. Build a new APK only when something in `android/`
changes.

## What you need

| Thing | Where it lives | Committed? |
|---|---|---|
| Source (this folder) | repo `android/` | yes |
| Signing keystore `paisafolio-release.keystore` | owner's private handover bundle | **never** |
| Keystore password (store and key share one password; alias `paisafolio`) | owner's private handover bundle | **never** |
| `firebase.properties` (Firebase Android config: appId, apiKey, projectId, senderId) | owner's handover bundle; copy it into `android/` | **never** (gitignored) |
| JDK 17+ (21 works) | install | n/a |
| Android SDK with platform 35 and build-tools 35.0.0 | `ANDROID_HOME` (default `/opt/android-sdk`) | n/a |
| Gradle 8.14.x (AGP 8.7.3) | install, `gradle` on PATH | n/a |

Android only installs an update when it is signed with the same key as the installed
app. **Losing the keystore means users must uninstall and reinstall.** Keep two copies
in safe places (for example a password manager and an offline drive).

Signing certificate SHA-1 (public, used by Google sign-in):
`E8:41:FD:A5:37:44:EE:88:F1:E4:61:5E:A2:19:DD:B5:2B:D6:0F:72`

## Build

```bash
cp /safe/place/firebase.properties android/        # once
cd android
# bump versionCode (+1) and versionName in build.gradle first
KEYSTORE=/safe/place/paisafolio-release.keystore KS_PASS='…' ./build.sh
```

`build.sh` runs `gradle assembleRelease`, copies the signed APK to
`android/paisafolio.apk` and to `../Paisafolio.apk`, then verifies the signature with
apksigner. The website serves the root copy, `/Paisafolio.apk`, to Android phones
(Settings > Download the Android app; headers are in `vercel.json`). Commit the new
`Paisafolio.apk` together with the `build.gradle` bump, and push to `main`.

`firebase.properties` format (values come from `google-services.json` of Firebase
project `paisafolio-12`):

```
appId=1:…:android:…
apiKey=…
projectId=paisafolio-12
senderId=…
```

Without it the build still works; the app then falls back to checking an inbox every
30 minutes instead of instant push.

If Maven Central rate-limits the build (HTTP 429), `settings.gradle` already uses
mirrors. A clean build with `gradle clean` first fixes odd resource errors.

## Layout

- `AndroidManifest.xml`: package `app.paisafolio`, minSdk 26, targetSdk 35. Permissions: internet, notifications, biometric, boot (to re-arm the inbox job).
- `src/app/paisafolio/MainActivity.java`: the WebView, splash, Google sign-in (Credential Manager, AccountManager fallback), biometric lock, file save, and the JS bridge `window.PaisafolioAndroid`. Bridge methods: `googleSignIn`, `pushToken`, `notifAllowed`, `pushOn`, `setPush`, `checkInbox`, `askNotif`, `ready`, `setBars`, `haptic`, `bioStatus`, `bioEnabled`, `setBioEnabled`, `bioPrompt`, `hideRecents`, `setHideRecents`, `version`, `save`. The app calls back into the page with `window.pfNative('pause'|'resume'|'notif')`.
- `src/app/paisafolio/App.java`: starts Firebase from the `BuildConfig.FB_*` fields and registers the push token.
- `src/app/paisafolio/PushService.java`: receives Firebase data messages and shows them.
- `src/app/paisafolio/InboxJob.java`: device token, notification channel, and the 30-minute fallback inbox check (`GET /api/push` with header `X-Device`).
- `res/`: icons (vector), theme, strings, launcher shortcuts.
- `proguard-rules.pro`: keeps the `@JavascriptInterface` methods through minify.

## How push reaches the phone

The server (`api/_push.js`) picks a route per device row in `push_devices`:

- Android with a Firebase token: Firebase Cloud Messaging (`api/_fcm.js`, needs the Vercel env `FIREBASE_SERVICE_ACCOUNT`).
- Android with a 43-character device token (no Firebase): a row in `push_inbox`, which the app collects.
- Web: Web Push (`api/_webpush.js`).

The website asks for notification permission and saves the device through the bridge.
`api/notify.js` runs hourly from pg_cron.

## Google sign-in in the app

The app shows Google's own account sheet through Credential Manager. That needs an
**Android** OAuth client in Google Cloud (the sign-in project) with package
`app.paisafolio` and the SHA-1 above, plus the web client id the site already uses.
If that client is missing, the app falls back to the plain account picker.

## Release checklist

1. Change files in `android/` and test on a phone (`adb install -r paisafolio.apk`).
2. Bump `versionCode` (+1) and `versionName` in `build.gradle`.
3. Build with the keystore, then commit `android/` changes and `Paisafolio.apk`.
4. Add a CHANGELOG entry (`## Android x.y.z (date): …`) and, if it helps, screenshots in `updates/` (see `updates/README.md`).
5. Push to `main`; Vercel deploys and phones get the new APK from Settings.
