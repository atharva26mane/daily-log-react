# Watch link

`SPEC.md`, `link.ts` and `engine.ts` come from the owner's `watch-project/phone-link`. The message format is
unchanged. Changes to `engine.ts`, all on the phone side:

- `applyLog` returns true only once the log is saved; the phone confirms nothing before that.
- `snapshot`, `bump`, `applyLog` are `protected`, so `features/watch/daily.ts` can use Daily Log's own data.

Daily Log's choices on top (no change to the format):

- Water total = Daily Log's own total for the 4 AM day, not the engine's counter.
- The format has 3 themes: Stars to Rooftop shows as Ocean, Monsoon as Forest.
- Body signal numbers 0..5 = thirst, lips, urine, sweat, headache, tired. The watch app must use the same order.
- A freshly installed phone that meets a watch already at, say, log 500 waits a few seconds for the oldest one and
  counts on from there.
- A reminder marked on the watch is remembered and shown back; it does not yet silence the phone's alarm
  (that belongs with the Bluetooth app).
