# Live updates everywhere

Any change, from any place, shows on every screen at once: no reload, no tab switch. This file is the check that
proves it (the table), the reason for each screen that used to stay old, and how the app now keeps them in step.

## How it was checked

`tests/e2e/live-audit.spec.ts` does each action below in the web build with a fixed set of days, then reads every
view: first on the screen the action was done on (no tab switch), then on every tab and sheet, then after a full
reload. The reload is the truth. A view is:

- ✓ **live**: it already showed the new value before any reload;
- **✗ stale**: it still showed the old value until the reload;
- · **not touched**: the action does not change it (same before and after).

The widget column is the data the phone widgets are sent after a change (the same summary the Android widgets get).
The alarms column is the alarm list the app writes after a change. The clock stands still during a row and the
phone's "reduce motion" setting is on, so a count-up animation or the walker's sip is not mistaken for old data.

The check runs in CI on every pull request (strict: any ✗ fails it). The Android-only paths (widget and
notification buttons, widget refresh timing) are in `docs/device-checklist.md`, steps 163 to 170.

## Before the fix

25 actions × 19 views = 475 cells: **12 stale**, 175 live, 288 not touched.

| Action | Next up | Week rings | Sleep line | Home to-dos | Weekly card | Meds, habits | Water number | Water plan | Plan timeline | Bottle | Shore | History today | History week | Insights | Badges, streaks | To-do list | Reminders | Widget | Alarms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Drank it on Home (water sip) | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Drank it on Home (bottle step) | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Quick +250 ml on the Water tab | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Bottle plan Drank it on the Water tab | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Water plan Drank it on the Water tab | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Finish the bottle | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Undo a finished bottle | ✓ | · | · | · | · | · | · | ✓ | · | ✓ | · | · | · | · | · | · | · | ✓ | ✓ |
| AI chat saves water | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| AI chat: Apply | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| AI chat: Undo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| + sheet: water | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Edit a water entry of today | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Delete a water entry of today | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Undo a deleted entry | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| Bathroom visit (body signal) | ✓ | · | · | · | · | · | · | ✓ | ✓ | · | · | ✓ | · | · | · | · | · | ✓ | ✓ |
| Morning welcome: wake time | · | · | ✓ | · | · | · | · | ✓ | ✓ | · | · | ✓ | · | · | · | · | · | ✓ | ✓ |
| To-do done on Home | · | · | · | ✓ | · | · | · | · | · | · | · | · | · | · | · | ✓ | · | ✓ | ✓ |
| To-do deleted on Home, then Undo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | ✓ |
| To-do deleted on Home | · | · | · | ✓ | · | · | · | · | · | · | · | · | · | · | · | ✓ | · | ✓ | ✓ |
| Reminder time changed | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | ✓ | · | ✓ |
| Settings: water goal +250 | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | · | · | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Check-in answered | ✓ | · | · | · | · | · | · | ✓ | ✓ | · | · | · | · | · | · | · | · | ✓ | ✓ |
| Sync from another device | ✓ | · | · | ✓ | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | ✓ | · | ✓ | ✓ |
| Back from the background (data changed meanwhile) | **✗** | · | · | · | · | · | **✗** | **✗** | **✗** | · | **✗** | **✗** | · | **✗** | **✗** | · | · | **✗** | **✗** |
| The 4 AM day change with the app open | ✓ | · | · | ✓ | · | · | ✓ | ✓ | ✓ | · | ✓ | **✗** | · | ✓ | ✓ | ✓ | · | **✗** | · |

### Why each stale cell was stale

- **Back in the app after a change made elsewhere** (10 cells: Next up, Water number, Water plan, Plan timeline,
  Shore, History today, Insights, Badges and streaks, Widget, Alarms). The app read its saved data once when it
  started. A widget button or a notification button tapped with the app in the background, or another browser tab,
  saves straight to the phone's storage; coming back to the app did not read it again, so every screen, the widget
  data and the alarm list kept the old numbers until a reload.
- **The 4 AM day change with the app open** (2 cells: History today, Widget). History kept the day it picked when it
  first opened, so "today" stayed on yesterday. The widget is only sent again after a change, and the day turning is
  not a saved change, so it kept yesterday's rings.

Found in the code as well (they did not show in this web check, but could on a phone or in later screens):

- About 140 places wrote to storage or changed data and settings in place, each calling its own save. Settings changed
  in place kept the same object, so anything that compares objects could miss them.
- This phone's own choices (theme, alerts on here, cards hidden for today, ...) were saved without telling any
  screen, so screens that show them only changed on their next redraw.
- **Drank it on a notification while the app is open:** the water was only picked up when the app was hidden and
  shown again.

## After the fix

25 actions × 19 views = 475 cells: **0 stale**, 187 live, 288 not touched.

| Action | Next up | Week rings | Sleep line | Home to-dos | Weekly card | Meds, habits | Water number | Water plan | Plan timeline | Bottle | Shore | History today | History week | Insights | Badges, streaks | To-do list | Reminders | Widget | Alarms |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Drank it on Home (water sip) | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Drank it on Home (bottle step) | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Quick +250 ml on the Water tab | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Bottle plan Drank it on the Water tab | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Water plan Drank it on the Water tab | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Finish the bottle | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Undo a finished bottle | ✓ | · | · | · | · | · | · | ✓ | · | ✓ | · | · | · | · | · | · | · | ✓ | ✓ |
| AI chat saves water | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| AI chat: Apply | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| AI chat: Undo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| + sheet: water | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Edit a water entry of today | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Delete a water entry of today | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Undo a deleted entry | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · |
| Bathroom visit (body signal) | ✓ | · | · | · | · | · | · | ✓ | ✓ | · | · | ✓ | · | · | · | · | · | ✓ | ✓ |
| Morning welcome: wake time | · | · | ✓ | · | · | · | · | ✓ | ✓ | · | · | ✓ | · | · | · | · | · | ✓ | ✓ |
| To-do done on Home | · | · | · | ✓ | · | · | · | · | · | · | · | · | · | · | · | ✓ | · | ✓ | ✓ |
| To-do deleted on Home, then Undo | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | ✓ |
| To-do deleted on Home | · | · | · | ✓ | · | · | · | · | · | · | · | · | · | · | · | ✓ | · | ✓ | ✓ |
| Reminder time changed | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | · | ✓ | · | ✓ |
| Settings: water goal +250 | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | · | · | · | ✓ | ✓ | · | · | ✓ | ✓ |
| Check-in answered | ✓ | · | · | · | · | · | · | ✓ | ✓ | · | · | · | · | · | · | · | · | ✓ | ✓ |
| Sync from another device | ✓ | · | · | ✓ | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | ✓ | · | ✓ | ✓ |
| Back from the background (data changed meanwhile) | ✓ | · | · | · | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | · | · | ✓ | ✓ |
| The 4 AM day change with the app open | ✓ | · | · | ✓ | · | · | ✓ | ✓ | ✓ | · | ✓ | ✓ | · | ✓ | ✓ | ✓ | · | ✓ | · |

## How it works now

- **One store** (`src/lib/storage/store.ts`). Screens subscribe to it (`useStore`, `useSyncExternalStore`).
- **One set of actions** (`src/app/actions.ts`, plus each feature's own `actions.ts`: water, bottle, entries,
  to-dos, ...). Every change goes through `store.commit` (data, settings) or `store.setLocal` (this phone's own
  choices): it saves, tells the cloud sync, and sends **one** change to every listener. Data and settings are always
  replaced by new objects, never changed in place.
- **Derived values** (water left, next sip, rings, streaks, plans) are worked out from the store on each draw.
- **Widgets** refresh after every change, at most once every 0.8 s. **Alarms** are set again after every change
  (4 s after the last one, so a burst of taps makes one new list).
- **Widget and notification buttons**: with the app closed they save on the phone, and the app takes them when it
  opens or comes back; while the app is in front it also takes them every 5 s, through the same path.
- **Sync** from another device or the website goes through the same `commit` (marked as a sync so it is not sent
  back).
- **Back in the app**, **another tab saved**, **midnight** and **the 4 AM day change** (checked every 30 s): the store reads
  storage again and sends one change, so every screen, the widgets and the alarms follow (`src/app/live.ts`).
- **Undo** (entries, bottle, AI, swipe) puts the old values back through the same `commit`.

## The living worlds

`tests/e2e/live-audit-worlds.spec.ts` does the same check on a world: 34 actions (water from Home, the Water tab, the +
sheet, the AI, a widget or alert button, bottle steps, undo, edit, delete, to-dos, a reminder, the goal, name, world,
design, Customise Home, body signal, check-in, welcome, sync, another tab, back in the app, weather, dusk, midnight,
4 AM) against every value a world shows (the hooks of `docs/worlds/BRIEF.md`), the widget data and the alarms. Read at
once, after leaving Home and coming back, and after a reload. It also fails when an action changed nothing.

```
WORLD=ocean npx playwright test live-audit-worlds         one world, all rows (default: forest)
WORLD=all npx playwright test live-audit-worlds           all rows on Forest, the 12 main ones on the other four
WORLD=all FULL=1 npx playwright test live-audit-worlds    all rows on all five
```

What the worlds add to the rules (`src/features/worlds/model.ts`, tests in `tests/unit/worlds-model.test.tsx`):

- A ticked to-do keeps its place for 0.7 s, but each row is still drawn from the store: an edit, a delete, a sync or a new
  to-do in that moment shows at once. The Next card waits the same way until anything else changes.
- The weather is a mark on the page (`body[data-wx]`), not in the store: the model watches the mark itself.
- Undo takes the water added last (not the one with the latest typed time); the parts of a finished bottle go together.
- Midnight redraws everything too, not only 4 AM.

Alarms and widget data after each action: `tests/unit/alarm-follow.test.ts` and `tests/unit/alert-audit.test.ts`.

## The guard

`tests/unit/live-guard.test.ts` fails CI when code outside `src/lib/storage`:

- writes to storage itself (`lsSet`, `lsDel`, `localStorage.setItem`, ...);
- replaces or changes `store.data` / `store.settings` in place, or calls the old save functions;
- (screens, `.tsx`) calls the store's write methods instead of an action;
- (screens) keeps its own copy of shared data in `useState` / `useRef` (an edit draft inside an open sheet is allowed
  when marked `// live-ok: reason`).

`tests/unit/store-live.test.ts` covers the store, the actions and the resume, other-tab and 4 AM watchers.
