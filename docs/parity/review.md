# Parity review: pairs with more than 5% different pixels

A = expected (moving parts, toast timing, old app without Supabase, scroll from the test).
B = real difference in the new app, fixed to match the old code.
C = test problem, spec fixed.

Totals: 44 pairs. A 22, B 22, C 0.

The 3.5 s "New: hold the water card and drag up to pour..." toast (old ~10267, new water useWatchers) shows in many old
pictures and few new ones. Same toast, same timer; the new app boots faster, so it fires at another point in the spec.
Below this is called "tip toast" (A).

| Pair | Verdict | Reason | Change |
| --- | --- | --- | --- |
| friends-board | A | Old shows "Sign in first" (Supabase library from cdn.jsdelivr.net blocked) | none |
| theme-volcano-water | B | Old switches Volcano/Himalaya colour rules off on Home and Water at boot (`scopeThemes`, old ~2934-2956, adds `:not(.hx-home):not(.hx-water)` to every non-KEEP `body.theme-*` rule). Not ported, so the tank, nudge, plan card and shore were dark | New `src/lib/home/themeScope.ts` (port of `scopeThemes`/`fix`/`KEEP`), run once from TodayPage (`useScopedThemes`, before paint) |
| friends-how-points | A | Old "Sign in first" (Supabase blocked) | none |
| friends-join | A | Old "Sign in first" (Supabase blocked) | none |
| insights-stool | A | Scroll: old redraws the trends box with innerHTML after the Stool tap, page jumps; tip toast in old | none |
| friends-groups | A | Old "Sign in first" (Supabase blocked); tip toast | none |
| insights-sleep | A | Same scroll jump after the Sleep tap in old; chart and texts match | none |
| history-old-day-view-only | A | Same day card, text and View day button; only the scroll position from `scrollIntoViewIfNeeded` differs; tip toast in old | none |
| lock-sheet-on | B | Old Lock row (`openModal` ~10837) closes the Settings page, Home shows behind; new kept Settings behind | Settings rows that closed the old page now call `ui.leaveSettings()` first (table `SETTINGS_ROWS_CLOSE_FIRST` in `src/lib/home/tabs.ts`, waits as in the old handlers) |
| lock-sheet-off | B | Same as lock-sheet-on | same fix |
| feedback-sheet | B | Old set-fb-row (~6840) closes Settings first, Home behind | same fix |
| feedback-too-short | B | Same as feedback-sheet | same fix |
| feedback-typed | B | Same as feedback-sheet | same fix |
| reminders-edit-row | B | Old `openRem` (~6776) closes Settings first, Home behind | same fix |
| reminders-mode-2h | B | Home behind (same fix). The old sheet is also scrolled ~60 px after the 2h tap (old redraws with innerHTML / Playwright click scroll): A part, recheck in the next run | same fix |
| water-v1-timeline | A | Old shows the nudge because its first `nudge()` runs before `window.__wp` exists; it hides at the 30 s redraw (new hides it at once, as intended). Rest is the scroll offset that follows | none |
| todos-all-done | A | Toast timing (old shows "All done for today. Nice work.", new already shows the tip toast); old Home "Later today" not yet redrawn | none |
| snippets-tray | A | Old "Sign in first" (Supabase blocked) | none |
| water-walk-card | A | 10 px scroll offset and the walker/clouds moving; colours equal when aligned | none |
| reminders-add-days | B | Home behind (same fix); tip toast in old (A) | same fix |
| snippets-groups | A | Old "Sign in first" (Supabase blocked) | none |
| todos-sheet-when-time | A | Old sheet and chip row scrolled by Playwright's click retries (start alignment): chips and list are the same | none |
| water-signal-sheet | A | Sheet scroll position after the clicks; same rows and selections | none |
| todos-sheet-row-open | A | 7 px sheet scroll from the click; same content | none |
| todos-sheet-show-done | A | 7 px sheet scroll from the click; same content | none |
| theme-volcano-settings | B | Old Settings page is a page over #main-screen, so body.hx-home stays on: white tab bar with black +, grey page behind the bar, white quick tiles. New dropped hx-home on the Settings tab | SettingsPage keeps hx-home / hx-water for the page under it (`viewUnderSettings` in `src/lib/home/tabs.ts`; none over History or a past day); `ui.underSettings` getter added |
| settings-page | B | Same tab bar / tiles / page-colour difference | same fix |
| settings-page-app | B | Same | same fix |
| settings-page-bottom | B | Same | same fix |
| settings-signout-armed | B | Same | same fix |
| theme-forest-settings | B | Same | same fix |
| theme-himalaya-settings | B | Same | same fix |
| theme-himalaya-water | B | Same cause as theme-volcano-water ("Your week" shore card was themed) | themeScope fix |
| ai-two-cards | B | Old keeps `v3-typing` on after a send (box emptied without an 'input' event, ~4606 + ~12735), so the suggested replies stay hidden; new showed them. Kept as an OLD-BUG (see note). Tip toast in old (A) | ChatSheet: `v3-typing` follows input events, is set by chip/starter/opener sends, stays on after a send, goes off when the page closes |
| checkin-wake-battery | A | Tip toast covers the "Good" label in old | none |
| checkin-lunch-time | A | Tip toast | none |
| apk-none | A | Tip toast in new | none |
| checkin-lunch-signals | A | Tip toast | none |
| history-search | A | Tip toast | none |
| checkin-wake-urine | A | Tip toast | none |
| ai-water-card | B | Same chips-after-send difference as ai-two-cards; "Added" toast vs tip toast (A) | ChatSheet fix |
| reminders-list | B | Home behind (openRem closes Settings) | rows fix |
| reminders-sheet | B | Home behind | rows fix |
| reminders-empty | B | Home behind | rows fix |

## Found on the way (under 5%)

- settings-theme (4.2%): the Water sizes row showed the AI prompt text ("1 katori = 100ml, 1 glass = ...") instead of the
  old label "Glass 200 · Cup 250 · Katori 100" (old ~2215, ~3601). Fixed: the row uses `waterSizesLabel` from
  `src/lib/water/quick.ts`.
- settings-categories (5.0%): set-cats-row closes the old Settings page first (~6031): covered by the rows fix.

## Notes

- New OLD-BUG kept (please add to MIGRATION_NOTES.md, I could not edit it): after any send on the AI page the suggested
  replies stay hidden (`v3-typing` stays on) until the box is typed in and emptied, or the page is closed.
- Theme scoping is faithful to the old one, so `body.theme-volcano.hx-home #hx .hx-hero` (14-home-hero-css) becomes a
  rule that never matches, exactly as in the old page.
- Spec change caused by the rows fix (not a C pair): `tests/e2e/lock.spec.ts` opens the Settings tab again after closing
  the Lock sheet before reading `#set-lock-val`, because the Lock row now closes the Settings page as in the old app.
