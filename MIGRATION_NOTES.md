# Migration notes

Things found while porting. Every item marked "kept" was ported exactly as the old app does it (rule 6) and has an `OLD-BUG:` comment in the code. Nothing here is fixed yet; each fix waits for your choice.

## Suspected old bugs (kept as-is)

### Entries, time words, AI (`src/lib/ai`, `nlp`, `categories`, `entries`)
- `set_water_goal` undo writes the clamped old goal even when there was no goal before.
- Chat prompt rules 14/15: rule 14 is never sent and rule 15 is always sent (an `&&` in the old string join).
- Tone is forced back to "calm" every time the AI page opens.
- `__remAdd` matches reminder names when either contains the other; an empty name matches all.
- Small deliberate difference: the old plan context quietly marked steps done while building the AI context; the port does not change data there.

### Water (`src/lib/water`, `src/lib/waterPlan`)
- Bottle pace without the v2 plan uses a fixed bed time of 22:00.
- Water plan setup's "not set up" text points to "Settings > AI helper", which no longer exists.
- Track signal "Next: … at h:mm" shows a wrong time (minutes used as milliseconds).
- wp2 `hm()` does not wrap negative minutes (`hm(-30)` gives "0-1:0-30").
- The water nudge banner counts minutes from midnight, not from the 4 AM day start.

### To-dos, reminders, history, badges (`todos`, `reminders`, `history`, `rewards`, `plans`, `checkins`, `insights`, `lock`)
- Weekly average divides by days since the first log, not by 7.
- "Done today" in to-do stats compares calendar dates, not 4 AM days.
- Alert tags `t`/`c` never open anything (ids start with letters).
- `planAdd`: if cleaning fails, the raw object is used with no limits.
- Calendar label says "3 entrys".
- `sleepHours` reads text positions from a stripped string against the full one (no visible effect).
- `stepDone` changes the step while reading progress; `nextSlot` ignores slot on/off switches.

### Home, friends, settings, forest (`home`, `social`, `settings`, `forest`, `nativeBridge`)
- The proverb changes at 5 AM, not 4 AM.
- The `leaderboard` deep link never opens anything (`window.__lb` is never set).
- Morning card: a wake time of 00:00 becomes 06:30; wake is not 4 AM-shifted.
- Next-up card shows "12:00 am / now" when only an untimed to-do is left.
- Home custom reminders ignore their days setting.
- An unknown theme name gets the "Your week" title with the forest text.
- Snippets bell count is computed twice; only the second is used.
- Share card: both streak texts say "day streak".
- Ghost race progress line is always hidden.
- Crab mood: a wake time before 04:00 reads as asleep early in the morning.

### Data and sync (from DATA.md)
- The sync "changed" flag lives only in memory, so offline edits can be lost if the app is closed before it syncs.
- Backup files hold log entries only (not settings, to-dos or reminders).
- The lock's "bio" flag is saved but never used.
- `tests/native-constants-test.js` is named in the old docs but missing from the old repo.

## Differences on purpose
- The APK bundles the website instead of loading the live site, because the `ai` function only accepts the old site and `https://localhost`.
- The APK update prompt must point at this repo's `next-latest` release, not the old APK (`apkPrompt.ts` takes the address as an argument).
- Some logic exists twice after Phase 3 (the AI's own copies of to-do/reminder/plan add steps and water totals; home "what's next" in both `home/next.ts` and `todos/homeItems.ts`). Each screen now uses one copy; removing the spare copies is left for the redesign.
- Service worker (`public/sw.js`, registered by `src/app/pwa.ts`): not registered inside the Android app (the APK bundles the site, so there is nothing to cache and Capacitor serves it), and not registered by `npm run dev` (so old cached files never hide your edits; `vite preview` and the real site do register it). Cache name `daily-log-next-v1`; gsap is bundled by Vite, so its files are no longer precached, and the hashed JS/CSS files are stored by the network-first handler the first time they load. Default alert title "Daily Log Next".
- The manifest's name and short name are "Daily Log Next", so the new app never looks like the old one on the home screen. Everything else (colours, icons, `id`, `launch_handler`, the 4 shortcuts) is the same.
- Website alerts schedule (`createWebSchedule` in `src/lib/reminders/webSchedule.ts`): it is rebuilt after every store change (`store.subscribe`), which also fires when synced data arrives from the cloud; the old page only rebuilt after local saves (`__cloud.dirty`). The signature check means an unchanged schedule is still never re-sent.
- The Android app's links use `com.atharva.dailylog.next://` (sign-in return and `go` links), so they never open the old app. Widgets and alerts in the new APK use the same new name.
- The Supabase library is bundled into the app instead of loaded from jsdelivr. The 9 s timeout and the offline start are kept.
- The old morning check-in fallback (`openCheckin` when `window.__checkin` is missing) is not wired to a screen: in both apps the newer check-in cards always exist, so it can never run. The logic is ported and tested (`src/lib/waterPlan/v2/ui.ts`).
- AI page: after any send, the suggested reply chips stay hidden (the box is emptied without an input event, so `v3-typing` stays on). Kept as in the old app (OLD-BUG comment in `src/features/ai/ChatSheet.tsx`).

## Deferred
- Spare logic copies (see above).
- Code splitting: the new app ships one 1.2 MB script (382 KB gzipped), so the main screen shows later than the old app on a cold start (see Speed).

## Speed and size (Phase 6)
Measured in GitHub Actions at 390 x 844, medians of 3 runs, Supabase and CDNs blocked for both apps (`tests/e2e/perf.spec.ts`; the last run's numbers are in `docs/parity/README.md`). Two runs gave:
- Main screen visible, cold start: old 0.24 to 0.5 s, new 0.8 to 1.3 s. Warm: old 0.25 to 0.4 s, new 0.6 to 0.7 s. The new app is slower here because it is one 1.2 MB script.
- Page `load` event, cold: old 1.1 to 1.75 s, new 0.4 to 0.6 s.
- Bytes downloaded: old 1.76 MB (uncompressed test server), new 0.93 MB.
- APK: old 4.2 MB (loads the live site), new 7.6 MB (carries the site inside).
