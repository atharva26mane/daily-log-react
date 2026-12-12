# Daily Log Next

React + Vite + TypeScript port of Daily Log, with an Android app ("Daily Log Next", `com.atharva.dailylog.next`) that installs next to the old one.

- What must work: [FEATURES.md](FEATURES.md) · data: [DATA.md](DATA.md) · Android: [NATIVE.md](NATIVE.md) · plan: [PLAN.md](PLAN.md) · where work stopped: [PROGRESS.md](PROGRESS.md)

## Run

```
npm ci
npm run dev          # local site
npm test             # unit tests (Vitest)
npm run test:e2e     # browser tests at 390x844 (Playwright, after `npm run build`)
npm run check:tokens # no raw colours outside the palette
```

## Layout

```
src/app         shell, tabs, providers
src/design      tokens.css, palette.css, legacy/ (old CSS, same order), icons
src/components  shared UI
src/features/*  one folder per screen
src/lib/*       plain TypeScript logic with tests (storage, time, sync, ai, waterPlan, backup, native)
src/assets      scene images from the old repo
android-shell   Android patch script, icons, splash, debug key (the Android project is generated in CI)
tests/unit      Vitest · tests/e2e Playwright · tests/fixtures old backup sample
```

No secrets live in this repo. The only key in the code is the public Supabase key that the old site also ships.
