// Home tree scene (cherry tree photo that bends in the wind and drops petals) and the home tray button.
// Ports the maths of the SCENE block and the tray block (old index.html ~10862-10940): `today`, `pickIdx`, `size`,
// `spawn`, `gust`, the bend/wind/petal formulas of `frame`, the "every 3rd open" gust, press-and-hold and tray timers.
// Canvas drawing is UI (Phase 4); every formula it needs is here.
import { C } from '../../design/jsPalette';

export interface TreeScene {
  n: string;
  src: string;
  petal: readonly string[];
  /** Where the trunk meets the ground, as a fraction of the height (below it nothing bends). */
  base: number;
}

export const SCENES: readonly TreeScene[] = [
  { n: 'Yoshino Cherry', src: 'tree-cherry.webp', petal: [C.c_f6c9d6, C.c_fbe3ea, C.c_efb3c4], base: 0.715 },
];

/** Day 0 of the scene rotation. */
export const SCENE_DAY0 = Date.UTC(2026, 10, 28);

/** Days since SCENE_DAY0, with the 4 AM rule (local date of now - 4 h). */
export function sceneDay(nowMs: number): number {
  const d = new Date(nowMs - 4 * 3600e3);
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - SCENE_DAY0) / 864e5);
}

/** Which scene today (also right for days before DAY0). */
export function pickScene(nowMs: number, n: number = SCENES.length): number {
  return ((sceneDay(nowMs) % n) + n) % n;
}

/** Canvas size: device pixel ratio capped at 2.5, photo ratio 1080 x 1445. */
export function sceneSize(boxWidth: number, devicePixelRatio: number): { W: number; H: number; dpr: number } {
  const w = boxWidth || 360;
  const dpr = Math.min(devicePixelRatio || 1, 2.5);
  const W = Math.round(w * dpr);
  return { W, H: Math.round((W * 1445) / 1080), dpr };
}

export const STRIP = 8;
export const FRAME_MS = 32;
export const MAX_PETALS = 70;
export const GUST_PETALS = 14;

/** Gust strength `ga` seconds after a gust of `amp` (0 after 3.2 s). Fades in over the first 0.3 s. */
export function gustAt(amp: number, ga: number): number {
  if (ga >= 3.2) return 0;
  return amp * Math.exp(-ga * 1.15) * Math.sin(ga * 7.5 + 0.4) * (ga < 0.3 ? ga / 0.3 : 1);
}

/** Sideways shift (px) of the strip at height y (0 = top) at time t (s). `g` = gust now. */
export function bendAt(y: number, baseY: number, t: number, g: number, dpr: number, reduce: boolean): number {
  const A = reduce ? 0 : 2.2 * dpr;
  let hh = 1 - y / baseY;
  hh = hh * hh * (hh * 0.6 + 0.4);
  return (
    hh *
    (A * (Math.sin(t * 0.8 + y * 0.004) * 0.55 + Math.sin(t * 1.9 + y * 0.011) * 0.25 + Math.sin(t * 0.37) * 0.35) +
      g * 11 * dpr * (reduce ? 0.3 : 1))
  );
}

/** Wind that pushes the petals. */
export function windAt(t: number, g: number): number {
  return (Math.sin(t * 0.5) * 0.6 + 0.4) * 0.35 + g * 2.2;
}

export interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  va: number;
  c: string;
  ph: number;
}

/** New petals (rand = Math.random); keeps at most 70. */
export function spawnPetals(
  petals: readonly Petal[],
  n: number,
  W: number,
  H: number,
  dpr: number,
  colors: readonly string[],
  rand: () => number,
): Petal[] {
  const out = petals.slice();
  for (let i = 0; i < n; i++)
    out.push({
      x: W * (0.25 + rand() * 0.75),
      y: H * (0.2 + rand() * 0.35),
      vx: (rand() - 0.3) * 0.25,
      vy: 0.25 + rand() * 0.35,
      r: (2 + rand() * 2.2) * dpr,
      a: rand() * 6.28,
      va: (rand() - 0.5) * 0.08,
      c: colors[(rand() * colors.length) | 0],
      ph: rand() * 6.28,
    });
  if (out.length > MAX_PETALS) out.splice(0, out.length - MAX_PETALS);
  return out;
}

/** Move one petal one frame. null = it left the picture. */
export function stepPetal(p: Petal, t: number, wind: number, W: number, H: number, dpr: number): Petal | null {
  const n: Petal = {
    ...p,
    x: p.x + (p.vx + wind) * dpr * 0.7 + Math.sin(t * 2 + p.ph) * 0.25 * dpr,
    y: p.y + p.vy * dpr * 0.9,
    a: p.a + p.va,
  };
  if (n.y > H * 0.97 || n.x > W + 20) return null;
  return n;
}

/** Petal opacity: fades in near the top, out near the ground. */
export function petalAlpha(y: number, H: number): number {
  const fadeIn = Math.min(1, (y - H * 0.15) / (H * 0.05));
  return 0.9 * Math.max(0, fadeIn) * (y > H * 0.9 ? (H * 0.97 - y) / (H * 0.07) : 1);
}

/** A stray petal now and then when few are falling (rand() < 0.05). */
export function strayPetal(count: number, reduce: boolean, r: number): boolean {
  return !reduce && count < 7 && r < 0.05;
}

/** Every 3rd app open a soft gust plays 1.8 s after the photo loads. `opens` = the new `dl_opens` count. */
export function openGust(opens: number): { amp: number; afterMs: number } | null {
  return opens % 3 === 0 ? { amp: 0.8, afterMs: 1800 } : null;
}
/** Next `dl_opens` value from the stored text. */
export function nextOpens(stored: string | null): number {
  return (+(stored || 0) || 0) + 1;
}

/** Random gust every 24 s (when visible), 35% of the time, strength 0.55-0.95. */
export const RANDOM_GUST_MS = 24000;
export function randomGust(r1: number, r2: number): number | null {
  return r1 < 0.35 ? 0.55 + r2 * 0.4 : null;
}
export const TAP_GUST = 1;
export const START_PETALS = 3;

/** Press and hold the tree 480 ms -> full-screen photo (with a 12 ms buzz). */
export const HOLD_MS = 480;
export const HOLD_BUZZ = 12;
export const VIEWER_HINT = 'Tap anywhere to close';

/** Home tray (bell/actions): closes by itself after 8 s, 150 ms after an action; the dot copies the bell badge. */
export const TRAY_AUTO_CLOSE_MS = 8000;
export const TRAY_AFTER_ACTION_MS = 150;
export const TRAY_DOT_SYNC_MS = 1500;
