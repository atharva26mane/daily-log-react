# Progress

Last update: 2026-12-12.

## Done
- Phase 1: FEATURES.md (427 items), DATA.md, NATIVE.md, PLAN.md.
- Phase 2 (on branch `dev`): Vite + React 19 + TypeScript strict; ESLint, Prettier, Vitest, Playwright (390x844); tokens + old CSS moved into palette variables (`npm run check:tokens`); shell with 5 tabs; storage (same keys), time (4 AM day), backup; Supabase sign-in + approval gate + sync ported; Android: Capacitor app `com.atharva.dailylog.next` "Daily Log Next" + APK workflow (release `next-latest`); CI workflow.

- Phase 3: all pure logic in `src/lib` (31 areas, 844 unit tests incl. the old test cases). Website live at https://daily-log-next.onrender.com.

- Phase 4: all screens (Home to themes) in `src/features/*`, each with jsdom tests, Playwright specs and old-vs-new screenshots. Also ported the service worker, manifest and website alerts schedule, which the first pass had missed.
- Phase 5: Android native parts in `android-shell/native` (package `com.atharva.dailylog.next`), JS bridges in `src/lib/native` and `src/app/native.ts`, `tests/native/run.sh`, `docs/device-checklist.md` (65 steps). APK: release `next-latest`.
- Phase 6: FEATURES.md ticked (426 of 427, with how each is tested); screenshots for every screen and theme in `docs/parity/` (made by `scripts/parity-docs.py` from the `parity-shots` branch); data round-trip spec (old export -> new import -> new export -> old import); speed spec (`perf.json`).

## Next (waiting on the user)
- Supabase redirect URLs for the new site and app, the S23 device checklist, and the optional AI-on-website change (needs the `ai` function changed, which only the user can allow).
- Merging PR #1 (dev -> main) is the user's call. Do not switch users, domains or the old APK.
- Left for later: the duplicate logic copies listed in MIGRATION_NOTES.md (AI's own to-do/reminder/plan add steps, `todos/homeItems.ts` vs `home/next.ts`) still exist; the screens use one copy each.

## Notes for the next session
- Old repo read-only clone: `git clone https://github.com/atharva26mane/daily-log` (HEAD 54e5791 when started).
- Regenerate old CSS: `node scripts/extract-legacy-css.mjs <old index.html>`.
- Browser tests run only in GitHub Actions (no local browser here).
