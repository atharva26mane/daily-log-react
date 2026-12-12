# Design rules

Every screen and every later task follows these rules. If a design needs to break one, change the rule here first (with the owner's OK), not the screen.

1. **No card inside a card.** One surface level. Grouping inside a card uses spacing or a thin divider (`.ds-divider`), never another boxed card.
2. **One main action per screen.** Only one filled primary button (`.ds-btn--primary`) visible at a time. Everything else is secondary, outline or ghost.
3. **Spacing only from the scale:** 4, 8, 12, 16, 20, 24, 32, 40, 48 px (`--sp-1` … `--sp-12`). No random values.
4. **Normal sentence capitals** for all headings and buttons ("Good morning", not "good morning." and not "GOOD MORNING").
5. **Rounded everywhere.** Radius comes from tokens only (`--r-sm`, `--r-md`, `--r-lg`, `--r-xl`, `--r-pill`).
6. **Animation with purpose.** Every user action (tap, log, tick, open sheet, change tab, swipe) gets a short animation **and** a haptic (`haptic()`). Nothing animates on its own just for decoration. Respect `prefers-reduced-motion`: fade only, no movement.
7. **No emojis in the UI.** Icons come from the icon set (`src/components/kit/icons-data.ts`, Phosphor). Faces and illustrations are custom SVG.
8. **Everything themes.** No raw hex values inside components. Only `var(--token)`.
9. **Text never cut off** with "…" on main labels. Wrap or shorten the copy instead.
10. **Tap targets** at least 44 × 44 px (`--tap`).

## How to use the kit

Ported from the old app's `design/` folder (repo atharva26mane/daily-log at 41c4728). In this React app:

- Tokens: `src/design/tokens.css` (Part B), loaded by `src/design/global.css`. Font: Plus Jakarta Sans, bundled in `src/design/fonts/`.
- Components: `src/components/kit/`, one file each, imported from the barrel: `import { Button, Card, haptic } from '../components/kit'`. The barrel also loads the kit CSS (`kit.css`, the old `components.css` + `faces/mood-shape.css`).
- Theme and mode: put `data-theme="forest|volcano|himalaya"` and `data-mode="light|dark|device"` on the same element (normally `<html>`; the Gallery puts them on its own root). Kit text and font come from the `.ds-body` class on a wrapper.
- All component classes start with `ds-` so they never clash with the old app CSS while screens are moved over one at a time.
- Icons: `<Icon name="drop" />`, `<Icon name="drop" fill />` for the active/selected weight (Phosphor, `src/components/kit/icons-data.ts`, licence in `src/design/ICONS-LICENSE.txt`).
- Haptics: `haptic('tap' | 'success' | 'warn' | 'tick')`. It does nothing when Settings > Vibration is off (`daily_log_haptics_v1`), uses the Capacitor Haptics plugin when the app has it, otherwise `navigator.vibrate`, otherwise nothing. Kit components already call it.
- Motion: `pop()`, `enter()`, `leave()` in `src/components/kit/motion.ts`. Under reduced motion they fade only.
- See every component in every theme and mode: Settings, tap the version ("Version …" on the Update app row) 5 times to open the Gallery.
- Changing a value: edit the token in `tokens.css`. Never copy a value into a component. `npm run check:tokens` fails on a raw colour anywhere else.

## Checklist before a screen is "done"

- [ ] Only `var(--…)` colours; no hex, no `rgba()` with raw numbers.
- [ ] Spacing, radius, type size and shadow all come from tokens.
- [ ] One filled primary button.
- [ ] No nested cards.
- [ ] Every tappable thing is 44 × 44 px or larger, has a pressed state, a focus ring and a haptic.
- [ ] Looks right in Forest, Volcano and Himalaya, light and dark, at 390 px wide.
- [ ] With reduced motion turned on, nothing moves (fades are fine).
- [ ] No emojis, no "…" on main labels, sentence case everywhere.
