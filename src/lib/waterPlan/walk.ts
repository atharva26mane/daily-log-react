// "Water walk" card and full-day sheet: a walker whose pace shows how far ahead of or behind the
// dynamic water plan you are. Pure logic only; the SVG person, poses and animation loop are Phase 4.
// Port of the old block `wt-walk` (index.html ~13271-13597): K, mealList, idealFor (without its
// cache), idealAt, eqAt, COPY, model, SKY, hex, mix, skyT, sky, night, dusk, land, ground, X, RATE,
// drinkW, level, statusLine, refresh's drink rule, startDrink, sheetRows, drawSheet words.
import { C } from '../../design/jsPalette';
import type { AllData, Settings } from '../storage/types';
import type { DayKey } from '../time/day';
import { sipText } from './v1/util';
import { hm, plan as enginePlan, type Wp2PlanOn } from './v2/engine';
import { input, mealList } from './v2/ui';

/** Tuning: minutes behind or ahead of the plan; MEAL_MIN is how long the person sits and eats. */
export const K = { SLOW: 25, TIRED: 70, AHEAD: -25, MEAL_MIN: 25, FPS: 24 } as const;

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}
function fmt(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export interface Ideal {
  /** the ramp: cumulative ml `c` at minute `t` */
  pts: { t: number; c: number }[];
  total: number;
  /** the ideal ml per slot (same index as the plan's slots) */
  rows: number[];
}

/**
 * The plan with nothing logged: how much you "should" have drunk by any minute (a straight ramp
 * through each hour). Made from a clean plan at the base goal, scaled up to today's goal.
 */
export function idealFor(data: AllData, settings: Settings, P: Wp2PlanOn, key: DayKey): Ideal {
  const o = input(data, settings, key, P.wake - 1, true);
  o.goal = P.baseGoal;
  const I = enginePlan(o);
  const pts = [{ t: P.wake, c: 0 }];
  let c = 0;
  const sum = I.on ? I.slots.reduce((a, s) => a + s.planned, 0) : 0;
  const r = sum > 0 ? P.goal / sum : 1;
  const rows: number[] = [];
  if (I.on)
    I.slots.forEach((s) => {
      const ml = Math.round((s.planned * r) / 10) * 10;
      rows.push(ml);
      if (ml > 0) {
        pts.push({ t: s.start, c });
        c += ml;
        pts.push({ t: s.end, c });
      }
    });
  return { pts, total: c, rows };
}

/** ml the ramp says by minute t. */
export function idealAt(I: Ideal, t: number): number {
  const p = I.pts;
  if (t <= p[0].t) return 0;
  for (let i = 1; i < p.length; i++)
    if (t <= p[i].t) {
      const a = p[i - 1];
      const b = p[i];
      return b.t === a.t ? b.c : a.c + ((b.c - a.c) * (t - a.t)) / (b.t - a.t);
    }
  return I.total;
}

/** The minute at which the ramp reaches c ml. */
export function eqAt(I: Ideal, c: number): number {
  const p = I.pts;
  if (c <= 0) return p[0].t;
  for (let i = 1; i < p.length; i++)
    if (c <= p[i].c && p[i].c > p[i - 1].c) {
      const a = p[i - 1];
      const b = p[i];
      return a.t + ((b.t - a.t) * (c - a.c)) / (b.c - a.c);
    }
  return p[p.length - 1].t;
}

export type WalkKind = 'run' | 'walk' | 'slow' | 'tired' | 'done';
export const COPY = {
  run: ['Jogging ahead', C.c_3e9a74],
  walk: ['Walking steady', C.c_6e8b63],
  slow: ['Slowing down, getting thirsty', C.c_d99a2b],
  tired: ['Out of breath, needs water', C.c_c0562f],
  drink: ['Drinking water', C.c_4f7f95],
  eat: ['Having ', C.c_b9824f],
  done: ['Goal reached, strolling home', C.c_3e9a74],
} as const;

export interface WalkModel {
  k: WalkKind;
  /** minutes behind the ramp (negative = ahead) */
  lag: number;
  /** ml behind the ramp now, rounded to 10 (negative = ahead) */
  gap: number;
  meal: { name: string; at: number } | null;
  I: Ideal;
}

/** The state of the walker from the plan P at minute `now`. */
export function model(data: AllData, settings: Settings, P: Wp2PlanOn, now: number, key: DayKey): WalkModel {
  const I = idealFor(data, settings, P, key);
  let meal: { name: string; at: number } | null = null;
  mealList(settings).forEach((m) => {
    if (now >= m.at && now < m.at + K.MEAL_MIN && now >= P.wake && now <= P.bed) meal = m;
  });
  let lag = 0;
  let k: WalkKind = 'walk';
  if (P.status === 'done') k = 'done';
  else if (P.status === 'before' || P.status === 'closed' || P.inStop || P.status === 'slowdown') k = 'walk';
  else {
    lag = now - eqAt(I, P.drunk);
    k = lag > K.TIRED ? 'tired' : lag > K.SLOW ? 'slow' : lag < K.AHEAD ? 'run' : 'walk';
    if (P.status === 'cannotCatchUp' && k === 'tired') k = 'slow'; // the plan says "no need to catch up": never scold
  }
  const gap = Math.round((idealAt(I, now) - P.drunk) / 10) * 10;
  return { k, lag, gap, meal, I };
}

// ---------- colours and sky ----------

/** [minute, top colour, bottom colour] */
export const SKY: readonly (readonly [number, string, string])[] = [
  [390, C.c_f4d3ae, C.c_fbebd6],
  [540, C.c_cde5ec, C.c_eef5ec],
  [780, C.c_bfdfea, C.c_eef6ee],
  [1020, C.c_f0d2a6, C.c_f8e9cf],
  [1170, C.c_9a97b5, C.c_e9bc9c],
  [1250, C.c_33415a, C.c_4e5874],
  [1320, C.c_1f2a3d, C.c_34405a],
];
function hex(h: string): number[] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
/** Blend two #rrggbb colours (f = 0..1). */
export function mix(a: string, b: string, f: number): string {
  const A = hex(a);
  const B = hex(b);
  return (
    '#' +
    A.map((v, i) =>
      Math.round(v + (B[i] - v) * f)
        .toString(16)
        .padStart(2, '0'),
    ).join('')
  );
}
/** Absolute clock for the sky: after midnight is night, before 06:30 is dawn. */
export function skyT(now: number): number {
  return now >= 1440 ? 1330 : Math.max(390, now);
}
/** [top, bottom] sky colours at minute t. */
export function sky(t: number): [string, string] {
  for (let i = 1; i < SKY.length; i++)
    if (t <= SKY[i][0]) {
      const f = (t - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
      return [mix(SKY[i - 1][1], SKY[i][1], f), mix(SKY[i - 1][2], SKY[i][2], f)];
    }
  return [SKY[6][1], SKY[6][2]];
}
export function night(t: number): number {
  return clamp((t - 1160) / 110, 0, 1);
}
export function dusk(t: number): number {
  return clamp((t - 1080) / 90, 0, 1);
}
export function land(c: string, t: number): string {
  return mix(c, C.c_1f2a3d, night(t) * 0.55);
}
/** The path's height at x in the 340 x 150 scene. */
export function ground(x: number): number {
  return 118 - 3.2 * Math.sin(x / 46) - 2 * Math.sin(x / 19 + 1);
}
export const SCENE = { W: 340, H: 150 } as const;
/** x of minute t on the path (wake at 22, bed at 318). */
export function sceneX(P: Pick<Wp2PlanOn, 'wake' | 'bed'>, t: number): number {
  return 22 + clamp((t - P.wake) / (P.bed - P.wake), 0, 1) * 296;
}
/** Steps per second of each pose. */
export const RATE = { walk: 0.95, slow: 0.6, run: 1.7, tired: 0.45, eat: 0.42, drink: 0.5 } as const;

// ---------- drinking ----------

export interface DrinkAct {
  t0: number;
  dur: number;
  from: number;
  to: number;
  ml: number;
}
/** When water was logged from anywhere the walker drinks: up to 1500 ml at once; less drunk resets. */
export function drinkChange(lastDrunk: number | null, drunk: number): 'start' | 'reset' | null {
  if (lastDrunk !== null && drunk > lastDrunk && drunk - lastDrunk <= 1500) return 'start';
  if (lastDrunk !== null && drunk < lastDrunk) return 'reset';
  return null;
}
export function startDrink(from: number, to: number, t0: number, reduce: boolean): DrinkAct {
  return { t0, dur: reduce ? 700 : 2300, from, to, ml: Math.round(to - from) };
}
/** Weight of the drink pose at time t (eases in over 320 ms, out over 420 ms). */
export function drinkW(act: DrinkAct | null, t: number): number {
  if (!act) return 0;
  const e = t - act.t0;
  if (e > act.dur) return 0;
  return clamp(Math.min(e / 320, (act.dur - e) / 420), 0, 1);
}
/** How full the bottle looks (0.04..1): empties as the day's water goes in. */
export function bottleLevel(act: DrinkAct | null, drunk: number, goal: number, t: number): number {
  let it = drunk;
  if (act && t - act.t0 < act.dur) {
    const f = clamp((t - act.t0 - 400) / 1200, 0, 1);
    it = act.from + (act.to - act.from) * f;
  }
  return clamp(1 - it / goal, 0.04, 1);
}

// ---------- words ----------

export interface StatusLine {
  /** the walker's state */
  t: string;
  /** its dot colour */
  c: string;
  sub: string;
}
/** Card text: "Walking steady" and "On plan · 1,200 of 2,500 ml · next sip 13:00". */
export function statusLine(P: Wp2PlanOn, M: WalkModel, drinking: boolean): StatusLine {
  let c: readonly [string, string];
  if (drinking) c = COPY.drink;
  else if (M.meal) c = [COPY.eat[0] + M.meal.name.toLowerCase(), COPY.eat[1]];
  else c = COPY[M.k];
  const lead =
    P.status === 'done'
      ? 'All ' + fmt(P.goal) + ' ml done'
      : P.status === 'closed' || P.inStop
        ? 'No more sips planned today'
        : M.gap > 20
          ? fmt(M.gap) + ' ml behind'
          : M.gap < -20
            ? fmt(-M.gap) + ' ml ahead'
            : 'On plan';
  const sub =
    lead + ' · ' + fmt(P.drunk) + ' of ' + fmt(P.goal) + ' ml' + (P.next ? ' · next sip ' + hm(P.next.at) : '');
  return { t: c[0], c: c[1], sub };
}
export function cardAria(l: StatusLine): string {
  return 'Water walk. ' + l.t + '. ' + l.sub + '. Open the full day.';
}

export type SheetRowKind = 'mark' | 'done' | 'miss' | 'due' | 'next' | 'up';
export interface SheetRow {
  t: number;
  kind: SheetRowKind;
  label?: string;
  ml?: number;
  sub?: string;
  /** ml for the Log button */
  log?: number;
  meal?: 1;
  /** a meal mark's own time (t is nudged by 0.25 to sort after the slot) */
  at?: number;
}
/** The full day: wake, each slot (drunk, missed, due/next, upcoming), meals and sleep, in time order. */
export function sheetRows(P: Wp2PlanOn, M: WalkModel, settings: Settings): SheetRow[] {
  const I = M.I;
  const rows: SheetRow[] = [];
  rows.push({ t: P.wake, kind: 'mark', label: 'Wake up' });
  P.slots.forEach((s, i) => {
    const ip = I.rows[i] || 0;
    const nx = P.next && P.next.i === i;
    if (s.state === 'past') {
      if (s.drunk > 0)
        rows.push({ t: s.start, kind: 'done', ml: s.drunk, sub: ip ? 'Planned ' + ip + ' ml' : 'Extra water' });
      else if (ip > 0) rows.push({ t: s.start, kind: 'miss', ml: ip, sub: 'Missed' });
    } else if (nx && P.next)
      rows.push({
        t: P.next.at,
        kind: P.next.now ? 'due' : 'next',
        ml: P.next.ml,
        sub: sipText(P.next.ml) || (P.next.now ? 'Due now' : 'Next sip'),
        log: P.next.ml,
      });
    else if (s.planned > 0) rows.push({ t: s.start, kind: 'up', ml: s.planned, sub: sipText(s.planned) });
    else if (s.drunk > 0) rows.push({ t: s.start, kind: 'done', ml: s.drunk, sub: 'Drunk' });
  });
  mealList(settings).forEach((m) => {
    if (m.at >= P.wake && m.at <= P.bed) rows.push({ t: m.at + 0.25, kind: 'mark', label: m.name, meal: 1, at: m.at });
  });
  rows.push({ t: P.bed, kind: 'mark', label: 'Sleep' });
  rows.sort((a, b) => a.t - b.t);
  return rows;
}
/** The time shown on a sheet row. */
export function sheetRowTime(r: SheetRow): string {
  return hm(r.meal ? (r.at as number) : r.t);
}

export const SHEET_TITLE = 'Today’s water plan';
export const PILL: Readonly<Record<WalkKind, string>> = {
  run: 'Ahead',
  walk: 'On track',
  slow: 'A little behind',
  tired: 'Behind',
  done: 'Goal reached',
};

/** The line under the total on the sheet. */
export function sheetWhy(P: Wp2PlanOn, M: WalkModel): string {
  return (
    P.reason ||
    P.message ||
    (M.k === 'tired' || M.k === 'slow'
      ? 'Your water matches the plan at ' + hm(eqAt(M.I, P.drunk)) + '. One glass now gets you back on track.'
      : M.k === 'run'
        ? 'You are ahead of the plan. Take the next sip when it is due.'
        : 'Spaced hourly between ' + hm(P.wake) + ' and ' + hm(P.bed) + ', with smaller sips around meals.')
  );
}

/** The sheet's footer: totals, ml left and the log button. */
export function sheetFoot(P: Wp2PlanOn): { total: string; left: string; button: string; ml: number | null } {
  return {
    total: fmt(P.drunk) + ' / ' + fmt(P.goal) + ' ml',
    left: fmt(Math.max(0, P.goal - P.drunk)) + ' ml left today',
    button: P.next ? '+ Log ' + P.next.ml + ' ml' : P.status === 'done' ? 'Goal reached' : 'Nothing planned',
    ml: P.next ? P.next.ml : null,
  };
}

/** The meal sign shown with its label: the next meal that has not ended yet. */
export function nextMealSign(settings: Settings, now: number): { name: string; at: number } | null {
  return mealList(settings).filter((m) => m.at + K.MEAL_MIN >= now)[0] || null;
}
