// The water walk picture: sky, hills, trees, lamps, meal signposts and the walking person (a 2D skeleton whose
// poses blend). Port of old index.html wt-walk (~13300-13475: skel, POSES, blendSk, stroke, bottle, person,
// skyLayer, tree, lamp, post, staticLayer, currentSkeleton, drawScene). Built as an SVG string each frame,
// like the old code, so the 24 fps loop stays cheap. Colours are the old app's.
import { hm, type Wp2PlanOn } from '../../lib/waterPlan/v2/engine';
import {
  bottleLevel,
  drinkW,
  dusk,
  ground,
  K,
  land,
  mix,
  night,
  SCENE,
  sceneX,
  sky,
  skyT,
  type DrinkAct,
  type WalkModel,
} from '../../lib/waterPlan/walk';
import { mealList } from '../../lib/waterPlan/v2/ui';
import type { Settings } from '../../lib/storage/types';

type Pt = [number, number];
type Sk = Record<string, number | Pt> & {
  hip: Pt;
  k0: Pt;
  a0: Pt;
  f0: Pt;
  k1: Pt;
  a1: Pt;
  f1: Pt;
  sh: Pt;
  nk: Pt;
  hd: Pt;
  mouth: Pt;
  e0: Pt;
  h0: Pt;
  e1: Pt;
  h1: Pt;
  bAng: number;
  mo: number;
  brow: number;
  table: number;
  tilt: number;
};
type Arm = { t?: (q: Sk) => Pt; u?: number; e?: number };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const OUT = '#2B2A26';
const SKIN = '#C68A64';
const SKIN_B = '#A97250';
const HAIR = '#2A211C';
const SHIRT = '#E3A43A';
const PANT = '#2F3B52';
const PANT_B = '#25304A';
const SHOE = '#F4F1E6';
const TH = 15;
const SH = 15;
const TOR = 22;
const UA = 11;
const FA = 11;

function P2(x: number, y: number, len: number, a: number): Pt {
  const r = (a * Math.PI) / 180;
  return [x + len * Math.sin(r), y + len * Math.cos(r)];
}
function add(a: Pt, b: Pt): Pt {
  return [a[0] + b[0], a[1] + b[1]];
}
function ik(s: Pt, t: Pt, a: number, b: number): [Pt, Pt] {
  const dx = t[0] - s[0];
  const dy = t[1] - s[1];
  const d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 0.01, a + b - 0.01);
  const base = Math.atan2(dy, dx);
  const A = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const e1: Pt = [s[0] + a * Math.cos(base + A), s[1] + a * Math.sin(base + A)];
  const e2: Pt = [s[0] + a * Math.cos(base - A), s[1] + a * Math.sin(base - A)];
  const e = e1[1] > e2[1] ? e1 : e2;
  const fx = t[0] - e[0];
  const fy = t[1] - e[1];
  const fl = Math.hypot(fx, fy) || 1;
  return [e, [e[0] + (fx / fl) * b, e[1] + (fy / fl) * b]];
}
function skel(
  L: [number, number][],
  lean: number,
  head: number,
  arms: Arm[],
  lift: number,
  ex: { b?: number; mo?: number; brow?: number; table?: number },
): Sk {
  const k: Pt[] = [];
  const a: Pt[] = [];
  const f: Pt[] = [];
  for (let i = 0; i < 2; i++) {
    k[i] = P2(0, 0, TH, L[i][0]);
    a[i] = P2(k[i][0], k[i][1], SH, L[i][0] - L[i][1]);
    f[i] = P2(a[i][0], a[i][1], 6.5, 94);
  }
  const oy = -(Math.max(a[0][1], a[1][1]) + 3) - (lift || 0);
  const y = (p: Pt): Pt => [p[0], p[1] + oy];
  const s = { hip: [0, oy], k0: y(k[0]), a0: y(a[0]), f0: y(f[0]), k1: y(k[1]), a1: y(a[1]), f1: y(f[1]) } as Sk;
  s.sh = P2(0, oy, TOR, 180 - lean);
  s.nk = P2(s.sh[0], s.sh[1], 3.5, 180 - lean);
  s.hd = P2(s.nk[0], s.nk[1], 7.2, 180 - lean + head);
  s.mouth = add(s.hd, [4.8, 3.2]);
  for (let i = 0; i < 2; i++) {
    const sp = arms[i];
    let e: Pt;
    let h: Pt;
    if (sp.t) {
      const r = ik(s.sh, sp.t(s), UA, FA);
      e = r[0];
      h = r[1];
    } else {
      e = P2(s.sh[0], s.sh[1], UA, sp.u as number);
      h = P2(e[0], e[1], FA, (sp.u as number) + (sp.e as number));
    }
    s['e' + i] = e;
    s['h' + i] = h;
  }
  s.bAng = ex && ex.b !== undefined ? ex.b : 0;
  s.mo = (ex && ex.mo) || 0;
  s.brow = (ex && ex.brow) || 0;
  s.table = ex && ex.table ? 1 : 0;
  s.tilt = head;
  return s;
}
const POSES: Record<'walk' | 'slow' | 'run' | 'tired' | 'drink' | 'eat', (p: number) => Sk> = {
  walk(p) {
    const s = Math.sin(p);
    const c = Math.cos(p);
    return skel(
      [
        [24 * s, 6 + 34 * Math.max(0, c)],
        [-24 * s, 6 + 34 * Math.max(0, -c)],
      ],
      5,
      0,
      [
        { u: -22 * s, e: 26 },
        { u: 22 * s, e: 18 },
      ],
      0,
      { b: -6 * s },
    );
  },
  slow(p) {
    const s = Math.sin(p);
    const c = Math.cos(p);
    return skel(
      [
        [14 * s, 5 + 18 * Math.max(0, c)],
        [-14 * s, 5 + 18 * Math.max(0, -c)],
      ],
      17,
      -10,
      [
        { u: -6 * s, e: 8 },
        { u: 6 * s, e: 6 },
      ],
      0,
      { b: -4 * s, brow: 1 },
    );
  },
  run(p) {
    const s = Math.sin(p);
    const c = Math.cos(p);
    return skel(
      [
        [44 * s, 15 + 88 * Math.max(0, c)],
        [-44 * s, 15 + 88 * Math.max(0, -c)],
      ],
      15,
      2,
      [
        { u: -48 * s, e: 88 },
        { u: 48 * s, e: 70 },
      ],
      3.5 * Math.abs(s),
      { b: -20 * s },
    );
  },
  tired(p) {
    const b = Math.sin(p);
    return skel(
      [
        [24, 32],
        [8, 18],
      ],
      56 + 3 * b,
      30,
      [{ t: (q) => add(q.k0, [2, -2]) }, { t: (q) => add(q.k1, [2, -3]) }],
      0,
      { b: 150, brow: 1, mo: 0.6 + 0.4 * b },
    );
  },
  drink() {
    return skel(
      [
        [4, 6],
        [-5, 6],
      ],
      -6,
      26,
      [{ u: -6, e: 12 }, { t: (q) => add(q.mouth, [5.2, -5.4]) }],
      0,
      { b: -135 },
    );
  },
  eat(p) {
    const c = 0.5 - 0.5 * Math.cos(p);
    const f = c * c * (3 - 2 * c);
    return skel(
      [
        [90, 90],
        [86, 88],
      ],
      4,
      -4,
      [
        {
          t: (q) => {
            const pl: Pt = [q.hip[0] + 24, q.hip[1] - 3];
            return [pl[0] + (q.mouth[0] + 1 - pl[0]) * f, pl[1] + (q.mouth[1] + 1 - pl[1]) * f];
          },
        },
        { t: (q) => add(q.hip, [10, -1]) },
      ],
      0,
      { table: 1, mo: f > 0.8 ? 0.5 + 0.5 * Math.sin(p * 6) : 0 },
    );
  },
};
function blendSk(list: [Sk, number][]): Sk {
  const o: Record<string, number | Pt> = {};
  let tot = 0;
  list.forEach((it) => {
    tot += it[1];
  });
  list.forEach((it) => {
    const s = it[0];
    const w = it[1] / tot;
    Object.keys(s).forEach((k) => {
      const v = s[k];
      if (Array.isArray(v)) {
        if (!o[k]) o[k] = [0, 0];
        (o[k] as Pt)[0] += v[0] * w;
        (o[k] as Pt)[1] += v[1] * w;
      } else o[k] = ((o[k] as number) || 0) + v * w;
    });
  });
  return o as Sk;
}
function stroke(pts: Pt[], col: string, w: number): string {
  const d = 'M' + pts.map((p) => p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('L');
  return (
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    OUT +
    '" stroke-width="' +
    (w + 2.2) +
    '" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    col +
    '" stroke-width="' +
    w +
    '" stroke-linecap="round" stroke-linejoin="round"/>'
  );
}
function bottle(h: Pt, ang: number, level: number): string {
  const lv = clamp(level, 0, 1);
  const top = -9;
  const bot = 3;
  const fy = bot - (bot - top + 0.5) * lv;
  return (
    '<g transform="translate(' +
    h[0].toFixed(2) +
    ' ' +
    h[1].toFixed(2) +
    ') rotate(' +
    ang.toFixed(1) +
    ')"><rect x="-3" y="' +
    top +
    '" width="6" height="' +
    (bot - top) +
    '" rx="2" fill="#EAF4F8" stroke="' +
    OUT +
    '" stroke-width="1.1"/>' +
    (lv > 0.02
      ? '<rect x="-2.2" y="' +
        fy.toFixed(2) +
        '" width="4.4" height="' +
        Math.max(0, bot - 0.8 - fy).toFixed(2) +
        '" rx="1.2" fill="#6FB3DA"/>'
      : '') +
    '<rect x="-1.8" y="' +
    (top - 2.6) +
    '" width="3.6" height="2.8" rx=".8" fill="#3F5239" stroke="' +
    OUT +
    '" stroke-width=".9"/><path d="M-3 -2.6h6" stroke="#fff" stroke-width="1.2" opacity=".8"/></g>'
  );
}
function person(
  sk: Sk,
  x: number,
  gy: number,
  sc: number,
  state: string,
  tm: number,
  level: number,
  light: number,
  phase: number,
  reduce: boolean,
): string {
  let o =
    '<g transform="translate(' +
    x.toFixed(2) +
    ' ' +
    gy.toFixed(2) +
    ') scale(' +
    sc +
    ')" style="filter:brightness(' +
    light.toFixed(3) +
    ')">';
  o += '<ellipse cx="' + (sk.hip[0] + 2) + '" cy="1" rx="11" ry="2.2" fill="#1E261A" opacity=".18"/>';
  const seated = sk.table > 0.5;
  if (seated) {
    o +=
      '<g><path d="M-14 ' +
      (sk.hip[1] + 4) +
      'h22" stroke="' +
      OUT +
      '" stroke-width="4.6" stroke-linecap="round"/><path d="M-14 ' +
      (sk.hip[1] + 4) +
      'h22" stroke="#B9824F" stroke-width="2.6" stroke-linecap="round"/><path d="M-11 ' +
      (sk.hip[1] + 5) +
      'V0M5 ' +
      (sk.hip[1] + 5) +
      'V0" stroke="' +
      OUT +
      '" stroke-width="1.8"/></g>';
    const tx = sk.hip[0] + 24;
    const ty = sk.hip[1] - 1;
    o +=
      '<path d="M' +
      (tx - 10) +
      ' ' +
      ty +
      'h20M' +
      (tx - 7) +
      ' ' +
      ty +
      'V0M' +
      (tx + 7) +
      ' ' +
      ty +
      'V0" stroke="' +
      OUT +
      '" stroke-width="2" stroke-linecap="round"/><path d="M' +
      (tx - 10) +
      ' ' +
      ty +
      'h20" stroke="#9C6B40" stroke-width="3" stroke-linecap="round"/>';
    o +=
      '<ellipse cx="' +
      tx +
      '" cy="' +
      (ty - 1.6) +
      '" rx="6.5" ry="1.6" fill="#fff" stroke="' +
      OUT +
      '" stroke-width="1"/><ellipse cx="' +
      tx +
      '" cy="' +
      (ty - 2.2) +
      '" rx="3.4" ry=".9" fill="#E0B25A"/>';
    o += bottle([tx + 9, ty - 3.4], 0, level);
  }
  o += stroke([sk.sh, sk.e1, sk.h1], SKIN_B, 3.6);
  if (!seated) o += bottle(sk.h1, sk.bAng, level);
  o +=
    '<circle cx="' +
    sk.h1[0] +
    '" cy="' +
    sk.h1[1] +
    '" r="2.1" fill="' +
    SKIN_B +
    '" stroke="' +
    OUT +
    '" stroke-width="1"/>';
  o += stroke([sk.hip, sk.k1, sk.a1], PANT_B, 5) + stroke([sk.a1, sk.f1], SHOE, 3.6);
  o += stroke([sk.hip, sk.sh], SHIRT, 9.6);
  o += stroke([sk.hip, sk.k0, sk.a0], PANT, 5) + stroke([sk.a0, sk.f0], SHOE, 3.6);
  o += stroke(
    [
      [sk.hip[0] - 1, sk.hip[1] - 1],
      [sk.hip[0] + 1, sk.hip[1] + 1],
    ],
    PANT,
    7,
  );
  o += stroke([sk.sh, sk.nk], SKIN, 3.4);
  const hx = sk.hd[0];
  const hy = sk.hd[1];
  const tilt = (sk.tilt || 0) * -0.6;
  const tuft = reduce ? 0 : Math.sin(phase - 0.7) * 1.4;
  o += '<g transform="rotate(' + tilt.toFixed(1) + ' ' + hx.toFixed(2) + ' ' + hy.toFixed(2) + ')">';
  o += '<circle cx="' + hx + '" cy="' + hy + '" r="7" fill="' + SKIN + '" stroke="' + OUT + '" stroke-width="1.1"/>';
  o +=
    '<path d="M' +
    (hx - 7.1) +
    ' ' +
    (hy + 1.2) +
    'C' +
    (hx - 8) +
    ' ' +
    (hy - 6) +
    ' ' +
    (hx - 2) +
    ' ' +
    (hy - 9.4) +
    ' ' +
    (hx + 3.2) +
    ' ' +
    (hy - 7.4) +
    'C' +
    (hx + 6.4) +
    ' ' +
    (hy - 6.2) +
    ' ' +
    (hx + 7.2) +
    ' ' +
    (hy - 3.4) +
    ' ' +
    (hx + 6.6) +
    ' ' +
    (hy - 2.2) +
    'C' +
    (hx + 3) +
    ' ' +
    (hy - 4) +
    ' ' +
    (hx - 1) +
    ' ' +
    (hy - 3.6) +
    ' ' +
    (hx - 2.4) +
    ' ' +
    (hy - 0.6) +
    'C' +
    (hx - 3.6) +
    ' ' +
    (hy + 2) +
    ' ' +
    (hx - 5.6) +
    ' ' +
    (hy + 2.6) +
    ' ' +
    (hx - 7.1) +
    ' ' +
    (hy + 1.2) +
    'Z" fill="' +
    HAIR +
    '" stroke="' +
    OUT +
    '" stroke-width="1"/>';
  o +=
    '<path d="M' +
    (hx - 5.4) +
    ' ' +
    (hy - 6.4) +
    'q' +
    (-3 + tuft) +
    ' -2.6 ' +
    (-3.6 + tuft) +
    ' 1.2" fill="none" stroke="' +
    HAIR +
    '" stroke-width="1.6" stroke-linecap="round"/>';
  o +=
    '<circle cx="' +
    (hx - 1.6) +
    '" cy="' +
    (hy + 1) +
    '" r="1.6" fill="' +
    SKIN_B +
    '"/><circle cx="' +
    (hx + 3.9) +
    '" cy="' +
    (hy - 0.2) +
    '" r=".95" fill="' +
    OUT +
    '"/>';
  if (sk.brow > 0.5)
    o +=
      '<path d="M' +
      (hx + 2.4) +
      ' ' +
      (hy - 3.4) +
      'l3 1" stroke="' +
      OUT +
      '" stroke-width=".9" stroke-linecap="round"/>';
  if (sk.mo > 0.15)
    o +=
      '<ellipse cx="' +
      (hx + 5) +
      '" cy="' +
      (hy + 3.5) +
      '" rx="1" ry="' +
      (0.5 + sk.mo * 1.1).toFixed(2) +
      '" fill="#6B2B1E"/>';
  else
    o +=
      '<path d="M' +
      (hx + 3.4) +
      ' ' +
      (hy + 3.4) +
      'q1.4 .9 2.8 0" fill="none" stroke="#6B2B1E" stroke-width=".95" stroke-linecap="round"/>';
  o += '</g>';
  o += stroke([sk.sh, sk.e0, sk.h0], SKIN, 3.6);
  const sl: Pt = [sk.sh[0] + (sk.e0[0] - sk.sh[0]) * 0.45, sk.sh[1] + (sk.e0[1] - sk.sh[1]) * 0.45];
  o += stroke([sk.sh, sl], SHIRT, 5.4);
  if (seated)
    o +=
      '<path d="M' +
      (sk.h0[0] - 1) +
      ' ' +
      (sk.h0[1] + 0.5) +
      'l5 -2.4" stroke="#8A8A8A" stroke-width="1.2" stroke-linecap="round"/>';
  o +=
    '<circle cx="' +
    sk.h0[0] +
    '" cy="' +
    sk.h0[1] +
    '" r="2.1" fill="' +
    SKIN +
    '" stroke="' +
    OUT +
    '" stroke-width="1"/>';
  if ((state === 'tired' || state === 'slow') && !reduce)
    for (let j = 0; j < 2; j++) {
      const f = (tm / 900 + j * 0.5) % 1;
      o +=
        '<path d="M' +
        (hx - 5 - j * 3) +
        ' ' +
        (hy - 5 + f * 12) +
        'c-1.3 1.8-2 2.8-2 3.7a2 2 0 0 0 4 0c0-.9-.7-1.9-2-3.7z" fill="#7FB3D5" stroke="' +
        OUT +
        '" stroke-width=".6" opacity="' +
        (1 - f).toFixed(2) +
        '"/>';
    }
  if (state === 'tired') {
    const bb = reduce ? 0 : Math.sin(tm / 400) * 1.2;
    o +=
      '<g transform="translate(' +
      (hx + 11) +
      ' ' +
      (hy - 17 + bb) +
      ')"><circle cx="-6" cy="10" r="1.5" fill="#fff" stroke="' +
      OUT +
      '" stroke-width=".7"/><circle cx="-2" cy="5" r="2.3" fill="#fff" stroke="' +
      OUT +
      '" stroke-width=".7"/><circle cx="8" cy="-4" r="9" fill="#fff" stroke="' +
      OUT +
      '" stroke-width=".9"/><path d="M8-9.6c-2.6 3.4-4 5.2-4 7a4 4 0 0 0 8 0c0-1.8-1.4-3.6-4-7z" fill="#4F7F9F"/></g>';
  }
  if (state === 'run' && !reduce)
    for (let d = 0; d < 3; d++) {
      const g = (tm / 500 + d / 3) % 1;
      o +=
        '<circle cx="' +
        (-10 - g * 14) +
        '" cy="' +
        (-2 - g * 4) +
        '" r="' +
        (1.5 + g * 2.4) +
        '" fill="#D8CFAE" opacity="' +
        (0.7 * (1 - g)).toFixed(2) +
        '"/>';
    }
  return o + '</g>';
}

function skyLayer(t: number, W: number, H: number, sunX: number, f: number, tm: number, reduce: boolean): string {
  const s = sky(t);
  const n = night(t);
  let o =
    '<defs><linearGradient id="wt-sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' +
    s[0] +
    '"/><stop offset="1" stop-color="' +
    s[1] +
    '"/></linearGradient><radialGradient id="wt-glow"><stop offset="0" stop-color="#FFD98A" stop-opacity=".85"/><stop offset="1" stop-color="#FFD98A" stop-opacity="0"/></radialGradient></defs><rect width="' +
    W +
    '" height="' +
    H +
    '" fill="url(#wt-sk)"/>';
  if (n > 0.2)
    for (let i = 0; i < 22; i++)
      o +=
        '<circle cx="' +
        ((i * 73 + 17) % W) +
        '" cy="' +
        (((i * 37) % 58) + 6) +
        '" r="' +
        (i % 3 ? 0.7 : 1.1) +
        '" fill="#fff" opacity="' +
        (n * (0.5 + 0.5 * (reduce ? 1 : Math.sin(tm / 700 + i)))).toFixed(2) +
        '"/>';
  const sy = 80 - 60 * Math.sin(Math.PI * f);
  if (n < 0.6)
    o +=
      '<circle cx="' +
      sunX +
      '" cy="' +
      sy +
      '" r="16" fill="#F7C95C" opacity=".2"/><circle cx="' +
      sunX +
      '" cy="' +
      sy +
      '" r="9" fill="#F7C95C"/>';
  else
    o +=
      '<circle cx="' +
      sunX +
      '" cy="' +
      sy +
      '" r="8.5" fill="#F1EDE0"/><circle cx="' +
      (sunX + 3.6) +
      '" cy="' +
      (sy - 2.6) +
      '" r="7.4" fill="' +
      s[0] +
      '"/>';
  (
    [
      [30, 24, 1],
      [160, 40, 0.8],
      [270, 18, 1.1],
    ] as const
  ).forEach((c, i) => {
    const cx = ((c[0] + (reduce ? 0 : (tm / 1000) * (3 + i))) % (W + 90)) - 45;
    o +=
      '<g transform="translate(' +
      cx.toFixed(1) +
      ' ' +
      c[1] +
      ') scale(' +
      c[2] +
      ')" fill="' +
      mix('#FFFFFF', '#59627A', n) +
      '" opacity=".85"><ellipse cx="0" cy="0" rx="14" ry="5"/><ellipse cx="-6" cy="-3" rx="7" ry="5"/><ellipse cx="5" cy="-4" rx="8" ry="6"/></g>';
  });
  if (t < 660 && !reduce)
    for (let b = 0; b < 2; b++) {
      const bx = ((tm / 45 + b * 26) % (W + 60)) - 30;
      const by = 34 + b * 6 + Math.sin(tm / 300 + b) * 2;
      o +=
        '<path d="M' +
        bx.toFixed(1) +
        ' ' +
        by.toFixed(1) +
        'q2.2 -2.4 4.4 0q2.2 -2.4 4.4 0" fill="none" stroke="#3B4636" stroke-width="1.1" stroke-linecap="round"/>';
    }
  return o;
}
function tree(x: number, y: number, s: number, t: number): string {
  const c = land('#6E9A5E', t);
  const c2 = land('#5A8450', t);
  return (
    '<g transform="translate(' +
    x.toFixed(1) +
    ' ' +
    y.toFixed(1) +
    ') scale(' +
    s +
    ')"><path d="M0 0V-10" stroke="' +
    land('#7A5C3A', t) +
    '" stroke-width="2.4" stroke-linecap="round"/><circle cx="0" cy="-15" r="8" fill="' +
    c +
    '"/><circle cx="-5" cy="-11" r="5.5" fill="' +
    c2 +
    '"/><circle cx="5" cy="-12" r="5" fill="' +
    c +
    '"/></g>'
  );
}
function lamp(x: number, gy: number, t: number): string {
  const g = dusk(t);
  if (g <= 0) return '';
  return (
    '<g transform="translate(' +
    x.toFixed(1) +
    ' ' +
    gy.toFixed(1) +
    ')"><circle cx="0" cy="-27" r="14" fill="url(#wt-glow)" opacity="' +
    g.toFixed(2) +
    '"/><path d="M0 0V-26q0-3 3-3" opacity="' +
    g.toFixed(2) +
    '" fill="none" stroke="' +
    land('#4A4F48', t) +
    '" stroke-width="1.6" stroke-linecap="round"/><circle cx="3.4" cy="-27.4" r="2" fill="' +
    mix('#D8D2BE', '#FFE7A8', g) +
    '"/></g>'
  );
}
function esc(s: string): string {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}
function post(x: number, gy: number, label: string, show: boolean, t: number): string {
  const n = night(t);
  let o =
    '<g transform="translate(' +
    x.toFixed(1) +
    ' ' +
    gy.toFixed(1) +
    ')"><path d="M0 0V-16" stroke="' +
    OUT +
    '" stroke-width="3.2" stroke-linecap="round"/><path d="M0 0V-16" stroke="' +
    mix('#8A6A48', '#3A3A48', n * 0.5) +
    '" stroke-width="1.8" stroke-linecap="round"/><rect x="-9" y="-26" width="18" height="12" rx="3" fill="' +
    mix('#B9824F', '#5B4A4A', n * 0.5) +
    '" stroke="' +
    OUT +
    '" stroke-width="1"/>';
  o +=
    '<g transform="translate(0 -20) scale(.62)" fill="none" stroke="#FFF7E8" stroke-width="1.8" stroke-linecap="round"><path d="M-5-6v4M-2.5-6v4M0-6v4M-5-2a2.5 2.5 0 0 0 5 0M-2.5 0v7M5-6c-2.2 1.2-2.6 5-.2 6.4V7"/></g>';
  if (show)
    o +=
      '<text x="0" y="13" text-anchor="middle" font-size="9.5" font-weight="500" fill="' +
      (n > 0.4 ? '#E8E6DA' : '#5E4E38') +
      '">' +
      esc(label) +
      '</text>';
  return o + '</g>';
}

const W = SCENE.W;
const H = SCENE.H;
let staticKey = '';
let staticSvg = '';
/** Forget the cached hills (old: on return to the app). */
export function resetStatic(): void {
  staticKey = '';
}
// everything that only changes with the clock minute or the settings: cached
function staticLayer(P: Wp2PlanOn, settings: Settings, st: number, now: number): string {
  const ms = mealList(settings);
  const nm = ms.filter((m) => m.at + K.MEAL_MIN >= now)[0];
  const key = [P.wake, P.bed, Math.floor(st / 3), ms.map((m) => m.at).join(','), nm ? nm.at : ''].join('|');
  if (key === staticKey) return staticSvg;
  let o = '';
  const t = st;
  o += '<path d="M0 98';
  for (let i = 0; i <= W + 10; i += 10)
    o += ' L' + i + ' ' + (78 - 12 * Math.abs(Math.sin(i / 37)) - 8 * Math.abs(Math.sin(i / 17 + 1))).toFixed(1);
  o += ' V160 H0Z" fill="' + land('#B9CCC2', t) + '"/><path d="M0 96';
  for (let i = 0; i <= W + 20; i += 16)
    o += ' L' + i + ' ' + (96 - 9 * Math.sin(i / 60) - 5 * Math.sin(i / 23)).toFixed(1);
  o += ' V160 H0Z" fill="' + land('#A8C79A', t) + '"/>';
  [0.05, 0.19, 0.3, 0.5, 0.63, 0.78, 0.93].forEach((f, k) => {
    const x = 22 + f * 296;
    o += tree(x, ground(x) - 5, k % 2 ? 0.75 : 0.9, t);
  });
  o += '<path d="M0 ' + ground(0);
  for (let i = 0; i <= W; i += 6) o += ' L' + i + ' ' + ground(i).toFixed(1);
  o += ' V160 H0Z" fill="' + land('#8DB37C', t) + '"/>';
  o += '<path d="M0 ' + (ground(0) + 3);
  for (let i = 0; i <= W; i += 6) o += ' L' + i + ' ' + (ground(i) + 3).toFixed(1);
  o += '" fill="none" stroke="' + land('#E9DFC2', t) + '" stroke-width="7" stroke-linecap="round"/>';
  [0.72, 0.9, 0.99].forEach((f) => {
    const x = 22 + f * 296;
    o += lamp(x, ground(x) + 1, t);
  });
  ms.forEach((m) => {
    if (m.at < P.wake || m.at > P.bed) return;
    const x = sceneX(P, m.at) - 8;
    o += post(x, ground(x) + 2, m.name + ' ' + hm(m.at), !!nm && m.at === nm.at, t);
  });
  const tc = night(t) > 0.4 ? '#D8D6CA' : '#4E5E45';
  o +=
    '<text x="10" y="144" font-size="9" fill="' +
    tc +
    '">' +
    hm(P.wake) +
    '</text><text x="330" y="144" text-anchor="end" font-size="9" fill="' +
    tc +
    '">' +
    hm(P.bed) +
    '</text>';
  staticKey = key;
  staticSvg = o;
  return o;
}

/** The animation state (old S). */
export interface WalkAnim {
  P: Wp2PlanOn;
  M: WalkModel;
  now: number;
  w: Record<'walk' | 'slow' | 'run' | 'tired', number>;
  weat: number;
  act: DrinkAct | null;
  phase: number;
}

function currentSkeleton(S: WalkAnim, t: number): Sk {
  const loco: [Sk, number][] = [];
  (Object.keys(S.w) as (keyof WalkAnim['w'])[]).forEach((k) => {
    if (S.w[k] > 0.001) loco.push([POSES[k](S.phase), S.w[k]]);
  });
  let sk = blendSk(loco);
  if (S.weat > 0.001)
    sk = blendSk([
      [sk, 1 - S.weat],
      [POSES.eat(S.phase), S.weat],
    ]);
  const wd = drinkW(S.act, t);
  if (wd > 0.001)
    sk = blendSk([
      [sk, 1 - wd],
      [POSES.drink(S.phase), wd],
    ]);
  sk.table = S.weat > 0.5 ? 1 : 0;
  return sk;
}

/** The whole picture at time t (old drawScene). */
export function sceneSvg(S: WalkAnim, settings: Settings, t: number, reduce: boolean): string {
  const P = S.P;
  const M = S.M;
  const now = S.now;
  const st = skyT(now);
  const f = clamp((now - P.wake) / (P.bed - P.wake), 0, 1);
  const sx = sceneX(P, now);
  let o =
    '<svg viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '" aria-hidden="true" focusable="false">' +
    skyLayer(st, W, H, sx, f, t, reduce) +
    staticLayer(P, settings, st, now);
  const eating = !!M.meal && S.weat > 0.5;
  const px = eating && M.meal ? sceneX(P, M.meal.at + 3) : sx;
  const gy = ground(px) + 3;
  const drinking = !!S.act && t - S.act.t0 < S.act.dur;
  const sk = currentSkeleton(S, t);
  const state = drinking || eating ? 'none' : M.k;
  o += person(
    sk,
    px,
    gy,
    0.88,
    state,
    t,
    bottleLevel(S.act, P.drunk, P.goal, t),
    1 - night(st) * 0.32,
    S.phase,
    reduce,
  );
  if (S.act && t - S.act.t0 < S.act.dur) {
    const e = (t - S.act.t0) / S.act.dur;
    o +=
      '<text x="' +
      (px + 4).toFixed(1) +
      '" y="' +
      (gy - 58 - e * 16).toFixed(1) +
      '" text-anchor="middle" font-size="12" font-weight="700" fill="#2E6F96" opacity="' +
      (e < 0.8 ? 1 : (1 - e) * 5).toFixed(2) +
      '" style="paint-order:stroke;stroke:#fff;stroke-width:3px">+' +
      S.act.ml +
      ' ml</text>';
  }
  return o + '</svg>';
}
