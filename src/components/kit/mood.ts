// Mood shape maths, ported as it is from the old repo's design/faces/mood-shape.js.
// One living shape that changes as a value slides from 1 to 5:
// 1 = heavy, droopy blob, 2 = soft cloud, 3 = calm round, 4 = lifted, 5 = bright sun.
// The face (eyes, brows, mouth) changes with it. Colours come from theme tokens.

export const MOOD_N = 120; // outline points
/** Colour stops, low to high, all theme tokens. */
export const MOOD_STOPS = ['--cat-sleep', '--cat-mood', '--water', '--good', '--warn'];
/** Face lines: always the dark ink token. */
export const MOOD_INK = '--l-text';
export const MOOD_LABELS = ['Very bad', 'Bad', 'Okay', 'Good', 'Great'];

export type Pt = [number, number];
export type Rgb = [number, number, number];

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function smooth(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export { clamp as moodClamp, lerp as moodLerp };

export function parseColor(s: string): Rgb {
  s = (s || '').trim();
  let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (m) {
    const h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const p = m[1].split(/[ ,/]+/).map(parseFloat);
    return [p[0], p[1], p[2]];
  }
  return [128, 128, 128];
}

export function readStops(el: Element): { stops: Rgb[]; ink: string } {
  const cs = getComputedStyle(el);
  const bg = parseColor(cs.getPropertyValue('--bg'));
  const light = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 > 0.5;
  // Light mode tokens are tuned for text contrast and look dull as big fills: lift them a little.
  const stops = MOOD_STOPS.map((n) => {
    const c = parseColor(cs.getPropertyValue(n));
    return light ? (c.map((x) => Math.round(x + (255 - x) * 0.16)) as Rgb) : c;
  });
  return { stops, ink: cs.getPropertyValue(MOOD_INK).trim() || 'currentColor' };
}

export function colorAt(stops: Rgb[], t: number): string {
  const x = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = stops[i];
  const b = stops[i + 1];
  return 'rgb(' + [0, 1, 2].map((k) => Math.round(lerp(a[k], b[k], f))).join(',') + ')';
}

/** Outline in a -1..1 box. t = 0 (value 1) .. 1 (value 5). ph = slow phase for breathing. */
export function outline(t: number, ph: number): Pt[] {
  const sy = lerp(0.74, 1, smooth(0, 0.6, t)); // flattened when low
  const droop = lerp(0.22, 0, smooth(0, 0.55, t)); // heavy bottom when low
  const cloud = 0.085 * Math.exp(-Math.pow((t - 0.27) / 0.16, 2)); // lumps around value 2
  const rays = lerp(0, 0.095, smooth(0.62, 1, t)); // sun rays near value 5
  const lift = lerp(0.1, -0.02, t); // sits low when sad
  const breathe = 1 + 0.012 * Math.sin(ph);
  const pts: Pt[] = [];
  for (let i = 0; i < MOOD_N; i++) {
    const a = (i / MOOD_N) * Math.PI * 2;
    const s = Math.sin(a);
    const c = Math.cos(a);
    let r = 0.78;
    r *= 1 + droop * Math.max(0, s) * (0.6 + 0.4 * Math.abs(c));
    if (s < 0.15) r *= 1 + cloud * Math.max(0, Math.cos(5 * a + 0.4));
    r *= 1 + rays * Math.cos(12 * a + ph * 0.15);
    r *= breathe;
    const x = c * r * lerp(1.12, 1, smooth(0, 0.6, t)); // wider when heavy
    const y = s * r * sy + lift;
    pts.push([x, y]);
  }
  return pts;
}

/** Closed Catmull-Rom -> cubic Bezier path. */
export function pathFrom(pts: Pt[]): string {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    if (i === 0) d += 'M' + p1[0].toFixed(4) + ' ' + p1[1].toFixed(4);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d +=
      'C' +
      c1x.toFixed(4) +
      ' ' +
      c1y.toFixed(4) +
      ' ' +
      c2x.toFixed(4) +
      ' ' +
      c2y.toFixed(4) +
      ' ' +
      p2[0].toFixed(4) +
      ' ' +
      p2[1].toFixed(4);
  }
  return d + 'Z';
}

export interface Face {
  eyes: { x: number; ry: number; arc: string; happy: number }[];
  ey: number;
  er: number;
  brows: string[];
  mouth: string;
  showBrows: boolean;
}

export function face(t: number): Face {
  const lift = lerp(0.1, -0.02, t);
  const cy = lerp(0.02, -0.04, t) + lift * 0.6;
  const open = lerp(0.28, 1, smooth(0, 0.7, t)); // tired eyes when low
  const happy = smooth(0.82, 1, t); // eyes become smiling arcs at 5
  const ex = 0.27;
  const ey = cy - 0.08;
  const er = 0.075;
  const brow = lerp(0.42, 0, smooth(0, 0.6, t)); // inner ends raised when sad
  const browY = ey - 0.17 + lerp(0.04, 0, t);
  const mw = lerp(0.17, 0.24, t);
  const my = cy + 0.2;
  const curve = lerp(-0.12, 0.17, smooth(0, 1, t)); // frown .. smile
  const eyes = [-1, 1].map((side) => {
    const x = side * ex;
    const lidH = er * open * (1 - happy);
    const arc = 'M' + (x - er) + ' ' + ey + 'Q' + x + ' ' + (ey - er * 1.5 * happy) + ' ' + (x + er) + ' ' + ey;
    return { x, ry: Math.max(0.006, lidH), arc, happy };
  });
  const brows = [-1, 1].map((side) => {
    const xo = side * (ex + 0.1);
    const xi = side * (ex - 0.07);
    return 'M' + xo + ' ' + browY + 'L' + xi + ' ' + (browY - brow * 0.16 * 1);
  });
  const mouth = 'M' + -mw + ' ' + my + 'Q0 ' + (my + curve) + ' ' + mw + ' ' + my;
  return { eyes, ey, er, brows, mouth, showBrows: brow > 0.04 };
}
