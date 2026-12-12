// Sky that follows the real time (forest header). Ports `applyMood`, `skyColors`, `SKY_KEYS`, `hx`, `mix`
// (old index.html ~5257-5292). Output is data; the screen sets the CSS variables.
import { C } from '../../design/jsPalette';

export type Mood = 'dawn' | 'day' | 'dusk' | 'night';
export type Season = 'autumn' | 'winter' | 'spring' | 'summer';

/** Hour as a fraction: 13:30 -> 13.5. `forceHour` is the old `window.__forceHour` test hook. */
export function hourOf(now: Date, forceHour?: number): number {
  return typeof forceHour === 'number' ? forceHour : now.getHours() + now.getMinutes() / 60;
}

export function moodFor(h: number, viewingPastDay: boolean): Mood {
  let mood: Mood = 'day';
  if (h >= 5 && h < 8) mood = 'dawn';
  else if (h >= 17 && h < 19.5) mood = 'dusk';
  else if (h >= 19.5 || h < 5) mood = 'night';
  if (viewingPastDay) mood = 'day';
  return mood;
}

/** Season tag from the month (1-12). */
export function seasonFor(month: number): Season {
  return month === 10 || month === 11
    ? 'autumn'
    : month === 12 || month === 1
      ? 'winter'
      : month === 2 || month === 3
        ? 'spring'
        : 'summer';
}

export interface SunMoon {
  sunX: string;
  sunY: string;
  sunO: '0' | '1';
  moonX: string;
  moonY: string;
  moonO: '0' | '1';
}

/** Sun up 05:30-19:30, moon up 19:00-06:00, both on an arc on the right side. */
export function sunMoon(h: number): SunMoon {
  const pSun = (h - 5.5) / 14;
  const pMoon = ((h - 19 + 24) % 24) / 11;
  const clamp = (p: number) => Math.min(Math.max(p, 0), 1);
  const arc = (p: number) => (190 - Math.sin(Math.PI * clamp(p)) * 105).toFixed(0) + 'px';
  const left = (p: number) => (52 + clamp(p) * 30).toFixed(1) + '%';
  return {
    sunX: left(pSun),
    sunY: arc(pSun),
    sunO: pSun >= 0 && pSun <= 1 ? '1' : '0',
    moonX: left(pMoon),
    moonY: arc(pMoon),
    moonO: pMoon >= 0 && pMoon <= 1 ? '1' : '0',
  };
}

/** [hour, top colour, bottom colour] */
export const SKY_KEYS: ReadonlyArray<readonly [number, string, string]> = [
  [0, C.c_16242e, C.c_32535a],
  [4.6, C.c_1b2c38, C.c_3a5a62],
  [5.6, C.c_d99a86, C.c_f3d6ad],
  [7, C.c_b9cbd0, C.c_f1edd4],
  [9.5, C.c_adc4ce, C.c_edf1d6],
  [16.2, C.c_adc4ce, C.c_edf1d6],
  [17.8, C.c_e0a374, C.c_f4d2a0],
  [19, C.c_8a86a3, C.c_d9b8a8],
  [20.2, C.c_1b2c38, C.c_3a5a62],
  [24, C.c_16242e, C.c_32535a],
];

function hexRgb(c: string): number[] {
  return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
}

/** Blend two #rrggbb colours: "rgb(r,g,b)". */
export function mixColor(a: string, b: string, t: number): string {
  const A = hexRgb(a);
  const B = hexRgb(b);
  return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')';
}

/** Whether the sky colours apply: forest theme, no weather sky, not a past day. */
export function skyColorsOn(o: { weather: boolean; theme: string; viewingPastDay: boolean }): boolean {
  return !o.weather && o.theme !== 'volcano' && o.theme !== 'himalaya' && !o.viewingPastDay;
}

/** --sky-top / --sky-bottom for the hour (smoothstep between key times); null outside 0-24. */
export function skyColors(h: number): { top: string; bottom: string } | null {
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const a = SKY_KEYS[i];
    const c = SKY_KEYS[i + 1];
    if (h >= a[0] && h <= c[0]) {
      let t = (h - a[0]) / (c[0] - a[0]);
      t = t * t * (3 - 2 * t);
      return { top: mixColor(a[1], c[1], t), bottom: mixColor(a[2], c[2], t) };
    }
  }
  return null;
}
