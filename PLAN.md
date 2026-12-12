# Plan: Daily Log → React + Vite + TypeScript ("Daily Log Next")

Source of truth for what must work: [FEATURES.md](FEATURES.md) (427 items). Data shapes: [DATA.md](DATA.md). Android: [NATIVE.md](NATIVE.md).
The old repo `atharva26mane/daily-log`, the live site, the preview site, the old APK, the Supabase schema and the `ai` Edge Function are **not touched**.

## Branches and links

- `main`: only moves when you approve a pull request.
- `dev`: where all the work lands, phase by phase. One open pull request `dev → main` for you to approve.
- Website: Render static site **daily-log-next** builds `dev` (`npm ci && npm run build`, publish `dist`).
- APK: workflow "Build Daily Log Next APK" builds `dev`/`main` and puts `DailyLogNext.apk` on the release **next-latest** of this repo.

## Big decisions (and why)

1. **Tabs, not a router.** The old app has no page addresses; Home and Water are two views of one page and the rest are sheets. A simple tab state copies that exactly. Deep links (`?join=`, widget `go/<target>`) are read once at start.
2. **Same look = the old CSS, moved not rewritten.** All 14 old `<style>` blocks are copied in the same order into `src/design/legacy/` by `scripts/extract-legacy-css.mjs`, so class names and looks match. Every literal colour (619) was moved into `src/design/palette.css` as a variable, so no screen CSS has a raw colour. `src/design/tokens.css` holds the named tokens (palette, category colours, fonts, radius, motion). `npm run check:tokens` fails the build if a raw colour appears anywhere else. The redesign later renames palette entries into real tokens and replaces legacy files with CSS Modules screen by screen.
3. **Logic outside components.** Pure TypeScript in `src/lib/**` with Vitest tests. Old functions are ported with the same rules and the same edge cases (even the odd ones; see FEATURES.md section 40).
4. **Sync is copied, not improved.** `src/lib/sync/merge.ts` + `cloud.ts` are the old rules line by line (push 2.5 s after a change, pull every 20 s at most, merge by entry id, cloud settings win). Both apps write the same `user_data` row.
5. **APK bundles the website** (not a shell around a URL like the old app). The `ai` Edge Function only accepts the old site and `https://localhost`. A bundled Capacitor app runs on `https://localhost`, so AI works in the new APK with no server change.

## Order of work

| Phase | What | Status |
|---|---|---|
| 1 | FEATURES.md, DATA.md, NATIVE.md, PLAN.md | done |
| 2 | Skeleton: Vite + React 19 + TS strict, ESLint, Prettier, Vitest, Playwright; tokens + legacy CSS; app shell + 5 tabs; `lib/storage` (same keys) + `lib/time` + backup with fixture tests; Supabase sign-in + approval gate + sync; Render site; Android project + APK workflow | see PROGRESS.md |
| 3 | Logic into `lib/`: categories + local parser, NLP times, AI client + action checks + undo, water totals/bottle/quick amounts, water plan v1 + v2 (wp2) + signals + next sip, to-dos, reminders, plans, check-ins, badges, weekly, insights, history scoring; port all old tests | see PROGRESS.md |
| 4 | Screens in the order Home → Water → + / Add / Talk to AI → To-dos → History → Settings → Reminders → Check-ins → Insights → Friends → Snippets → Plans → Forest → Admin → Feedback → PIN lock → themes | see PROGRESS.md |
| 5 | Android native: copy the 16 Java classes into package `com.atharva.dailylog.next`, rename scheme/actions, wire bridges, haptics, notifications, alarms, voice, share, back button; `docs/device-checklist.md` | see PROGRESS.md |
| 6 | Parity: screenshots old vs new for every screen and theme, data round trip, load time and APK size, MIGRATION_NOTES.md | see PROGRESS.md |

## Risks

- **Size.** The old page is 1.15 MB / ~13,700 lines / ~1,900 functions. This is many sessions of work; PROGRESS.md always says where the last session stopped.
- **AI on the new website.** The `ai` function refuses the new site's address (CORS list). AI works in the new APK, not on daily-log-next.onrender.com, unless you allow adding that address to the function (a change to the function, so only with your yes).
- **Both apps on one account at the same time** can overwrite each other's settings (whole-row upsert, last writer wins). Same as old phone + old web today. Test with care.
- **Old sync can lose offline edits** (dirty flag only in memory) and **backup holds only log entries** (not settings, to-dos, reminders). Ported as-is; listed in MIGRATION_NOTES.md.
- **No local browser in this build machine**: browser tests and screenshots run in GitHub Actions.

## What I need from you (only you can do these)

1. **Supabase → Authentication → URL Configuration → Redirect URLs**: add `https://daily-log-next.onrender.com/**` (website sign-in) and `com.atharva.dailylog.next://auth` (APK sign-in). Do not remove the existing ones.
2. **Google OAuth**: nothing to add if Google sign-in goes through Supabase's own callback (it does in the old app). Only if your Google Cloud OAuth client lists "Authorized JavaScript origins", add `https://daily-log-next.onrender.com`.
3. **Render → GitHub access**: if the new site fails with "repository not found", give Render's GitHub app access to `daily-log-react` (private repo).
4. **AI on the new website** (optional): say yes if you want `https://daily-log-next.onrender.com` added to the `ai` function's allowed origins. Until then, AI works only in the APK.
5. **Test on the Samsung S23** with `docs/device-checklist.md` once Phase 5 is in.
6. **Release key** (later, before the new app ever replaces the old one): the APK is signed with this repo's own debug key, like the old app. A real release key is your decision.
