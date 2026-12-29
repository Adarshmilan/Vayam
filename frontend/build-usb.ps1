# Build a debug APK paired with this checkout. Keep the TLS private key out of the APK.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$usb = Join-Path $PSScriptRoot '../.tmp/usb'
New-Item -ItemType Directory -Force "$usb/res/xml","$usb/res/raw" | Out-Null
$cert = "$usb/res/raw/vayam_usb.pem"
if (!(Test-Path "$usb/key.pem") -or !(Test-Path $cert)) {
    $openssl = 'C:\Program Files\Git\usr\bin\openssl.exe'
    if (!(Test-Path $openssl)) { $openssl = 'openssl' }
    & $openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj '/CN=Vayam USB' -addext 'subjectAltName=IP:127.0.0.1' -keyout "$usb/key.pem" -out $cert
    if ($LASTEXITCODE) { throw 'Could not create local test certificate' }
}
@'
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:networkSecurityConfig="@xml/vayam_usb_network" />
</manifest>
'@ | Set-Content -Encoding ascii "$usb/AndroidManifest.xml"
@'
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config>
    <domain>127.0.0.1</domain>
    <trust-anchors><certificates src="@raw/vayam_usb" /></trust-anchors>
  </domain-config>
</network-security-config>
'@ | Set-Content -Encoding ascii "$usb/res/xml/vayam_usb_network.xml"

$env:VITE_API_BASE = 'https://127.0.0.1:8877/api'
npm.cmd run android:usb
if ($LASTEXITCODE) { throw 'Web build failed' }
Set-Location android
.\gradlew.bat :app:assembleDebug -PvayamUsb --offline --console=plain --max-workers=3
if ($LASTEXITCODE) { throw 'APK build failed' }
Copy-Item app/build/outputs/apk/debug/app-debug.apk ../../Vayam-Local.apk
