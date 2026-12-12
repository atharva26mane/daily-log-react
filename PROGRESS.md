# Progress

Last update: 2026-12-12.

## Done
- Phase 1: FEATURES.md (427 items), DATA.md, NATIVE.md, PLAN.md.
- Phase 2 (on branch `dev`): Vite + React 19 + TypeScript strict; ESLint, Prettier, Vitest, Playwright (390x844); tokens + old CSS moved into palette variables (`npm run check:tokens`); shell with 5 tabs; storage (same keys), time (4 AM day), backup; Supabase sign-in + approval gate + sync ported; Android: Capacitor app `com.atharva.dailylog.next` "Daily Log Next" + APK workflow (release `next-latest`); CI workflow.

- Phase 3: all pure logic in `src/lib` (31 areas, 844 unit tests incl. the old test cases). Website live at https://daily-log-next.onrender.com.

## Next
- Phase 4: screens, starting with Home.
- Remove duplicate logic copies while wiring screens (see MIGRATION_NOTES.md).

## Notes for the next session
- Old repo read-only clone: `git clone https://github.com/atharva26mane/daily-log` (HEAD 54e5791 when started).
- Regenerate old CSS: `node scripts/extract-legacy-css.mjs <old index.html>`.
- Browser tests run only in GitHub Actions (no local browser here).
