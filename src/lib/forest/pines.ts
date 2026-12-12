// The History header forest: four layers of hand-built pines (back layers smaller and hazier), the falling leaves
// and fireflies of `.forest-fx`, and the scroll parallax. Ports `buildForest` (old index.html ~5079-5136), the
// `.forest-fx` part of `buildFx` (~5233-5245) and `onWorldScroll` (~5161-5176). Colours are CSS variables
// (--f1..--f4, --hl, --fmist), so the time of day and the season tint the trees through the copied CSS.
// (Not the rewards forest of the Forest sheet: that lives in forest.ts.)

/** The old seeded generator (a 32-bit LCG), kept in plain number maths so it gives the same trees. */
export function forestRng(seed: number): () => number {
  return function () {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export interface PinePaths {
  /** The whole tree. */
  d: string;
  /** The lit (left) edge, a slim wedge. */
  hl: string;
}

type Pt = [number, number];
interface Seg {
  t: 'Q' | 'L';
  c: Pt | null;
  p: Pt;
}

/** One pine: 4 or 5 tiers, a trunk, mirrored; base centre at cx,by, height h, width w. */
export function pinePaths(cx: number, by: number, h: number, w: number, r: () => number): PinePaths {
  const t = 4 + Math.floor(r() * 2);
  const ay = by - h;
  const hs = (h * 0.58) / (t - 1);
  const tw = Math.max(2, w * 0.06);
  const P: Pt[] = [[cx, ay]];
  const segs: Seg[] = [];
  const add = (type: 'Q' | 'L', c: Pt | null, p: Pt) => {
    segs.push({ t: type, c, p });
    P.push(p);
  };
  for (let j = 0; j < t; j++) {
    const tipY = ay + h * (0.3 + (0.58 * j) / (t - 1));
    const hw = (w / 2) * (0.38 + (0.62 * j) / (t - 1)) * (0.92 + r() * 0.16);
    const from = P[P.length - 1];
    add('Q', [cx + hw * 0.3, from[1] + (tipY - from[1]) * (j ? 0.25 : 0.55)], [cx + hw, tipY]);
    if (j < t - 1) add('L', null, [cx + hw * 0.46, tipY - hs * 0.12]);
  }
  const nTier = segs.length;
  const lastTipY = P[P.length - 1][1];
  add('L', null, [cx + tw, lastTipY - 1]);
  add('L', null, [cx + tw, by + 8]);
  const mx = (p: Pt): Pt => [2 * cx - p[0], p[1]];
  const f = (n: number) => n.toFixed(1);
  let d = 'M' + f(cx) + ',' + f(ay);
  segs.forEach((s) => {
    d +=
      s.t === 'Q'
        ? 'Q' + f(s.c![0]) + ',' + f(s.c![1]) + ' ' + f(s.p[0]) + ',' + f(s.p[1])
        : 'L' + f(s.p[0]) + ',' + f(s.p[1]);
  });
  d += 'L' + f(cx - tw) + ',' + f(by + 8);
  for (let k = segs.length; k >= 1; k--) {
    const s2 = segs[k - 1];
    const to = mx(P[k - 1]);
    d +=
      s2.t === 'Q'
        ? 'Q' + f(mx(s2.c!)[0]) + ',' + f(s2.c![1]) + ' ' + f(to[0]) + ',' + f(to[1])
        : 'L' + f(to[0]) + ',' + f(to[1]);
  }
  d += 'Z';
  // lit side (left, toward the moon / sun) as a slim wedge along the edge
  let hl = 'M' + f(cx) + ',' + f(ay);
  for (let q = 0; q < nTier; q++) {
    const s3 = segs[q];
    const p3 = mx(s3.p);
    hl +=
      s3.t === 'Q'
        ? 'Q' + f(mx(s3.c!)[0]) + ',' + f(s3.c![1]) + ' ' + f(p3[0]) + ',' + f(p3[1])
        : 'L' + f(p3[0]) + ',' + f(p3[1]);
  }
  hl += 'L' + f(cx - w * 0.04) + ',' + f(lastTipY) + 'L' + f(cx + w * 0.02) + ',' + f(ay + h * 0.5) + 'Z';
  return { d, hl };
}

export const FOREST_W = 360;
export const FOREST_H = 170;

interface LayerDef {
  n: number;
  h: [number, number];
  w: [number, number];
  by: number;
  v: string;
  fog: number;
  sp: number;
}
/** Back to front: tree count, height range, width ratio, base line, colour variable, fog strength, parallax speed. */
export const FOREST_LAYERS: readonly LayerDef[] = [
  { n: 11, h: [50, 72], w: [0.5, 0.62], by: FOREST_H - 30, v: 'f1', fog: 0.6, sp: 0.42 },
  { n: 8, h: [66, 94], w: [0.5, 0.62], by: FOREST_H - 16, v: 'f2', fog: 0.42, sp: 0.3 },
  { n: 6, h: [90, 124], w: [0.5, 0.64], by: FOREST_H - 4, v: 'f3', fog: 0.26, sp: 0.18 },
  { n: 4, h: [118, 158], w: [0.52, 0.66], by: FOREST_H + 6, v: 'f4', fog: 0, sp: 0.08 },
];

export interface ForestLayer {
  /** data-speed of the .f-layer. */
  speed: number;
  /** The `<svg class="f-svg">` of the layer, as the old markup string. */
  svg: string;
}

/** The four `.f-layer`s of the `.forest` with index idx in the page (ids of patterns and fog gradients use it). */
export function forestLayers(idx: number): ForestLayer[] {
  const W = FOREST_W;
  const H = FOREST_H;
  return FOREST_LAYERS.map((L, li) => {
    const r = forestRng(17 + li * 101 + 7);
    const gid = 'g' + idx + '_' + li;
    let trees = '';
    for (let i = 0; i < L.n; i++) {
      const h = L.h[0] + r() * (L.h[1] - L.h[0]);
      const w = h * (L.w[0] + r() * (L.w[1] - L.w[0])) * 0.62;
      const cx = ((i + 0.5) * W) / L.n + (((r() - 0.5) * W) / L.n) * 0.7;
      [-W, 0, W].forEach((off) => {
        const p = pinePaths(cx + off, L.by + (r() - 0.5) * 6, h, w * 1.9, r);
        trees += '<path d="' + p.d + '" fill="var(--' + L.v + ')"/><path d="' + p.hl + '" fill="var(--hl)"/>';
      });
    }
    const fog = L.fog
      ? '<linearGradient id="' +
        gid +
        '" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" style="stop-color:var(--fmist);stop-opacity:0"/><stop offset="1" style="stop-color:var(--fmist);stop-opacity:' +
        L.fog +
        '"/></linearGradient>'
      : '';
    const fogRect = L.fog ? '<rect width="' + W + '" height="' + H + '" fill="url(#' + gid + ')"/>' : '';
    const ground = li === 3 ? '<rect x="0" y="' + (H - 12) + '" width="' + W + '" height="14" fill="var(--f4)"/>' : '';
    const pid = 'pf' + idx + '_' + li;
    const svg =
      '<svg class="f-svg" aria-hidden="true"><defs>' +
      fog +
      '<pattern id="' +
      pid +
      '" width="' +
      W +
      '" height="' +
      H +
      '" patternUnits="userSpaceOnUse">' +
      trees +
      fogRect +
      ground +
      '</pattern></defs>' +
      '<rect width="100%" height="100%" fill="url(#' +
      pid +
      ')"/></svg>';
    return { speed: L.sp, svg };
  });
}

/** The old `buildForest(idx)`: the inner HTML of a `.forest`. */
export function buildForest(idx: number): string {
  return forestLayers(idx)
    .map((l) => '<div class="f-layer" data-speed="' + l.speed + '">' + l.svg + '</div>')
    .join('');
}

/** History is the second `.forest` in the old page (Home's is index 0), so its ids are pf1_* and g1_*. */
export const HISTORY_FOREST_IDX = 1;

/** Parallax: how far down a layer drifts at this scroll position (at most 150 px). */
export const PARALLAX_MAX = 150;
export function parallaxTransform(scrollY: number, speed: number): string {
  return 'translateY(' + Math.min((scrollY || 0) * (Number(speed) || 0), PARALLAX_MAX).toFixed(1) + 'px)';
}

/** The leaf picture of `.forest-fx`. */
export const LEAF_D = 'M10 1 C17 5 17 14 10 19 C3 14 3 5 10 1Z';
export const LEAF_COUNT = 7;
export const FLY_COUNT = 9;

export interface ForestLeaf {
  alt: boolean;
  left: string;
  dx: string;
  duration: string;
  delay: string;
}
export interface ForestFly {
  left: string;
  top: string;
  delay: string;
}

/** Places for the 7 falling leaves and 9 fireflies, random once (same draws, in the same order, as the old code). */
export function forestFx(rand: () => number = Math.random): { leaves: ForestLeaf[]; flies: ForestFly[] } {
  const leaves: ForestLeaf[] = [];
  for (let i = 0; i < LEAF_COUNT; i++) {
    const left = (8 + i * 13 + rand() * 6).toFixed(0) + '%';
    const dx = (-70 + rand() * 120).toFixed(0) + 'px';
    const duration = (13 + rand() * 10).toFixed(1) + 's';
    const delay = '-' + (rand() * 20).toFixed(1) + 's';
    leaves.push({ alt: i % 2 === 1, left, dx, duration, delay });
  }
  const flies: ForestFly[] = [];
  for (let i = 0; i < FLY_COUNT; i++) {
    const left = (6 + rand() * 88).toFixed(0) + '%';
    const top = (40 + rand() * 110).toFixed(0) + 'px';
    const delay = '-' + (rand() * 6).toFixed(1) + 's,-' + (rand() * 10).toFixed(1) + 's';
    flies.push({ left, top, delay });
  }
  return { leaves, flies };
}
