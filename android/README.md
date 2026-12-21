# ShitBucket for Android

The installed Android app: the web app at www.shitbucket.fyi opened full screen in Chrome
(a Trusted Web Activity), plus three home-screen widgets:

| Widget  | Shows                                               | Taps                                     |
|---------|-----------------------------------------------------|------------------------------------------|
| Workout | Today's exercises and sets, this week's training days | Card → Workout tab, + → log an exercise |
| Period  | Cycle day, phase, days until the next period        | Card → Period tab, button → check-in     |
| To-do   | Up to 5 open tasks, how many are left               | Circle → tick off, + → add a task        |

Each one is a separate widget in the phone's widget list, so add only the ones you want.

## One-time setup

1. **Database.** In Supabase → SQL editor, run `supabase/android-widgets.sql`. It needs the
   `device_tokens` table and `create_device_token` function from `supabase-schema.sql`
   (the "Wearable device sync" section), so run that section first if it isn't there yet.
2. **Deploy the web app** (this branch), so `/api/widget` and the To-do tab are live.

## Build and install

1. Install [Android Studio](https://developer.android.com/studio) (it includes Java and the SDK).
2. Open the `android/` folder in Android Studio. Let it sync Gradle. If it asks to create
   the Gradle wrapper, say yes.
3. Plug in the phone with USB debugging on, then press Run. You can also use Build → Build APK(s).

## Connect the widgets

1. Long-press the home screen → Widgets → ShitBucket → drag out Workout, Period or To-do.
2. Tap a widget. It says "Tap to connect". Choose **Open Settings**.
3. In Settings → Android widgets, tap **Connect widgets**, then **Finish in the ShitBucket app**.
   The widgets fill in within a few seconds.

The connection shows up as "Android widgets" under Settings → Devices. Revoke it there to
disconnect the phone.

Widgets refresh every 15 minutes, when you open the app, and right after you tick a task.

## Full-screen app (no URL bar)

Chrome only hides its URL bar when the site lists this app's signing key. After the first build:

```sh
# debug builds
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android | grep SHA256
```

Put that fingerprint in `public/.well-known/assetlinks.json` and deploy:

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.shitbucket.twa",
    "sha256_cert_fingerprints": ["AA:BB:…"]
  }
}]
```

Until then the app still works, but shows a small URL bar at the top.

## Release signing

Create `android/keystore.properties` (git-ignored):

```
storeFile=../android.keystore
storePassword=…
keyAlias=android
keyPassword=…
```

Add that key's SHA256 fingerprint to `assetlinks.json` too.
