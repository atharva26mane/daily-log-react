# Living worlds: brief for every builder

**What the owner wants, in his words:** "various theme where the trees move and the scenery is there". The app is ONE TALL
LIVING PLACE you scroll down through. Scenery moves by itself and more when touched. What you log changes the scene.
Realistic, human-made, never "AI cards on a gradient". No emojis. Simple words. Sentence case. No "..." on main labels.
He approved the five designs. Port them faithfully: same art, same composition, same playful buttons.

**Everything is live.** No sample data anywhere. Real goal (`m.water.goal`, not 2500), real entries, to-dos, week, time of
day, weather. A change made anywhere (widget, alert button, AI, another tab, 4 AM day turn) must show at once. Read only
through `useWorld()` props (`m`, `a`) in a world, `useStore()` in other screens. Never copy store data into state, never
write to storage yourself (see `docs/LIVE-UPDATES.md`, guarded by `tests/unit/live-guard.test.ts`).

**The previous design is the way back and must stay exactly as it is.** It shows when `localStorage.daily_log_look_v1 ===
'classic'` (`readLook()` in `src/app/body.ts`). Every new style hangs on `html[data-look='worlds']` (add
`[data-world='ocean']` for one world) or on classes only the new look renders. Never change a shared rule, id, data key or
behaviour of the old one. Existing specs run in classic look and must still pass; keep existing ids / data attributes in
the new look too. No database change, no new dependency, nothing that costs money, no change to saved data shapes.

## Shared code (read it first; do not edit unless you own it)
`src/features/worlds/`: `types.ts` (the contract), `model.ts` (live data and actions), `stage.tsx` (Stage zoom 390 px design
width, Pic, gust, useEvery, useCount, useStage, animateAll), `parts.tsx` (Extras, SayLine, Bell, WorldFoot), `worlds.css`,
`band.tsx` (scenery band for other screens), `index.tsx` (loader + WorldGuard). Colours per world: `src/design/worlds/skin.css`
(use the roles: --surface, --text, --accent, --water...). Kit: `src/components/kit`, rules `src/design/RULES.md`.
If a shared file needs a change, make the smallest one, in its own commit, and say so in your report.

## Extra rules for the five worlds
- Design source to port: `docs/worlds/kit.py` + `docs/worlds/w1.py` (forest) ... `w5.py` (monsoon). `@@name.webp@@` = picture
  already in `src/assets/worlds/<id>/name.webp` (import it). `{{ x }}` = a value of renderVals at the bottom of the file.
- Port to React + a CSS file in your folder, everything scoped under your class (`.wd-forest ...`), keyframes prefixed
  with your world's id. Write component markup, not dangerouslySetInnerHTML. Split into files by zone if long.
- The mock had fixed content. Real content varies: 0 to 8 entries + "earlier", 0 to 8 to-dos, long names, long texts, extra
  cards. So content areas are normal page flow (zones that grow) and scenery stretches or repeats behind them: rope, root,
  road, lava, waterfall get longer with the list; the art never ends in a hard edge or gap and text never overlaps.
  Give each zone `data-zone` (its animations pause off screen). Empty states must look designed, not blank.
- Order, top to bottom, as in the design: greeting + date + Bell, Next, to-dos, today's timeline + SayLine, week, `<Extras m={m} />`,
  water, `<WorldFoot />`. Place Extras where the scene gives cards a calm place. The app's fixed tab bar (76 px + safe area)
  covers the bottom: leave room; do NOT build your own tab bar.
- Respect `m.show('week' | 'next' | 'todos' | 'today' | ...)`: hidden parts leave no hole.
- Time of day comes from `m.part` (dawn, day, dusk, night) and weather from `m.weather` (null, rain, storm, snow, fog, cloud).
  Every world must look right in all four parts and in rain at least. A person may still tap the scene to play (gust, erupt,
  crab, astronaut), but play buttons that change the time or weather by hand are only a peek: they go back to the real one.
- Use the safe area at the top: `padding-top: calc(... + var(--safe-top))` for the greeting.
- Water: buttons for 100, 200, 250, 500 (`WATER_STEPS`) are the world's own objects. Scene level = `m.water.f` (0 to 1) of the
  real goal; steps and marks are fractions of the goal, labels use real numbers. Goal reached has its own moment. Over the
  goal keeps counting. `useCount(m.water.ml)` for the big number. Nothing may block adding more.
- Test hooks, required: big number `#wd-ml`, line under it `#wd-left`, add buttons `data-add="100|200|250|500"`, undo `#wd-undo`
  (disabled when `!m.water.canUndo`), next card `#wd-next` with its main button `#wd-next-go` and second `#wd-next-more`, to-do
  `[data-id="<id>"]` holding a `.td-check` button with `role="checkbox"` + `aria-checked`, to-do text opens edit, entries
  `[data-entry="<id>"]` (tap = `a.editEntry`), "earlier" button `#wd-earlier`, week day buttons `[data-day="<key>"]`, see all to-dos
  `#wd-todos-all`. Tap targets at least 44 px. Text contrast at least 4.5:1 over the art in every part of day.
- Speed (Samsung S23): animate only transform and opacity, no blur filters on moving things, at most about 40 running
  animations on screen, no scroll handlers that set state (use `animation-timeline: scroll()`).

## Working rules
- You work in your own checkout (path in your task), on its own branch. Commit there often. Do not push, do not touch other
  checkouts, do not start other agents. `node_modules` is shared: do not run npm install.
- Two CPU cores for everyone. Heavy commands go through the turn-taker: `/home/claude/tools/turn.sh npx tsc -b`,
  `/home/claude/tools/turn.sh npx vitest run tests/unit/<file>`. Playwright specs:
  `E2E_PORT=<your port> PW_CHROME=/opt/pw-browsers/chromium_headless_shell /home/claude/tools/turn.sh sh -c "npx vite build >/dev/null && npx playwright test <spec> --workers=1"`.
- See your screen: `node /home/claude/tools/look.mjs <checkout> /tmp/<you>/a.png '{"world":"forest","seed":"normal","steps":[["shot"],["y",700],["shot"]]}'`
  then Read the picture. Options in the file's first lines (seed normal/empty/full, at, w, h, dark, reduced, extra, look:"classic",
  steps shot/y/tap/fill/js/text/wait). It takes turns itself. 3 to 5 shots per call. Look at the pictures honestly, fix, look again.
- Before you finish: tsc, `npx eslint <your files>`, `npm run -s check:tokens`, your unit tests and spec, all green; everything committed.
- Final report, short: what is done, what you checked and how, what is NOT done or not checked, any shared file touched. Never
  claim a check you did not run.
