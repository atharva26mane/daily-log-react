import { describe, expect, it } from 'vitest';
import {
  urineNow,
  urineNudge,
  urineState,
  visitEntry,
  visitLevel,
  visitsOf,
  visitToast,
  type Visit,
} from '../../src/lib/water/urine';
import { plan } from '../../src/lib/waterPlan/v2/engine';
import { input } from '../../src/lib/waterPlan/v2/ui';
import { bottleNowFor } from '../../src/lib/water/bottleSteps';
import type { AllData, Entry } from '../../src/lib/storage/types';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m, 0, 0).getTime();
const KEY = '2026-12-13';
const MIN = 60000;
const v = (h: number, m: number, lv: 0 | 1 | 2 | 3): Visit => ({ at: at(h, m), v: lv });
const vis = (h: number, m: number, lv: 0 | 1 | 2 | 3): Entry => visitEntry(lv, at(h, m), () => 0.5);

describe('urine visits', () => {
  it('a visit is a diary entry with the colour (4 levels), synced with the day', () => {
    const e = visitEntry(3, at(14, 10), () => 0.5);
    expect(e).toMatchObject({ cat: 'symptoms', signal: true, urine: 3, time: '14:10', createdAt: at(14, 10) });
    expect(e.text).toBe('Signal: dark yellow urine');
    expect(visitLevel(e)).toBe(3);
    expect(visitToast(3, at(14, 10))).toBe('Logged: dark urine at 2:10 pm');
  });
  it('Track signal entries count too (old words), other entries do not', () => {
    const t = (text: string): Entry => ({ id: 'x', text, cat: 'symptoms', time: '', createdAt: 1, signal: true });
    expect(visitLevel(t('Signal: urine amber, a bit thirsty'))).toBe(3);
    expect(visitLevel(t('Signal: urine yellow'))).toBe(2);
    expect(visitLevel(t('Signal: urine light yellow'))).toBe(1);
    expect(visitLevel(t('Signal: urine clear'))).toBe(0);
    expect(visitLevel(t('Signal: a bit thirsty'))).toBeNull();
    expect(visitLevel({ id: 'w', text: 'water 200ml', cat: 'water', time: '', createdAt: 1 })).toBeNull();
  });
  it('visits come from the day lists, oldest first, none in the future', () => {
    const data: AllData = { [KEY]: [vis(13, 0, 1), vis(9, 0, 2), vis(18, 0, 3)] };
    expect(visitsOf(data, at(14)).map((x) => x.v)).toEqual([2, 1]);
  });
});

describe('the bottle gap from urine', () => {
  it('no urine data today: 20 min', () => {
    expect(urineState([], at(14)).gapMin).toBe(20);
  });
  it('dark urine: 15 min, with the reason', () => {
    const s = urineState([v(14, 10, 3)], at(14, 20));
    expect(s.dark).toBe(true);
    expect(s.gapMin).toBe(15);
    expect(s.gapWhy).toBe('Every 15 min: darker urine at 2:10 pm');
  });
  it('few visits (none in 4 h): 15 min', () => {
    const s = urineState([v(9, 0, 1)], at(13, 30));
    expect(s.gapMin).toBe(15);
    expect(s.gapWhy).toBe('Every 15 min: no visit since 9:00 am');
  });
  it('light urine: 20 min; frequent visits: 20 min even when darker', () => {
    expect(urineState([v(14, 0, 1)], at(14, 20)).gapMin).toBe(20);
    const freq = urineState([v(12, 30, 2), v(13, 10, 2), v(14, 0, 2)], at(14, 20));
    expect(freq.recent).toBe(3);
    expect(freq.gapMin).toBe(20);
    expect(freq.gapWhy).toBe('Every 20 min: 3 visits in 2 hours');
  });
  it('the bottle steps use it', () => {
    const o = { start: at(8), size: 1000, by: at(10) };
    const dark: AllData = { [KEY]: [vis(10, 50, 3)] };
    const b = bottleNowFor(dark, {}, o, at(11))!;
    expect(b.gapMin).toBe(15);
    expect(b.steps[1].at - b.steps[0].at).toBe(15 * MIN);
    const none = bottleNowFor({}, {}, o, at(11))!;
    expect(none.steps[1].at - none.steps[0].at).toBe(20 * MIN);
  });
});

describe('urine moves the water plan', () => {
  it('dark: next sip sooner and the goal up a little; very light and frequent: spaced out', () => {
    const dark = urineNudge(urineState([v(14, 10, 3)], at(14, 15)), at(15), at(14, 15));
    expect(dark).toEqual({ at: at(14, 45), goalPct: 5, why: 'Moved sooner: darker urine at 2:10 pm' });
    const notBeforeNow = urineNudge(urineState([v(14, 10, 3)], at(14, 50)), at(15), at(14, 50));
    expect(notBeforeNow.at).toBe(at(14, 50));
    const light = urineNudge(urineState([v(13, 0, 0), v(13, 40, 0), v(14, 10, 0)], at(14, 15)), at(15), at(14, 15));
    expect(light).toEqual({ at: at(15, 20), goalPct: 0, why: 'Spaced out: very light urine, 3 visits in 2 hours' });
    expect(urineNudge(urineState([v(14, 10, 1)], at(14, 15)), at(15), at(14, 15)).why).toBe('');
  });
  const S = { profile: { wake: '06:30', bed: '23:00' }, waterTarget: 2500, wp2: { on: true } } as never;
  const run = (data: AllData, h: number, m: number) => plan(input(data, S, KEY, h * 60 + m));
  it('the engine: dark urine moves the next sip sooner, adds 5% to the goal and says why', () => {
    const base = run({}, 14, 15);
    const dark = run({ [KEY]: [vis(14, 10, 3)] }, 14, 15);
    if (!base.on || !dark.on) throw new Error('plan off');
    expect(dark.goal).toBeGreaterThan(base.goal);
    expect(dark.goal).toBe(Math.round((base.goal * 1.05) / 10) * 10);
    expect(dark.next!.at).toBeLessThanOrEqual(base.next!.at);
    expect(dark.reason).toMatch(/darker urine/);
    expect(dark.urineWhy).toMatch(/darker urine/);
  });
  it('the engine: very light and frequent spaces the next sip, never past its hour', () => {
    const data: AllData = { [KEY]: [vis(13, 0, 0), vis(13, 40, 0), vis(14, 10, 0)] };
    const base = run({}, 14, 15);
    const light = run(data, 14, 15);
    if (!base.on || !light.on) throw new Error('plan off');
    expect(light.next!.at).toBeGreaterThan(base.next!.at);
    expect(light.next!.at).toBeLessThan(light.slots[light.next!.i].end);
    expect(light.urineWhy).toBe('Spaced out: very light urine, 3 visits in 2 hours');
    expect(light.goal).toBe(base.goal);
  });
  it('urineNow reads the day data', () => {
    expect(urineNow({ [KEY]: [vis(14, 10, 3)] }, at(14, 20)).dark).toBe(true);
  });
});
