# Daily Log – data reference (old web app)

Source: `atharva26mane/daily-log` (read-only). Line numbers point to `index.html` unless another file is named.
Everything here was read from the code. Where something lives only on the server and is not in the repo, it says so.

Words used below:
- **day key** = `"YYYY-MM-DD"`. The app day starts at **04:00** (`NEW_DAY_HOUR = 4`, `getTodayKey()`, line ~3270). So 02:30 on 12 Dec belongs to day `2026-12-11`.
- **HH:MM** = 24-hour time string, zero padded (`"07:05"`).
- **ms** = epoch milliseconds (`Date.now()`).
- **Synced** = travels to Supabase inside `user_data.settings` or `user_data.data`.
- **Mirrored** = also copied to IndexedDB (`daily_log_mirror`).

---

## 0. Storage layers at a glance

| Layer | What | Notes |
|---|---|---|
| `localStorage` | All app state (keys in section 1) | Main store. |
| IndexedDB `daily_log_mirror` (version 1, object store `kv`, out-of-line keys) | Safety copy of `daily_log_data_v1` and `daily_log_settings_v1` | `mirrorSet(key, value)` puts (or deletes when value is empty); `mirrorGet(key)`. Written on every `saveData()` / `saveSettings()`. **Only the data key is ever restored** (`restoreFromMirror()`, line ~3397): if `daily_log_data_v1` is missing from localStorage, it is copied back from the mirror and a toast says "Your saved data was restored". Settings are mirrored but never restored. `wipeLocal()` deletes mirror entries for data, settings, uid, sync and auth keys; the 4 legacy AI keys are also deleted from the mirror at boot. |
| `sessionStorage` | `dl_launch_go` only | See table. |
| Supabase | `user_data` row per user (data + settings), plus other tables | Section 2. |
| supabase-js session | `sb-<project-ref>-auth-token` in localStorage | Written by the library (persistSession). The app only reads it in `savedSessionUid()` (line ~6192) to check the cached user id when offline. |
| `navigator.storage.persist()` | asked in `protectStorage()` | Backup screen shows whether it was granted. |

---

## 1. localStorage keys

### 1.1 Table of every key

| Key | Readers / writers (function or block) | Value (exact shape) | Default when missing | Synced? Mirrored? |
|---|---|---|---|---|
| `daily_log_data_v1` | `loadData()`, `saveData()` (const `STORAGE_KEY`); `restoreFromMirror()`; `wipeLocal()` | JSON object: day key → array of entries. Full shape in 1.2 | `{}` (also `{}` if JSON is broken or not an object) | **Yes**: whole object = `user_data.data`. **Mirrored + restored.** |
| `daily_log_settings_v1` | `loadSettings()`, `saveSettings()` (const `SETTINGS_KEY`); `wipeLocal()` | JSON object `SETTINGS`. Every field in 1.3 | `{}` | **Yes**: whole object = `user_data.settings`. Mirrored (never restored). |
| `daily_log_auth_v1` | auth block (`CACHE`): `getCache()`, `afterSession()`, `refreshAccess()`; `wipeLocal()` | `{"uid":"<uuid>","email":"a@b.c","name":"...","status":"pending"\|"approved"\|"blocked","ai":true,"admin":false}` | `null` | No. Used for offline open: if cached `status==="approved"` and cached uid equals the supabase-js saved session uid, the app opens without the network (`offline()`). |
| `daily_log_uid_v1` | auth block (`UIDK`): `afterSession()`, `enter()`, `syncOnLogin()` | plain string: user uuid of the last signed-in user on this device | `null` | No. If a *different* user signs in, `wipeLocal(true)` + reload. |
| `daily_log_sync_v1` | auth block (`SYNCK`): `push()`, `syncOnLogin()`, `pull()` | plain string of a number: `Date.parse(user_data.updated_at)` of the last push or accepted pull, e.g. `"1765500000000"` | `null` (= never synced) | No |
| `daily_log_groq_key_v1`, `daily_log_gemini_key_v1`, `daily_log_cloud_ai_v1`, `daily_log_gemini_model_v1` | `LEGACY_AI` list (line ~6144) | old personal AI keys/model | — | **Removed** on every boot (localStorage + mirror). Never read. Do not bring back. |
| `daily_log_theme_v1` | theme block (`KEY`, line ~5846) | `"forest"` \| `"volcano"` \| `"himalaya"` | `"forest"` | No |
| `daily_log_ts_v1` | text size block (`TK`, `applyTs()`), AI `UI_SET.text_size` | `""` (normal) \| `"l"` \| `"xl"`; sets `body[data-ts]` | `""` | No |
| `daily_log_haptics_v1` | vibration block (`HK`) wraps `navigator.vibrate`; AI `UI_SET.vibration` | `"off"` disables; anything else = on | on | No |
| `daily_log_sound_v1` | water sound (`SK`, `soundOn()`, `plop()`); AI `UI_SET.water_sound` | `"on"` enables | off | No |
| `daily_log_copybtn_v1` | Copy button switch (`CK2`, `drawCopy()`) | `"on"` \| `"off"` (body class `no-copy`) | on | No |
| `daily_log_goal_fx_v1` | water tank FX (`GOAL_KEY` in `tank()`) | day key of the last day the "goal reached" celebration ran | `""` | No |
| `daily_log_push_v1` | reminders block (`PUSHK`): `subscribedHere()`, `enablePush()`, `disablePush()`; `alertsOn()` (8587); `alertsOk()` (9459) | `"1"` when alerts are on for this device | missing = off | No |
| `daily_log_wx_v1` | weather block (`WX_KEY`): `readWx()`, `fetchWx()` | `{"lat":19.07,"lon":72.88,"code":3,"temp":27.4,"t":1765500000000}` (Open-Meteo current `weather_code`, `temperature_2m`) | `null` | No (the on/off switch `SETTINGS.weather` is synced) |
| `daily_log_lb_me_v1` | leaderboard (`MK`): `loadMe()`, join/leave/global handlers; home friends card `draw()` (2472) | result of RPC `lb_me`: `{"member":true,"nickname":"Bob","anonymous":false,"in_global":true}` or `{"member":false}` | `{member:false}` | No |
| `daily_log_lb_cache_v1` | leaderboard (`CK`): `loadBoard()`; home friends card | `{"global":{"week":"2026-12-07","rows":[...]}, "g:<groupId>":{"week":...,"rows":[...]}}`; rows = `lb_global` / `lb_group_board` rows | `{}` | No. Cleared (`{}`) on leave. Used only if `week` = current Monday. |
| `daily_log_pending_join_v1` | invite block (`PK`): `pending()`, `clearPending()`, URL `?join=` handler (8093) | 6-char upper-case group code `"AB3XYZ"` | `""` | No |
| `daily_log_sn_seen_v1` | snippets (`SEEN_K`): `seenAt()`, `openUp()` | number (ms) of last time the snippets tray was opened | `0` | No |
| `daily_log_sn_group_v1` | snippets (`LAST_G`): `drawAdd()`, send success | JSON string: last group id used to send a snippet | `""` | No |
| `daily_log_remsug_skip_v1` | `window.__remSkip` (8608) | `{ "<suggestion key>": ms }` – reminder suggestions the user dismissed | `{}` | No |
| `daily_log_morning_v1` | morning card (`MK`, `morning()`) | day key of the day the morning card was folded/closed | missing | No |
| `daily_log_tip_pour` | pour-gesture tip (10267) | `"1"` once shown | missing | No |
| `daily_log_badges_v1` | rewards (`SHADOW`): `readShadow()`, `writeShadow()`, `reconcile()` | shadow copy of `SETTINGS.badges` (same shape, see 1.3) | `{}` | **Never synced, never exported, never mirrored** (by design: puts badges back if a sync merge wipes them). |
| `daily_log_lock_v1` | inline lock check (line 1805) + `p5-lock` block (`KEY`): `read()`, `write()`, `clear()` | `{"on":true,"salt":"<base64 16 bytes>","hash":"<PBKDF2-SHA256 of PIN>","iter":150000,"bio":false,"fails":0,"lockUntil":0,"level":0}` | `null` (= no lock) | **Never synced, never in backup.** 4-digit PIN, 5 wrong tries → wait 30 s, then doubles per level, max 1 h; locks after 60 s in background. |
| `daily_log_ai_debug` | `sendChat()` on a failed/odd AI answer | plain debug string | — | No (write-only, for debugging) |
| `dl_opens` | scene canvas (10923) | number as string; app-open counter (every 3rd open shows a wind gust) | `0` | No |
| `dl_apk_snooze` | APK-update prompt (Android only, 10947) | ms of last "Later"/"Install" tap; prompt hidden for 20 h | `0` | No |
| `dl_wp2_ci_skip` | water-plan morning check-in (11462, 11474); check-in cards `auto()` (12116) | day key when the check-in was skipped | missing | No |
| `dl_ck_snooze` | check-in cards `later()`, `snoozed()` | `{"day":"2026-12-12","slot":"breakfast","until":1765500000000}` (45 min) | `null` | No |
| `dl_welcome_test` | morning welcome screen `auto()` (old PR #16, test only) | `"1"` lets the welcome pop up by itself under browser automation (`navigator.webdriver`) | missing | No |
| `dl_wk_hide_<mondayKey>` (dynamic) | weekly summary card: `hideKey()`, `wkHidden()`, `'hide'` action | `"1"`; e.g. key `dl_wk_hide_2026-12-08`. One flag per week (Monday day key) | missing = shown | No. Old weeks' keys are never cleaned up. |
| `dl_launch_go` (**sessionStorage**) | `App.getLaunchUrl()` handler (6441) | the launch URL already handled, e.g. `"com.atharva.dailylog://go/todo"` | missing | No |
| `dl_auth_link` | Android sign-in return (`cloud.handleAppUrl`) | the last sign-in return link handled, e.g. `"com.atharva.dailylog.next://auth?code=…"` (the code is single-use) | missing | No (new in Daily Log Next: the start link comes back after the reload, so each one is used once) |

Not in localStorage at all: AI chat history (`chatHistory`, memory only), widget pending water (Android SharedPreferences, see NATIVE.md).

### 1.2 `daily_log_data_v1` – days and entries

```json
{
  "2026-12-11": [
    { "id": "1765420000000-k3j9a", "text": "water 250ml", "cat": "water", "time": "08:15", "createdAt": 1765420000000 },
    { "id": "1765420100000-b0x1y2", "text": "water 120ml", "cat": "water", "time": "09:02", "createdAt": 1765420100000, "bottle": true },
    { "id": "1765420200000-sigab1", "text": "...", "cat": "symptoms", "time": "10:00", "createdAt": 1765420200000, "signal": true }
  ]
}
```

- Top level: object. Key = day key (4 AM rule). Value = array of entries. A day whose last entry is deleted is removed (`delete allData[key]`).
- Entries are **not** stored sorted. Display uses `sortEntries()`: by `timeToSortMinutes(time)` (04:00 is the start of the day, 03:59 the end), then `createdAt`.

| Field | Type | Meaning / rules |
|---|---|---|
| `id` | string | Unique per entry. Format varies: `` `${Date.now()}-${rand5}` `` (manual save, quick water, AI cards, check-in), `<ms>-b<i><rand3>` (bottle), `<ms>-u<rand4>` (urine card), `<ms>-sig<rand3>` (body signal), `<ms>-w<i><rand3>` (widget water), `YYYY-MM-DD-n` (fixture). Only uniqueness matters; merge logic keys on it. |
| `text` | string | What the user wrote. Edit limit in AI actions: 200 chars. |
| `cat` | string | Category id: `water`, `food`, `fibre`, `gudlax`, `stool`, `medicines`, `symptoms`, `sleep`, `weight`, `notes`, or a custom id from `SETTINGS.catCustom` (e.g. `c_coffee123`). |
| `time` | `"HH:MM"` | Time of the event (not of saving). |
| `createdAt` | number (ms) | When created. Widget/bottle entries use the real drink time. |
| `bottle` | `true` (optional) | Entry made by the bottle feature (`finish()`, 8133). Undo removes them by id (`SETTINGS.bottleLast.ids`). |
| `signal` | `true` (optional) | Symptom line added by the track-signal block (13088). |
| `sleep` | object (optional) | Morning welcome record on a `sleep` entry: `{bed:"HH:MM", wake:"HH:MM", hours:number, quality:1..5\|null, skipped:false, src:"welcome"}`. Id `<ms>-slp<rand4>`, text `slept 23:00, woke 07:00 (8h, quality 4/5)`, `time` = wake time; saving again the same day changes it and adds `editedAt` (ms). Stored on the 4 AM day of waking. Code: `src/lib/welcome`. |

There is **no `ml` field**. Water amount is always parsed from `text` by `extractWaterMl(text)` (line 3475): litres (`1.5 l`, `2 liters` → ×1000) + millilitres (`250ml`); if none, a bare 2–4 digit number 20–5000 (clock times removed); if still 0, `N glass` → N×200, `glass` → 200. `getWaterTotal(entries)` sums it over `cat === 'water'`. All writers store water as `"water <n>ml"`. (A second, stricter parser `parseWaterAmount()` with the user's glass/cup/katori/bottle sizes is used only by the AI/local parser before saving.)

Entry edit (`saveEntry`): `{...old, text, cat, time}` – other fields kept. Delete: removes from the array (there is an undo helper `__delUndo`).

### 1.3 `daily_log_settings_v1` – every `SETTINGS.*` field

`SETTINGS` is one object. It is replaced wholesale on pull (`replaceWith`) and shallow-merged on conflict (`mergeFrom`), so **every field below is synced**. Defaults are applied in code when the field is missing; the stored object starts as `{}`.

| Field | Type / shape | Default | Meaning, main readers/writers |
|---|---|---|---|
| `name` | string (1–24 chars) | `""` | Display name (onboarding, Settings, AI action `setting_set`). |
| `waterTarget` | number ml | 2500 (clamped 500–6000 into `WATER_TARGET_ML`) | Daily water goal. `setWater()`, AI `set_water_goal`, onboarding, water plan. |
| `onboarded` | `"done"` \| `"skipped"` \| `"existing"` | missing = show onboarding | Onboarding result. `"existing"` is set when the user already has logs. |
| `profile` | `{goals:[string], age, height, weight, activity:"moderate"\|"active"\|..., wake:"HH:MM", bed:"HH:MM", extra}` | `{}`; code falls back to wake `06:30`, bed `23:00`, activity `moderate` | Written by onboarding (6992); `wake`/`bed` also by AI `set_times`, water plans, wp2 settings. |
| `mealTimes` | `{breakfast:"HH:MM", lunch:"HH:MM", dinner:"HH:MM"}` | `08:30` / `13:00` / `20:30` | Meal times used by reminders, water plans, check-ins. |
| `catNames` | `{ "<catId>": "New name" }` | `{}` | Renamed categories (`applyCategorySettings()`, AI `category_rename`). |
| `catHidden` | `[catId]` | `[]` | Hidden categories (`water` can never be hidden). A brand-new cloud user gets `["gudlax"]`. |
| `catCustom` | `[{id, name, color:"#rrggbb", keywords:[string]}]`, max 12 | `[]` | User categories. id = `c_`-style from name + random 3 digits (AI) or onboarding. |
| `waterSizes` | `{glass:number, cup:number, katori:number}` (10–2000) | `{glass:200, cup:250, katori:100}` | Used by `waterUnits()`/`parseWaterAmount()`. |
| `bottle` | `{size:number}` (100–5000) | not set (0) | "My water bottle" size. |
| `bottleOpen` | `{start:ms, size:number}` or `null` | `null` | A bottle being drunk now (reminders paused up to 6 h). |
| `bottleLast` | `{key:dayKey, ids:[entryId], ml:number, n:number, at:ms}` or `null` | `null` | For "undo bottle". |
| `quickMl` | `[n,n,n,n]` (4 numbers 10–2000) | `[100,200,250,500]` | Quick-add buttons under the tank (long-press to change). |
| `reminders` | `{water:{on:boolean, mode:"smart"\|"<minutes>"}, custom:[{id, label, time:"HH:MM", days:[0-6], on:boolean, src?:"ai", meal?:{meal:"breakfast"\|"lunch"\|"dinner", rel:"before"\|"after", gap:number}}]}` | `water:{on:true, mode:"smart"}`, `custom:[]` (`R()` fills them) | Custom reminders and the older "smart water" reminders. `days` empty = every day (0 = Sunday). New in Daily Log Next, optional: `meal` links a reminder to a meal (gap 15/20/30 after, 15/30/45 before); then `time` is the usual-based time and the real one follows the meal that day. Old apps ignore `meal` and use `time`. |
| `todos` | `[{id, text(≤140), when:"today"\|"tomorrow"\|"week"\|"2weeks"\|"month"\|"daily", due:dayKey, time:"HH:MM"\|"", done:boolean, created:ms, doneAt?:ms, daily?:"<todoDaily id>"}]` | `[]` | To-do list. Done items older than 14 days are pruned on save. |
| `todoDaily` | `[{id:"d…", text, time:"HH:MM"\|""}]` | `[]` | Every-day to-do patterns; `ensureDaily()` makes one `todos` item per day, removes yesterday's undone copy. |
| `doneLog` | `{ "<dayKey>": [todoId, ...] }` | `{}` | Which to-dos were done on which day (History). Kept 400 days. |
| `plans` | `[{id, title(≤60), why(≤160), how(≤320), due:dayKey\|"", steps:[{id, text(≤100), due, done:boolean, todoId?}], created:ms, doneAt:ms}]`, max 12 | `[]` | Multi-step goals ("Plan mode"). Steps due within a day become to-dos. |
| `aiNotes` | `[string ≤80]`, max 20 | `[]` | "What the AI remembers" (filtered for sensitive words). |
| `aiTone` | `"calm"` \| `"coach"` \| `"short"` | `"calm"` | Currently forced back to `"calm"` at boot by `ai-v3` (12738). |
| `aiLook` | `"dark"` \| `"light"` | `"dark"` | AI screen colour. |
| `aiStarters` | boolean | true (`!== false`) | Show starter ideas in empty chat. |
| `aiSpeak` | boolean | false | Read AI replies aloud (speechSynthesis). |
| `aiAutoWater` | boolean | true (`!== false`) | AI saves pure-water messages at once with 5 s undo. |
| `checkinCards` | boolean | true | Show check-in cards. |
| `checkinSlots` | `{wake?, breakfast?, lunch?, dinner?, sleep?: boolean}` | each true | Which check-in times are on. |
| `checkins` | `{ "<dayKey>": { "<slot>": {at:ms, ...answers} } }`, last 30 days | `{}` | Answers of check-in cards (slots `wake`, `breakfast`, `lunch`, `dinner`, `sleep`; `{old:1}` when skipped because wp2 already had a check-in). |
| `waterPlan` | `{on:boolean, gap:number(min), remind:"all"\|"hourly"\|"off", smart:boolean, acts:[{id, label, time, dur, type, days:"all"\|"once"\|..., date}]}` | `gap 20`, `remind "all"`, `acts []` (`W()`) | Older "water plan" (`window.__wp`). |
| `wp2` | `{on?:boolean, sig:[{kind:"urine"\|"lips"\|"sweat"\|..., v:number, at:ms}], ci:{ "<dayKey>": {sleep?, urine?, thirst?, activity?, at:ms} }}` | on unless `on === false` (needs wake/bed set) | Dynamic water plan (`window.__wp2`, `__wp2ui`). Signals kept 36 h; check-ins kept 14 days. |
| `welcome` | `{days:{ "<dayKey>": {s:"done"\|"skip", at:ms} }, hist:[{k:dayKey, i:lineIndex}], msg:{k:dayKey, text, i?, ai:boolean}}` | missing | Morning welcome: show-once marks (last 45 days), the daily line history for no-repeat (last 35 days) and the day's kept message. A skip writes no diary entry. Code: `src/lib/welcome`. |
| `badges` | `{first?:{on:dayKey}, streak7?:{on:dayKey}, comeback?:{on:dayKey, n:number≥1}}` | `{}` | Earned badges; merged with the local shadow `daily_log_badges_v1` (earliest date wins, `n` only goes up). |
| `weather` | `{on:boolean}` | off | Weather sky switch (reading goes to `daily_log_wx_v1`). |

---

## 2. Supabase

Project URL: `https://xapgfsajjmrtdboukjoc.supabase.co` (constant `SB_URL`, line ~6139). Public key constant: `SB_KEY` (value not copied here). supabase-js v2 is loaded at runtime from jsDelivr (`@supabase/supabase-js@2` UMD). Client options: `persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce'`. Sign-in: Google OAuth only (`prompt: select_account`). Web redirect = current page; Android redirect = `com.atharva.dailylog://auth` (opened with `Browser.open`, code exchanged in `appUrlOpen`).

**Not in the repo** (server-side, must already exist in the project): tables `profiles`, `user_data`, `reminders`, `push_subscriptions`, `feedback`, `app_config` (old); functions `touch_me`, `is_admin`, `is_approved`; and whatever job sends web pushes from `reminders`. Only `leaderboard.sql`, `snippets.sql`, `ai_config.sql` are in the repo.

### 2.1 Tables and RPCs used by the client

| Object | Operation (exact) | Columns | Where |
|---|---|---|---|
| RPC `touch_me(p_name text)` | `sb.rpc('touch_me', {p_name})` after every session start | returns the caller's profile (array or object) with at least `email`, `name`, `status`, `ai_access` | `afterSession()` |
| `profiles` | `select('status,ai_access').eq('id', uid).maybeSingle()` | `status` (`pending`/`approved`/`blocked`), `ai_access` bool | `refreshAccess()` (every 90 s while visible, on resume, before AI) |
| `profiles` (admin) | `select('id,email,name,status,ai_access,created_at,last_seen')`; `select('id',{count:'exact',head:true}).eq('status','pending')`; `update({status:'approved'} \| {status:'approved',ai_access:true} \| {status:'blocked',ai_access:false} \| {ai_access:bool}).eq('id', id)` | + `created_at`, `last_seen` | admin screen. Admin = email equals constant `ADMIN` (client side) / `is_admin()` (server side). |
| `user_data` | `upsert({user_id, data, settings}).select('updated_at').single()` | `user_id` uuid (conflict target, the PK), `data` json, `settings` json, `updated_at` timestamptz (set by the DB; the client never sends it) | `push()` |
| `user_data` | `select('data,settings,updated_at').eq('user_id', uid).maybeSingle()` | same | `syncOnLogin()`, `pull()` |
| `reminders` | `delete().eq('user_id', uid).eq('kind','sched').eq('sent', false)` then `insert(rows)` | `user_id`, `kind` (`'sched'`), `due_at` ISO, `title`, `body`, `tag`, `sent` bool | `pushSchedule()` (web only; Android uses local notifications). Also delete on `disablePush()`. |
| `push_subscriptions` | `upsert({endpoint, user_id, p256dh, auth, ua}, {onConflict:'endpoint'})`; `delete().eq('endpoint', ep)` | `ua` = first 120 chars of userAgent | `enablePush()` / `disablePush()` (web). VAPID public key constant `VAPID_PUB` (value not copied). |
| `feedback` | `insert({user_id, name, email, message})`; admin `select('id,name,email,message,created_at')`; admin `delete().eq('id', id)` | | feedback sheet |
| Edge Function `ai` | `sb.functions.invoke('ai', {body:{body, timeoutMs}})` | — | `window.__aiServer` (section 4) |
| RPC `lb_*` | see 2.3 | | leaderboard, invites, snippets groups |
| RPC `sn_*` | see 2.4 | | snippets |

Schedule rows come from `buildSchedule()`: next ~30 h, max 14 items (200 when a water plan is on). Tags: `water`, `bottle`, `c<id>` (custom reminder), `t<id>` / `td<id>` (to-do), `todo-am`, `todo-pm`. The service worker maps tags to screens (section 5).

### 2.2 Sync algorithm (`user_data`) – plain steps

State (memory only): `dirty` (bool), `timer` (push debounce), `lastPull` (ms), `mute` (bool). Stored: `daily_log_sync_v1` (= last known cloud `updated_at` in ms), `daily_log_uid_v1`.

1. **Boot** (`boot()`): load supabase-js (9 s timeout) → `getSession()`. No session → sign-in gate. No network → `offline()` opens the app from the `daily_log_auth_v1` cache if it says approved and matches the saved session uid.
2. **After session** (`afterSession()`): if `daily_log_uid_v1` is a different user → wipe local keys (data, settings, uid, sync, auth) and reload. Call `touch_me`. Status `approved` → `enter()`; `blocked` → blocked gate; else pending gate and re-check every 15 s.
3. **On login** (`syncOnLogin()`, raced against an 8 s timeout):
   - read the row.
   - **No row**: if the device has no logs and `SETTINGS.onboarded` is empty, add `gudlax` to `catHidden`. Then **push**.
   - `firstHere` = this device never synced this user (`uid` key differs or no sync key) → **merge** cloud into local, then **push**.
   - else if cloud `updated_at` > stored sync time: if `dirty` → **merge** + push; else → **replace** local with cloud and store the new sync time.
   - else if `dirty` → push.
4. **Local change**: `saveData()` / `saveSettings()` write localStorage + mirror and call `__cloud.dirty()` → `dirty = true`, status "Saving", push after **2.5 s** (debounced). (Ignored while `mute` is true, i.e. while applying cloud data.) The reminders block also wraps `dirty()` to rebuild the alert schedule 4 s later.
5. **Push** (`push()`): upsert the whole `allData` and whole `SETTINGS`. Success → store `updated_at` as sync time, `dirty = false`, "Synced". Failure → `dirty = true`, "Waiting for internet".
6. **Pull** (`pull()`): when the page becomes visible (not more than once per **20 s**). If cloud `updated_at` > sync time: `dirty` → merge + push; else replace + store sync time.
7. Other triggers: page hidden → push if dirty; `online` event → push if dirty; sign-out → push if dirty, then `signOut({scope:'local'})`, wipe local, reload.

Merge (`mergeFrom(row)`):
- **Data**: for each cloud day: if the local day is missing → take the cloud day. Else append cloud entries whose `id` is not in the local day. Local version wins for the same id. Deletions are not tracked, so a deleted entry comes back if the other side still has it.
- **Settings**: `SETTINGS = Object.assign({}, local, cloud)` – shallow, **cloud wins per top-level field**.

Replace (`replaceWith(row)`): `allData = row.data || {}`, `SETTINGS = row.settings || {}`, then `applyLocal()` saves both locally (muted), recomputes the water target, categories and redraws.

Conflict rule summary: whole-document last-writer-wins on `updated_at`, with a union-by-id merge only when this device has unsaved changes. Note: `dirty` is not persisted – if the app is closed while offline with unsent changes, the next start does not know they are unsent (they are pushed only after the next local save, and a newer cloud row would replace them).

### 2.3 Leaderboard (`supabase/leaderboard.sql`)

Tables (all RLS on):

| Table | Columns |
|---|---|
| `lb_members` | `user_id` uuid PK → auth.users, `nickname` text (2–20), `anonymous` bool default false, `in_global` bool default true, `created_at` |
| `lb_scores` | `user_id`, `week` date, `points` int, `daily` int[], `perfect` int, `updated_at`; PK (`user_id`, `week`) |
| `lb_groups` | `id` uuid PK, `name` text (2–24), `code` text unique (6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`), `owner` uuid, `created_at` |
| `lb_group_members` | `group_id`, `user_id`, `joined_at`; PK (`group_id`, `user_id`) |

RPCs (all `security definer`, granted to `authenticated`):

| RPC | Args | Returns | Rules |
|---|---|---|---|
| `lb_me()` | – | json `{member:true,nickname,anonymous,in_global}` or `{member:false}` | |
| `lb_join(p_nick, p_anon, p_global)` | text, bool, bool | void | needs `is_approved()`; upsert member |
| `lb_leave()` | – | void | deletes group memberships, scores, member row |
| `lb_submit(p_week, p_points, p_daily, p_perfect)` | date, int, int[], int | void | only if member; points clamped 0–700, perfect 0–7 |
| `lb_global(p_week)` | date | table(`rank, name, anon, points, daily, perfect, is_me`) | top 50 + me; only `in_global` members; needs `is_approved()` |
| `lb_group_board(p_group, p_week)` | uuid, date | same table | caller must be in the group |
| `lb_my_groups()` | – | table(`id, name, code, members`) | |
| `lb_create_group(p_name)` | text | table(`id, name, code`) | member only; max 5 owned groups |
| `lb_join_group(p_code)` | text | table(`id, name, code`) | member only; max 50 members |
| `lb_leave_group(p_group)` | uuid | void | |
| `lb_set_global(p_global)` | bool | void | |
| `lb_group_peek(p_code)` | text | table(`id, name, code, members, inviter, joined, is_full`) | invite preview, needs `is_approved()` |

Helper `lb_name(user, nick, anon)` gives "Anonymous Fox/Owl/..." for anonymous members.
Client score (`weekScore()`): `week` = Monday day key; `daily[i]` = day score 0–100 per day so far (water 30 %, to-dos 25 % if any due, food 15 % (3 food logs), sleep 15 % any sleep entry, medicines 15 % only if medicines were logged in the last 14 days); `points` = sum; `perfect` = days ≥ 90. Submitted 6 s after to-do changes (`__lbTouch`) and before loading a board. Invite link: `https://daily-log-5jbg.onrender.com/?join=<CODE>`.

### 2.4 Snippets (`supabase/snippets.sql`, needs the leaderboard groups)

Tables (RLS on, all direct access revoked; only RPCs):

| Table | Columns |
|---|---|
| `sn_snippets` | `id` uuid PK, `group_id` → lb_groups, `sender` uuid, `img` text (`data:image/jpeg;base64,...`, ≤ 260 000 chars), `stamp` text (≤ 60), `created_at`, `expires_at` (now + 24 h) |
| `sn_views` | `snippet_id`, `viewer`, `viewed_at`; PK (snippet, viewer) |
| `sn_reacts` | `snippet_id`, `viewer`, `kind` (`proud`/`same`/`join`/`drink`/`none`), `note` (≤ 24), `updated_at` |

| RPC | Args | Returns | Rules |
|---|---|---|---|
| `sn_feed()` | – | table(`id, group_id, group_name, sender_name, stamp, created_at, expires_at, mine, seen, views, reacts, last_react, my_kind, my_note`) | snippets of my groups, not expired, max 60, no images |
| `sn_send(p_group, p_img, p_stamp)` | uuid, text, text | uuid | approved, in group, jpeg data URL, max 12 per 24 h |
| `sn_open(p_id)` | uuid | text (image data URL) or null | a friend gets it **once** (records a view); the sender always |
| `sn_react(p_id, p_kind, p_note)` | uuid, text, text | void | only after opening |
| `sn_who(p_id)` | uuid | table(`name, viewed, viewed_at, kind, note`) | sender only |
| `sn_delete(p_id)` | uuid | void | sender only |
| `sn_cleanup()` | – | void | not callable by users; pg_cron job `sn-clean` every 30 min |

### 2.5 `ai_config` (`supabase/ai_config.sql`)

One row (`id = 1`): `provider_order text[]` default `{groq,gemini}`, `groq_models text[]` default `{openai/gpt-oss-20b,openai/gpt-oss-120b}`, `gemini_models text[]` default `{gemini-3.5-flash-lite,gemini-3.8-flash,gemini-flash-latest}`, `updated_at`. RLS on with no policy: only the Edge Function (service role) reads it.

---

## 3. Backup file (Settings > Backup)

**Export** (`exportJson()`, line ~5535): downloads `daily-log-backup-<todayKey>.json`, pretty-printed (2 spaces):

```json
{ "version": 1, "exportedAt": "2026-12-12T10:00:00.000Z", "data": { "<dayKey>": [ <entry>, ... ] } }
```

- `data` = the whole `daily_log_data_v1` object, entries exactly as stored (including `bottle` / `signal` flags).
- **Not exported**: settings, to-dos, reminders, plans, badges, lock, any other key.

**Import** (`importJsonFile(file)`):
1. `JSON.parse`. If `parsed.data` is an object, use it; otherwise use the whole file (so a bare `{dayKey: [...]}` object is also accepted). `version` is **not** checked.
2. Reject (alert "Could not read this file...") if the result is not a plain object (null or array) or the JSON is broken.
3. Ask `confirm("Import N day(s)? Matching dates will be merged without deleting other saved days.")`.
4. For each key: skip unless it matches `^\d{4}-\d{2}-\d{2}$` and the value is an array.
5. For each item: skip unless `text` is a string. Keep `id` (or make a new one); skip if the id already exists that day. New entry = `{id, text, cat, time, createdAt}` only: `cat` falls back to `notes` if it is not a current category id (hidden categories still count; custom ones only if they exist now); `time` falls back to `"00:00"`; `createdAt` falls back to now. Extra fields (`bottle`, `signal`) are dropped.
6. Days not in the file are untouched. `saveData()` (so it syncs).

**Fixture** `tests/fixtures/sample-backup.json`: exactly this format – `version: 1`, `exportedAt: "2026-11-26T00:00:00.000Z"`, `data` with 16 days; each entry has only `id` (`"YYYY-MM-DD-n"`), `text`, `cat`, `time`, `createdAt`; all 10 built-in categories appear. Made-up data, used by `tests/ai-tests.js` (also accepts a private export via `DL_BACKUP=...`).

---

## 4. AI: Edge Function `ai` and the client

### 4.1 Request (client → function)

Client wrapper `window.__aiServer(body, ms)` (line ~6324):

```js
sb.functions.invoke('ai', { body: { body: <GeminiBody>, timeoutMs: t } })   // t = clamp(ms || 20000, 4000, 28000)
```

`<GeminiBody>` is a Gemini `generateContent` body:

```json
{
  "systemInstruction": { "parts": [ { "text": "..." } ] },
  "contents": [ { "role": "user" | "model", "parts": [ { "text": "..." } ] } ],
  "generationConfig": { "temperature": 0.1, "responseMimeType": "application/json", "responseSchema": { ... } }
}
```

The function keeps only `contents` (required, non-empty), `systemInstruction`, `generationConfig` (`cleanBody`). Raw request max **40 000 bytes**. The client also races its own timeout at `t + 4 s`.

### 4.2 Function behaviour (`supabase/functions/ai/core.ts`, `server.ts`; `index.ts` is the generated single file)

1. `OPTIONS` → CORS ok. Not `POST` → 405.
2. Needs `Authorization: Bearer <user JWT>`; user checked with the service role. Fail → 401 `{why:'auth'}`.
3. Allowed if `is_admin()` (called with the user's JWT) **or** (`profiles.status = 'approved'` and `profiles.ai_access = true`). Else 403 `{why:'notallowed'}`.
4. Rate limit 30 calls/min per user per instance → 429 `{why:'busy'}`.
5. Config from `ai_config` row (cached 60 s; bad/missing → defaults).
6. For each provider in order (default Groq then Gemini), for each model: call it (timeout = `timeoutMs`, clamped 4–28 s). Busy/slow/offline → one retry after 600 ms. 404/400/empty answer → next model. Other failures → next provider. Keys from secrets `GROQ_API_KEY`, `GEMINI_API_KEY`.
   - Groq: body converted by `toGroqBody()` – system text (+ `"Reply with ONLY a JSON object that follows this schema..."` + schema when `responseSchema` is set), roles `model`→`assistant`, `temperature` (default 0.2), `response_format: {type:'json_object'}` when JSON is asked.
   - Gemini: body sent as is (`x-goog-api-key`).
7. CORS `Access-Control-Allow-Origin` only for `https://daily-log-5jbg.onrender.com` and `https://localhost` (the Capacitor app).

### 4.3 Response

| Case | HTTP | Body |
|---|---|---|
| success | 200 | `{ "text": "<model output string>", "provider": "groq" \| "gemini", "model": "<model id>" }` (text ≤ 32 000 chars, else error) |
| failure | 401/403/405/400/413/429/502/503 | `{ "why": "auth" \| "notallowed" \| "busy" \| "slow" \| "offline" \| "key" \| "nokey" \| "other", "detail": "..." }` |

Client mapping: success → `{text, provider, model}`; else `{why, detail, status}` (why from the body, or `slow` on timeout, `busy` on 429/5xx, `offline` with no status). `aiGenerate(body, ms)` (line ~3555): only if `__aiOn()` (approved and AI switch on, or admin); one retry after 900 ms when `offline`; after 3 failures (not `auth`/`notallowed`) the server is paused for 2 minutes. Friendly texts in `aiFriendly()`.

**No direct-key mode any more.** The client has no Groq/Gemini key path; old key storage (`daily_log_groq_key_v1`, etc.) is deleted at boot. `getAiKey()` just returns `'server'` or `''`.

### 4.4 What the app sends and expects

| Caller | Schema it asks for | Timeout |
|---|---|---|
| `aiClassify(text)` (entry sort) | `{category: enum(visible ids + "unsure")}`, temperature 0 | 8 s (`AI_TIMEOUT_MS`) |
| `sendChat()` (chat) | see below, temperature 0.1 | 25 s (`CHAT_TIMEOUT_MS`) |
| onboarding (6980) | `{keep:[string], categories:[{name, keywords:[string]}]}`, temp 0.3 | 20 s |
| water plan helper (9536) | `{wake, bed, breakfast, lunch, dinner, gap:number, goal:number, tips:[string]}`, temp 0.2 | 30 s |
| `__aiDiagRun()` | plain text "ok" test | 12 s |

Chat request: `systemInstruction` = `buildChatSystem(needs)` (rules + site state + memory, trimmed by keyword "needs"); `contents` = last 12 non-local chat messages starting with a user message; model messages get `"(Entries I proposed: text -> cat at HH:MM [status]; ...)"` appended.

Chat response schema (`required: reply, action, entries, todos, reminders`):

```json
{
  "reply": "string (≤1500)",
  "action": "propose" | "add_pending" | "none",
  "open": "none|todo|plans|reminders|leaderboard|settings|water|waterplan|bottle|snippets",
  "remember": ["string"],
  "plan": { "title", "why", "how", "due", "replaces", "steps": [ { "text", "due" } ] },
  "reminders": [ { "label", "time": "HH:MM", "repeat": "daily|weekdays|weekends|today|tomorrow", "replaces", "remove": bool } ],
  "todos": [ { "text", "when": "today|tomorrow|week|2weeks|month", "time": "HH:MM|\"\"" } ],
  "entries": [ { "text", "category": "<visible id>", "time": "HH:MM", "day": "today|yesterday" } ],
  "actions": [ { "name": "<action>", "args": { id, text, category, time, when, label, repeat, on, wake, bed, breakfast, lunch, dinner, ml, kind, level, key, value, name, hide, keywords[] } } ]
}
```

`actions` is only in the schema when the message looks like a change request. Action names (`AI_ACTIONS`): `log_edit`, `log_delete`, `todo_edit`, `todo_delete`, `reminder_edit`, `reminder_delete` (these need an `id` from the site-state id map), `set_times`, `set_water_goal`, `water_plan`, `signal_save`, `setting_set` (keys: `theme` forest/volcano/himalaya, `text_size` normal/large/xlarge, `vibration` on/off, `copy_button` on/off, `water_sound` on/off, `your_name`, `bottle_size`, `water_size_glass|cup|katori`), `category_rename`, `category_hide`, `category_add`. Each action is re-checked (`plan()`) before showing and again before running; running returns an undo.

Validation: `checkChatOut()` (types, ≤10 items per list, categories, times), a time cross-check against the user's words (asks "I am not sure about the time" if they differ), unknown actions are refused with a reason.

**Cards ("proposals")** shown under the AI reply, kept in memory only:

| `cat` | Extra fields | On confirm (`addProposal`) |
|---|---|---|
| category id | `text, time, day:"today"\|"yesterday"` | new entry in `allData` |
| `todo` | `text, when, time, due?` | `__todoAdd` |
| `reminder` | `text, time, repeat, replaces, remove`, optional `meal` | `__remAdd` → `SETTINGS.reminders.custom` |
| `plan` | `plan:{...}` | `__planAdd` |
| `action` | `action, args, title` | `aiRunAction` |

All cards also have `status: "pending" | "added" | "replaced" | "refused"`. Typing "yes/ok/haan" adds all pending cards without an AI call. `action: "add_pending"` from the AI does the same.

### 4.5 Local parser fallback (no AI call)

Order inside `sendChat()`:
1. `__bottleChat(text)` (bottle words).
2. "yes/ok/…" → confirm pending cards.
3. `localCommand(text)` – lines starting with change/set/move/update/edit/make/turn/switch/delete/remove/erase/correct (wake/sleep/meal times and similar) → action cards.
4. `localParse(fixTypos(text))` – short lines (≤ 120 chars, ≤ 10 words), no question, no feeling/cause words, no other day, at most one clear time:
   - `remind me (to) … <time>` → one reminder card (`repeat` daily if "daily/every day").
   - `to-do: / need to / have to / remember to / buy / call …` → one to-do card.
   - Otherwise exactly one keyword category must match (`matchedCats`, same keywords as `detectCategory`): water needs a clear amount (`parseWaterAmount`, 20–3000 ml, units ml/l/glass/cup/katori/bottle and number words incl. Hindi) → `"water <n>ml"`; weight needs `NN kg` (20–300).
   - Not sure → may return a question (`ask`), else falls through to the server AI.
5. Server AI (if allowed), else a message saying AI is off.

When saving from the entry sheet: `localCat(text)` first (exactly one keyword category), AI only if that fails; if AI is off, keyword sorting is used.

---

## 5. Service worker (`sw.js`) and manifest

- Cache name: **`daily-log-v63`** (bump to ship). Only one cache; `activate` deletes every other cache name, then `clients.claim()`.
- Pre-cached on `install` (then `skipWaiting()`): `./`, `./index.html`, `./gsap.min.js`, `./ScrollTrigger.min.js`, `./manifest.webmanifest`, `./icon-192.png`, `./icon-512.png`, `./icon-maskable-192.png`, `./icon-maskable-512.png`, `./apple-touch-icon.png`, `./favicon-32.png`, `./badge-96.png`, `./tree-cherry.webp`.
- `fetch`: only `GET`, only same-origin or Google Fonts hosts (Supabase, AI, CDN supabase-js are not touched). **Network first**; good responses (ok or opaque) are put in the cache; offline → cached copy, else (same-origin) cached `./index.html`.
- `push`: JSON `{title, body, tag, go?}` → notification with `icon-192.png`, `badge-96.png`, `tag`, `data.go`. `go` comes from the payload or from the tag: `water`/`bottle` → `water`; `todo…` or `t<digit>` → `todo`; `c<digit>` → `reminders`; `lb…` → `leaderboard`.
- `notificationclick`: focus an open window and `postMessage({type:'go', go})` (page calls `window.__go(go)`), else open `./?go=<go>`.
- Page side (`initPWA()`, line ~5815): registers `./sw.js` only on http(s); calls `reg.update()` at start and every time the page becomes visible; on `controllerchange` (only if a worker already controlled the page) it reloads at once, or waits until the page is hidden if a sheet is open.
- `manifest.webmanifest`: name/short_name "Daily Log", `start_url`/`scope`/`id` `./`, standalone, colours `#C6F5DA`, 4 icons (any + maskable 192/512), `launch_handler.client_mode: ["navigate-existing","auto"]`, shortcuts `./?go=todo`, `./?go=snippets`, `./?go=leaderboard`, `./?go=chat`.
- URL params handled by the page: `?go=<target>` and `?join=<CODE>` (both removed from the address bar after reading). `__go` targets: `todo`, `leaderboard`, `chat`, `reminders`, `settings`, `water`, `plans`, `snippets`, `waterplan`, `bottle`.
