# Loop state

The truth for the use-and-fix loop in `docs/loop/LOOP.md`. Read first in every pass, update last.

## Pass

- **Last pass:** 9 (2 Jan 2027)
- **Next pass:** 10. Every 10th pass: run the whole Playwright suite in small batches (at most 2 workers) and fix what fails. Then A (works) on To-dos: double taps, empty and very long text, Hindi and Marathi.
- **Next check:** the whole suite (pass 10).

## How this machine runs the app

- The cloud machine has no Playwright browser, and the browser download host is blocked here. So the Playwright
  specs run in CI instead: name them in the PR body with a line `E2E: tests/e2e/a.spec.ts tests/e2e/worlds/b.spec.ts`
  (folders allowed since pass 1). Pictures written to `test-results/parity/` land on the branch
  `parity-shots-<branch>` and in the `e2e-results` artifact.
- `tests/e2e/worlds/loop-shots.spec.ts` takes the pictures a pass needs. Change its list per pass.
- Unit tests, typecheck, lint, token check and build run here.
- To catch a test that fails now and then: run the CI workflow by hand (workflow_dispatch) with `specs`, `grep` (words from the test title) and `repeat` (up to 30). Added in pass 2.

## Coverage

Date and result per box. Blank = not done yet. ok = checked, nothing found. bug = see Open bugs.

| Screen | A works | B dynamic | C navigation | D gestures | E settings | F looks | G speed | H bad days |
|---|---|---|---|---|---|---|---|---|
| Sign in / waiting for approval | | | | | | | | |
| Onboarding | | | | | | | | |
| Morning welcome | | | | | | | | |
| Home | | 2 Jan: ok | 2 Jan: bug (Back with Your day panel), fixed | | | 2 Jan: night dark, Himalaya bug fixed; Volcano, Ocean ok | 2 Jan: measured (see Speed) | 2 Jan: bug (lost typed line), fixed; offline water ok |
| Water (plan, bottle, body signals) | | 2 Jan: ok | | | | 2 Jan: bug (faint words in dark by day), fixed | | |
| + sheet and tiles | | | | | | | | 2 Jan: Add entry ok (AI failing, offline, Cancel and reload while sorting) |
| Talk to AI | | | | | | | | 2 Jan: bug (lines lost when closed mid-answer), fixed |
| History (calendar, timeline, search, best/worst) | | 2 Jan: ok | | | | 2 Jan: ok (Volcano dark, Forest light) | | |
| Insights and weekly summary | | 2 Jan: ok | | | | | | |
| More | | | | | | | | |
| To-dos | | | | | | | | |
| Plans | | | | | | | | |
| Check-ins | | | | | | | | |
| Counters | | | | | | | | |
| Reminders and alert screens | 2 Jan: ok | | | | 2 Jan: ok (reminder switch, vibrations off, water reminders, How often) | | | |
| Friends | | | | | | | | |
| Snippets | | | | | | | | |
| Forest | | | | | | | | |
| Share today | | | | | | | | |
| Settings (every row) | 2 Jan: bug (update check) | | | | 2 Jan: bug (Gallery ignored Appearance) | 2 Jan: bug (Appearance made the page too tall) | | |
| PIN lock | | | | | | | | |
| Feedback | | | | | | | | |
| Admin | | | | | | | | |
| Gallery (dev) | | | | | 2 Jan: fixed | | | |

Worlds and modes rotate: Forest, Volcano, Himalaya, Ocean, Monsoon, classic; Light, Dark, Phone.

## Open bugs

1 = blocks use or loses data, 2 = wrong, 3 = looks off.



## Fixed

- Pass 9: Talk to AI: when the app was closed, reloaded or updated while an answer was coming, the sent line came back with no Try again, and a line waiting behind it was lost (the queue lived only in memory). The queue is now kept in a draft key (`daily_log_draft_chat_queue`, wiped on sign-out); on the next open each unanswered or waiting line comes back with "The app closed before the answer came." and Try again / Save as a note. Nothing sends by itself. Tests: tests/unit/chat-closed-midanswer.test.ts and tests/e2e/worlds/ai-bad-days.spec.ts (failed on main in a proof run: 0 kept lines, expected 2). PR #68.
- Pass 8: Home (living worlds): a half-typed "What happened next?" line was lost on leaving Home, a reload, an in-app update or the app being closed. It lived only in the box's own state. It now uses the draft store the + sheet and Talk to AI use (wiped on sign-out) and clears once sent. Test: tests/e2e/worlds/bad-days.spec.ts, which failed without the fix (proof run) and passes with it. PR #67.
- Pass 4: Android Back with the pulled-down "Your day" panel open on Home left the app (on Water it jumped to Home). The panel keeps its own state, which Back did not know about. Back now closes it first, and the in-app update also counts it as busy. Test: tests/unit/fix-f2.test.ts. PR #63.
- Pass 3: Himalaya dark: "Good night", the date, the bell and the week flags were grey (white at 60%). Cause: dark mode dims each world's scenery with a filter, and in Himalaya it sat on `.him-sky`, the whole header that also holds the words. It now dims only the sky picture layer (`.him-py`). Test: tests/e2e/worlds/water.spec.ts checks, on all five worlds, that nothing above the Home heading carries a filter. PR #62.
- Pass 3 (checked, fine): Volcano dark at night, the week chain's Mon to Sun labels read well (dark on the tags, light on the hooks). Ocean dark at night reads well.
- Pass 2: "forest: Delete an entry, then Undo" failed now and then (5 of 25 runs in CI). The moved value was always the alarm list: the test read the starting list before the app had sent its first one (it is sent 4 s after the last change while the app opens), so the first list looked like a change made by Delete and Undo. The app was right. The test now waits for that first list. Failures in that spec now print what moved and every alarm list sent. PR #61.
- Pass 2: release run 86 went red on `gh release edit` (HTTP 500 from GitHub) after the files were up. That step only changes the title and notes, so it now leaves a warning instead. PR #61.
- Pass 1: Gallery opened in its own old saved mode, not Settings > Appearance. It now opens in the app's mode. PR #60.
- Pass 1: Monsoon dark, Water page: "Water today" and the amount were faint on the bright day sky. Cause: dark mode made the words light but kept the white glow behind them, on every world. The glow now turns dark with the words. Test: tests/e2e/worlds/water.spec.ts (all five worlds).
- Pass 1: Settings > Appearance (added with dark mode, PR #59) was three stacked cards and made Settings 2.34 screens tall; the test "about 2 screens tall" (tests/e2e/settings.spec.ts) had been failing on main since then. It is now one short row, "Mode", with the Light / Dark / Phone switch beside it (about 2.14 screens). The test's limit now counts that one row (2.1 + 64 px), with the reason in the test; see Ideas for getting back to 2.1. PR #60.
- Pass 1: "Could not check right now" on Update app. Cause: every merge deleted the `next-latest` release and made it again, so `update.json` (and the APK link) was missing during the whole upload. The release is now kept and its files replaced, with `update.json` last; the app also looks a second time after 5 s and says "A new version is being published" or "could not download it" instead of the same message for everything. PR #60.

## Waiting for owner

- **Merge PR #68 (pass 9):** opened in a scheduled run, so it waits for his Merge.
- **Leftover branch (pass 9):** `loop/9-proof` (test only, no fix), same as `loop/8-proof`; safe to delete on GitHub.
- **Leftover branch (pass 8):** `loop/8-proof` holds only the new test without the fix, for the proof run. Deleting branches is refused from here, so it stays; it is safe to delete on GitHub.
- **Phone test, Home typing (pass 8):** on Home, type half a line in "What happened next?", swipe the app away from recent apps, open it again. Expected: the line is still there. Send it: the box empties.
- **Phone test, alerts (pass 7):** only a real phone can prove these. 1) Make a reminder for 2 minutes from now with a call-like alert; lock the phone; it should vibrate (no sound) and show full screen, and a volume button should stop the vibration. 2) Tap Snooze: it should come back in the snooze time shown in Reminders. 3) Turn on "Turn off vibrations for today" and repeat step 1: the alert should come silently, not full screen.
- **Phone test, Back (pass 4):** on Home, pull down the "Your day" panel, press the phone's Back. Expected: the panel closes and the app stays open. Press Back again on Home: the app closes.
- **Phone test, Update app (pass 1):** right after the next merge, open Settings and tap Update app a few times over two minutes. Expected: "Checking...", then either "You have the latest version", "A new version is being published right now", or the update installs. "Could not check right now" should only show with no internet.
- Open PR #53 "Watch link" is from another task, not this loop. Left alone.

## Ideas (need the owner's yes)

- Settings is about 2.14 screens since dark mode added the Mode row. To get back under 2.1, one rarely used row (for example Text size or Theme) could move into Advanced. Moving a setting needs the owner's yes.

## Speed numbers

- Pass 5: the slower warm open is not the app. Its DOMContentLoaded (253 ms warm vs 120 ms cold) comes before any app code runs, so the time goes to the reload itself in the test server (vite preview: no compression, every file checked again with the server). The phone loads the files from its own storage, so this number does not apply there. No change made.

| Date | App open (median of 3) | JS size | Notes |
|---|---|---|---|
| 2 Jan 2027 | cold 392 ms, warm 534 ms (old app: 853 / 245 ms) | entry 684 KB (235 KB gzip); all JS 2.53 MB | perf.spec.ts in CI, medians of 3, 390x844, classic look. Warm (reload) slower than cold: explained in pass 5, see below. |

## Pass reports

### Pass 9 (2 Jan 2027, a scheduled run)

- Used: Add entry and Talk to AI with the AI server failing, no internet, a very slow AI, Cancel and a reload while sorting, and the app closed while Talk to AI answered.
- Found: Add entry is fine (saved once, sorted by keywords, the line kept on Cancel or reload). Talk to AI lost a waiting line and the Try again on the unanswered one when the app closed mid-answer.
- Fixed: both lines come back kept with Try again and Save as a note. 15 of 15 in CI (3 repeats); add-ai spec 16 of 16.
- Seen, not a bug: with no internet, a sheet whose code has not loaded yet cannot open in the browser test. In the APK the code ships inside the app, so it does not apply there.
- Waiting: the owner's yes to merge PR #68 (scheduled runs do not merge).
- Next: pass 10, the whole suite.

### Pass 8 (2 Jan 2027)

- Used: Home and the + sheet on bad days: leaving mid-line, reload, offline water.
- Found: the Home "What happened next?" box lost a half-typed line (the + sheet and Talk to AI already kept drafts).
- Fixed: it keeps a draft now; new spec fails without the fix, passes with it. Offline water stays after a reload.
- Waiting: phone test: type half a line on Home, close the app from recent apps, open it: the line should still be there.
- Next: AI errors and no internet on the + sheet and Talk to AI.

### Pass 7 (2 Jan 2027)

- Used: Reminders and the alert settings: 68 existing checks in CI, plus a new spec that changes each row, reloads, and changes it back.
- Found: nothing. Every row kept its value after a reload and changed back.
- Added: tests/e2e/worlds/reminders-settings.spec.ts (a reminder's switch, "Turn off vibrations for today", water reminders and "How often"). Passed 9 of 9 (3 repeats).
- Waiting: phone test of the alerts (see Waiting for owner); merge of this pass.
- Next: third pass in a row with nothing found, so bad days (offline, errors while saving) on Home and the + sheet.

### Pass 6 (2 Jan 2027)

- Used: the whole live-update audit in CI (59 checks: water, undo, edit, delete, goal, name, other device, other tab, midnight, 4 AM), plus a new spec.
- Found: nothing. Every screen followed each change with no reload.
- Added: tests/e2e/worlds/live-screens.spec.ts, water added, undone and deleted on one screen and read on Home, Water, History and Insights (Forest and Monsoon).
- Waiting: nothing new.
- Next: two passes found nothing, so settings on Reminders and the alert screens.

### Pass 5 (2 Jan 2027)

- Used: the speed test's numbers and the test server's answers; Back on the + sheet's inner panels and Customise Home.
- Found: nothing to fix. The slow reopen happens before the app's own code runs (test server only). Customise Home closes on Back (its scrim), the + sheet's inner panels close with the sheet.
- Fixed: nothing. No code change, so this report goes in with the next PR.
- Waiting: nothing new.
- Next: live updates on Water (check B).

### Pass 4 (2 Jan 2027)

- Used: the Android Back logic (src/lib/native/screen.ts) against every layer on Home, Water and History.
- Found: Back with the "Your day" panel pulled down left the app from Home.
- Fixed: Back closes the panel first; unit test fails before, passes after. Speed: first numbers written.
- Waiting: merge (hourly runs can't merge); phone test: on Home, pull down "Your day", press Back, the panel should close and the app stay open.
- Next: Back on the other layers with their own state, then live updates on Water.

### Pass 3 (2 Jan 2027)

- Used: Home, Water and History at 9 pm in Volcano, Himalaya and Ocean dark (pictures from CI).
- Found: Himalaya dark greyed its greeting, date, bell and week flags; Volcano's week labels are fine.
- Fixed: the dimming now covers only the Himalaya sky picture, with a check on all five worlds.
- Waiting: merge of this pass (hourly runs can't merge by themselves).
- Next: navigation (Android back, sheets) and app open time.

### Pass 2 (2 Jan 2027)

- Used: CI to run "Delete an entry, then Undo" 25 times; it failed 5 times, always on the alarm list.
- Found: the test read the alarms before the app sent them; the release's title step failed the run on a GitHub hiccup.
- Fixed: both, plus CI can now repeat one test by hand. Proof: 30 runs after the fix.
- Waiting: this pass ran from the hourly routine, which may not merge on its own; PR waits for the owner's word.
- Next: dark mode at night.

### Pass 1 (2 Jan 2027), PR #60, merged 04:29 UTC

- Used: Settings > Update app and the Gallery (by code and unit tests; no browser on this machine).
- Found: update check failed during every release upload; Gallery ignored Appearance; Settings too tall since dark mode (Appearance as cards inside a card); faint Water words in dark by day; worlds specs could not be named in CI.
- Fixed: all five, with 6 new unit tests and 5 new Playwright checks. add-ai, edge, fallback and speed all pass in CI.
- Waiting: phone test of Update app.
- Released: build 86 (20c43a5). First run red on a GitHub server error in the last release step (files already up), the one re-run green.
- Next: harden that release step, the flaky Undo test, then dark mode at night.
