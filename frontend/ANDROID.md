# Vayam for Android

## Offline walkthrough

Use the preview for fictional examples only. Each phone runs its own session. No FastAPI server, payment, account or Sarvam key is needed. Closing the app may discard the session. Profiles are switchable, without passwords. The preview uses scripted replies. Invitations, timed delivery, remote AI and synchronization require the connected app. Phone or SMS links may open another app on the device.

1. Tap **Explore Vayam**, then **Type instead**.
2. Tap **Interview prep**, send the example, and tap **Review sharing**.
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

Keep the Sarvam key, database credentials and any service-role keys on the server. Verify email sign-in, family invitations, consent, revocation and voice with separate accounts on two test devices before distributing. Notifications are in-app. For distribution, use Android Studio's signed release build after syncing the connected configuration. Never publish a preview as a connected release.
