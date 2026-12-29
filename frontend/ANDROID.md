# Vayam for Android

[Download Vayam v1.6 preview](https://github.com/Adarshmilan/Vayam/releases/download/v1.6-preview/Vayam-Android.apk) or [open the website](https://vayam.onrender.com/). The APK updates earlier previews in place. Open it on Android and sign in over Wi-Fi or mobile data. No USB cable or laptop is required. **Try demo account** opens five fictional profiles, even while the server wakes up.

## Local USB build for developers

Build `Vayam-Local.apk` with the USB script below and install it on a test device. Choose **Try demo account** to try fictional data without a computer. Tap **Profile → Exit demo** to return to the start screen.

For signed-in testing on the paired laptop, enable USB debugging on a test phone, connect it with a data cable and authorize this computer. Double-click [Start-Vayam-USB.cmd](../Start-Vayam-USB.cmd) and keep the window open. When it says **Ready**, open Vayam, tap **Retry** if prompted and choose **Sign in** or **Sign up**. This mode uses the project's real Supabase accounts and data. Sarvam requests may consume credits. Sign out when finished, press Ctrl+C in the launcher and disable USB debugging.

The launcher forwards port 8877 over USB to a loopback-only HTTPS bridge. It uses the signed-in Vayam backend on port 8000 and starts it if needed. For a new build, install the Windows tools listed below, Git for Windows and the backend dependencies. Set up [signed-in mode](../docs/SETUP.md#connect-services), run `npm.cmd ci` in frontend and run `.\build-usb.ps1` from that folder with the Android Gradle dependencies cached. The build pairs the APK with a local test certificate. Keep the private key under `.tmp/usb` on this laptop. Rebuild and reinstall if that directory is removed or the certificate expires.

## Offline walkthrough

Use the preview for fictional examples only. Each phone runs its own session. No FastAPI server, payment, account or Sarvam key is needed. Closing the app may discard the session. Profiles are switchable, without passwords. The four sample prompts work offline. In the connected preview, type your own question for a live Sarvam reply without signing in. The current message and up to four recent messages from that demo profile go to Sarvam. Invitations, live voice calls, timed delivery and synchronization require sign-in. Phone or SMS links may open another app on the device.

1. Tap **Try demo account** in the connected preview or **Explore Vayam** in a standalone offline build. Then tap **Type instead**.
2. Tap **Family video call**, send the example, and tap **Review sharing**.
3. Select only **Grandpa**, then **Share with selected**.
4. Tap the profile picture and switch to **Grandpa** to see the Hindi suggestion.
5. Return to Adarsh and revoke the share under **More → Privacy**.

## Build the preview on Windows

Install Node 22.12+, JDK 21, Android SDK 36 and Android Build Tools 35.0.0. Set JAVA_HOME and ANDROID_HOME. From the frontend folder run these commands in PowerShell.

```powershell
npm.cmd ci
npm.cmd run android:preview
Set-Location android
.\gradlew.bat assembleDebug
```

The debug-signed APK is at `android/app/build/outputs/apk/debug/app-debug.apk`. Its application ID is `in.vayam.family.preview`. Use the same signing key for updates. Keep signing keys and generated APKs out of Git.

## Connected build

Use a separate hosted database and authenticated FastAPI deployment with DEMO_MODE=false. Include https://localhost in the backend ALLOWED_ORIGINS for Capacitor Android. Set these public values in frontend/.env.android.local before running `npm.cmd run android:sync` from frontend.

```dotenv
VITE_API_BASE=https://your-api.example.org/api
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

For the hosted Vayam preview, use `VITE_API_BASE=https://vayam.onrender.com/api` and the matching Supabase project. Existing values in `.env.local` are loaded automatically. From `frontend` run:

```powershell
npm.cmd run android:sync
Set-Location android
.\gradlew.bat :app:assembleConnectedPreview
```

The APK is under `app/build/outputs/apk/connectedPreview/`. This non-debuggable variant uses the preview package ID and the original machine's debug signing key so testers can update in place. Use a dedicated release key and the release variant for Play Store distribution.

Keep the Sarvam key, database credentials and any service-role keys on the server. Verify email sign-in, family invitations, consent, revocation and voice with separate accounts on two test devices before distributing. Notifications are in-app. For distribution, use Android Studio's signed release build after syncing the connected configuration. Never publish a preview as a connected release.
