# Morning welcome logic (`src/lib/welcome`)

Port of the old repo's PR #11 ("Phase 3 Part A morning welcome logic"; nothing in it changed in PR #16).
Logic only: no screen. Tests: `tests/unit/welcome.test.ts` (mirrors the old `tests/welcome-tests.js` case by case).

## Files

| File | What |
|---|---|
| `index.ts` | `welcome`: the store-bound API the screen calls (old `window.__welcome`), plus every export below |
| `state.ts` | Pure rules over `(data, settings, now)`; writers return new objects |
| `core.ts` | Pure helpers: hours, texts, pre-fill guess, line pick, AI line check |
| `lines.ts` | The 64 fixed morning lines (order matters: the history stores indexes) |
| `gate.ts` | "Is the welcome open?" flag; jobs (badge toasts) that wait until it closes |

## Storage (same keys and shapes as the old app)

- The answer is a normal **Sleep entry** in today's diary (`daily_log_data_v1`):
  `{ id: "<ms>-slp<rand4>", text: "slept 23:00, woke 07:00 (8h, quality 4/5)", cat: "sleep", time: "07:00", createdAt, sleep: { bed, wake, hours, quality, skipped: false, src: "welcome" } }`.
  Saving again the same day changes that entry (and adds `editedAt`). The day is the 4 AM day of waking.
- `settings.welcome` (`daily_log_settings_v1`, synced): `{ days: { "<day>": { s: "done" | "skip", at } }, hist: [{ k, i }], msg: { k, text, i?, ai } }`.
  A skip writes no diary entry.

## The screen's calls

```ts
import { welcome, setWelcomeOpen, afterWelcome } from '../../lib/welcome';
import { aiClient } from '../ai/world';
```

| Call | Returns | Use |
|---|---|---|
| `welcome.shouldShow(now?)` | boolean | Open the full screen: first open after 4 AM, until 12:00, not answered or skipped. Check it on start, when the app comes back to the front, and every 60 s (the old screen did all three). |
| `welcome.cardShouldShow(now?)` | boolean | Home card "Log last night's sleep" (12:00 until the next 4 AM, not answered or skipped). It opens the screen at step 2. |
| `welcome.defaults(now?)` | `{ bed, wake, hours, quality, src }` | Fill the inputs. `quality` is null unless today was already answered (the old screen used 3 then). `src.*` is `usual`, `yesterday`, `now` or `today`. |
| `welcome.save({ bed, wake, quality? }, now?)` | `{ ok: true, record }` or `{ ok: false, err }` | Save. `err` is a ready sentence ("Bedtime is not a time", "Bedtime and wake time cannot be the same", "That is more than 20 hours", ...). Saves the diary and the settings. |
| `welcome.skip(now?)` | `{ ok: true }` | Skip (also on Escape). |
| `welcome.summaryLine(dayKey?)` | string | "Slept well · 8h · up at 7:00" for the Home line and the Saved step; '' when not answered. |
| `welcome.record(dayKey?)` | `{ bed, wake, hours, quality, skipped }` or null | The day's record. |
| `welcome.message(now?)` | string | Today's line straight away (no AI). Show it first. |
| `welcome.messageAsync(aiClient, now?)` | Promise&lt;string&gt; | Today's line, written by the AI when AI is on (one call per day, then kept). Swap it in when it arrives, if still on step 1. |
| `welcome.planWake(dayKey, bedDayMin?)` | day minutes or null | Used by the water plan; the screen does not need it. |
| `welcome.core.hoursBetween(bed, wake)` / `welcome.core.fmtHours(h)` | number or null / "7h 30m" | The live hours on step 3 ("–" when null). |

Old screen details worth keeping: the heading is "Good morning/afternoon/evening, <name>", but when the line itself starts
with "Good morning/afternoon/evening" the heading becomes "Hi, <name>" (or "Hello"). Quality labels for the mood picker:
Very bad, Bad, Okay, Good, Great (1..5). After Saved, close after about 1.1 s.

## Waiting for the welcome (badge toasts, check-in)

```ts
setWelcomeOpen(true);   // when the full screen opens
setWelcomeOpen(false);  // when it closes (saved, skipped, Escape); runs everything that waited
afterWelcome(() => toast(text)); // runs now, or as soon as the welcome closes
isWelcomeOpen();        // the flag
useSyncExternalStore(subscribeWelcomeOpen, isWelcomeOpen); // in React
```

Badge toasts must go through `afterWelcome` (`src/features/insights/badges.tsx` `runBadges` calls `toast(r.toast)`
today). In the old app the welcome did not open while the check-in cards were open (`ck-open`), the check-in waited
while the welcome was open, and on close the welcome asked the check-in to open (`__checkin.auto()` after 400 ms).

## Already wired (no screen work needed)

- Water plan: `src/lib/waterPlan/v2/ui.ts` `input()` uses today's logged wake time (falls back to the usual time when
  skipped, not logged, or when it leaves under 3 h before bed). Tomorrow's plan keeps the usual time.
- Check-in: `src/lib/checkins/cards.ts` leaves out the morning sleep card when today's welcome was answered (a skipped
  one still gets it); `finishCheckin` takes `data` and sends the welcome quality to the water plan (`5 - quality` as the
  face) when the sleep card was not answered.
