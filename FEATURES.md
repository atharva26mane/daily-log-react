# Daily Log: feature contract for the React + Vite + TypeScript rewrite

This file is the checklist of every feature and behaviour in the old app. The new app is "done" only when every box is ticked.

- Old app: `atharva26mane/daily-log`, almost all in `index.html` (about 13,700 lines). Line numbers below are from that file and are approximate.
- "Old code" names the old functions (or the `window.__xxx` hooks) so you can find them with grep.
- Test types:
  - **Vitest**: unit test for pure logic (no DOM).
  - **Playwright**: end-to-end test in a phone-sized window, 390 x 844.
  - **S23**: manual check on the Samsung S23 (Android app, native parts).
- Rule for the port: copy behaviour as it is, including odd behaviour. Fixes come later, in their own change.

## 0. Data and storage (shared by every screen)

- [ ] **Diary data shape**: all logs live in one object `allData = { "YYYY-MM-DD": [ {id, text, cat, time:"HH:MM", createdAt} ] }`. A day with no entries is deleted from the object. Old code: `loadData`, `saveData`, `getDayEntries` (main block ~3347). Test: Vitest.
- [ ] **Entry id format**: new ids are `Date.now() + '-' + 5 random base-36 letters`. Old code: `saveEntry`, `addQuickWater`, `addProposal`. Test: Vitest.
- [ ] **localStorage keys**: diary `daily_log_data_v1`, settings `daily_log_settings_v1` (one big `SETTINGS` object). Other keys: `daily_log_theme_v1`, `daily_log_ts_v1` (text size), `daily_log_haptics_v1`, `daily_log_sound_v1`, `daily_log_goal_fx_v1`, `daily_log_lock_v1`, `daily_log_badges_v1`, `daily_log_auth_v1`, `daily_log_uid_v1`, `daily_log_sync_v1`, `daily_log_push_v1`, `daily_log_lb_cache_v1`, `daily_log_lb_me_v1`, `daily_log_ai_debug`, `dl_apk_snooze` and others listed in each section. Keep the same key names so old phones keep their data. Test: Vitest (storage module) + Playwright (load a saved old localStorage and see the same screen).
- [ ] **Storage full message**: if saving fails, toast "Could not save data (storage full)". Old code: `saveData`. Test: Vitest (mock throw).
- [ ] **IndexedDB safety copy**: every save of data and settings is also written to IndexedDB db `daily_log_mirror`, store `kv`. On start, if localStorage has no diary but the mirror does, it is restored and toast "Your saved data was restored". Old code: `idbOpen`, `mirrorSet`, `mirrorGet`, `restoreFromMirror` (~3369-3415). Test: Playwright (clear localStorage, reload, data comes back).
- [ ] **Ask the browser to keep data**: `navigator.storage.persist()` on start. Old code: `protectStorage`. Test: Playwright (function called).
- [ ] **Settings save also marks cloud dirty**: `saveSettings` and `saveData` call `window.__cloud.dirty()` so sync runs 2.5 s later. Old code: `saveSettings`, `saveData`, `window.__cloud`. Test: Vitest.
- [ ] **Water target**: `WATER_TARGET_ML` = `SETTINGS.waterTarget`, clamped to 500-6000, default 2500. Old code: main block ~3229, `setWater` (~5906). Test: Vitest.
- [ ] **Legacy AI keys removed**: on every start, delete old phone-side AI keys `daily_log_groq_key_v1`, `daily_log_gemini_key_v1`, `daily_log_cloud_ai_v1`, `daily_log_gemini_model_v1` from localStorage and the mirror. Old code: `LEGACY_AI` (~6144). Test: Vitest.

## 1. Day and time rules

- [ ] **4 AM day rollover**: the day key is yesterday's date before 04:00 (`NEW_DAY_HOUR = 4`). Old code: `getTodayKey` (~3276). Test: Vitest with fake clock (03:59 -> yesterday, 04:00 -> today).
- [ ] **Sort inside a day from 04:00 to 03:59**: entries sort by `(h - 4 + 24) % 24` minutes, then by `createdAt`. Old code: `timeToSortMinutes`, `sortEntries`. Test: Vitest.
- [ ] **Auto refresh when the day changes**: every 60 s and when the app comes back to the front, if you are on today and the day key changed, jump to the new day. Old code: `checkDayRollover` (~5798). Test: Playwright with a fake clock.
- [ ] **Date helpers**: `dateToKey`, `keyToDate`, `shiftDateKey`, `getCurrentHHMM`, `weekdayLong`, `shortDate` ("12 Dec 2026"), `formatDisplayDate` ("12 Dec 2026 (Sat)"). Test: Vitest.
- [ ] **"Day minutes" used by water features**: minutes where 00:00-03:59 count as 1440+ (so 01:30 = 1530). Used in home-next, wp2-engine, wt-walk. Old code: `nowMin`/`toMin` in `home-next` (~2785), `dayMin` in wp2-engine. Test: Vitest.
- [ ] **Natural time reading (NLP)**: reads "3.45 pm", "3:45", "15:45", "quarter to 4", "tomorrow 9 am", and flags unclear times. Exposed as `window.__nlpTimes`, `window.__timesIn`, `window.__timesMatch`, `window.__nlpFix`. Old code: block at ~8469 (`findTimes`, `put`, `replyTimes`, `parseWhen`). Test: Vitest (port `tests/time-tests.js` cases).
- [ ] **Time in an AI action field**: `clock(v, field)` reads "6:45 am", "6.45pm", "06:45", "18:30", "6h45". A bare hour is pushed to PM for `bed` (1-11 -> +12, 12 -> 00), `dinner` (1-11 -> +12) and `lunch` (1-4 -> +12). Old code: `clock`, `BARE_PM` (~3808). Test: Vitest.
- [ ] **Bare time for an existing entry**: "8:15" picks AM or PM, whichever is closest to the entry's old time. Old code: `timeNear` (~3819). Test: Vitest.

## 2. App shell, tabs and navigation

- [ ] **Bottom tab bar (5 tabs)**: Home, Water, + (Add, round button in the middle), History, Settings. There is no Friends tab today (Friends is a card on Home and a Settings row). Old code: `#tabbar` markup (~2320), block `home-tabs` (~2332). Test: Playwright.
- [ ] **Home and Water are two views of the same today page**: switching sets `body.hx-home` or `body.hx-water`, goes back to today if on History or a past day, and scrolls to top. Old code: `go`, `window.__hx.setMode` (home-next ~2881). Test: Playwright.
- [ ] **+ tab opens the quick sheet**: if the quick sheet exists it opens; else it goes to today and opens Add entry. Old code: `home-tabs` click handler, `window.__qa.open`. Test: Playwright.
- [ ] **History tab** opens the History screen and lights History. Test: Playwright.
- [ ] **Settings tab is a full page** (not a sheet) between the header and the tab bar; tapping Settings again closes it. Any way of opening Settings gives the page. Settings scroll resets to top on open. Old code: `setOpen`, `closeSet`, `sm.classList.add('as-page')`. Test: Playwright.
- [ ] **Lit tab follows the screen**: Settings open -> Settings; History screen -> History; past day -> Home; else the current Home/Water mode. Watches class changes. Old code: `sync`, `mark`. Test: Playwright.
- [ ] **Tab bar hides while typing** in a page field (History, main page inputs) (`body.kb-open`). Old code: focusin/focusout in `home-tabs`. Test: Playwright.
- [ ] **Copy buttons moved into Home**: "Copy today", "Last 3 days" and "Copy this day" bars are moved from the bottom edge to under "Talk to AI" and "Add". Old code: `home-tabs` top. Test: Playwright.
- [ ] **Hidden old top icons still exist as openers**: History, Insights, Leaderboard, Updates (bell), Settings, Backup, Theme, AI settings buttons stay in the page hidden, because many features "click" them. In React these become router routes / store actions. Old code: `#today-actions`. Test: Vitest (every route opens).
- [ ] **Updates bell on Home**: round bell top right; shows count from the old bell badge (`#bell-n`), "9+" above 9; rings (shake animation) when the count goes up; aria-label "Updates, N new". Hidden on a past day. Polls every 2 s. Old code: block `settings-tab` (`copy`, `past`). Test: Playwright.
- [ ] **Toasts**: one toast at a time, shown 2.2 s. Old code: `showToast` (~5524). Test: Vitest/Playwright.
- [ ] **Past day mode**: opening an older day shows "Past day, 12 Dec 2026", hides proverb, greeting, quick water buttons, Talk to AI, the bell; shows "Back to history", "Today" and "Copy this day". Old code: `renderMain` (~4928). Test: Playwright.
- [ ] **Deep links / router**: `window.__go(target)` opens a screen by name from invite links, notification taps, home-screen shortcuts and widget links (`com.atharva.dailylog://go/<target>`). Targets include water, todo, reminders, waterplan, bottle, snippets, plans, leaderboard, settings, add, checkin and more. Old code: block ~8005 (`go`, `fromUrl`), extra targets block ~8454. Test: Playwright (open `/?go=water` style links), S23 for widget links.
- [ ] **Onboarding (first run)**: full-screen steps with dots, "Skip all", "Back", "Skip", "Continue". Details in section 21. "My plan" row in Settings (`set-plan-row`) redoes it. Old code: `#onb` markup (~2286), onboarding logic (~6900-7020). Test: Playwright.

## 3. Home (today)

- [ ] **Proverb of the day**: 40 fixed proverbs; picks one per day, the proverb day changes at 5 AM (not 4 AM). Hidden on a past day. Refresh every 60 s. Old code: `PROVERBS`, `proverbDay`, `showProverb` (~5868). Test: Vitest (index for a date), Playwright.
- [ ] **Greeting line** ("good morning." <12, "good afternoon." <17, "good evening." <21, else "good night."; before 4 AM "good night."). Old code: `greet` (home-next). Test: Vitest.
- [ ] **Old greeting with name** in the header: time-based pairs (0-4 "Still up?/Quiet hours", 4-6 "Early start/Up early", 6-12, 12-17, 17-21, 21-24) with your name added ("Still up, Badshah?"). Updates every second. Old code: `GREETINGS`, `greetingFor`, `tickClock` (~5320). Test: Vitest.
- [ ] **"Late" to-dos at the top**: open to-dos due on an earlier day ("from an earlier day") or due today at a time already passed ("was due at 3:00 pm"). Each has a done button. Old code: `items`, `draw` (home-next ~2798). Test: Vitest (items) + Playwright.
- [ ] **Next up card**: the first thing still to come today, in time order: water plan sip (or bottle step), to-dos with a time, custom reminders with a time later today; untimed to-dos come after. Shows time and "in 25 min" / "in 1 h 5 min" / "Due now". Buttons: water -> "Log N ml" + "Water plan"; bottle -> "Done" + "Bottle plan"; to-do -> "Mark done" + "To-do list"; reminder -> no button. Empty -> "all set. Nothing else is planned for today." Old code: `nextCard`, `items`, `inWords`, `clock` (home-next). Test: Vitest + Playwright.
- [ ] **Open bottle replaces the plan sips** in Next up while it is being drunk. Old code: `window.__bottlePace.homeItems()` use in `items`. Test: Vitest.
- [ ] **Later today list**: up to 8 rows; only the next 2 water/bottle rows show (water lives on the Water tab); "See the whole day" opens the water timeline sheet when there are more. To-do rows have a tick button. Old code: `row`, `draw`. Test: Playwright.
- [ ] **Mark done from Home** uses the same tick logic as the to-do list (so repeat and done-log rules apply). Card fades out then redraws after 700 ms. Old code: `data-hx="done"` handler. Test: Playwright.
- [ ] **Home redraws** every 30 s, when the app comes back to the front, after any `renderMain`, and after the to-do list redraws. Old code: `boot` in home-next. Test: Playwright (fake clock).
- [ ] **Cards rise in once** when a tab opens (`hx-anim` for 800 ms), not on the 30 s refresh. Old code: `enter`. Test: manual.
- [ ] **Water-only parts** (tank, timeline, plan card, signals card, nudge, water walk) show only on the Water tab; on a past day everything shows. Old code: `tag`, `apply`. Test: Playwright.
- [ ] **Theme colours turned off on Home/Water cards**: Volcano/Himalaya colour rules do not apply on `hx-home`/`hx-water` (light cards), but still apply to sheets, History, AI page, lock screen. Old code: `scopeThemes` (rewrites CSS selectors at start). In React do this with CSS scoping instead. Test: Playwright screenshot.
- [ ] **Home hero scene**: picture scene behind the proverb and greeting, per theme (pines, stars, rows). Old code: block `home-hero` (~13159: `scene`, `decorate`, `wrapDraw`). Test: Playwright screenshot.
- [ ] **To-do sparkle and cheer**: a sparkle when a to-do is ticked, a short cheer when the day's last one is done. Old code: `home-hero` (`todayOpen`, `cheer`). Test: Playwright.
- [ ] **Friends card** near the end of Home (today only): not joined -> "Join" + your points this week; joined but no cache -> "Open the board once..."; else "You are 3rd" + your points + top 3 people (avatar colour from name hash, "Anonymous" with grey "?"). Tap opens the leaderboard. Redraws when the board closes, on storage events, after renderMain, every 30 s. Old code: block `home-friends` (~2457). Test: Vitest (`ord`: 1st 2nd 3rd 11th 12th 13th 21st) + Playwright.
- [ ] **Strips under the cards**: To-do strip, Plans strip, Snippets strip, Forest strip. Each opens its sheet. Old code: `#todo-strip`, `#plan-strip`, `#sn-strip`, `#fr-strip`. Test: Playwright.
- [ ] **Talk to AI and Add buttons** on Home (hidden on a past day for Talk to AI). Old code: `#open-chat-btn`, `#big-add-btn`. Test: Playwright.
- [ ] **Category cards list**: one card per category that has entries today, in category order, with colour dot, name, "+" button (opens Add entry with that category locked), rows "time text"; tap a row to edit. Water card shows total ml. Gudlax card also shows "Last night: ..." from yesterday's gudlax entries. Old code: `renderMain` (~4975). Test: Playwright.
- [ ] **Long water list collapses**: more than 4 water entries show only the last 3 plus "Show N earlier"; open state shows "Show less". Open state is per day (`window.__waterOpen`). Old code: `renderMain`, `.more-toggle`. Test: Playwright.
- [ ] **Empty day**: today -> "A fresh day. Nothing logged yet..."; past -> "Nothing was logged on this day." Old code: `renderMain`. Test: Playwright.
- [ ] **"Add to another category" chips**: one chip per visible category with no entries (not water). Old code: `renderMain`. Test: Playwright.
- [ ] **Swipe an entry**: swipe a row left (88 px) to delete with a 5 s undo bar (`#undo-bar`); swipe right to edit; the row moves at most 150 px. Deleting from the edit sheet also uses this undo (`window.__delUndo`). Same rule as 4c. Old code: block ~7228 (`deleteById`, `endSwipe`). Test: Playwright (touch drag).
- [ ] **New entry highlight**: the newly added row flashes. Old code: block ~7087. Test: manual.
- [ ] **Morning card**: shows from 30 min before wake until 12:00, not on past days. "Good morning, <first name>", "Today: N ml of water, lunch HH:MM, dinner HH:MM, up to 2 workouts, N to-dos". If no water yet: "First glass now: N ml" (next plan amount, else 250) with a Drink button that pours and logs. After water is logged it says "Nice start, N ml done." then folds away and stays hidden for the day. x hides it for today (`daily_log_morning_v1` = day key). Checked every 60 s. Old code: `morning()` round 2 block (~10161-10188). Test: Playwright with fake clock.
- [ ] **Crab on the shore**: tap -> hop + toast "Water so far: N ml" or "Target reached. Nice work!". Old code: crab click (~5354). Test: Playwright.
- [ ] **Shore with 7 shells (last 7 days)**: each shell shows day name and ml ("-" if nothing); filled when goal met; selected day marked; tap a shell to open that day. Tide height = today's %. Old code: `renderShells` (~5139). Test: Playwright.
- [ ] **Forest header and sea fun**: forest layers with parallax on scroll (max 150 px), tap trees to sway, tap the sea for a ripple, stars, clouds, birds, leaves, fireflies, glints. Off with reduced motion. Old code: `buildForest`, `onWorldScroll`, `buildFx` (~5079-5255). Test: manual + Playwright screenshot.
- [ ] **Sky follows real time**: mood dawn (5-8), day, dusk (17-19.5), night; sun 05:30-19:30, moon 19:00-06:00 on an arc on the right; sky colours blend between key times; season tag (autumn Oct-Nov, winter Dec-Jan, spring Feb-Mar, summer). Past day always "day". Forest theme only, not when weather sky is on. `window.__forceHour` for tests. Old code: `applyMood`, `skyColors`, `SKY_KEYS` (~5258). Test: Vitest (mood from hour) + Playwright screenshots.
- [ ] **Water nudge banner**: rule-based message above the tank using meal times (default breakfast 08:30, lunch 13:00, dinner 20:30). Old code: block ~6867 (`nudge`, `window.__nudge`). Test: Vitest.

## 4. + sheet (quick add) and Add entry

### 4a. Quick sheet (the + tab)
- [ ] **Quick sheet layout**: drag handle, dark "Ask AI" card (spinning AI mark, text box "Tell me anything", mic, send), 5 suggestion chips ("Drank 500 ml water", "Add to-do: call home at 7 pm", "Every day: vitamins at 9 am", "Remind me to sleep at 11", "How is my day going?"), "Quick" grid of 8 tiles (Water, Entry, To-do, Reminder, Check-in, Plans, Snippets, Forest), and "Log by category" chips for each visible category. Old code: block `quick-sheet` (`build`, `tile`, `cats`) ~2540. Test: Playwright.
- [ ] **Ask AI from the sheet**: typed text or a chip opens Talk to AI and sends the text; empty send just opens Talk to AI. Mic opens Talk to AI and starts the mic after 250 ms. Old code: `ask`, `chat`. Test: Playwright (mock AI).
- [ ] **Water tile logs the next sip size**: amount = the water plan's next sip (`__wp.nextList(1)`) or 250 ml; the tile subtitle shows it. Old code: `nextSip`, `act('water')`. Test: Vitest + Playwright.
- [ ] **Other tiles** open: Entry (Add entry), To-do sheet, Reminders, Check-in (forced open), Plans, Snippets, Forest. Old code: `act`. Test: Playwright.
- [ ] **Category chip** opens Add entry with that category picked and the text box focused. Old code: `entry`. Test: Playwright.
- [ ] **Small vibration (8 ms) on open**. Test: manual.
- [ ] **AI mark**: ring that slowly turns around a four-point spark; `mini` size on Home; spins fast while thinking. Old code: `window.__aiMark`. Test: Playwright screenshot.

### 4b. Add / Edit entry sheet
- [ ] **Add entry**: text box, category select + category chips (radio), time box (default now), Save / Cancel. Placeholder "e.g. water 200 or idli 3 sambar". Enter key saves. Empty text does not save. Old code: `openAddModal`, `saveEntry` (~5379-5500). Test: Playwright.
- [ ] **Add with a forced category** (from a card "+" or a chip): category locked, placeholder "Food: breakfast / lunch / snack / dinner" style (name + hint). Old code: `openAddModal(forcedCat)`. Test: Playwright.
- [ ] **Keyword auto-sort while typing**: if the category is not locked, every keystroke sets the category with `detectCategory` and shows "(auto)". Picking a category by hand locks it. Old code: `textInput` input listener (~5623). Test: Vitest (detectCategory) + Playwright.
- [ ] **Keyword list and priority**: gudlax, fibre, stool, medicines, water, symptoms, sleep, weight, food; no match -> food. Custom categories (not hidden, with keywords) are checked before the base ones. Special cases: "tab", "vsl", "sip" match whole words only; "kg" matches "65kg" and "65 kg"; other words match the start of a word ("burn" matches "burning"); "ice cream" never counts as medicine "cream". Old code: `KEYWORDS`, `KEYWORD_PRIORITY`, `keywordMatches`, `detectCategory`, `applyCategorySettings` (~3176-3473). Test: Vitest (port the sample-backup check from `tests/ai-tests.js`).
- [ ] **AI sort on Save** (only new entries, category not picked by hand, AI on): first try the local category (`localCat`: exactly one visible category matches, text ≤160 chars, no feeling/cause words); else ask the AI (8 s timeout) with button "Sorting…". AI "unsure" or bad answer -> toast "Didn't get that. Pick a category, then Save." and do not save. AI not reachable -> toast "AI not available, used keyword sorting" and save with keywords. After AI sort, toast "AI sorted into Food". Tag shows "(AI will pick)" when AI is on. Old code: `saveEntry`, `localCat`, `aiClassify` (~4276). Test: Vitest (mock AI) + Playwright.
- [ ] **Edit entry**: tap a row (or swipe right) -> title "Edit entry", fields filled, Delete button shown. Save keeps id and createdAt. Old code: `openEditModal`. Test: Playwright.
- [ ] **Delete from the edit sheet** uses the swipe-delete undo bar (5 s). Old code: `deleteEntry`, `window.__delUndo`. Test: Playwright.
- [ ] **30-day edit limit**: days older than 30 days (counted in 4 AM days) are view only: Add/Edit show toast "Older than 30 days: view only"; swipe is off. Old code: `window.__p5.canEdit` (p5-history), checks in `openAddModal`, `openEditModal`, `deleteById`, `findLog`. Test: Vitest + Playwright.
- [ ] **"Again" chips**: up to 6 of your most used lines from the last 30 saved days (count first, then most recent), only when adding; for a forced category only that category. Tap fills text and category. Old code: `againList`, `syncAgain` (~7121). Test: Vitest + Playwright.
- [ ] **Saving buzzes 10 ms**, then the sheet closes and the new row slides in with a light blue highlight (only if 1-3 new rows, not with reduced motion). Old code: `saveEntry`, new-entry MutationObserver (~7209). Test: manual.
- [ ] **Drag down to close any sheet**: on touch, drag a sheet down more than 110 px or fast (>0.6 px/ms) to close; not when the sheet is scrolled, not on inputs/buttons, not the Settings page. Old code: block ~7162 (`closeOf`, `endDrag`). Test: Playwright (touch) + manual.
- [ ] **Keyboard-safe sheets**: sheets move above the keyboard (`--kb` CSS var from `visualViewport`), focused field scrolls to centre, `kb-open` class when keyboard > 90 px. Old code: `fit` (~7381). Test: S23 manual.

### 4c. Swipe on entries
- [ ] **Swipe a diary row**: left past 88 px = delete (row slides out, undo bar "Entry deleted / Undo" for 5 s, puts it back at the same place); right past 88 px = edit. Max drag 150 px. Vibrates 8 ms when armed. A tap right after a swipe is ignored (400 ms). Old code: block ~7233 (`deleteById`, `endSwipe`). Test: Playwright (touch).

## 5. Water

### 5a. Tank and quick buttons
- [ ] **Tank**: big ml number with count-up animation (max 0.9 s), "N ml to go of 2500" or "Target reached (2500 ml)", water fill height = % of goal (empty shows lower), `done` style when reached. Old code: `renderMain` (~4955), `window.__fx.tank` (~3149). Test: Playwright.
- [ ] **Quick water buttons**: +100 +200 +250 +500 (custom quick button can replace one). Each adds an entry "water N ml" at now, toast "Added N ml", splash drops, 12 ms buzz. Hidden on a past day. Old code: `#tank-quick`, `addQuickWater` (~5060), `__fx.pour`. Test: Playwright.
- [ ] **Goal reached celebration once per day**: when the total crosses the goal today, celebrate (drops, crab hop, fireflies or toast "Water target reached. Well done.", buzz [15,70,25]); the day key is saved in `daily_log_goal_fx_v1` so it fires only once. Old code: `tank`, `celebrate` (~3137). Test: Playwright.
- [ ] **"Since last water" timer**: "Since last water 01:23:45" every second, or "No water logged yet today"; hidden on a past day. Water before 4 AM counts as the next calendar day. Old code: `lastWaterDate`, `updateSince`, `hms` (~5294). Test: Vitest.
- [ ] **Water amount from text (`extractWaterMl`)**: sums litres ("1.5 l") and ml ("250ml"); if neither, a bare 2-4 digit number 20-5000 (clock times ignored); else "N glass" = N x 200, "glass" = 200. Used for all totals. Old code: `extractWaterMl` (~3475). Test: Vitest.
- [ ] **Daily total**: sum of `extractWaterMl` over water entries. Old code: `getWaterTotal`. Test: Vitest.
- [ ] **Water amount check (`parseWaterAmount`)**: understands ml, l/litre/ltr, glass, cup, katori, bottle with numbers or words (a, one, two... ek, do, teen, char, paanch, half, aadha); removes times first; ignores "kg"/"g" numbers; result must be 20-3000 ml; "bottle" with no bottle size -> asks. Returns `{ml, ok, why}` with why `none`/`unit`/`range`/`bottle`. Old code: `parseWaterAmount`, `NUMW`, `waterAsk` (~3582-3647). Test: Vitest.
- [ ] **Water sizes**: glass 200, cup 250, katori 100 by default, each 10-2000 ml; bottle from My water bottle (100-5000, 0 = not set). Settings > Water sizes sheet with three number boxes; bad value -> toast "Each size must be between 10 and 2000 ml"; Save -> "Water sizes saved". Old code: `waterUnits`, `WSZ_DEFAULT`, Water sizes block (~3599). Test: Vitest + Playwright.
- [ ] **Custom quick buttons**: long-press (550 ms, cancelled if the finger moves 12 px) a quick water button to change it. Sheet: -/+ (step 10 under 100 ml, else 50), presets 50-1000, Save ("Button..." toast), "Reset all four" back to 100/200/250/500 ("Buttons reset"). Saved as `SETTINGS.quickMl` (exactly 4 values, each 10-2000, else defaults). Old code: `qs`, `drawQuick`, `openQk`, `drawQk`, `DEF_Q` (~9943-9986). Test: Playwright.
- [ ] **Pour to log (drag to pour)**: press and hold the tank 300 ms (not on buttons, cards, bottle or quick row; moving more than 10 px first cancels), then drag UP; amount = drag distance / (80% of tank height) x 1000, rounded to 10, max 1000 ml; tip shows "+N ml" or "Drag up to pour"; small buzz every 50 ml; the tank fill previews the new level; release logs it if 10 ml or more, cancel does nothing. One-time tip toast "New: hold the water card and drag..." (`daily_log_tip_pour`). Old code: `pourEnd`, tank pointer handlers (~9988-10027, 10267). Test: Playwright (pointer) + S23.
- [ ] **Tilt and live water**: the water surface tilts with the phone (deviceorientation gamma x 0.8, or gravity from devicemotion when no orientation events; max +/-24, spring motion, clamp 30); a canvas "live water" sim (44 columns) sloshes, splashes drops, foam and bubbles on shakes and taps; ripple + splash and forest sway on quick-button or plan Log tap. Off with reduced motion; paused when the tank is off screen or the app is hidden. iOS permission asked on first tap. Settings "Tilt test" row shows live sensor numbers. Old code: `tiltLoop`, `setTilt`, `onOri`, `onMotion`, `SIM`, `#tank-sim`, `#set-tilt-row` (~10029-10159). Test: manual on S23.
- [ ] **Water sound**: a soft two-tone "plop" (Web Audio) when today's water total goes up (not in the first 3 s after start, not on past days); off by default; Settings > Water sound toggles On/Off and plays a plop (`daily_log_sound_v1` = on/off). Old code: `soundOn`, `plop`, `drawSnd` (~9901-9919, 10254-10260). Test: Vitest (toggle) + manual (sound).
- [ ] **Fireflies**: (a) celebration: 30 glowing dots rise from the tank number for about 4 s and a screen-reader line says "Water target reached. Well done." (`window.__fireflies`); (b) 12 small fireflies always placed on the forest floor (shown by CSS at night). Old code: `fireflies` (~9921-9941), ground fx (~10190-10196). Test: manual.
- [ ] **Pull-down day timeline ("Your day")**: on Home at scroll top, pull down more than 12 px (mostly vertical, not on the tank or inputs or plan cards); hint "Pull to see your day" / "Let go to see your day" past 120 px; release past 120 px opens. List merges today's entries, next 8 planned drinks, open to-dos with a time, and on reminders, sorted, with a "Now" row; summary "N of goal ml water, N things logged"; empty "Nothing yet today...". Close with backdrop, x, or swipe up 60 px. Not on past days. Old code: `dayRows`, `drawPd`, `pdOpen`, `pdClose`, `window.__pd` (~10198-10251). Test: Playwright (touch).


## 6. Talk to AI (chat)

### 6a. AI layer and safety
- [ ] **AI call goes through the server**: every AI call uses the Supabase Edge Function `ai` (`sb.functions.invoke('ai', {body:{body, timeoutMs}})`). No AI key lives in the app. Old code: `aiGenerate` (main block ~3170-3400). Test: Vitest (mock invoke).
- [ ] **Timeouts**: sorting an entry waits 8 s (`AI_TIMEOUT_MS` 8000); chat waits 25 s (`CHAT_TIMEOUT_MS` 25000). Old code: `AI_TIMEOUT_MS`, `CHAT_TIMEOUT_MS`. Test: Vitest (fake timers).
- [ ] **Server pause after failures**: after 3 server failures in a row the app stops calling AI for 2 minutes. Old code: `aiServerPausedUntil` in `aiGenerate`. Test: Vitest.
- [ ] **Retry once when offline**: an "offline" error is retried once after 900 ms. Old code: `aiGenerate`. Test: Vitest.
- [ ] **Friendly error text**: errors map to plain messages for busy, offline, slow, shape, unsure, notallowed, auth, key, nokey. Old code: `aiFriendly`. Test: Vitest (each code gives its text).
- [ ] **AI access check**: before an AI call the app checks the user is allowed AI (`refreshAccess`), waiting up to 7 s; access is re-checked every 90 s; toast "AI is now on for you" when the admin turns it on. Old code: `refreshAccess` (~6134-6516), `sendChat`. Test: Vitest + Playwright (mock).
- [ ] **AI diagnostics button** in settings runs a test call and shows the result. Old code: auth block (~6400). Test: manual.

### 6b. Local understanding (no AI needed)
- [ ] **Local parser for simple lines**: short lines are turned into entries, to-dos or reminders without AI. It refuses lines over 120 characters or over 10 words, questions, feeling/cause words (`REL_RE`), commands, other days and unclear times. Old code: `localParse`, `REL_RE` (main block). Test: Vitest (table of inputs).
- [ ] **Reminder and to-do lead words**: lines starting with words like "remind me" / "todo" become reminders or to-dos; reminder label max 40 characters, to-do text max 80. Old code: `REM_LEAD`, `TODO_LEAD`, `localParse`. Test: Vitest.
- [ ] **Weight from chat** must be 20-300 kg. Old code: `localParse`. Test: Vitest.
- [ ] **Local commands**: common change requests ("delete the last water", "change ... to ...") are run with no AI call. Old code: `localCommand`, `resolveEntries`. Test: Vitest.
- [ ] **Typo fixes** before parsing (common misspellings). Old code: `TYPOS`. Test: Vitest.
- [ ] **Habit spotting: medicine reminder offer**: when the chat opens empty, if a medicine was logged on 3 or more of the last 7 days (not "not taken/skipped/missed/forgot") and has no reminder yet, the AI bubble offers a daily reminder at the median time rounded to 5 min. "Skip" hides that offer for 14 days (`daily_log_remsug_skip_v1`). Old code: `suggest`, `__remSuggest`, `__remSkip`, `norm` (~8628-8648). Test: Vitest (suggest) + Playwright.

### 6c. What the AI may return and the checks on it
- [ ] **JSON schema answer**: the chat asks for JSON with reply, action, open, remember, plan, reminders, todos, actions, entries. Old code: `sendChat`. Test: Vitest (parse fixture).
- [ ] **Output checker**: a bad answer is refused: reply over 1500 characters, more than 10 entries/todos/reminders, entry text over 300, more than 8 actions, unknown category, bad time. If the water amount in the text and the card do not match, the app asks a question instead. Old code: `checkChatOut`. Test: Vitest.
- [ ] **Time check**: every card time must appear in the AI's own sentence (a time with no am/pm counts as both). Old code: `cardTimesOk`, `window.__timesMatch`, `__timesIn` (~8526-8541). Test: Vitest.
- [ ] **Actions list and limits**: `log_edit` (text max 200), `log_delete`, `todo_edit` (when must be allowed, text max 140), `todo_delete`, `reminder_edit` (label max 40, repeat daily/weekdays/weekends), `reminder_delete`, `set_times` (wake not equal to bed, meals in order), `set_water_goal` (500-6000 whole number), `water_plan` (needs wake and bed), `signal_save` (urine 0-3, thirst 0-2, lips, headache, tired, sweat), `setting_set`, `category_rename` (1-24 letters, unique), `category_hide` (water cannot be hidden), `category_add` (max 12 custom, keywords 2-20 chars, max 8). Old code: `AI_ACTIONS`, `ACTION_ALIAS`, `normalizeAction`, `checkActions`. Test: Vitest (each action valid/invalid).
- [ ] **setting_set keys**: theme, text_size, vibration, copy_button, water_sound, your_name (1-24), bottle_size (100-5000, not while a bottle is open), water_size_* (10-2000). Old code: `AI_ACTIONS.setting_set`. Test: Vitest.
- [ ] **Re-check before running**: actions are checked again right before they run. Old code: `aiRunAction`. Test: Vitest.
- [ ] **Undo AI changes for 5 s**: toast "N changes made" or "Done: title" with Undo. Old code: `aiUndoPush`. Test: Playwright.
- [ ] **Site state sent to AI**: up to 12 reminders (R1..), 15 to-dos (T1..), 30 logs from today and yesterday (L1..). Old code: `buildSiteState`. Test: Vitest.
- [ ] **Context the AI gets**: usual items (food/medicines/fibre said 2+ times in 30 days, max 6 per category), reminders set, bottle state, plans, memory. Old code: `window.__aiCtx` (~8612-8626). Test: Vitest.
- [ ] **Only send needed prompt parts**: the system prompt is built from parts chosen by what the user said; last 12 messages are sent. Old code: `chatNeeds`, `buildChatSystem`, `chatContents`. Test: Vitest.

### 6d. Chat screen
- [ ] **Send order**: (1) bottle chat, (2) "yes/ok" adds pending cards, (3) local command, (4) local parser, (5) access check, (6) AI call, (7) time check, (8) plan, memory, open button. Old code: `sendChat`. Test: Vitest (mock each step) + Playwright.
- [ ] **Proposal cards**: entry, to-do, reminder, plan and action cards with Add/Apply/Skip, "Add all (N)", an Open button and "Noted:" lines. Old code: `addProposal`, `renderChatLog`. Test: Playwright.
- [ ] **Card labels**: "To-do · today/tomorrow/Monday/12 Jan", "Reminder · 08:00 · every day", "Remove reminder · ...", "changes ...". Old code: `window.__propLabel`, `friendly`, `REP` (~8573-8583). Test: Vitest.
- [ ] **Tap a card line to edit it** before adding (input, max 140, Enter saves). Old code: click handler `#chat-log .prop.editable .prop-text` (~8651-8658). Test: Playwright.
- [ ] **Open button labels**: the AI can offer to open a screen (todo, reminders, plans and so on). Old code: `__openLabel`, `[data-open]` handler (~8389). Test: Playwright.
- [ ] **Tones**: calm, coach, short; saved in `SETTINGS.aiTone`. Old code: `AI_TONES`. Test: Vitest + Playwright.
- [ ] **Mascot** with moods and a status line. Old code: mascot SVG in main block. Test: manual.
- [ ] **Suggestion chips**: up to 3. Old code: `aiSuggest`. Test: Playwright.
- [ ] **Debug line**: tap a bubble 3 times to show debug text; also saved to `daily_log_ai_debug`. Old code: `renderChatLog`. Test: Playwright.
- [ ] **Send button empty state and bubble pop** animation. Old code: ~7374-7553. Test: manual.
- [ ] **Plan mode button** in the chat. Old code: plans block (~8268-8451). Test: Playwright.
- [ ] **Reminders from chat**: a once-only reminder (today/tomorrow/a date) becomes a to-do with an alert time; a repeating one is added to or updates the matching custom reminder (`src:'ai'`); "remove" deletes matching reminders. Toasts: "Reminder set for HH:MM", "Saved. Turn on alerts in Settings > Reminders to get notified", "Reminder removed", "No reminder with that name", "Reminder updated", "Reminder added". Old code: `window.__remAdd` (~8588-8607). Test: Vitest.

## 7. Dates and times from words (NLP)
- [ ] **Find clock times in a sentence**: "3 pm", "3.45 pm", "at 3.45", "15:30", "quarter to 5", "half past 3", "5 o'clock", "at 5", "noon", "midday", "midnight". Old code: `findTimes`, `window.__nlpTimes` (~8484-8524). Test: Vitest (big table).
- [ ] **Guess pm for bare 1-6**: a time with no am/pm is "ambiguous"; 1-6 becomes pm; "morning" forces am, "evening/afternoon/night/tonight" forces pm. Old code: `findTimes`. Test: Vitest.
- [ ] **Find the day**: day after tomorrow, tomorrow/tmrw/tomo, "in N days/weeks/months", "12th Jan" (next year if past), next week (next Monday), weekend (Saturday), "on/this/next/by Friday", next month (1st), this month/end of month, this week, today/tonight/later. Old code: `parseWhen`, `window.__nlpParse` (~8542-8560). Test: Vitest.
- [ ] **Fix AI dates and times with code**: the AI's card date/time is replaced with what the code finds in the matching part of the user's sentence; an ambiguous code time does not override an AI time with the same 12-hour hour. Old code: `window.__nlpFix`, `bucket` (~8561-8572). Test: Vitest.

## 8. To-dos
- [ ] **When options**: today, daily, tomorrow, week, 2weeks, month. Old code: `WHEN`, to-do block (~7555-7776). Test: Vitest.
- [ ] **Due date for each option**: week = next Sunday but at least 2 days away; 2weeks = today + 14; month = end of this month, or end of next month if fewer than 3 days are left. Old code: `dueFor`, `window.__todoDueFor`. Test: Vitest (fake dates).
- [ ] **Daily to-dos**: daily patterns live in `SETTINGS.todoDaily`; each day yesterday's undone copy is removed and today's copy made. Old code: `ensureDaily`. Test: Vitest.
- [ ] **"every day / daily / roz" words** make a to-do daily. Old code: to-do add. Test: Vitest.
- [ ] **Text limit** 140 characters. Old code: to-do block. Test: Vitest.
- [ ] **Clean up**: done to-dos are removed 14 days after they were done. Old code: to-do block. Test: Vitest.
- [ ] **Home to-do card**: progress bar, 4 open items plus up to 2-3 done, "+N more", "Everything for today is done". Old code: to-do home card render. Test: Playwright.
- [ ] **Strip chips**: Tomorrow / This week / Later counts. Old code: to-do strip. Test: Playwright.
- [ ] **To-do sheet groups**: Overdue, Today, Tomorrow, This week, Later. "Show done" lists up to 15. Move to another When, delete, time chip "Alert at". Old code: to-do sheet. Test: Playwright.
- [ ] **Tick a to-do**; toast "All done for today" once all of today's are done. Old code: to-do tick handler. Test: Playwright.
- [ ] **Swipe a to-do on Home**: delete with 5 s undo (`#td-undo`), or edit. Old code: to-do swipe. Test: Playwright.
- [ ] **Late to-dos on Home** (overdue list). Old code: Home render (see section 3). Test: Playwright.
- [ ] **Hooks for other parts**: `__todoAdd(text, when, time, due)`, `__todoDueFor`, `__todoSummary`, `__todoStat`, and a leaderboard touch (`__lbTouch`) on change. Old code: to-do block. Test: Vitest.
- [ ] **To-do alerts**: a to-do with a time gets an alert; daily to-do patterns too; nudges at wake+45 min and 18:30 for open to-dos. Old code: `buildSchedule` (~6517-6866). Test: Vitest.

## 9. Reminders and alerts (settings sheet)
- [ ] **Alerts switch**: turns notifications on (asks permission; web push or native local notifications). Old code: `enablePush`, reminders sheet (~6517-6866). Test: Playwright (permission mocked) + manual on S23.
- [ ] **Test alert** button: fires in 2 s on native. Old code: reminders sheet. Test: manual on S23.
- [ ] **Water plan row** in the reminders sheet opens the water plan. Old code: reminders sheet. Test: Playwright.
- [ ] **Old water reminders switch** with mode Smart / 1h / 2h / 3h. Old code: `SETTINGS.reminders.water`, reminders sheet. Test: Playwright.
- [ ] **Own reminders**: label (max 40), time, M-S day buttons (none = every day), tap to edit, on/off switch, Delete needs a second tap within 3 s. Shows "next" fire text. Old code: reminders sheet, `nextFire`. Test: Playwright + Vitest (`nextFire`).
- [ ] **Smart water gap**: starts at 120 min; -20 if active, -25 if behind, +30 if ahead, -30 dark urine, +40 pale urine, -20 constipation; kept between 60 and 180; rounded to 5. Old code: `waterGap`. Test: Vitest.
- [ ] **Schedule 30 hours ahead**: custom reminders (with days), to-dos with times, daily to-do patterns, to-do nudges, open bottle nudge at 3 h and bottle pace alerts, water plan (wp2 or wp) alerts or the old smart water alerts (150-300 ml, up to 7 a day, skip 35 min before a meal, plus a "Good morning" alert). Max 14 items, or 200 when the water plan is on. Old code: `buildSchedule`, `window.__schedSoon`. Test: Vitest (snapshot of schedule).
- [ ] **Native delivery**: LocalNotifications with channels `water_quiet` and `water_firm`; tapping goes to a screen through `goFor`. Old code: reminders block, `localNotificationActionPerformed` (~6666). Test: manual on S23.
- [ ] **Web delivery**: rows written to the Supabase `reminders` table for the server to push. Old code: reminders block. Test: Vitest (mock).
- [ ] **Push subscription**: VAPID key, stored in `push_subscriptions`; local flag `daily_log_push_v1`. Old code: `enablePush`. Test: manual.
- [ ] **Water nudge card text**: "Water goal done", "Breakfast in N min" (within 35 min), after a meal, "No water yet", "Time for ~N ml", "On track"; amount 100-250 ml. Hidden when the water plan is on or outside wake-30 min to bed+30 min. Old code: nudge block (~6867-6900). Test: Vitest.

## 10. Plans
- [ ] **Clean a plan**: 2-10 steps; title max 60, why max 160, how max 320, step text max 100. Old code: `window.__planClean` (~8268-8451). Test: Vitest.
- [ ] **Add a plan**: `replaces` merges into an existing plan; max 12 plans; steps due today or tomorrow go into to-dos automatically. Old code: `window.__planAdd`. Test: Vitest.
- [ ] **Plans strip** on Home with a short text. Old code: plans block. Test: Playwright.
- [ ] **Plans sheet**: list and detail; tick a step, send a step to to-dos, delete a step, add a step, "Adjust with AI", delete the plan (2 taps), "Plan with AI", "Write my own". Old code: plans block. Test: Playwright.
- [ ] **"Plan complete" toast** when all steps are ticked. Old code: plans block. Test: Playwright.
- [ ] **Plan context for AI**. Old code: `window.__planCtx`, `__propLabelPlan`. Test: Vitest.

## 11. AI memory
- [ ] **Remembered notes**: the AI can save short notes in `SETTINGS.aiNotes`: max 20 notes, each 4-80 characters; a BAD word list blocks health and secret words. Old code: memory part of plans block (~8400-8451), `__memCtx`. Test: Vitest.
- [ ] **Memory screen**: remove one note, or clear all with 2 taps. Old code: memory sheet. Test: Playwright.

## 12. Snippets (photo moments for groups)
- [ ] **Snippets strip on Home**: text changes: "Sign in to share moments", "One setup step is needed", "Make a group, then share a moment", "N new from your friends", "Share a moment with your group". Hidden on a past day. Old code: `strip` (~8732-8743). Test: Playwright.
- [ ] **Feed loading**: RPC `sn_feed` and `lb_my_groups`; if the SQL is missing the modal says "One setup step left" (admin must run snippets.sql). Reloads every 60 s when visible and when the app comes back; boot retries up to 40 times every 1.5 s until signed in. Old code: `loadFeed`, `boot` (~8688-8697, 8990-8994). Test: Vitest (mock rpc).
- [ ] **Bell badge**: count = unseen snippets + new reactions on my snippets + reminders due within 60 min; shows "9+" above 9; updates every 30 s. Opening the panel sets `daily_log_sn_seen_v1`. Old code: `badge`, `counts`, `dueSoon`, `openUp`. Test: Vitest + Playwright.
- [ ] **Updates panel** (bell): New snippets, On your snippets, Reminders today (max 5); "All caught up" when empty. Tapping a reminder opens Reminders. Old code: `drawUp`, `#sn-up`. Test: Playwright.
- [ ] **Tray view**: group filter chips when more than 1 group, "Add a snippet" button, camera picture, pile of Polaroids with tilt, age fade, "N min left / N h left". Old code: `drawTray`, `polHtml`, `tilt`, `age`, `left`. Test: Playwright.
- [ ] **Camera eject animation**: up to 3 new Polaroids slide out of the camera one by one (480 ms start, 440 ms apart, 950 ms each, flash, 10 ms vibrate); skipped with reduced motion; safety stop at 5 s. Old code: `scheduleEject`, `runEject`, `eject`. Test: manual.
- [ ] **Add a snippet**: take a photo or pick from gallery; image is cropped square, max 720 px, JPEG quality from 0.72 down to 0.35 until under 200 KB. Choose group (last used saved in `daily_log_sn_group_v1`). "Print my day on the border" stamp (date, litres of water, to-dos done/total). "Send to group" via `sn_send`; toast "Sent. It disappears in 24 hours". Old code: `drawAdd`, `prep`, `onFile`, `send`, `dayStamp`. Test: Vitest (`prep`, `dayStamp`) + Playwright.
- [ ] **Open a friend's snippet once**: "Shake to develop". Opens once only ("You already opened this one. Snippets open once"); gone after expiry ("That snippet is gone"). Image fades in as you shake (device motion); "Press and hold" button if no sensor after 2.2 s. Viewer closes after 60 s, or when you leave the app/blur. Watermark with your nickname. Long-press menu blocked. Old code: `openView`, `tick`, `onMotion`, `endView`, `wmSet`, `V.total` (~8880-8924). Test: Playwright (hold button) + manual on S23 (shake).
- [ ] **Stickers and note**: Proud of you / Same here / Join me / Drink up (tap again to remove); note up to 24 characters shown on the border; toasts "Stuck on the border" / "Cleared". Old code: `KINDS`, `react`, `sn_react`, `#sn-v-form`. Test: Playwright.
- [ ] **My snippet view**: shows the photo, "Seen by N" and who reacted (`sn_who`); Delete needs a second tap within 3 s ("Snippet deleted"). Old code: `drawMine`, `del` action. Test: Playwright.
- [ ] **Groups view inside Snippets**: needs a nickname first; list groups with members and code; Invite (share or copy text with `?join=CODE` link); new group (name 2-24); join with code (needs 4+ characters, says "Type the 6 letter code"). Same groups as the leaderboard. Old code: `drawGroups`, `gnew`, `gjoin`, `[data-share]`. Test: Playwright.

## 13. Friends / leaderboard
- [ ] **Day score out of 100**: water 30; to-dos due that day 25 (only if there were any); food 15 (3 or more food entries); sleep 15; medicines 15 (only if medicines were logged in the last 14 days). Missing parts are left out and the rest weighted to 100. Old code: `dayScore` (~7778-8003). Test: Vitest.
- [ ] **Week**: starts Monday; a perfect day is 90 or more; "N days left, resets Monday". Old code: `weekLine`. Test: Vitest.
- [ ] **Score upload**: debounced 6 s, also every 2 min and when the app goes to the background; skipped if the score did not change. Old code: leaderboard submit. Test: Vitest (fake timers).
- [ ] **Join form**: nickname 2-20 characters, or anonymous (random animal name), joins the global board. Old code: leaderboard join. Test: Playwright.
- [ ] **Board view**: hero line "N points to pass X" or "leading by N", podium when 3+ people, skeleton while loading, cached per week and shown offline. Toast "You moved up to Nth". Old code: leaderboard render. Test: Playwright.
- [ ] **Profile options**: edit name, delete my profile (2 taps), leave or join the global board. Old code: leaderboard settings. Test: Playwright.
- [ ] **Groups**: create (name 2+), join with a 6-letter code, leave, invite link `SITE/?join=CODE`, max 50 members. Old code: leaderboard groups, `lb_*` RPCs. Test: Playwright (mock).
- [ ] **Friends card on Home**. Old code: Home (section 3). Test: Playwright.
- [ ] **Leaderboard API used by others**: `window.__lbApi` (open, loadMe, loadGroups, S.me). Old code: leaderboard block. Test: Vitest.

## 14. Invite links and deep links
- [ ] **Deep link targets**: todo, leaderboard, chat, reminders, settings, water (pulses the tank), plans, snippets, waterplan, bottle. Old code: `window.__go` (~8005-8103, 8454-8466). Test: Playwright (`?go=`).
- [ ] **Ways in**: `?go=` in the URL, `?join=CODE` (kept in `daily_log_pending_join_v1` until signed in), service worker `{type:'go'}` message, native `com.atharva.dailylog://go/<target>` and launch URL from a widget. Old code: deep link block, auth block (~6433-6446), sw message listener (~8101). Test: Playwright + manual on S23.
- [ ] **Join sheet states**: sign in first, waiting for approval, invalid code, already in the group, group full, join (nickname + anonymous; joining a group does not add you to the global board). Old code: invite sheet (~8005-8103). Test: Playwright (mock).
- [ ] **Invite friends to the app**: `navigator.share` or copy; text includes https://daily-log-5jbg.onrender.com. Old code: invite in ~7374-7553. Test: Playwright (copy fallback).

## 15. Auth (sign in) and sync
- [ ] **Load Supabase library** from jsdelivr with a 9 s timeout; error gate if it fails. Old code: `boot` (~6134-6516). Test: Playwright (block the script).
- [ ] **Gate screens**: loading, signin, pending (waiting for approval), blocked, error. Old code: auth gate. Test: Playwright.
- [ ] **Google sign-in with PKCE**. On native it opens the Browser plugin and returns via `com.atharva.dailylog://auth` (`appUrlOpen`). Old code: auth block, `<head>` script (line 4). Test: manual on S23.
- [ ] **Offline start**: if offline, the cached approved user is used when the saved session user id matches. Old code: auth block. Test: Playwright (offline).
- [ ] **New user on this device**: if the user id changed, local data is wiped and the page reloads. Old code: auth block. Test: Vitest.
- [ ] **touch_me RPC** marks the user active and returns status; admin email is atharva26mane@gmail.com. Old code: `ADMIN`, `touch_me`. Test: Vitest (mock).
- [ ] **Pending users are polled** every 15 s until approved. Old code: auth block. Test: Vitest (fake timers).
- [ ] **Sync on login**: merge or replace by `updated_at` with the `user_data` row; a brand new user gets the gudlax category hidden. Old code: `syncOnLogin`. Test: Vitest.
- [ ] **Push changes**: debounced 2.5 s; also when the app goes to the background and when back online. Old code: sync part. Test: Vitest.
- [ ] **Pull changes**: at most every 20 s. Old code: sync part. Test: Vitest.
- [ ] **Sign out**: needs a second tap within 4 s; pushes unsaved changes first; then wipes local data. Old code: sign out handler. Test: Playwright.

## 16. Admin
- [ ] **People list** (admin only): sorted pending, then approved, then blocked; Approve, Approve with AI, Block, AI on/off switch; "N waiting" badge. Old code: admin part of auth block (~6450-6516). Test: Playwright (mock).
- [ ] **Read feedback** (admin): list and delete feedback rows. Old code: feedback block (~6800-6866). Test: Playwright (mock).

## 17. Feedback
- [ ] **Send feedback**: at least 3 characters, max 1500; saved to the `feedback` table. Old code: feedback block. Test: Playwright (mock).

## 18. Insights, weekly summary and trends
- [ ] **Streaks**: current and best streak of days meeting the water goal; today counts only once met. Old code: insights (~5844-6133). Test: Vitest.
- [ ] **Average and days logged**: average ml on logged days; days logged out of 7. Old code: insights. Test: Vitest.
- [ ] **7-day bar chart** with a goal line; tap a bar to open that day. Old code: insights. Test: Playwright.
- [ ] **5-week heat map**, Monday first, levels 0-3. Old code: insights. Test: Vitest (levels) + Playwright.
- [ ] **Weekly note and "Copy last 7 days"** (header "WEEK SUMMARY"). Old code: weekly part (~5844-6133). Test: Vitest (text).
- [ ] **Weight trend**: last 30 days, values 20-300 kg. Old code: trends tabs. Test: Vitest.
- [ ] **Sleep trend**: hours worked out from "slept / woke" text, valid 2-16 h, last 14 days, 7 h or more counts as good. Old code: `sleepHours`. Test: Vitest.
- [ ] **Stool trend**: count per day for the last 14 days. Old code: trends tabs. Test: Vitest.

## 19. Copy
- [ ] **Day text format**: DATE header (adds "time now" for today); GUDLAX line with last night's dose; WATER items and TOTAL; SLEEP. Old code: `formatDayForCopy` (main block). Test: Vitest (snapshot).
- [ ] **Copy today / Last 3 days / Copy viewed day**; toast "Nothing logged in the last 3 days" when empty. Old code: copy buttons. Test: Playwright.
- [ ] **Clipboard fallback**: uses `execCommand('copy')` when the clipboard API fails. Old code: `copyText`. Test: Vitest.
- [ ] **Copy buttons switch** (`daily_log_copybtn_v1`, adds `body.no-copy`). Old code: ~7374-7553. Test: Playwright.

## 20. Settings and sub-pages
- [ ] **Your name**: max 24 characters. Old code: settings. Test: Playwright.
- [ ] **Water goal**: steps of 250, 500-6000. Old code: settings. Test: Playwright.
- [ ] **Categories**: rename (max 24), hide (water always on), delete a custom one (entries move to Notes after a confirm), add one with keywords and a colour from `CUSTOM_COLORS`. Old code: categories modal (~5844-6133). Test: Playwright + Vitest.
- [ ] **Backup / export**: JSON `{version:1, exportedAt, data}` downloaded as `daily-log-backup-<key>.json`. Old code: `exportJson`. Test: Vitest + Playwright (download).
- [ ] **Import**: asks to confirm, merges by id; an unknown category becomes notes; a missing time becomes 00:00. Old code: `importJsonFile`. Test: Vitest.
- [ ] **Backup sheet shows storage protection** (persisted storage status). Old code: backup sheet. Test: manual.
- [ ] **AI settings modal** shows AI on/off and tone. Old code: AI settings modal. Test: Playwright.
- [ ] **Theme**: forest, volcano, himalaya (`daily_log_theme_v1`); also changes the shore title and sub text. Old code: theme block (~5844). Test: Playwright.
- [ ] **Text size**: '', l, xl, cycled by tapping (`daily_log_ts_v1`). Old code: ~7374-7553. Test: Playwright.
- [ ] **Vibration (haptics)**: switch (`daily_log_haptics_v1`) wraps `navigator.vibrate`; 8 ms tap on many buttons. Old code: ~7374-7553. Test: Vitest.
- [ ] **Weather sky**: switch in `SETTINGS.weather.on`; asks location; Open-Meteo; cached 30 min in `daily_log_wx_v1`; refreshed every 10 min; codes map to clear, cloud, fog, drizzle, rain, snow, storm. Row `#set-wx-row` placed before Reminders. Old code: weather (~7025-7372). Test: Vitest (code map) + manual.
- [ ] **Update app**: unregisters service workers, clears caches, opens `?u=<timestamp>`. Old code: ~7025-7372. Test: manual.
- [ ] **Redo setup (onboarding)** row `set-plan-row`. Old code: onboarding (~6900-7020). Test: Playwright.
- [ ] **Openers into settings sub-pages** (`via` tracking so Back returns to the right place). Old code: ~5844-6133. Test: Playwright.

## 21. Onboarding
- [ ] **Steps**: welcome, goals, rank (only with more than one goal; drag to order), body (age, height, weight sliders), activity, rhythm (wake, bed, meals), extra (AI picks categories when AI is on), plan. Old code: onboarding block (~6900-7020). Test: Playwright.
- [ ] **Water goal from body**: weight x 35 rounded to 250, +500 if active, +250 if moderate, kept within 1500-4000. Plan step stepper +/-250 within 500-6000. Old code: `calcWater`. Test: Vitest.
- [ ] **Finish** saves name, waterTarget, profile, mealTimes, catHidden and AI custom categories. Old code: onboarding finish. Test: Vitest.
- [ ] **When it runs**: first start only if nothing is logged; otherwise `onboarded='existing'`. "Skip all" sets 'skipped'. `window.__openOnboarding` opens it again. Old code: onboarding block. Test: Playwright.

## 22. Bottle tracking
- [ ] **Start a bottle**: size chips 330 to 1500; size 100-5000 ml. Old code: bottle block (~8106-8265). Test: Playwright.
- [ ] **Bottle plan**: split into steps of about 100 ml (2-12 steps); one step if under 20 min or under 150 ml. Old code: `plan`. Test: Vitest.
- [ ] **Bottle entries** are marked `bottle:true`. Undo within 15 min ("Bottle removed"). Old code: bottle block. Test: Vitest.
- [ ] **Finish sheet**: start and finish times; amount All / 3/4 / 1/2 / 1/4; finish cannot be in the future and start must be before finish. Old code: bottle finish sheet. Test: Playwright.
- [ ] **Drop the bottle** needs a second tap. Old code: bottle block. Test: Playwright.
- [ ] **Bottle in chat**: understands start, finished, half, quarter, three-quarters. Old code: `window.__bottleChat`, `__bottleCtx`. Test: Vitest.
- [ ] **Open bottle reminder** after 3 h. Old code: `buildSchedule`. Test: Vitest.

## 23. Water plan v1 (`window.__wp`)
- [ ] **Plan settings**: `SETTINGS.waterPlan` = {on, gap (10/15/20/30/45/60, default 20), remind (all/hourly/off, default all), smart, acts}. Default wake 06:30 (390), bed 23:00 (1380); default meals breakfast 08:30, lunch 13:00, dinner 20:30. Old code: `W`, `wakeBed`, `setMeals`, `GAPS`, `MEALS` (~9004-9040). Test: Vitest.
- [ ] **Read meal times from the diary**: a food entry naming breakfast/lunch/dinner wins; else the nearest food entry in a window around the usual time (snacks like tea, coffee, fruit are skipped). Old code: `mealTimesIn`, `SNACK` (~9044-9062). Test: Vitest.
- [ ] **Learn usual meal times**: median of the last 14 days, needs 3+ days, rounded to 5 min; setup shows "Your log says about HH:MM (N days)" with a Use button when it differs by 15+ min. Old code: `learned`, `setupHtml`. Test: Vitest.
- [ ] **Urine colour from text**: dark/yellow/orange/brown/amber = dark; clear/pale/light = pale or clear. Counts as fresh for 180 min. Old code: `DARK`, `PALE`, `urineState`. Test: Vitest.
- [ ] **Gut care**: on when the "digestion" goal is set, or gudlax / constipation words in the last 3 days. Morning glass becomes 300 ml and a gut tip shows. Old code: `gutCare`, `CONSTI`. Test: Vitest.
- [ ] **Build the plan (pure)**: morning drink at wake+15; 150 ml 30 min before each meal (if room), 200 ml 30 min after; quiet 30 min either side of meals; drinks stop 1 h before bed; workouts get 200 ml 30 min before, 100 ml every gap (min 15) during, 300 ml 15 min after; "cannot drink" blocks of 45+ min get 150 ml 10 min before and 5 min after; nothing inside busy blocks; drinks within 10 min are merged (max 350); regular "Sip" slots every gap minutes skip quiet times and near special drinks; special drinks max 60% of the goal, rest spread evenly. Old code: `build` (~9096-9154). Test: Vitest (table of inputs to slots).
- [ ] **Live plan**: works out which slots are done (water logged near the slot), the due slot, and the next amount; remaining water is spread over open slots; dark urine makes the next 3 slots within 90 min 1.4x bigger; when the average falls under 30 ml some slots are skipped; each amount capped between 60 and 350 (and 2.5x base), rounded to 10. Status: done, before, over, behind (more than 150 ml behind plan), ahead (more than 300 ml ahead), ok. Old code: `live` (~9158-9189). Test: Vitest.
- [ ] **Sip words**: a sip or two (<=20), 2 to 3 sips (<=45), 2 to 3 mouthfuls (<=80), half a glass (<=140), a small glass (<=210), a glass (<=300), a big glass. "in N min", "in N h M min", "now". Old code: `sipText`, `inText`. Test: Vitest.
- [ ] **Forgetting zones**: from the last 14 days (needs 5+ days with 2+ waters), hours (not near meals) where water was logged on 30% of days or less are "forget" hours; 75%+ are "reliable". Can be turned off ("Learn when I forget"). Old code: `zones`, `inForget` (~9191-9219). Test: Vitest.
- [ ] **Water plan reminders**: one alert per upcoming drink ("Water: N ml" + sip words + why); in forget hours the text starts "You usually forget water around now." on channel `water_firm`, plus a second nudge "Still need N ml" up to 10 min later; reliable hours use `water_quiet`; "hourly" mode drops sips less than 55 min apart; also plans tomorrow. Old code: `reminders` (~9267-9299). Test: Vitest.
- [ ] **"Why" text for each drink** (morning, before/after meal, workout, busy, last one "so your sleep stays unbroken"). Old code: `why`, `label`. Test: Vitest.
- [ ] **Home water plan card**: when off: "When should I drink, and how much?" + Set up. When on: "Drink N ml now", "Next: N ml at HH:MM", "Goal reached", "Drinking time is over for today". Log button pours and adds water. Redraws every 30 s and when the app comes back. Hidden on past days. Keyboard Enter/Space opens. Old code: `cardHtml`, `drawCard` (~9342-9381, 9629-9639). Test: Playwright.
- [ ] **Home water timeline card**: strip with quiet/busy/forget zones, ticks for drinks (done/next/missed/skipped), now line, meal marks; next 3 drinks; "N of goal ml"; "Full plan". Old code: `tlHtml`, `strip`, `drawTl`. Test: Playwright.
- [ ] **Plan sheet**: summary, now/next with Log button, behind warnings, urine colour chips (Clear / Pale yellow / Dark, logs an entry and toasts), forgetting times, tips (gut, workout days), full timeline grouped Morning/Afternoon/Evening/Night with "Show earlier", "Change my timings", "Personalize with AI", note "not medical advice". Old code: `planHtml`, `logUrine` (~9396-9448, 9567-9573). Test: Playwright.
- [ ] **Setup sheet**: wake, sleep, meal times, how often (gap), reminders (Every drink / About hourly / Off), Learn when I forget, alerts status (link to Reminders), workouts and busy times (name max 24, start, length 15-240 min, Workout or Cannot drink, Every day or Today only), daily goal stepper +/-250 within 500-6000, "About N ml each time" preview. Old code: `setupHtml`, `draft`, `previewEach`. Test: Playwright.
- [ ] **Save checks**: wake and sleep cannot be the same; meals must be in order; saves profile wake/bed, mealTimes, plan, goal; toasts "Plan saved", "Plan saved. Reminders are set", "Plan saved. Turn on alerts to get reminders". Turn off: "Water plan turned off". Old code: `saveSetup` (~9551-9566). Test: Vitest + Playwright.
- [ ] **Personalize with AI**: sends the plan, profile and last 7 days (max 7000 characters) and asks for JSON; only valid times, gap in the list, goal multiple of 250 in 1500-5000 are kept; up to 3 tips (max 140 characters); "Use these" / "No thanks". Old code: `askAi`, `diaryText`, `aiHtml` (~9501-9549). Test: Vitest (parse) + Playwright (mock).
- [ ] **Plan text for AI chat** (`summary`) and for widgets (`widgetPlan`, `pack`, `nextList`). Old code: `summary`, `widgetPlan` (~9306-9313, 9641-9657). Test: Vitest.

## 24. Forest, ghost race and crab pal (`window.__forest`)
- [ ] **Day kinds**: tree (goal reached), young (60% of goal or more), dry (less), none (before the first logged day), future, grow (today, not yet at goal). Old code: `dayKind`, `firstDay` (~9677-9690). Test: Vitest.
- [ ] **Forest stats**: number of trees (goal days since first day), current streak (ending today, or yesterday if today is not done), best streak; loop guarded at 1500 days. Old code: `stats` (~9691-9703). Test: Vitest.
- [ ] **Forest sheet**: "Your forest", stats, badges (from `__rewards`), a scene of 8 rows x 7 days (back rows = older weeks, front row = this week, Monday first), three tree shapes chosen by a hash of the date; tap a tree to see "Mon 3 Jan: N ml. Goal reached, a tree grew." etc. Opens with today selected. Old code: `scene`, `plant`, `caption`, `drawForest`, `openForest` (~9704-9754). Test: Playwright + Vitest (caption).
- [ ] **Forest strip on Home**: mini trees and "N trees, N-day streak" or "Reach your goal to grow your first tree"; a plant animation when today's goal is just reached (not with reduced motion). Hidden on past days. Old code: `frStrip` (~9755-9767). Test: Playwright.
- [ ] **Ghost race ("Best you")**: best day of the last 30 (reached the goal earliest, else biggest total, must be at least 40% of goal). Tank text: "Best you started at HH:MM", "Goal done. Best you got there at HH:MM", "Ahead of best you by N ml" (50+), "Best you had N ml by now", "Neck and neck with best you". Hidden on past days. Old code: `bestDay`, `ghost` (~9769-9805). Test: Vitest.
- [ ] **Crab pal moods**: happy (5 s after water is added or a badge is earned), asleep (before wake-15 min or after bed), party (goal reached), sleepy (behind: plan says behind, or no water 90 min after wake, or 150 min since the last water, or under 60% of the expected amount), ok. Old code: `mood` (~9807-9825). Test: Vitest (fake clock).
- [ ] **Crab speech bubble on tap**: "Shh. Sleeping...", "We did it! N ml today.", "Ahh, that felt good.", "I am drying out... N ml now?", "N ml so far. Next: ..."; shows 3.2 s, 8 ms buzz, hop. Old code: `palLine`, `bubble`, `pal` (~9826-9855). Test: Playwright.
- [ ] **Redraw**: forest strip, ghost and crab redraw with Home, every 60 s and when the app comes back. `__forest.celebrate()` for badges. Old code: wiring (~9857-9877). Test: Vitest.

## 25. History (calendar, search, best and worst)
- [ ] **30-day edit limit**: today and the 30 days before it (counted in 4 AM days) can be changed; older days are view only (`body.day-ro`, banner "View only. This day is older than 30 days..."). Old code: `canEdit`, `EDIT_DAYS`, renderMain wrap (~10288-10289, 10489-10498). Test: Vitest + Playwright.
- [ ] **Done-to-do log**: since done to-dos are removed after 14 days, `SETTINGS.doneLog` keeps `{day: [todoIds]}`; un-ticked or moved to-dos are taken out; entries older than 400 days dropped; saved only if changed; synced on Home redraw, every 20 s, when the app hides, and 1.5 s after start. Old code: `syncDoneLog`, `doneCount`, `dayOfMs`, `cleanLog` (~10291-10323, 10499-10501). Test: Vitest.
- [ ] **Calendar**: month grid, Monday first, prev/next month buttons (not before the earliest logged month, not after this month), swipe left/right 50 px to change month (with slide animation unless reduced motion), up to 3 category dots per day, ring when the water goal was met, today mark, future days disabled; legend. Tap a day to select (tap again to clear). Old code: `renderCal`, `earliestMonth`, calendar handlers (~10387-10413, 10459-10484). Test: Playwright.
- [ ] **Selected day panel**: weekday, date, ml, entries count, list of entries (tap opens that entry on Home and flashes it 2.6 s), "Nothing was logged on this day.", "Older than 30 days: view only.", button "Open day" / "View day". Old code: `renderDay`, `openDay` (~10373-10385, 10414-10424). Test: Playwright.
- [ ] **Search**: words (all must match, any case), category filter, from/to dates (swapped if reversed); newest first; up to 200 results shown ("Showing the newest 200 of N"); 150 ms debounce; Clear button; hint "Type a word, or pick a category or dates." Old code: `search`, `runSearch`, `fillCats`, `MAXRES` (~10355-10371, 10426-10440). Test: Vitest (`search`) + Playwright.
- [ ] **Best and worst day**: ranges This week / Last week / This month / Last month; score out of 100 = water (50 if goal met, else up to 39) + logs (2 each, max 30) + to-dos done (5 each, max 20); today not counted; needs 2 finished days ("Not enough days yet..."); ties broken by ml then date. Old code: `scoreDay`, `bestWorst`, `rangeKeys`, `renderBW` (~10325-10353, 10442-10454). Test: Vitest.
- [ ] **Old history list** still drawn under the new parts. Old code: `renderHistory` (main block), wrapped at ~10487. Test: Playwright.
- [ ] **Hooks**: `window.__p5` (canEdit, scoreDay, bestWorst, rangeKeys, weekKeys, monthKeys ...). Old code: ~10503. Test: Vitest.

## 26. Badges and weekly summary (`window.__rewards`)
- [ ] **Three badges**: First Log (log anything), 7-Day Streak (7 goal days in a row), Comeback (log after 3+ quiet days; counts how many times). "on" = the 4 AM day it was earned. Worked out from the whole diary (loop guard 4000 days). Old code: `compute`, `NAMES`, `HINT` (~10506-10563). Test: Vitest.
- [ ] **Badge storage and merge**: `SETTINGS.badges` plus a local shadow copy `daily_log_badges_v1` (never synced, never in backup); earliest date wins, comeback count only goes up; saved only if changed. Old code: `clean`, `merge`, `reconcile`, `readShadow`, `writeShadow` (~10526-10584). Test: Vitest.
- [ ] **Badge celebration**: only for badges earned today (or a new comeback today): toast "Badge earned: ..." and the crab is happy for 5 s. Old code: `celebrate` (~10565-10568). Test: Vitest + Playwright.
- [ ] **Badge list** in the Forest sheet: "Earned Mon 3 Jan, N times" or "Not yet". Old code: `html` (~10586-10593). Test: Playwright.
- [ ] **Weekly summary card on Home**: shows only on Sunday from 18:00 until the Monday 4 AM rollover, not on past days; "Your week" Monday to Sunday: average ml a day (over days since the first log), goal days N/7, days with any log N/7, to-dos done, best day, badges this week. Buttons: Copy summary, Hide ("Hidden until next Sunday", flag `dl_wk_hide_<monday>`), Open. Old code: `wkVisible`, `wkCard`, `weekData`, `weekHtml`, `hideKey` (~10596-10645). Test: Vitest (fake clock) + Playwright.
- [ ] **Weekly summary sheet**: This week / Last week toggle; Copy summary. Old code: `wkSheet`, `wkOpen` (~10646-10665). Test: Playwright.
- [ ] **Weekly text for pasting into an AI**: lines "Daily Log weekly summary: ...", water average, goal days, days with any log, to-dos done, best day, badges, and a closing ask "Please read my week and tell me...". Toast "Summary copied" / "Could not copy". No AI call. Old code: `weekText` (~10619-10629). Test: Vitest (snapshot).
- [ ] **Redraw**: badges and weekly card checked on Home redraw, every 60 s, and when the app comes back. Old code: `tick` (~10667-10672). Test: Vitest.

## 27. PIN lock (`window.__lock`)
- [ ] **4-digit PIN stored safely**: PBKDF2-SHA-256, 150,000 rounds, 16-byte random salt, in `daily_log_lock_v1` = {on, salt, hash, iter, bio, fails, lockUntil, level}; never in SETTINGS, never synced, never in backup; constant-time compare. Old code: `derive`, `create`, `verify`, `same` (~10676-10709). Test: Vitest (WebCrypto in node).
- [ ] **Lock screen shows before anything draws** when the lock is on (tiny script in the page head area). Old code: pre-script (line ~1805). Test: Playwright.
- [ ] **When it locks**: at app start and after 60 s or more in the background. Everything behind is made `inert`; timers, widgets and reminders keep running. Old code: `lockNow`, `setInert`, visibilitychange (~10744-10748, 10849-10855). Test: Playwright (fake time).
- [ ] **Keypad**: dots fill as you type; 4th digit submits; Backspace/del; number keys on a keyboard work; shake + 20 ms buzz on wrong. Old code: `press`, `submit`, `dots`, `bad` (~10778-10787). Test: Playwright.
- [ ] **Wrong tries and waits**: "Wrong PIN. N tries left"; every 5 wrong in a row starts a wait of 30 s, then 60, 120... doubling, max 1 hour; saved so a restart does not reset it; countdown "Too many tries. Try again in m:ss", then "You can try again." Old code: `wrong`, `waitMs`, `waitLeft`, `countdown` (~10711-10758). Test: Vitest.
- [ ] **Settings > Lock**: switch on (choose PIN, type again; mismatch starts over; toast "Lock is on"), Change PIN (needs the old one; "PIN changed"), turn off (needs the PIN; "Lock is off"). Shows notes; if WebCrypto is missing the lock cannot be turned on. Settings row shows On/Off. Old code: `drawModal`, `openModal`, lock modal handlers (~10826-10847). Test: Playwright.
- [ ] **Forgot PIN**: confirm screen "Remove lock and sign out". Checks the account first: signed out -> remove lock ("Lock removed"); not synced -> "Connect to the internet first so nothing is lost."; unknown after waiting up to 3 s -> "Could not check your account..."; synced -> removes the lock and runs the real two-tap Sign out. Old code: `accState`, `rowUsable`, `#lk-fg-go` (~10789-10824). Test: Playwright.
- [ ] **No WebCrypto while locked**: message "This phone cannot check the PIN right now. Tap Forgot PIN to remove the lock." Old code: `lockNow`, `submit`. Test: Vitest.

## 28. Tree scene and header tray
- [ ] **Tree photo header**: the forest header is replaced by a canvas drawing a cherry tree photo (`tree-cherry.webp`), sliced in 8 px strips that bend with wind; petals fall (max 70); a gust on tap and at random every 24 s (35%); every 3rd app open a gust after 1.8 s (`dl_opens`); about 30 fps; paused when off screen or hidden; reduced motion stops the sway. Scene picked by day from a list (only one scene now). Old code: tree scene IIFE, `frame`, `gust`, `spawn`, `mount`, `window.__tod` (~10862-10934). Test: manual + Playwright screenshot.
- [ ] **Press and hold the tree** (480 ms) to see the photo full screen with its name; tap anywhere to close. Old code: `viewer` (~10907-10917). Test: Playwright.
- [ ] **Header action tray**: a tray button opens the today actions; it closes after 8 s, on a tap outside, or 150 ms after an action is tapped; a dot on the tray button mirrors the bell badge (checked every 1.5 s). Old code: tray IIFE (~10935-10942). Test: Playwright.

## 29. Android app update prompt
- [ ] **Install new APK prompt**: native app only; 4 s after start asks the WidgetBridge for its level; if below `NATIVE_NEEDED` (4) and not snoozed in the last 20 h, shows "App update ready ... Install it over this app; your data stays." with Later / Install. Install opens the GitHub release APK in the browser. Either button snoozes (`dl_apk_snooze`). Old code: APK prompt IIFE (~10944-10971). Test: Vitest (mock bridge) + manual on S23.

## 30. Dynamic water plan v2 (wp2 engine, `window.__wp2`)
- [ ] **Constants**: max 500 ml per 60-min slot; meal slot (contains a meal time) max 150 ml (sips only); no planned sips in the last 120 min before bed; slot 60 min; snooze 15 min; a body signal counts for 180 min; morning check-in changes the goal by at most +/-20%; catch-up tolerance 20 ml; signals add at most +150 or take at most -100; a reminder is skipped when water from 15 min before the slot is at least 50% of the planned ml. Old code: `C` (~10977-10989). Test: Vitest.
- [ ] **Check-in to goal %**: sleep [well 0, ok 0, poor +5], urine [whitish -5, light 0, yellow +5, dark yellow +10], thirst [0, +5, +10], activity [rest 0, light +5, heavy +10]; sum clamped to +/-20; new goal rounded to 10. Old code: `CHECKIN`, `checkinPct` (~10991, 11032-11036). Test: Vitest.
- [ ] **Signals to next sip ml**: urine [-50, 0, +30, +50], lips [0, +50], thirst [-50, +30, +50], headache [0, +50], tired [0, +50], sweat [0, 0, +100]; heavy sweat also adds +50 to the slot after next; only the newest fresh answer per kind counts. Old code: `SIGNAL`, `SWEAT_NEXT2`, `freshSignals` (~10992-10994, 11038-11046). Test: Vitest.
- [ ] **Fair fill**: spread the needed ml over slots in 10 ml steps as evenly as each slot's room allows; full slots keep their limit; leftover steps go to the earliest slots. Old code: `fill` (~11009-11030). Test: Vitest (property tests).
- [ ] **Plan (pure function)**: needs wake and bed (else `{on:false, why:'missing'|'same'|'short'}`); hourly slots from wake until 2 h before bed; each slot past/current/future with drunk ml; current slot planned from what is still needed; future slots filled; "slow down" when 500 ml or more were drunk in the last 60 min (nothing planned until that hour passes); signals adjust the next sip within the slot limit; reason line ("Urine is dark yellow, so ... " or "...but the hourly limit keeps the next sip at N ml." / "Morning check-in: goal +N% (N ml)."). Status: done, closed, before, slowdown, cannotCatchUp, ok; messages "Slow down. You drank N ml in the last hour.", "No need to catch up. Drink at your usual pace; more is not better.", "No more planned sips today.", "Goal reached. Nothing more planned.", "First sip at HH:MM." Old code: `plan` (~11048-11146). Test: Vitest (many cases).
- [ ] **Day key helpers**: `dayKeyOf(ms)` (before 04:00 = the day before), `dayMin`, `toMin` (rejects hours outside 0-23), `hm`. Old code: ~11000-11007. Test: Vitest.

## 31. Dynamic water plan v2 UI (`window.__wp2ui`)
- [ ] **On/off**: wp2 is on when wake and bed are set and different and `SETTINGS.wp2.on !== false`; body gets class `wp2-on`. Old code: `on`, `wakeBedOk` (~11292-11296). Test: Vitest.
- [ ] **Input from the diary**: today's water entries, today's signals from `SETTINGS.wp2.sig`, today's check-in from `SETTINGS.wp2.ci`, meal times (defaults 08:30/13:00/20:30). Old code: `input`, `mealMins`, `mealList` (~11298-11312). Test: Vitest.
- [ ] **Home plan card (in the tank)**: "Water plan", drunk / goal, "Due now" or "Next sip at HH:MM", big ml, sip words, "Log N ml" button, or "Goal reached" / "No more sips planned today"; message and reason; "Your day" hourly timeline (drunk, missed, next, planned, meal slots, sleep zone, now line, meal marks, wake/sleep ends) and next 3 sips; rule line. Hidden on past days. Redraw with Home, every 30 s, on return to the app. Old code: `planHtml`, `timeline`, `upcoming`, `draw`, `mount` (~11319-11395, 11543-11548). Test: Playwright.
- [ ] **Body signals card**: Thirst (None / A little / Very), Lips (Fine / Dry), Urine colour (slider 0-3), Sweat/activity, Headache, Tired; tap the same chip again to clear; "Morning check-in" link; reason text "Tap a signal. The plan adjusts and tells you why." Signals are stored in `SETTINGS.wp2.sig` (kept 36 h), not as diary entries. Old code: `sigHtml`, `setSignal`, `clearSignalIfSame`, `ROWS` (~11363-11403, 11531-11541). Test: Playwright + Vitest.
- [ ] **Signals from the phone widget**: `addSignals([[ms, kind, v]])` adds widget answers; an answer made later in the app wins; future times are refused. Old code: `addSignals` (~11404-11414). Test: Vitest.
- [ ] **Old morning check-in (fallback)**: 4 questions one per screen (sleep, first pee colour, thirst, plan for today) with "Why we ask", Back, Skip (skips for today: `dl_wp2_ci_skip`), summary "Your plan for today". Answers in `SETTINGS.wp2.ci[day]`, last 14 days kept. Opens 2.5 s after start only if the newer check-in cards are not loaded. "Turn on Dynamic water plan in Settings first" toast when off. Old code: `Q`, `ciDraw`, `openCheckin`, `maybeCheckin`, `saveCheckin` (~11425-11478). Test: Playwright.
- [ ] **Settings: Dynamic water plan**: switch plus Wake time, Sleep time, Breakfast, Lunch, Dinner time rows, inserted under the water goal row; note "Hourly sips that adjust after every drink, up to 500 ml an hour, none in the last 2 hours..." Drawn when Settings opens. Old code: `drawSettings` (~11480-11499, 11547). Test: Playwright.
- [ ] **wp2 reminders**: one alert per planned slot start ("Water: N ml", sip words, "Meal hour: sips only.", reason on the first); skipped if already covered; also tomorrow's slots. Used by `buildSchedule` when wp2 is on. Old code: `remindersFor`, `reminders`, `covered`, `logsMs` (~11501-11528). Test: Vitest.
- [ ] **Native summary** for widgets and closed-app reminders: goal, drunk, status, message, reason, upcoming slots today and tomorrow, logs, fresh signals. Old code: `nativeSummary` (~11416-11423). Test: Vitest.

## 32. Check-ins (swipe cards, `window.__checkin`)
- [ ] **Five check-in windows** (in 4 AM day minutes): wake (wake-60 to max(wake+180, lunch-45)), breakfast (B-50 to B+20), lunch (L-50 to L+30), dinner (D-50 to D+30), sleep (bed-100 to bed+180). Defaults wake 06:30, bed 23:00, meals 08:30/13:00/20:30. If several are open, wake wins, else the latest. Done slots are stored in `SETTINGS.checkins[day][slot]` (old days trimmed). Old code: `windows`, `slotNow`, `nextSlot`, `mark`, `store` (~11772-11856). Test: Vitest (fake clock).
- [ ] **Wake cards**: sleep (5 faces Great..Bad), recovery (battery Drained..Full), night wake-ups (stepper 0-5+), first pee colour (8 swatches Clear..Brown with advice), thirst (3 choices), activity today (Rest / Light / ...), meal times (time inputs with nudges), medicines and reminders (tick recent medicines from the last 21 days, see today's reminders, add a medicine reminder). Old code: `cards('wake')`, `URINE`, `BATT`, `FACE5`, `recent`, `todayRems` (~11809-11871). Test: Playwright.
- [ ] **Meal cards**: if the previous meal was not logged, "What did you have for X?" (recent foods + defaults, up to 9 chips, "Something else" max 40, How much: Light / Normal / Full / Skipped); "Lunch at 1:00 PM?" (On time, 15/30/60 min later, Earlier, Skipping it); "How do you feel?" signals (Thirsty, Headache, Tired or weak, Dry lips, Sweaty, I feel fine). Old code: `cards`, `foods`, `FOOD_DEF`, `eaten`, `SIGS` (~11872-11888). Test: Playwright.
- [ ] **Sleep cards**: dinner food (if not logged), "How was today?" faces, "Anything for tomorrow?" (add to-dos for tomorrow, max 80). Old code: `cards('sleep')` (~11877-11881). Test: Playwright.
- [ ] **Card deck UI**: header pill with slot name and "N of M", stacked cards behind, Skip / Next (or Finish) buttons, dots; one-tap answers auto-advance (380 ms, or 900 ms for swatch and battery); swipe the card sideways more than 90 px (left = skip, right = next) with "Skip"/"Next" stamps; Esc or tapping the backdrop = Later; reduced motion skips the fly-out. Old code: `draw`, `go`, `onClick`, `onDown`, `onMove`, `onUp` (~11890-11976, 12029-12085). Test: Playwright (pointer drag).
- [ ] **Saving wake answers**: sleep/urine/thirst/activity go to the wp2 check-in (urine 8 shades mapped to 4 plan levels: 0,0,1,1,2,3,3,3); meal times saved; ticked medicines logged as entries; dark urine (index 4+) adds advice; if the breakfast window is also open the breakfast check-in is marked as merged. Summary lines like "Water today: N ml (+N%)", "Meals set: ...", "Logged: ...". Old code: `finish` (~11979-11997). Test: Vitest.
- [ ] **Saving meal and sleep answers**: food chips logged as one food entry at the meal time ("poha, eggs (light)"), "Noted: you skipped lunch."; meal time moves ("Lunch moved to 1:30 PM. The water plan follows."); signals set wp2 signals ("Your next sip changed to match how you feel."); to-dos for tomorrow added. Old code: `finish`, `addEntry` (~11998-12017). Test: Vitest.
- [ ] **Done card**: "You are set for today, <name>" / "Enjoy your lunch" / "Good night, <name>", the lines, "Next check-in: ... around H:MM AM/PM", Done; sparkle burst (`window.__glimmer`, 22 pieces, skipped with reduced motion). Old code: `summary`, `celebrate`, `__glimmer` (~12018-12026, 12129-12140). Test: Playwright.
- [ ] **When check-ins pop up by themselves**: only if enabled, onboarded, wp2 on, not on a past day, not skipped today (`dl_wp2_ci_skip`), no sheet or settings page open, no sign-in gate, a slot is open and not snoozed; 2.6 s after start, 0.9 s after returning, every 5 min. If the old wp2 check-in was already done today the wake slot is just marked. "Later" snoozes that slot 45 min (`dl_ck_snooze`). Old code: `auto`, `later`, `snoozed` (~12099-12127). Test: Vitest (fake clock).
- [ ] **Open by hand**: from the + sheet Check-in tile and the wp2 Body signals link, forced; if no slot is open it picks the next one (or wake if not done, else sleep). Old code: `open(force, slot)` (~12089-12098). Test: Playwright.
- [ ] **Settings for check-ins**: "Show check-ins" switch (`SETTINGS.checkinCards`) and per-slot switches (`SETTINGS.checkinSlots`), shown in the AI settings area. Old code: ai-v2 block (~12262-12289). Test: Playwright.

## 6e. Talk to AI: page v2 and v3 additions (`__aiV2`, `__aiV3`)
- [ ] **Starter ideas** when the chat is empty: Plan my day, Daily routine, Log a meal (puts "I had " in the box and focuses it), My water; can be turned off ("Starter ideas" switch, `SETTINGS.aiStarters`). Not in plan mode. Old code: `START`, `startHtml`, `decorate`, `send` (~12228-12247). Test: Playwright.
- [ ] **Read replies aloud**: off by default; when on (`SETTINGS.aiSpeak`), each new AI reply is spoken (first 400 characters, rate 1.02). Old code: `speakNew` (~12248-12256). Test: Vitest (mock speechSynthesis).
- [ ] **AI page look**: Dark / Light (`SETTINGS.aiLook`, `body.ai-light`). Old code: `look`, `drawSettings` (~12234, 12259-12277). Test: Playwright.
- [ ] **AI settings extras**: Look, Starter ideas, Read replies aloud, Save water right away, check-in switches; toast "Saved". Old code: `drawSettings`, change handler (~12257-12291). Test: Playwright.
- [ ] **Sparkles when the mascot turns happy**. Old code: mascot observer (~12295-12299). Test: manual.
- [ ] **AI page header**: Back, title "AI", "Plan mode x" pill when plan mode is on, "..." menu with Plan mode (On/Off), Clear chat, AI settings; menu closes on outside tap or Esc. Old code: v3 header (~12528-12551). Test: Playwright.
- [ ] **Greeting when empty**: "Still up" (before 4), "Good morning" (before 12), "Good afternoon" (before 17), "Good evening", plus name; sub text "What happened today?" or, in plan mode, "Tell me a big goal, and I will plan the steps." Old code: `hello` (~12553-12563). Test: Vitest (fake clock).
- [ ] **Words fade in** once for each new AI reply. Old code: `fadeWords` (~12565-12576). Test: manual.
- [ ] **Picture cards**: water card shows a glass filling and "+N ml" counting up and a ring to the goal; food card shows the meal name by time (Breakfast before 11, Lunch before 16, Snack before 19, else Dinner) and item chips (max 6); medicine/fibre/gudlax card shows a pill; to-do card a checkbox and bell time; reminder card an analog clock; plan steps animate in; "N things to save" header for several cards; counters run 1.1 s (instant with reduced motion). Old code: `art`, `glass`, `ring`, `clock`, `meal`, `chips`, `play` (~12578-12647, 12704-12732). Test: Playwright screenshot.
- [ ] **Save water right away**: if the AI reply has exactly one pending water card (not for yesterday) and the setting is on (default), it is added after 650 ms; text changes to "Saved N ml of water."; an Undo button with a 5 s line removes it ("Undone. Nothing was saved."). Old code: `maybeAuto`, `undoBtns`, `autoDone` (~12649-12691). Test: Playwright (fake timers).
- [ ] **Chip icons** on suggestion chips (water, plan/goal, reminder ...). Old code: `chipIcons` (~12693-12701). Test: manual.
- [ ] **Tone forced to calm on load**: if `SETTINGS.aiTone` is not 'calm' it is reset to 'calm' and saved (see bugs). Old code: ~12738. Test: Vitest.

## 5b. Water: bottle pace (`window.__bottlePace`)
- [ ] **Open bottle counts for 8 h**: `SETTINGS.bottleOpen` {start, size, by, byAuto, done} is used only if started less than 8 h ago. Old code: `bo` (~12781). Test: Vitest.
- [ ] **Finish-by time**: automatic from the plan's speed (wp2 remaining / minutes to stop; else old goal left / minutes to 22:00), bottle size / rate rounded to 15 min, kept 45-240 min (120 if no rate); or picked: Plan, 1 h, 1.5 h, 2 h, 3 h (never sooner than 15 min from now). Old code: `planRate`, `autoMinutes`, `ensure`, `setBy`, `BY` (~12784-12834). Test: Vitest.
- [ ] **Steps**: first at start, last at finish-by, about every 15 min (20 min if longer than 100 min), 2-16 steps; equal amounts floored to 5 ml, last step takes the rest; label "N to N+1 sips / N ml" ("1 to 2 sips" for 25 ml or less). Old code: `steps`, `sips`, `label` (~12782-12810). Test: Vitest.
- [ ] **Bottle pace card under the bottle strip**: bottle picture by amount left, "now" or "next at h:mm am", amount (sums all due steps), "Finish by h:mm · N ml left", Done button (covers all due steps, 12 ms buzz, sparkle), dots, "Finish in" choices; "All sips done ... Tap Finish above to log your N ml." toast "Bottle finished. Tap Finish to log it." Logging still happens only through Finish. Hidden on past days. Redraw every 30 s. Old code: `html`, `draw`, `tick`, `bottleSvg` (~12818-12863, 12875-12882). Test: Playwright.
- [ ] **Bottle step alerts**: one per step still to come, title "Your water bottle", body "<label> now. Finish by h:mm am." Old code: `alerts` (~12865-12868). Test: Vitest.
- [ ] **Bottle steps on Home** (Next up / Later today) as `kind:'bottle'` items. Old code: `homeItems` (~12870-12874). Test: Vitest.

## 5c. Water: Track signal sheet (`window.__signal`)
- [ ] **Open from the + sheet**: a "Track signal" card right under Ask AI ("Urine, headache, tired..."). Old code: `addToSheet` (~13108-13113). Test: Playwright.
- [ ] **Form**: urine colour (8 swatches Clear..Brown), Body rows (Thirst, Headache, Tired/fatigue, Weakness, Dry lips or mouth, Sweating, Dizzy, Muscle cramps), Mood faces (Low, Meh, Okay, Good, Great), Mind rows (Stress, Sweet craving, Salty craving, Hunger), note (max 300). Tap again to clear a choice; 6 ms buzz. Save button "Save N signals" (disabled until something is chosen). Old code: `BODY`, `MIND`, `MOODS`, `URINE`, `form`, `rowHtml`, `bar`, `count` (~12958-13047). Test: Playwright.
- [ ] **Save**: sets wp2 signals (urine via 8-to-4 map, thirst, headache, tired/weak, lips, sweat) and adds one diary entry in category symptoms: "Signal: urine dark yellow, very thirsty, ... . note". Reschedules alerts. Old code: `save`, `words` (~13073-13096). Test: Vitest.
- [ ] **Result screen**: "Saved", the words, "What helps now" tips from simple rules (clear urine, very dark, dark, thirsty/dry lips, headache, dizzy, tired/weak, heavy sweat, cramps, sweet craving, salty craving, very hungry, high stress, low mood; else "All looks fine. Keep going as planned."), water plan next sip line, sparkles; "Ask AI" opens chat and sends "Track signal right now: ... What should I do in the next..." Old code: `tips`, `planLine`, `result`, `askAi` (~13011-13042, 13097-13105). Test: Vitest (`tips`) + Playwright.

## 5d. Water: water walk (`window.__wt`)
- [ ] **Water walk card** under the wp2 plan card (only when wp2 is on and its card is showing, not on past days): an animated person walks along a path from wake to bed; trees, hills, lamps, meal signposts ("Lunch 13:00"), wake/bed times; sky colours follow the clock (dawn from 06:30, night after midnight). Old code: `mount`, `refresh`, `staticLayer`, `skyLayer`, `drawScene` (~13284-13519). Test: Playwright screenshot + manual.
- [ ] **Ideal curve**: the plan with nothing logged gives "how much by now"; lag = now minus the time when the ideal curve reached what you drank. Old code: `idealFor`, `idealAt`, `eqAt` (~13291-13311). Test: Vitest.
- [ ] **Person state**: done (goal reached, strolling home); walk when before/closed/stop/slowdown; else tired (lag over 70 min), slow (over 25 min), run (more than 25 min ahead), walk; never "tired" when the plan says no need to catch up (shows slow). Eating pose for 25 min after each meal time; drinking pose when water is added (any source, up to 1500 ml jump), 2.3 s (0.7 s with reduced motion). Old code: `model`, `K`, `startDrink` (~13281-13327, 13510-13520). Test: Vitest (`model`).
- [ ] **Status text**: "Jogging ahead", "Walking steady", "Slowing down, getting thirsty", "Out of breath, needs water", "Drinking water", "Having lunch", "Goal reached, strolling home"; sub line "N ml behind / N ml ahead / On plan · drunk of goal ml · next sip HH:MM" or "All N ml done" / "No more sips planned today"; screen-reader line. Old code: `COPY`, `statusLine`, `paintText` (~13312, 13477-13488). Test: Vitest.
- [ ] **Animation loop**: poses blend smoothly, 24 fps redraw, paused when off screen, hidden, or reduced motion; refresh every 20 s and on return. Old code: `loop`, `kick`, `POSES`, `blendSk` (~13359-13368, 13521-13534, 13591-13596). Test: manual.
- [ ] **Full-day sheet "Today's water plan"**: total and a pill (Ahead / On track / A little behind / Behind / Goal reached), why line ("Your water matches the plan at HH:MM. One glass now gets you back on track." etc.), list: Wake up, each hour (done with "Planned N ml" or "Extra water", missed, due/next with Log button, upcoming), meals, Sleep; footer "N ml left today"; scrolls to the next row; Esc/backdrop/x closes and focus returns. Old code: `sheetRows`, `drawSheet`, `openSheet`, `closeSheet` (~13536-13589). Test: Playwright.

## 3b. Home hero and to-do cheer (`window.__hero`)
- [ ] **Home hero scene**: an SVG landscape per theme (forest pines, volcano, himalaya snow peaks) and part of day (dawn 5-7.5, day 7.5-17, dusk 17-19.5, night) with stars, sun or moon; the proverb and greeting are moved onto it plus a short date ("Sat 12 Dec"). Redrawn when Home or the theme changes and every 5 min. Old code: `scene`, `SKY`, `part`, `decorate`, `wrapDraw` (~13159-13247). Test: Playwright screenshot.
- [ ] **To-do tick sparkle**: ticking a to-do gives a small sparkle; when the last open to-do for today is done, a big sparkle, a cheer "All done for today. Nicely done." for 2.6 s and a buzz [12,60,18]. Old code: tick handler, `cheer`, `todayOpen` (~13249-13267). Test: Playwright.

## 33. Voice input (Talk to AI mic)
- [ ] **Mic button shows only when voice exists**: hidden unless the native SpeechRecognition plugin (Android app) or the browser `SpeechRecognition`/`webkitSpeechRecognition` exists. Native wins over web. Old code: voice block, `mic`, `NSR`, `SR` (~7415). Test: Playwright (fake SR) + manual on Samsung S23.
- [ ] **Native voice (Android)**: tap checks `available()` (toast "Voice is not available on this phone"), then `checkPermissions`/`requestPermissions` (toast "Allow the microphone for Daily Log in phone settings"), then `start({language:'en-IN', maxResults:1, partialResults:true, popup:false})`. Partial results fill the text box live. Old code: ~7419-7440. Test: manual on Samsung S23.
- [ ] **Voice adds to what is typed**: spoken text is put after the text already in the box plus a space (`nBase` / `base`). Old code: ~7432, ~7447. Test: Playwright (fake SR).
- [ ] **Tap again to stop**: while listening the button has class `live` and label "Stop", otherwise "Speak"; when it stops the text box gets focus. Native: the `listeningState` 'stopped' event ends it. Old code: `micUi`. Test: Playwright.
- [ ] **Web voice**: `lang 'en-IN'`, `interimResults true`, `continuous false`; joins all results. Errors: not-allowed / service-not-allowed show "Allow the microphone to use voice"; aborted and no-speech stay quiet; other errors show a toast. Start failure shows "Voice is not available here". Native failure shows "Voice did not work, try typing". Old code: ~7442-7454. Test: Playwright (fake SR).
- [ ] **Mic in the + sheet**: the mic in the quick sheet's Ask AI card opens Talk to AI (see section 4). Old code: quick sheet. Test: Playwright.

## 34. Offline bar, vibration, share picture
- [ ] **Offline bar**: when offline, a top bar shows "You are offline. Entries stay on this phone and sync when you reconnect." When back online and the bar was showing, it says "Back online. Syncing now." then hides after 1.8 s. Also checked once on start. `role=status`, `aria-live=polite`. Reduced motion: fade only. Old code: `net()` (~7464), `#offline-bar`. Test: Playwright (context.setOffline) at 390x844.
- [ ] **Vibration wrapper and tap buzz**: `navigator.vibrate` is replaced by a wrapper that does nothing when `daily_log_haptics_v1` is 'off'. An 8 ms buzz on pointerdown on `.quick-btn, .act, .card-add-btn, .chip-add, .btn-primary, .cchip, .prop-btn, .chat-send, .shell, .empty-btn`. Turning the switch on gives a 20 ms buzz. Old code: ~7472-7479. Test: Vitest unit (wrapper) + manual on Samsung S23.
- [ ] **Share my day as a picture**: Settings row makes a 1080x1350 PNG: green gradient, "Daily Log" and date, "<name>'s day" (or "My day"), a WATER card with ml / goal and a blue bar (min width 40 px when above 0), up to 5 category rows with counts (water and hidden categories skipped) or "Just getting started today.", a dark band with "N day streak" and "N day(s) logged", and the site address at the bottom. Toast "Making your picture…". Old code: `makeCard`, `journey`, `rr` (~7505-7541), `window.__makeCard`. Test: Vitest unit (`journey`) + Playwright (blob size).
- [ ] **Picture streak rule**: streak counts back from today, or from yesterday when today is empty, while each day has entries (max 3650). "days logged" counts every `YYYY-MM-DD` key with entries. Old code: `journey`. Test: Vitest unit.
- [ ] **Share or download the picture**: if `navigator.canShare({files})` the file `daily-log-<day>.png` is shared with title "My day on Daily Log" and the site link; otherwise it is downloaded with toast "Picture saved". Any failure: "Could not make the picture". Old code: `set-share-row` handler (~7543). Test: Playwright (download path).
- [ ] **navigator.share in the Android app**: the head script adds `navigator.share` through the Capacitor Share plugin when running inside the app, so all share buttons work there. Old code: head script (line ~4-10). Test: manual on Samsung S23.
- [ ] **`window.__NATIVE` flag**: true only when `Capacitor.isNativePlatform()` is true; many blocks use it to switch to native paths. Old code: line 7. Test: Vitest unit.

## 35. Notifications and push (service worker side)
- [ ] **Push shows a notification**: push payload gives title (default "Daily Log"), body, tag; icon is the app icon and badge is `badge-96.png`. Old code: `sw.js` push handler. Test: manual on Samsung S23 (installed PWA).
- [ ] **Where a notification tap goes**: tag water/bottle -> water, `todo` or `t<digits>` -> todo, `c<digits>` -> reminders, `lb` -> leaderboard; others open Home. Old code: `sw.js` `targetFor`. Test: Vitest unit (port `targetFor`).
- [ ] **Notification click**: closes it; if an app window is open it is focused and gets `postMessage({type:'go', ...})`; otherwise a new window opens at `./?go=<target>`. Old code: `sw.js` notificationclick. Test: manual on Samsung S23.
- [ ] **Page listens for `go` messages**: the page opens the target with `window.__go` when the service worker posts a `go` message. Old code: router block (~8000-8030). Test: Playwright (postMessage).

## 36. Service worker and offline
- [ ] **Cache name and precache**: `daily-log-v63`; precaches index.html, gsap, ScrollTrigger, manifest, icons, badge and `tree-cherry.webp`. New versions must bump the name. Old code: `sw.js`. Test: Playwright (check caches).
- [ ] **Instant update**: `skipWaiting()` on install, `clients.claim()` on activate, and every cache with another name is deleted. Old code: `sw.js`. Test: Playwright.
- [ ] **Network first, cache fallback**: same-origin GET and Google Fonts only; good responses are stored; when offline the cached copy is used, and a page navigation falls back to cached index.html. AI calls, Supabase and other sites are never cached. Old code: `sw.js` fetch handler. Test: Playwright (setOffline then reload at 390x844).
- [ ] **Service worker registration and reload on update**: the page registers `./sw.js`, calls `reg.update()` on start and each time the app becomes visible. When a new worker takes control (and there was one before), the page reloads; if a sheet (`.overlay.open`) is open, the reload waits until the app is hidden. Old code: ~5810-5830. Test: Playwright.

## 37. PWA install, manifest and shortcuts
- [ ] **Manifest**: name/short name "Daily Log", `display: standalone`, theme and background `#C6F5DA`, icons 192/512 in "any" and "maskable", `id: "./"`, `start_url` the app. Old code: `manifest.webmanifest`. Test: Vitest unit (JSON check).
- [ ] **One window only**: `launch_handler` `navigate-existing` reuses the open app window. Old code: manifest. Test: manual on Samsung S23.
- [ ] **Home-screen shortcuts**: To-do, Snippets, Leaderboard, Talk to AI; each opens `?go=<target>`. Old code: manifest `shortcuts`. Test: manual on Samsung S23.
- [ ] **No custom install button**: there is no `beforeinstallprompt` code; installing is left to the browser menu. Port as-is (no new install UI). Old code: (absent). Test: none.
- [ ] **Apple touch icon and favicon**: `apple-touch-icon.png`, `favicon-32.png` linked in the head. Old code: index.html head. Test: Vitest unit (HTML check).

## 38. Android app (Capacitor shell, bridges, widgets, alarms)
### 38a. Shell and config
- [ ] **Capacitor shell loads the live site**: appId `com.atharva.dailylog`; `server.url` is https://daily-log-5jbg.onrender.com; `allowNavigation` that host and `*.supabase.co`. `www/index.html` only redirects to the site. Capacitor 6 plugins: android, speech-recognition, app, browser, local-notifications, share. Old code: `android-app/capacitor.config.json`, `package.json`. Test: manual on Samsung S23.
- [ ] **Build extras**: `res-overrides` (icons, splash), `scripts/patch.py` (patches the native project), `debug.keystore`. Old code: `android-app/`. Test: manual (build).
- [ ] **MainActivity** registers `WidgetBridgePlugin` and `Wp2BridgePlugin`. Old code: `MainActivity.java`. Test: manual.
- [ ] **Deep link scheme**: widgets and notifications open `com.atharva.dailylog://go/<target>`; the page routes it with `__go`. Old code: `WidgetUtil.open`, App plugin listener in index.html. Test: manual on Samsung S23.
- [ ] **Native level**: `LEVEL = 4`. The page uses `Wp2Bridge` only when `info().level >= 4`; older apps (level 3 or no plugin) keep LocalNotifications for everything. Old code: `WidgetUtil.LEVEL`, wp2-native block (~13668). Test: `tests/native-js-tests.js` (Playwright, fake phone).

### 38b. WidgetBridge (page <-> widgets)
- [ ] **Push summary to widgets**: debounced 800 ms; holds day, waterMl, goal, to-dos done/total, up to 3 open to-dos (time + first 40 chars), new snippet count, and `plan = __wp.widgetPlan()`. Sent on Home redraw, every 60 s and when the app is hidden. Old code: native widgets block (~13600-13666), `WidgetBridgePlugin.update`. Test: Playwright (fake bridge) + manual.
- [ ] **Water added from widgets comes into the app**: on open, `takePending` returns `[[ms, ml]]`; each becomes a water entry with its real time and the right 4 AM day; toast "Added N ml from your widget". The pending list is cleared. Old code: `takeWater`. Test: Playwright (fake bridge).
- [ ] **Ask permissions on start**: 2.5 s after start (app only) ask notification permission and trigger the location prompt. Old code: `askPerms`. Test: manual on Samsung S23.
- [ ] **Block screenshots of an open snippet**: `secure(true)` sets FLAG_SECURE while `#sn-view` is open, checked every 400 ms; off when closed. Old code: `secure()`, `WidgetBridgePlugin.secure`. Test: manual on Samsung S23.
- [ ] **Plugin methods**: `update(json)`, `takePending()` (ml + list, then cleared), `info()` (level), `secure(on)`. Old code: `WidgetBridgePlugin.java`. Test: manual.

### 38c. WidgetUtil rules (Java)
- [ ] **Widget storage**: prefs `dl_widget`; actions `ADD_WATER`, `WIDGET_TICK`; `dayKey` uses the 4 AM day. Old code: `WidgetUtil.java`. Test: manual.
- [ ] **Add water from a widget**: saves pending `[ms, ml]`, toast "Added N ml", refreshes all widgets. Old code: `WidgetUtil.addWater`. Test: manual on Samsung S23.
- [ ] **New day before the app opens**: water shows 0 and the plan uses its "tomorrow" part as today; pending water is added in. Old code: `WidgetUtil.data()`. Test: manual (change phone clock).
- [ ] **Java copy of the v1 live plan**: same rules as web `live()`: cover, 1.4x dark boost for 180 min, skip when avg < 30, cap 60-350 ml, round to 10, status behind/ahead at -150/+300 ml. Must stay equal to the web code. Old code: `WidgetUtil.Live`. Test: manual (compare with web).
- [ ] **15-minute widget tick**: inexact repeating alarm (does not wake the phone) only while a Water or Timeline widget exists. Old code: `WidgetUtil.tick`. Test: manual.

### 38d. The seven widgets
- [ ] **Water widget**: ml, "of N ml", progress bar, "Now: N ml" or "Next N ml at HH:mm", +250 button; tap opens water. Old code: `WaterWidget`, `WidgetUtil`. Test: manual on Samsung S23.
- [ ] **Quick widget**: ml and goal, buttons 100 / 200 / 250 / 500. Old code: `QuickWidget`. Test: manual.
- [ ] **Timeline widget**: title text like the v1 plan card, a chip, "Drank N ml" button, +100 / +250, the plan strip bitmap, wake and end times; tap opens the water plan. No plan: "Make your water plan". Old code: `TimelineWidget`, `WidgetUtil.strip`. Test: manual.
- [ ] **To-do widget**: "To-do done/total", 3 rows, "All done for today" or "Nothing planned"; tap opens to-dos. Old code: `TodoWidget`. Test: manual.
- [ ] **Snippets widget**: count, "No new snippets" or "N new snippet(s)"; tap opens snippets. Old code: `SnippetsWidget`. Test: manual.
- [ ] **Next sip widget (wp2)**: first slot not over, with ml > 0, and not already covered by logged water. Title "Now · N ml" when due, else "HH:mm · N ml". Sub line: the plan message if it starts with "Slow down", else sip text + ", due now" or ", in N min". Button "Drank N ml" logs that amount. No slot: title "Next sip" (no data) / "Goal reached" (done) / "No more sips today" (closed) / "Nothing planned"; sub "Open Daily Log to start your plan", the plan message, or "Sip only when you feel thirsty". Tap opens water. Old code: `Wp2Widgets.nextSip`. Test: manual on Samsung S23.
- [ ] **Body signals widget (wp2)**: three buttons Urine, Lips, Sweat, each showing the newest answer if under 180 min old (from the last push or from taps not yet saved). Tap one to select it (tap again to unselect), hint "Tap one to answer" / "<Kind>: tap your answer". Options: Urine Whitish/Light/Yellow/Dark yellow, Lips Fine/Dry, Sweat Little/Some/Heavy. Tapping an answer saves `[ms, kind, index]` to `pendingSig`, clears the selection, toast "Saved: <Kind> <answer>". Title tap opens water. Old code: `Wp2Widgets.signals`, `handleSignal`, `answers`. Test: manual on Samsung S23.
- [ ] **Signals from the widget reach the app**: `takeSignals` (every 30 s and when the app becomes visible) passes them to `addSignals`; `pendingSig` is cleared after reading. Old code: wp2-native block, `Wp2BridgePlugin.takeSignals`. Test: Playwright (fake bridge).
- [ ] **wp2 widget tick**: inexact repeating 15 min while a Next sip or Signals widget exists. Old code: `Wp2Widgets.tick`. Test: manual.

### 38e. Water plan alarms on the phone (wp2, level 4)
- [ ] **Page hands reminders to the phone**: `__wp2native.take(list)` sends `{id = floor(at/60000) % 2e9, at, end, ml, title, body}` with `setReminders`; other reminders stay with LocalNotifications; `clear()` empties it. `push` sends `nativeSummary` with `update` (stored as `plan2`), debounced 800 ms. Init at 1.2 s then `__schedSoon`. Old code: wp2-native block (~13668-13714), `Wp2BridgePlugin`. Test: `tests/native-js-tests.js`.
- [ ] **Fresh plan keeps snoozes**: `setList` replaces the plan list but skips slots already over and reminders already shown; snoozes are never touched. Old code: `ReminderCore.setList`, `WaterReminders.set`. Test: `tests/native/ReminderCoreTest.java` 2a-2e, 8, 10.
- [ ] **Water already drunk skips the reminder**: water logged from 15 min before the slot that is at least 50% of the planned ml covers it; for a due slot, logs before the plan was pushed do not count again (already in the plan). Logs = pushed logs + widget water not yet saved. Old code: `ReminderCore.covered`, `WaterReminders.logs`. Test: ReminderCoreTest 5a-5d.
- [ ] **Only the newest due reminder rings**: of several due ones, only the latest slot is shown; slots already over are dropped; all are remembered as fired (last 60 kept). Old code: `ReminderCore.fire`, `remember`. Test: ReminderCoreTest 7.
- [ ] **Snooze 15 min**: the notification has a "Snooze 15 min" button; snoozing removes any older snooze for that id, sets it 15 min from now with no end, and keeps the first post time. A snooze is dropped if water was logged since the first alert or if it is over 1 hour late. Old code: `ReminderCore.snooze`, `WaterReminders.onSnooze`. Test: ReminderCoreTest 1, 3, 4, 9.
- [ ] **One exact alarm**: `nextAt` picks the earliest item (something due rings 1 s from now); exact alarm when allowed (Android < 12 or `canScheduleExactAlarms`), else inexact while idle. Old code: `WaterReminders.arm`. Test: ReminderCoreTest 2e + manual.
- [ ] **Notification**: channel "Water plan" (high importance), big text body, auto cancel, tap opens water; no post when POST_NOTIFICATIONS is denied (Android 13+). Old code: `WaterReminders.post`. Test: manual on Samsung S23.
- [ ] **After restart or app update**: `WaterBootReceiver` (BOOT_COMPLETED, MY_PACKAGE_REPLACED, QUICKBOOT_POWERON) drops slots that are over and snoozes over 1 h late, sets the alarm again and refreshes wp2 widgets. Old code: `ReminderCore.boot`, `WaterReminders.onBoot`. Test: ReminderCoreTest 6a-6d + manual.
- [ ] **Constants equal on both sides**: Java `SNOOZE_MIN 15`, `COVER_MIN 15`, `COVER_PCT 50` must equal web `__wp2.C`; signal names and options must equal `__wp2.NAMES`. Old code: `ReminderCore`, `Wp2Widgets.KINDS/OPTS`. Test: `tests/native-js-tests.js` (4a, 4b...).
- [ ] **Wp2Bridge methods**: `info()` (level, snoozeMin), `setReminders(json)`, `update(json)` (saved as `plan2`, then widgets refresh), `takeSignals()`. Old code: `Wp2BridgePlugin.java`. Test: manual.

## 39. Old tests and what they cover
All web tests run with `node tests/<name>.js` and need Playwright (headless, mocked AI, no network). Port each to Vitest/Playwright in the new app.
- `tests/action-tests.js`: AI confirm cards for every action: correct request -> card, Apply, Undo restores exactly; bad value -> no card and a plain reason; Skip changes nothing; Apply twice is safe; Apply all; wake/sleep/meal time formats; edit/delete own entries; screenshots at 390x844. Covers sections 6c, 6d, 11.
- `tests/ai-tests.js`: `localParse`/`localCat` agree with `detectCategory`; about 50 real sentences (local, questions, mocked AI); water units use your own button sizes; answer checks; chat history size; AI busy (429/5xx) message; Settings > Water sizes; quick sort in Add entry (local first, then AI with your categories). Uses `fixtures/sample-backup.json` (or `DL_BACKUP`). Covers 4, 6a, 6b, 6c, 20.
- `tests/ai-ui-tests.js`: full-screen AI page, mascot, suggested replies, cards, Undo place, check-in, themes, reduced motion, WCAG contrast, AI asks for time/amount, 5 s bar timer. Covers 6d, 6e.
- `tests/bottle-pace-tests.js`: bottle plan spreads a bottle into "2 to 3 sips / 60 ml" steps up to a finish-by time. Covers 5b, 22.
- `tests/checkin-tests.js`: check-in card stack after waking, before meals, before sleep; morning answers reach the water plan; snoozes; skip flag; + sheet tile. Covers 32.
- `tests/history-tests.js`: scoring rules (7 cases); weekly summary counts today only; 30-day edit limit in 4 AM days (31 days back view only); calendar, search, editing past days; done-to-do log no save on redraw; First Log badge save; backup round trip; 390 px; reduced motion. Covers 1, 18, 25, 26, 20 (backup). Fixture `weekly-summary.txt`.
- `tests/home-next-tests.js`: Home proverb, greeting, urgent, next and rest of today; log next sip from Home; to-do as next up; Water tab and back; past day; bell opens Updates; Friends card; evening greeting; motion; every-day to-dos; small phone; hero; to-do sparkles and cheer. Covers 3, 3b, 8.
- `tests/home-tabs-tests.js`: bottom tab bar opens what the old buttons opened; copy buttons under Talk to AI and Add; end of Home not hidden; past day then Home; small phone; reduced motion; bar steps aside for the keyboard. Covers 2, 19.
- `tests/native-js-tests.js`: page side of phone features with a fake phone (no plugin, level 3, level 4); constants shared with Java. Covers 38.
- `tests/plan-tests.js`: pure wp2 engine: slots, on plan, behind, very behind, stop window, slow down, meal slot cap 150, body signals, wake/bed empty = off, 4 AM day, cap sharing. Covers 30.
- `tests/rewards-lock-tests.js` (steps A/B/C): badges (first entry, 7 goal days, comeback rules, backfill, reduced motion, no saves on redraw, delete keeps badges, remote merge cannot remove badges, shadow copy, junk ignored); weekly summary; app lock. Covers 26, 27.
- `tests/signal-tests.js`: body signals live in `SETTINGS.wp2` and change nothing in Home timeline, History, Copy, AI context, Backup, widget summary, streaks/insights. Covers 5c, 30, 19, 25.
- `tests/time-tests.js`: sentence -> time and due day table. Covers 7.
- `tests/tone-tests.js`: Calm/Coach/Short changes only the tone line and the greeting; parser, checks, schema and cards stay the same; choice saved in SETTINGS. Covers 6a, 6e.
- `tests/track-signal-tests.js`: Track signal page from the + sheet; water signals reach the plan; one Symptoms entry saved; tips show. Covers 5c.
- `tests/wp2-ui-tests.js`: 390 px wp2 screens: plan at 10:00, check-in screens, slow down, cannot catch up, WP2 off = old card and old reminders, Settings switch, only one reminder set. Covers 31, 23.
- `tests/wt-walk-tests.js`: Water walk card place, poses, drinking, eating, full-day sheet, off/past day, reduced motion. Covers 5d.
- `tests/native/ReminderCoreTest.java` + `run.sh`: plain JDK tests of `ReminderCore` (snooze, rebuilds, cover, boot, stale, fired). Covers 38e.
- `tests/fixtures/`: `sample-backup.json` (made-up export), `weekly-summary.txt`, README.
- Missing: `ReminderCore.java` mentions `tests/native-constants-test.js`, but that file does not exist; the constant check lives in `native-js-tests.js`.

## 40. Things that look like bugs in the old app (port them as-is, then decide)
- [ ] **Leaderboard deep link probably never opens**: `go('leaderboard')` checks `window.__lb` but nothing sets `window.__lb` (only `__lbApi`). Old code: router ~8021.
- [ ] **Two different `__remRedraw` assignments**: the later one replaces the first. Old code: reminders blocks.
- [ ] **`REL_RE` used before it is defined**: in `matchedCats`/`localCat`; works only because they are called later. Old code: AI local layer.
- [ ] **Proverb changes at 5 AM, day changes at 4 AM**: between 4 and 5 AM the new day shows yesterday's proverb. Old code: hero/proverb.
- [ ] **`escapeHtml` does not escape `'`**, and other blocks use their own escape, so escaping differs. Old code: `escapeHtml`, block-local `esc`.
- [ ] **Next up time uses `nowMin` counted from 4 AM**: compare carefully when porting. Old code: Home next-up.
- [ ] **Ghost race line is always hidden**: `line.hidden = true` in both branches; `pct` is computed and unused. Only the text shows. Old code: forest/ghost race.
- [ ] **AI tone always resets to Calm on load**: ai-v3 sets `SETTINGS.aiTone = 'calm'` on every start when it is not calm, so Coach/Short last only until reload (tone-tests only check within one session). Old code: line ~12738.
- [ ] **Morning card wake 00:00 becomes 06:30**: `toMin(pr.wake) || 390`. Crab mood uses wake/bed without the 4 AM shift while "now" is shifted. Old code: morning card, crab pal.
- [ ] **`__remAdd` matches by substring both ways**: a short label inside a longer one can update or delete the wrong reminder. Old code: `__remAdd`.
- [ ] **Stale water-plan AI error**: checks `getAiKey` (old key setup) and says "Add it in Settings > AI helper", which no longer applies. Old code: water plan v1 AI.
- [ ] **Snippet badge count computed twice**: the first `n` is overwritten. Old code: snippet badge.
- [ ] **Weekly card average divides by days since first log** (`Math.max(1, days)`), not by days in the week. Old code: weekly card.
- [ ] **Bottle pace fallback bed time is fixed 22:00**, not the profile bed time. Old code: `__bottlePace`.
- [ ] **Share picture "day streak" ternary has the same text in both branches** (`' day streak'`), harmless. Old code: `makeCard`.
- [ ] **Missing test file**: `ReminderCore.java` points to `tests/native-constants-test.js`, which does not exist. Old code: `ReminderCore.java` header.
- Note (not a bug): backup export leaves out the lock and the badge shadow on purpose; the code says so.
