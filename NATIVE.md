# Daily Log – Android / native reference (old app)

Source: `atharva26mane/daily-log`, folder `android-app/`, `scripts/patch.py`, `.github/workflows/android*.yml`, and the native calls in `index.html` (line numbers point to `index.html`).
No passwords or keys are written here. `android-app/debug.keystore` is the signing key kept in the repo; its passwords are not copied.

---

## 1. How the Android app is built (overview)

| Item | Value |
|---|---|
| Wrapper | Capacitor 6 (`@capacitor/android`, `@capacitor/cli`, `@capacitor/core` `^6.2.0`) |
| App id | `com.atharva.dailylog` (test build: `com.atharva.dailylog.test`) |
| App name | `Daily Log` (test build: `Daily Log TEST`) |
| What it shows | **Normal APK loads the live site** `https://daily-log-5jbg.onrender.com` (`server.url`). `www/index.html` only does `location.replace(<site>)`. **Test APK bundles the site** (`index.html`, `sw.js`, manifest, JS, images) in `www/` and runs it from `https://localhost`. |
| `capacitor.config.json` | `webDir: "www"`, `server: {url, androidScheme: "https", allowNavigation: ["daily-log-5jbg.onrender.com", "*.supabase.co"]}`, `android: {backgroundColor: "#FDF8E3", allowMixedContent: false}`. No `plugins` block. |
| Android project | **Not in git.** CI runs `npx cap add android` every time, then `scripts/patch.py` adds everything custom. |
| Custom code | `android-app/native/java/*.java` (16 files) and `android-app/native/res/{drawable,layout,values,xml}`, copied in by `patch.py`. |
| Signing | Debug build (`assembleDebug`) signed with the repo `debug.keystore` copied to `~/.android/debug.keystore`, so every build installs over the last one. |
| Version | `versionCode = GITHUB_RUN_NUMBER`, `versionName = "1.0.<run>"`. |
| Native "level" | `WidgetUtil.LEVEL = 4`. The site reads it (`WidgetBridge.info()`) to decide which native features exist and to show the "update the app" prompt. |

---

## 2. Java classes (all `package com.atharva.dailylog`)

All classes use `R.layout…` / `R.id…` without an import, so **the Java package must equal the Gradle `namespace`** (the template sets it from `appId` at `cap add` time).

### 2.1 Class list

| Class | Kind | What it does |
|---|---|---|
| `MainActivity` | `BridgeActivity` | `registerPlugin(WidgetBridgePlugin.class)`, `registerPlugin(Wp2BridgePlugin.class)` before `super.onCreate`. |
| `WidgetBridgePlugin` | Capacitor plugin `"WidgetBridge"` | Home-screen widget data in/out, screenshot block (section 3.1). |
| `Wp2BridgePlugin` | Capacitor plugin `"Wp2Bridge"` | Water-plan (wp2) reminders, plan data for wp2 widgets, body-signal taps (section 3.2). |
| `WidgetUtil` | helper | Shared prefs `dl_widget`, 4 AM day key, drawing of the 5 classic widgets, `open()` and `addIntent()` pending intents, 15-min tick alarm, `refreshAll()`. |
| `WaterWidget` | `AppWidgetProvider` | Water tank widget. Handles `ADD_WATER` and `TICK`. |
| `TimelineWidget` | `AppWidgetProvider` | Day timeline (draws a strip bitmap). Handles `ADD_WATER`, `TICK`, `onAppWidgetOptionsChanged` (redraw on resize). Target of the 15-min tick. |
| `QuickWidget` | `AppWidgetProvider` | Row of quick water buttons. Handles `ADD_WATER`, `TICK`. |
| `TodoWidget` | `AppWidgetProvider` | Up to 3 to-dos. `onUpdate` only. |
| `SnippetsWidget` | `AppWidgetProvider` | Count of new snippets. `onUpdate` only. |
| `NextSipWidget` | `AppWidgetProvider` | wp2 "Widget A": next planned sip with a "Drank N ml" button. Handles `ADD_WATER` and `WP2_TICK`. |
| `SignalsWidget` | `AppWidgetProvider` | wp2 "Widget B": tap body signals (urine / lips / sweat). Handles `WP2_SEL`, `WP2_SIG`, `WP2_TICK`. |
| `Wp2Widgets` | helper | Draws NextSip and Signals, own 15-min tick (`WP2_TICK`, request code 98), `refresh()`. |
| `WaterReminders` | helper | Stores the wp2 reminder list, sets **one** alarm, posts notifications, snooze, boot re-arm. |
| `ReminderCore` | pure Java (no Android) | Reminder rules, unit-tested on a plain JDK (`tests/native/run.sh`). |
| `WaterAlarmReceiver` | `BroadcastReceiver` (not exported) | `WP2_FIRE` → `WaterReminders.onFire`; `WP2_SNOOZE` → `onSnooze`. |
| `WaterBootReceiver` | `BroadcastReceiver` (exported) | `BOOT_COMPLETED`, `QUICKBOOT_POWERON`, `MY_PACKAGE_REPLACED` → `WaterReminders.onBoot` (re-arms the saved plan). |

### 2.2 Intent actions (all explicit: `new Intent(ctx, SomeClass.class)`)

| Action string | Sent to | Extras | Meaning |
|---|---|---|---|
| `com.atharva.dailylog.ADD_WATER` (`WidgetUtil.ADD_WATER`) | the widget class that drew the button | `ml` int | Add water from a widget (saved to `pendingList`, see 2.4). |
| `com.atharva.dailylog.WIDGET_TICK` (`WidgetUtil.TICK`) | `TimelineWidget` | – | 15-min redraw of the classic widgets. |
| `com.atharva.dailylog.WP2_TICK` | `NextSipWidget` | – | 15-min redraw of wp2 widgets. |
| `com.atharva.dailylog.WP2_SEL` | `SignalsWidget` | `k` (kind) | Pick which signal to answer (stored in `sigSel`). |
| `com.atharva.dailylog.WP2_SIG` | `SignalsWidget` | `k`, `v` (option index) | Save a signal answer (to `pendingSig`). |
| `com.atharva.dailylog.WP2_FIRE` | `WaterAlarmReceiver` | – | Plan alarm rang. |
| `com.atharva.dailylog.WP2_SNOOZE` | `WaterAlarmReceiver` | `id, at, end, ml, title, body, posted` | Snooze button on a reminder. |
| `com.atharva.dailylog.next.WP2_REJECT` (new app only) | `WaterAlarmReceiver` | `item`, `id` | Reject on a call-like alert: buzz off, alert closed, nothing logged, never back (`ReminderCore.reject`). Back on the alert page is not an answer: buzz off, the notification stays. |
| `VIEW com.atharva.dailylog://go/<target>` | the app itself (`setPackage(getPackageName())`) | – | Widget / notification tap opens a screen. Built in `WidgetUtil.open(c, code, target)`; with no target it uses the launch intent. |

### 2.3 PendingIntent request codes (all `FLAG_UPDATE_CURRENT | FLAG_IMMUTABLE`)

| Code | Use |
|---|---|
| 1, 2 | Water widget (open / add) |
| 3 | Todo widget open |
| 4 | Snippets widget open |
| 10–13 | Timeline widget |
| 20–24 | Quick widget buttons |
| 30, 31 | NextSip: open `water` / "Drank" button |
| 40–43 | Signals: open and kind selectors (`41 + i`) |
| `100 + kind*10 + option` | Signals option buttons |
| 98 | wp2 tick alarm (inexact repeating, RTC, 15 min) |
| 99 | classic tick alarm (inexact repeating, RTC, 15 min) |
| 7000 | Reminder notification content → open `water` |
| 7001 (`ALARM_CODE`) | The one wp2 reminder alarm |
| notification id | Snooze action uses the reminder `id` as its request code |

### 2.4 SharedPreferences

| File | Key | Shape | Written by | Read by |
|---|---|---|---|---|
| `dl_widget` | `json` | Widget summary from the site (3.1) | `WidgetBridge.update` | classic widgets |
| `dl_widget` | `pendingList` | JSON `[[ms, ml], ...]` water tapped on widgets | `ADD_WATER` handlers (`WidgetUtil`) | `WidgetBridge.takePending` (then cleared) |
| `dl_widget` | `pendingMl` | int (old single total) | legacy | `takePending` (returned + cleared) |
| `dl_wp2` | `state` | `{list:[item], snoozes:[...], fired:[...]}`; item = `{id, at, end, ml, title, body, posted}` | `WaterReminders` | `WaterReminders` |
| `dl_wp2` | `plan2` | wp2 summary from the site (3.2) | `Wp2Bridge.update` | wp2 widgets, reminder "covered" check |
| `dl_wp2` | `pendingSig` | JSON `[[ms, kind, v], ...]` | Signals widget | `Wp2Bridge.takeSignals` (then cleared) |
| `dl_wp2` | `sigSel` | selected kind | Signals widget | Signals widget |

`WidgetUtil.data()` rolls the stored summary over when the 4 AM day changes (so the widget does not show yesterday's water). `WidgetUtil.live()` repeats the plan maths so widgets stay right between site updates.

### 2.5 Notifications and alarms

| Source | Channel id | Channel name | Importance | Notes |
|---|---|---|---|---|
| Java `WaterReminders.post` | `water_plan` | "Water plan" | `IMPORTANCE_HIGH` | wp2 reminders. Action button "Snooze 15 min". Needs `POST_NOTIFICATIONS` on Android 13+ (silently skipped if not granted). Notification id = reminder `id`. |
| JS `LocalNotifications` (index.html, `channels()`) | `water_quiet` | "Water (quiet)" | 2 | no vibration |
| JS `LocalNotifications` | `water_firm` | "Water (firm)" | 4 | vibration |
| JS `LocalNotifications` | (default) | – | – | custom reminders, to-dos, smart water when no channel is set |

Alarm rules (`WaterReminders.arm` + `ReminderCore`): only one alarm at a time, for `ReminderCore.nextAt()`. Uses `setExactAndAllowWhileIdle(RTC_WAKEUP)` when exact alarms are allowed, else `setAndAllowWhileIdle`. Constants: `SNOOZE_MIN 15`, `COVER_MIN 15`, `COVER_PCT 50` (a reminder is skipped if water logged from 15 min before the slot up to now is ≥ 50 % of its ml), `LATE_SNOOZE_MS` 1 h (a snoozed reminder more than 1 h late is dropped), `KEEP_FIRED 60`. Functions: `setList` (replace list, keep snoozes), `covered`, `fire`, `snooze`, `boot`, `nextAt`.

### 2.6 Widgets (from `native/res/xml/*_info.xml`)

| Provider | Layout | Min size (dp) | Update period |
|---|---|---|---|
| `WaterWidget` | `widget_water` | 180 × 110 | 1 800 000 ms |
| `TimelineWidget` | `widget_timeline` | 250 × 110 | 1 800 000 ms |
| `QuickWidget` | `widget_quick` | 250 × 40 | 1 800 000 ms |
| `TodoWidget` | `widget_todo` | 180 × 110 | 1 800 000 ms |
| `SnippetsWidget` | `widget_snippets` | 110 × 110 | 1 800 000 ms |
| `NextSipWidget` | `widget_nextsip` | 250 × 55 | 1 800 000 ms |
| `SignalsWidget` | `widget_signals` | 250 × 110 | 1 800 000 ms |

Descriptions are in `native/res/values/widget_strings.xml`. Drawables: `widget_bar`, `widget_bg`, `widget_btn`, `widget_btn2`, `widget_chip`, `widget_chip_warn`.
Signals widget kinds and options (same as the site's `__wp2.NAMES`): Urine = Whitish / Light / Yellow / Dark yellow; Lips = Fine / Dry; Sweat = Little / Some / Heavy. A signal is valid 180 min (`SIGNAL_TTL_MS`).
Note: `WidgetUtil.refreshAll()` refreshes only the 5 classic widgets; NextSip and Signals are refreshed by `Wp2Widgets.refresh()` (called from `Wp2Bridge.update`, alarms and boot).

---

## 3. Custom plugins and how `index.html` calls them

Plugins are reached as `Capacitor.Plugins.WidgetBridge` / `Capacitor.Plugins.Wp2Bridge`, only when `window.__NATIVE` (`Capacitor.isNativePlatform()`, line 7) is true.

### 3.1 `WidgetBridge`

| Method | Args | Returns | Native action |
|---|---|---|---|
| `update` | `{json: string}` | – | Save to `dl_widget/json`, `WidgetUtil.refreshAll()` |
| `takePending` | – | `{ml: int, list: string}` (`list` = JSON `[[ms, ml], ...]`) | Return and clear `pendingMl` + `pendingList` |
| `info` | – | `{level: 4}` | – |
| `secure` | `{on: boolean}` | – | Add / clear `FLAG_SECURE` on the activity window (blocks screenshots) |

Site side (around line 13600):
- `update` is called 800 ms after each `renderMain()`, when the page is hidden, and every 60 s. `json` = `{day, waterMl, goal, done, total, todos: [up to 3 strings], snippets: <count>, plan: __wp.widgetPlan() → {today, tomorrow}}`.
- `takePending` is called 1.5 s after start and each time the page becomes visible; each `[ms, ml]` becomes a water entry `"water <ml>ml"` in the 4 AM day of `ms`, id `<ms>-w<i><rand>`.
- `secure({on})` follows whether `#sn-view` (snippet viewer) is visible, checked every 400 ms.
- `info().level` is compared with `NATIVE_NEEDED = 4` (line ~10944). Lower → "update the app" prompt with the APK link `https://github.com/atharva26mane/daily-log/releases/download/app-latest/DailyLog.apk` (snoozed 20 h via `dl_apk_snooze`).

### 3.2 `Wp2Bridge` (needs level ≥ 4; the site checks `info().level` first — `__wp2native`, line ~13668)

| Method | Args | Returns | Native action |
|---|---|---|---|
| `info` | – | `{level: 4, snoozeMin: 15}` | – |
| `setReminders` | `{json: string}` = `[{id, at, end, ml, title, body}]` (`id = floor(at/60000) % 2e9`) | – | `WaterReminders.set` (replaces the list; snoozes stay), re-arm |
| `update` | `{json: string}` = `{pushedAt, key, goal, drunk, status, message, reason, slots:[[start, end, ml, meal]], logs:[[ms, ml]], sig:{kind:[v, ms]}}` | – | Save to `dl_wp2/plan2`, `Wp2Widgets.refresh` |
| `takeSignals` | – | `{list: string}` = JSON `[[ms, kind, v], ...]` | Return and clear `pendingSig` |

Site side: when the wp2 plan is on, its reminders go to `__wp2native.take(...)` (→ `setReminders`) instead of `LocalNotifications`. `takeSignals` runs every 30 s and on resume; the result goes to `UI.addSignals`.

---

## 4. Capacitor plugins used (from `package.json`) and where

| Package | Version | Used for (index.html) |
|---|---|---|
| `@capacitor/app` | ^6.0.2 | `App.addListener('appUrlOpen')` – OAuth return (`com.atharva.dailylog://auth?code=…` → `exchangeCodeForSession`, then `Browser.close`) and `com.atharva.dailylog://go/<target>` → `__go(target)`. `App.getLaunchUrl()` for cold start (deduped with sessionStorage `dl_launch_go`). |
| `@capacitor/browser` | ^6.0.5 | `Browser.open` for Google sign-in (`signInWithOAuth` with `redirectTo: 'com.atharva.dailylog://auth'`, `skipBrowserRedirect: true`) and for the APK download; `Browser.close` after sign-in. |
| `@capacitor/local-notifications` | ^6.1.3 | Reminders on the phone: `getPending`/`cancel`, `createChannel` (`water_quiet`, `water_firm`), `schedule` (ids `i+1`, `allowWhileIdle`, `extra.go`, `channelId`), `requestPermissions`/`checkPermissions` (`askPerms`, line ~13648), `checkExactNotificationSetting` / `changeExactNotificationSetting`, tap listener → `__go(extra.go)`. Web push is not used on Android. |
| `@capacitor/share` | ^6.0.3 | Polyfill for `navigator.share` (line 7): `Share.share({title, text, url, dialogTitle: 'Share'})`. |
| `@capacitor-community/speech-recognition` | ^6.0.1 | Voice input (line ~7417): `available`, `checkPermissions`/`requestPermissions` (`speechRecognition: 'granted'`), listeners `partialResults` and `listeningState`, `start({language: 'en-IN', maxResults: 1, partialResults: true, popup: false})`, `stop`. |
| (core) | | `Capacitor.isNativePlatform()`, `Capacitor.Plugins.*` |

Permissions asked at runtime: notifications, exact alarms (settings screen), microphone (speech), location (weather via `navigator.geolocation`), camera (snippet photos via a file input with `capture="environment"`).

---

## 5. `scripts/patch.py` step by step

Runs inside `android-app/` after `npx cap add android`. Paths: `android/app/src/main/...`.

1. **Icons and colour**: copy every file from `res-overrides/mipmap-*` and `res-overrides/values` into `res/` (same folder names).
2. **Splash**: replace every `splash.png` under `res/` with `res-overrides/splash_land.png` (folders containing `land`) or `splash_port.png`. Prints the count.
3. **Manifest – permissions and link** (only if `RECORD_AUDIO` not already there):
   - `<uses-permission>`: `VIBRATE`, `CAMERA`, `RECORD_AUDIO`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`.
   - `<uses-feature>` camera and microphone with `required="false"`.
   - In `MainActivity` (before `</activity>`, only if the scheme is not there): intent-filter `VIEW` + `DEFAULT` + `BROWSABLE`, `<data scheme="com.atharva.dailylog" host="auth"/>` and `host="go"`.
4. **Native code**: copy `native/java/*` to `java/com/atharva/dailylog/` (fixed path), and `native/res/{layout,xml,drawable,values}` into `res/`.
5. **Manifest – receivers** (only if `WaterWidget` not there), before `</application>`:
   - 7 widget receivers `.WaterWidget`, `.TimelineWidget`, `.QuickWidget`, `.TodoWidget`, `.SnippetsWidget`, `.NextSipWidget`, `.SignalsWidget`: `exported="false"`, `APPWIDGET_UPDATE` filter, `android.appwidget.provider` → `@xml/widget_*_info`.
   - `.WaterAlarmReceiver` `exported="false"`.
   - `.WaterBootReceiver` `exported="true"` with `BOOT_COMPLETED`, `QUICKBOOT_POWERON`, `MY_PACKAGE_REPLACED`.
   - Permissions `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM`.
6. **Version** in `app/build.gradle`: `versionCode <GITHUB_RUN_NUMBER or 1>`, `versionName "1.0.<run>"`.
7. **Test variant** (`APP_VARIANT=test` only): `applicationId "com.atharva.dailylog.test"`; in `res/values/strings.xml` `app_name` and `title_activity_main` → `Daily Log TEST`. The Gradle `namespace`, the Java package and the URL scheme are **not** changed.

`res-overrides/`: `mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` with `ic_launcher.png`, `ic_launcher_foreground.png`, `ic_launcher_round.png`; `splash_port.png`, `splash_land.png`; `values/ic_launcher_background.xml` (`#C6F5DA`).

---

## 6. Workflows

### `android.yml` – "Build Android app" (normal APK)

| Item | Value |
|---|---|
| Triggers | push to `main` touching `android-app/**` or the workflow file; `workflow_dispatch` |
| Permissions | `contents: write` |
| Tools | Node 20, Temurin JDK 17, `ubuntu-latest`, working dir `android-app` |
| Steps | `npm install --no-audit --no-fund` → `npx cap add android` → `python3 scripts/patch.py` (`GITHUB_RUN_NUMBER`) → `npx cap sync android` → copy `debug.keystore` to `~/.android/` → `./gradlew assembleDebug --no-daemon` → copy `app-debug.apk` to `DailyLog.apk` |
| Outputs | artifact `DailyLog-apk`; GitHub release **`app-latest`** deleted (`--cleanup-tag`) and re-created with `DailyLog.apk`, title "Daily Log app (build N)", target = the commit |

Site changes need no APK build (the APK loads the live site).

### `android-test.yml` – "Build Android TEST app"

| Item | Value |
|---|---|
| Triggers | push to `fix/task1`, `feat/water-plan`, `feat/ai-v2`, `feat/ai-ui`, `feat/history-rewards`; `workflow_dispatch` |
| Extra first step | `bash tests/native/run.sh` – compiles `ReminderCore.java` + `tests/native/ReminderCoreTest.java` with `javac` and runs `com.atharva.dailylog.ReminderCoreTest` |
| Bundle step | `www/` = `index.html`, `sw.js`, `manifest.webmanifest`, `gsap.min.js`, `ScrollTrigger.min.js`, `*.png`, `*.webp`; `capacitor.config.json` `server` replaced by `{androidScheme: "https"}` |
| Then | same as normal, with `APP_VARIANT: test` |
| Outputs | `DailyLogTest.apk`, artifact `DailyLogTest-apk`, **pre-release `app-test`** (title "Daily Log TEST (build N)"). Never touches `app-latest`. |

Other workflows (not Android): `ai-tests.yml`, `home-tour.yml`.

---

## 7. How each piece will be wired into the new app (app id `com.atharva.dailylog.next`, name `Daily Log Next`)

Goal: the new React + Vite + TS app is **bundled** in the APK (like the test build), installs next to the old app, and keeps every native feature.

### 7.1 Must rename

| Piece | Old | New | Where |
|---|---|---|---|
| App id | `com.atharva.dailylog` | `com.atharva.dailylog.next` | `capacitor.config.ts/json` `appId` (then `cap add` sets `applicationId` and `namespace`) |
| App name | `Daily Log` | `Daily Log Next` | `appName` (→ `app_name`, `title_activity_main`) |
| Java package | `com.atharva.dailylog` | `com.atharva.dailylog.next` | `package` line in all 16 files; copy to `java/com/atharva/dailylog/next/` in the patch script; `tests/native/run.sh` class name `com.atharva.dailylog.next.ReminderCoreTest` + test file package. Needed because the classes use `R` without an import and `cap add` generates `MainActivity` in the namespace package. (Alternative used by the test build: keep namespace `com.atharva.dailylog` and change only `applicationId`; works, but then the new app's code still lives in the old package.) |
| URL scheme | `com.atharva.dailylog://auth`, `…://go/<target>` | `com.atharva.dailylog.next://auth`, `…://go/<target>` | (1) Supabase `redirectTo` in the sign-in code; (2) `appUrlOpen` protocol check (`com.atharva.dailylog.next:`); (3) `WidgetUtil.open()` URI; (4) manifest intent-filter in the patch script. **Must change**: today the test APK and the normal APK both claim `com.atharva.dailylog://`, so Android may show a chooser or send the login back to the wrong app. |
| Supabase Auth | – | add `com.atharva.dailylog.next://auth` | Supabase dashboard → Auth → Redirect URLs (server setting, not in repo) |
| Release tags / APK names | `app-latest` / `DailyLog.apk`, `app-test` / `DailyLogTest.apk` | e.g. `next-latest` / `DailyLogNext.apk` (and `next-test` if a test lane is kept) | new workflow; also the update-prompt download URL in the app |
| Workflow | `android.yml` | a new workflow (own trigger paths/branch), so it never deletes `app-latest` or `app-test` | `.github/workflows/` |

### 7.2 Should rename (clarity, not required)

| Piece | Why optional |
|---|---|
| Action strings `com.atharva.dailylog.ADD_WATER`, `WIDGET_TICK`, `WP2_TICK`, `WP2_SEL`, `WP2_SIG`, `WP2_FIRE`, `WP2_SNOOZE` | All intents are explicit (component set), so they cannot reach the other app. Renaming to `com.atharva.dailylog.next.*` just keeps names tidy. |
| Plugin JS names `WidgetBridge`, `Wp2Bridge` | Names are per app. Keep them so the ported JS calls stay the same; wrap them in a typed TS module (`registerPlugin<WidgetBridgePlugin>('WidgetBridge')`). |

### 7.3 Can stay the same

| Piece | Reason |
|---|---|
| SharedPreferences names `dl_widget`, `dl_wp2` and their keys | Private per app. |
| Notification channels `water_plan`, `water_quiet`, `water_firm` | Per app. |
| Widget class names, layouts, `*_info.xml`, drawables, request codes, alarm code 7001 | Per app (PendingIntents are keyed by package). |
| Receivers and permissions list in the patch script | Same features. Only the package path changes. |
| `LEVEL = 4` | Can restart at 4 (or bump) — the new app's update prompt compares with its own value. |
| `res-overrides` icons and splash | Reusable; consider a different icon/tint so the two apps are easy to tell apart. |
| `debug.keystore` | Can sign the new app too (different app id, so no clash). Password not copied here. |
| Capacitor 6 plugins (app, browser, local-notifications, share, speech-recognition) | Same versions; import as ES modules in TS instead of `Capacitor.Plugins.*`. |
| Supabase project, tables, RPCs, Edge Function `ai` | Same backend. The bundled origin `https://localhost` is already in the Edge Function's allowed origins. |

### 7.4 Things to watch

- **Shared cloud row.** Old and new apps signed in to the same account write the **same** `user_data` row (whole-document upsert, last writer wins). Using both at once can overwrite each other's settings/data. localStorage is per app, so the new app starts empty and fills from the cloud on first login (`firstHere` → merge + push).
- **Bundled site + service worker.** In a bundled Capacitor app the old `sw.js` network-first cache is not needed (and should not be registered on `https://localhost`); updates come with the APK.
- **`server.url` removed.** Do not copy `server.url`; keep `androidScheme: 'https'`. `allowNavigation` is only needed if pages outside the app must load inside the WebView.
- **Native data from the old app is not migrated.** Pending widget water and wp2 state live in the old app's SharedPreferences; the new app starts with empty prefs.
- **Test build quirk to avoid repeating:** `patch.py` hard-codes `java/com/atharva/dailylog` and the scheme string; the new patch step should take them from the app id.
