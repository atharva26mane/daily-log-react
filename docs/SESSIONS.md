# Sessions and who owns which folder

Several Claude sessions work on this repo at the same time. Each session changes only the folders it owns, so their pull requests don't clash.

## Shared files: session R0 only

These belong to session R0. Other sessions never edit them:

- `src/design/` (tokens, rules, fonts, legacy CSS)
- `src/components/` (the design kit in `src/components/kit/`)
- `src/app/` (app shell, routing, screens list)
- `src/lib/` (data and logic)
- routing, CI (`.github/`), `scripts/`, `vite.config.ts`, `package.json`
- `src/features/today/` (Home), `src/features/onboarding/`, `src/features/welcome/`, `src/features/checkins/`, `src/features/gallery/`

If a session needs a new shared component or a change to a shared file, it adds it as a NEW file inside its own feature folder first and notes it in its PR. R0 moves it into the kit or shared code later.

## Feature sessions

| Session | Work | Folders it owns |
|---|---|---|
| R1 | Water | `src/features/water/` |
| R2 | Talk to AI + add sheet | `src/features/ai/`, `src/features/add/` |
| R3 | History + insights | `src/features/history/`, `src/features/insights/` |
| R4 | Settings + reminders + lock | `src/features/settings/`, `src/features/reminders/`, `src/features/lock/` |
| R5 | Friends, snippets, plans, forest, admin, feedback, auth, to-dos list | `src/features/friends/`, `src/features/snippets/`, `src/features/plans/`, `src/features/forest/`, `src/features/admin/`, `src/features/feedback/`, `src/features/auth/`, `src/features/todos/` |

Tests: each session adds or changes only the tests for its own screens (`tests/unit/<feature>*`, `tests/e2e/<feature>*`). An existing test file that covers several areas is changed only where it tests your screens.

## Rules for every session

- Follow `src/design/RULES.md` and build screens from `src/components/kit`.
- Pull `main` before starting and again before opening the PR. If `main` changed, rebase and run the tests again.
- Before opening a PR, run `npm run lint`, `npm run typecheck`, `npm run check:tokens`, `npm test`, `npm run build` and the e2e specs for your screens. CI must be green.
- No visible change: merge when CI is green. Visible change: post phone-size screenshots (390x844) in Forest light, Volcano dark and Himalaya light, and merge only after the owner replies "approved" and CI is green.
- Keep data keys and Supabase use exactly as they are. No database changes and nothing that costs money without asking the owner first.
- The old repo `atharva26mane/daily-log` is read-only.
