// Ported from old tests/wt-walk-tests.js (the model and the words; the SVG scene, focus, animation,
// reduced-motion stillness and card placement are Phase 4) plus edge cases for the ramp and sky.
import { describe, expect, it } from 'vitest';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { nowMinOf } from '../../src/lib/waterPlan/v1/util';
import { planToday } from '../../src/lib/waterPlan/v2/ui';
import {
  COPY,
  PILL,
  bottleLevel,
  cardAria,
  drinkChange,
  drinkW,
  eqAt,
  idealAt,
  idealFor,
  mix,
  model,
  nextMealSign,
  night,
  sceneX,
  sheetFoot,
  sheetRowTime,
  sheetRows,
  sheetWhy,
  sky,
  skyT,
  startDrink,
  statusLine,
  type Ideal,
} from '../../src/lib/waterPlan/walk';

const DAY = '2026-03-10';
const at = (h: number, m: number): Date => new Date(2026, 2, 10, h, m, 0);
const w = (id: string, ml: number, time: string): Entry => ({
  id,
  text: 'water ' + ml + 'ml',
  cat: 'water',
  time,
  createdAt: 1,
});
const BASE: Settings = {
  onboarded: 'done',
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  waterTarget: 2500,
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
};
const L700 = [w('1', 250, '06:45'), w('2', 200, '08:00'), w('3', 250, '09:00')];

function walk(now: Date, logs: Entry[], settings: Settings = BASE) {
  const data: AllData = { [DAY]: logs };
  const P = planToday({ data, settings, now });
  if (!P) throw new Error('plan off');
  const M = model(data, settings, P, nowMinOf(now), DAY);
  return { P, M };
}

describe('water walk model (old wt-walk-tests)', () => {
  it('1c/1d on plan at 10:00: walking, small gap, filled status line', () => {
    const { P, M } = walk(at(10, 0), L700);
    expect(M.k).toBe('walk');
    expect(Math.abs(M.gap)).toBeLessThan(150);
    const l = statusLine(P, M, false);
    expect(l.t).toBe('Walking steady');
    expect(l.sub).toMatch(/700 of 2,500 ml/);
    expect(cardAria(l)).toMatch(/^Water walk\. Walking steady\. /);
    expect(cardAria(l)).toMatch(/\. Open the full day\.$/);
  });
  it('2a/2b sheet: next sip with a Log button; wake, 3 meals and sleep', () => {
    const { P, M } = walk(at(10, 0), L700);
    const rows = sheetRows(P, M, BASE);
    expect(rows.filter((r) => r.kind === 'mark')).toHaveLength(5);
    const due = rows.find((r) => r.kind === 'due' || r.kind === 'next');
    expect(due).toMatchObject({ kind: 'due', ml: 170, log: 170, sub: 'a small glass' });
    expect(rows[0]).toMatchObject({ kind: 'mark', label: 'Wake up' });
    expect(rows[rows.length - 1]).toMatchObject({ kind: 'mark', label: 'Sleep' });
    const bf = rows.find((r) => r.label === 'Breakfast')!;
    expect(sheetRowTime(bf)).toBe('08:30');
    expect(rows.filter((r) => r.kind === 'done').map((r) => r.ml)).toEqual([250, 200, 250]);
    expect(sheetFoot(P)).toEqual({
      total: '700 / 2,500 ml',
      left: '1,800 ml left today',
      button: '+ Log 170 ml',
      ml: 170,
    });
  });
  it('2d the walker drinks after a log and says so', () => {
    const { P, M } = walk(at(10, 0), L700);
    expect(drinkChange(700, 870)).toBe('start');
    expect(statusLine(P, M, true).t).toBe('Drinking water');
  });
  it('3a way behind (14:00, 700 ml): tired, says how far behind', () => {
    const { P, M } = walk(at(14, 0), L700);
    expect(M.k).toBe('tired');
    expect(M.gap).toBeGreaterThan(500);
    const l = statusLine(P, M, false);
    expect(l.t).toBe('Out of breath, needs water');
    expect(l.sub).toMatch(/ml behind/);
    expect(PILL[M.k]).toBe('Behind');
    expect(sheetWhy({ ...P, reason: '', message: '' }, M)).toMatch(
      /^Your water matches the plan at \d\d:\d\d\. One glass now gets you back on track\.$/,
    );
  });
  it('3b a little behind (11:30, 700 ml): slowing down', () => {
    expect(['slow', 'tired']).toContain(walk(at(11, 30), L700).M.k);
  });
  it('3c ahead (10:00, 1500 ml): jogging', () => {
    const { P, M } = walk(at(10, 0), [
      w('1', 400, '06:45'),
      w('2', 400, '08:00'),
      w('3', 400, '09:00'),
      w('4', 300, '09:30'),
    ]);
    expect(M.k).toBe('run');
    expect(sheetWhy({ ...P, reason: '', message: '' }, M)).toBe(
      'You are ahead of the plan. Take the next sip when it is due.',
    );
  });
  it('3d meal time (lunch 13:00): sits and eats for 25 min', () => {
    const { P, M } = walk(at(13, 10), L700.concat([w('4', 400, '10:30'), w('5', 300, '12:00')]));
    expect(M.meal?.name).toBe('Lunch');
    expect(statusLine(P, M, false).t).toBe('Having lunch');
  });
  it('3e after 25 min they get up again', () => {
    expect(walk(at(13, 40), L700.concat([w('4', 400, '10:30'), w('5', 300, '12:00')])).M.meal).toBeNull();
  });
  it('3f evening with the goal not met: never scolds', () => {
    expect(['walk', 'slow', 'run']).toContain(walk(at(21, 0), L700).M.k);
  });
  it('3g goal reached: strolling home', () => {
    const { P, M } = walk(at(12, 0), [w('1', 1500, '07:00'), w('2', 1100, '09:00')]);
    expect(M.k).toBe('done');
    expect(statusLine(P, M, false)).toMatchObject({ t: 'Goal reached, strolling home', c: COPY.done[1] });
    expect(statusLine(P, M, false).sub).toMatch(/^All 2,500 ml done · 2,600 of 2,500 ml$/);
    expect(sheetFoot(P).button).toBe('Goal reached');
  });
  it('4a/4b plan off or no wake/sleep: no plan, so no walk card', () => {
    expect(planToday({ data: {}, settings: { ...BASE, wp2: { on: false } }, now: at(10, 0) })).toBeNull();
    expect(planToday({ data: {}, settings: { ...BASE, profile: { goals: [] } }, now: at(10, 0) })).toBeNull();
  });
});

describe('water walk ramp and helpers', () => {
  it('the ideal ramp reaches the goal and has one ml per slot', () => {
    const { P } = walk(at(10, 0), L700);
    const I = idealFor({}, BASE, P, DAY);
    expect(I.total).toBe(2500);
    expect(I.rows).toHaveLength(14);
    expect(idealAt(I, 0)).toBe(0);
    expect(idealAt(I, 9999)).toBe(2500);
    expect(eqAt(I, 0)).toBe(390);
    expect(eqAt(I, 99999)).toBe(1230);
    expect(eqAt(I, idealAt(I, 600))).toBeCloseTo(600, 5);
  });
  it('idealAt on a zero-length step returns the later count', () => {
    const I: Ideal = {
      pts: [
        { t: 0, c: 0 },
        { t: 10, c: 0 },
        { t: 10, c: 50 },
      ],
      total: 50,
      rows: [],
    };
    expect(idealAt(I, 10)).toBe(0);
    expect(idealAt(I, 5)).toBe(0);
  });
  it('sky, night and colour mixing', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(sky(390)).toEqual(['#f4d3ae', '#fbebd6']);
    expect(sky(2000)).toEqual(['#1F2A3D', '#34405A']);
    expect(skyT(1500)).toBe(1330);
    expect(skyT(300)).toBe(390);
    expect(night(1000)).toBe(0);
    expect(night(1300)).toBe(1);
    expect(sceneX({ wake: 390, bed: 1380 }, 390)).toBe(22);
    expect(sceneX({ wake: 390, bed: 1380 }, 9999)).toBe(318);
  });
  it('drinking: up to 1500 ml at once starts it, less drunk resets it', () => {
    expect(drinkChange(null, 500)).toBeNull();
    expect(drinkChange(700, 2300)).toBeNull();
    expect(drinkChange(700, 600)).toBe('reset');
    const a = startDrink(700, 870, 1000, false);
    expect(a).toEqual({ t0: 1000, dur: 2300, from: 700, to: 870, ml: 170 });
    expect(startDrink(0, 100, 0, true).dur).toBe(700);
    expect(drinkW(a, 1000)).toBe(0);
    expect(drinkW(a, 1500)).toBe(1);
    expect(drinkW(a, 4000)).toBe(0);
    expect(bottleLevel(null, 2500, 2500, 0)).toBe(0.04);
    expect(bottleLevel(a, 870, 2500, 1000)).toBeCloseTo(1 - 700 / 2500, 5);
  });
  it('the meal sign is the next meal that has not ended', () => {
    expect(nextMealSign(BASE, 800)?.name).toBe('Lunch');
    expect(nextMealSign(BASE, 806)?.name).toBe('Dinner');
    expect(nextMealSign(BASE, 1300)).toBeNull();
  });
});
