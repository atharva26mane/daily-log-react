# Loop state

The truth for the use-and-fix loop in `docs/loop/LOOP.md`. Read first in every pass, update last.

## Pass

- **Last pass:** 1 (2 Jan 2027)
- **Next pass:** 2. Look at the loop pictures from pass 1 (Monsoon and Volcano dark, Settings > Appearance), fix what they show, then chase the flaky "Delete an entry, then Undo".
- **Next check:** F (looks) on Water and History in Monsoon dark and Volcano dark.

## How this machine runs the app

- The cloud machine has no Playwright browser, and the browser download host is blocked here. So the Playwright
  specs run in CI instead: name them in the PR body with a line `E2E: tests/e2e/a.spec.ts tests/e2e/worlds/b.spec.ts`
  (folders allowed since pass 1). Pictures written to `test-results/parity/` land on the branch
  `parity-shots-<branch>` and in the `e2e-results` artifact.
- `tests/e2e/worlds/loop-shots.spec.ts` takes the pictures a pass needs. Change its list per pass.
- Unit tests, typecheck, lint, token check and build run here.

## Coverage

Date and result per box. Blank = not done yet. ok = checked, nothing found. bug = see Open bugs.

| Screen | A works | B dynamic | C navigation | D gestures | E settings | F looks | G speed | H bad days |
|---|---|---|---|---|---|---|---|---|
| Sign in / waiting for approval | | | | | | | | |
| Onboarding | | | | | | | | |
| Morning welcome | | | | | | | | |
| Home | | | | | | | | |
| Water (plan, bottle, body signals) | | | | | | | | |
| + sheet and tiles | | | | | | | | |
| Talk to AI | | | | | | | | |
| History (calendar, timeline, search, best/worst) | | | | | | | | |
| Insights and weekly summary | | | | | | | | |
| More | | | | | | | | |
| To-dos | | | | | | | | |
| Plans | | | | | | | | |
| Check-ins | | | | | | | | |
| Counters | | | | | | | | |
| Reminders and alert screens | | | | | | | | |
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

- **[3] Monsoon dark: "Water today" heading faint on the bright sky.** From the owner's list. Pictures asked for in pass 1 (loop-monsoon-dark-water.png). Not looked at yet.
- **[3] Volcano dark: Mon/Tue/Wed labels may be too faint.** From the owner's list. Pictures asked for in pass 1. Not looked at yet.
- **[2] Test "forest: Delete an entry, then Undo" (tests/e2e/live-audit-worlds.spec.ts) fails now and then.** Not reproduced yet (no browser here). Read so far: delete and undo in `src/features/today/actions.ts` look right; the row compares every value with `only: true`, so a value that changes with time would also trip it. Next: run it many times in CI and read which value moved.

## Fixed

- Pass 1: Gallery opened in its own old saved mode, not Settings > Appearance. It now opens in the app's mode. PR: see pass 1.
- Pass 1: Settings > Appearance (added with dark mode, PR #59) was three stacked cards and made Settings 2.34 screens tall; the test "about 2 screens tall" (tests/e2e/settings.spec.ts) had been failing on main since then. It is now one row with a Light / Dark / Phone switch, like the Design row. PR: see pass 1.
- Pass 1: "Could not check right now" on Update app. Cause: every merge deleted the `next-latest` release and made it again, so `update.json` (and the APK link) was missing during the whole upload. The release is now kept and its files replaced, with `update.json` last; the app also looks a second time after 5 s and says "A new version is being published" or "could not download it" instead of the same message for everything. PR: see pass 1.

## Waiting for owner

- **Phone test, Update app (pass 1):** right after the next merge, open Settings and tap Update app a few times over two minutes. Expected: "Checking...", then either "You have the latest version", "A new version is being published right now", or the update installs. "Could not check right now" should only show with no internet.
- Open PR #53 "Watch link" is from another task, not this loop. Left alone.

## Ideas (need the owner's yes)

- None yet.

## Speed numbers

| Date | App open (median of 3) | JS size | Notes |
|---|---|---|---|
| | | | Not measured yet: needs a browser run (CI). |

## Pass reports

### Pass 1 (2 Jan 2027)

- Used: Settings > Update app and the Gallery (by code and unit tests; no browser on this machine).
- Found: update check failed during every release upload; Gallery ignored Appearance; Settings too tall since dark mode; worlds specs could not be named in CI.
- Fixed: all four, with 6 new unit tests. add-ai, edge, fallback and speed all pass in CI.
- Waiting: phone test of Update app.
- Next: pictures of Monsoon and Volcano dark, then the flaky Undo test.
