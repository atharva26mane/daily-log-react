// The first frame of each world, before any picture is in: its own sky, per part of day, painted by the small script in
// index.html (bootScript.ts), then by app/PageSkeleton.tsx until the scene is there. Also the colour under the scene
// where a picture is missing (offline with a world that was never opened). No imports from the app and no page access
// here: vite.config.ts reads this file while building.
import type { HeroPart } from '../../lib/home/hero';
import type { WorldId } from '../../lib/settings/look';

interface Sky {
  /** top, middle and horizon */
  stops: readonly [string, string, string];
  /** text that can be read on it */
  ink: string;
}
type Skies = Record<HeroPart, Sky>;

const LIGHT = '#ffffff';
const same = (s: Sky): Skies => ({ dawn: s, day: s, dusk: s, night: s });

export const SKY: Record<WorldId, Skies> = {
  forest: {
    dawn: { stops: ['#7f9fc0', '#d9b9a2', '#f6dfb8'], ink: '#10302a' },
    day: { stops: ['#6fb2d6', '#a9d3df', '#f3ecd0'], ink: '#10302a' },
    dusk: { stops: ['#48618f', '#a9748f', '#f0a071'], ink: LIGHT },
    night: { stops: ['#071431', '#10294f', '#2f6470'], ink: LIGHT },
  },
  // the volcano's valley is in deep twilight all day, the mountains start in space
  volcano: same({ stops: ['#17162f', '#5a3558', '#cf6b4c'], ink: LIGHT }),
  himalaya: same({ stops: ['#0d1722', '#4d6675', '#a8c7d2'], ink: LIGHT }),
  ocean: {
    dawn: { stops: ['#7fa6cc', '#f0c9ae', '#4fb2cb'], ink: '#06304a' },
    day: { stops: ['#63b8e2', '#b9e2ee', '#2a9fc4'], ink: '#06304a' },
    dusk: { stops: ['#4a5f94', '#e39a7a', '#1f7fa3'], ink: LIGHT },
    night: { stops: ['#061733', '#17365c', '#0b4766'], ink: LIGHT },
  },
  monsoon: {
    dawn: { stops: ['#6d7f8c', '#a9b3b4', '#d3cfc2'], ink: '#10261f' },
    day: { stops: ['#5d727d', '#8da0a7', '#c4d1d0'], ink: '#10261f' },
    dusk: { stops: ['#454f63', '#86788a', '#c79a86'], ink: LIGHT },
    night: { stops: ['#0d1a24', '#1c303a', '#35504f'], ink: LIGHT },
  },
};

/** The colour below the horizon of each world: what is seen where a picture did not load. */
export const GROUND: Record<WorldId, string> = {
  forest: '#3a2416',
  volcano: '#1b1310',
  himalaya: '#7fa58a',
  ocean: '#106d9d',
  monsoon: '#16241d',
};

/** One screen of sky; it fits any height (the last colour carries on). */
export function skyCss(world: WorldId, part: HeroPart): string {
  const [a, b, c] = SKY[world][part].stops;
  return `linear-gradient(180deg,${a} 0,${b} 45vh,${c} 90vh)`;
}
