// The first frame of each world, before any picture is in: its own sky, per part of day, painted by the small script in
// index.html (bootScript.ts), then by app/PageSkeleton.tsx until the scene is there. No imports from the app and no page access
// here: vite.config.ts reads this file while building.
import type { HeroPart } from '../../lib/home/hero';
import type { WorldId } from '../../lib/settings/look';

interface Sky {
  /** top, middle and horizon */
  stops: readonly [string, string, string];
}
type Skies = Record<HeroPart, Sky>;

const DAWN: Sky = { stops: ['#6d7fae', '#e7b2a4', '#ffe0b0'] };
const DUSK: Sky = { stops: ['#45507f', '#c47d6c', '#ffc484'] };
const NIGHT: Sky = { stops: ['#071431', '#14305a', '#2c5a70'] };

/** The same colours as the band on the "Opening your log" cover (band.css), which comes right after the first frame. */
export const SKY: Record<WorldId, Skies> = {
  forest: { dawn: DAWN, day: { stops: ['#5fa9cf', '#bfe0de', '#eef0d2'] }, dusk: DUSK, night: NIGHT },
  volcano: {
    dawn: DAWN,
    day: { stops: ['#54628c', '#b58a8c', '#ffc07e'] },
    dusk: { stops: ['#2a2145', '#8f4a5c', '#ffa45e'] },
    night: { stops: ['#100b1c', '#38203a', '#8a3b32'] },
  },
  himalaya: { dawn: DAWN, day: { stops: ['#5c9fd6', '#b4d8ee', '#eaf3f4'] }, dusk: DUSK, night: NIGHT },
  ocean: { dawn: DAWN, day: { stops: ['#6fbfe2', '#c5e8ee', '#e4f3ee'] }, dusk: DUSK, night: NIGHT },
  monsoon: {
    dawn: DAWN,
    day: { stops: ['#6d8792', '#a9babd', '#c4d1d0'] },
    dusk: DUSK,
    night: { stops: ['#0a1620', '#1b3038', '#2b4a4a'] },
  },
};

/** One screen of sky; it fits any height (the last colour carries on). */
export function skyCss(world: WorldId, part: HeroPart): string {
  const [a, b, c] = SKY[world][part].stops;
  return `linear-gradient(180deg,${a} 0,${b} calc(100vh - 100px),${c} calc(100vh - 40px))`;
}
