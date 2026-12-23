// Bottle logic: finishing never logs water twice, "Drank it" with another amount, quick water kept apart.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { store } from '../../src/lib/storage/store';
import { addQuickWater, bottleFinish, bottleStart, bottleStepDrank } from '../../src/features/water/actions';
import { dayEntries, getWaterTotal } from '../../src/lib/water/amount';
import { bottleRestToLog } from '../../src/lib/water/bottle';
import { bottleDrunk } from '../../src/lib/water/bottleSteps';
import { getTodayKey } from '../../src/lib/time/day';

const total = () => getWaterTotal(dayEntries(store.data, getTodayKey(new Date())));
const at = (h: number, m: number) => vi.setSystemTime(new Date(2026, 11, 16, h, m));

describe('bottle logic', () => {
  afterEach(() => vi.useRealTimers());

  it('rest to log: the size minus what is logged, nothing under 5 ml', () => {
    expect(bottleRestToLog(1000, 180)).toBe(820);
    expect(bottleRestToLog(1000, 998)).toBe(0);
    expect(bottleRestToLog(1000, 1000)).toBe(0);
  });

  it('start, 3 x 60 ml, finish: the day holds exactly the bottle', () => {
    vi.useFakeTimers();
    at(9, 0);
    store.patchSettings({ bottle: { size: 1000 } } as never);
    bottleStart();
    for (const m of [10, 20, 30]) {
      at(9, m);
      addQuickWater(60);
    }
    at(11, 0);
    bottleFinish(1000);
    expect(total()).toBe(1000);
  });

  it('water kept apart does not count in the bottle, so the finish still logs the whole bottle', () => {
    vi.useFakeTimers();
    at(9, 0);
    store.commit({ data: {}, settings: { ...store.settings, bottleOpen: null, bottle: { size: 1000 } } } as never);
    bottleStart();
    at(9, 10);
    addQuickWater(200); // first quick water: counted, asked once
    expect(store.settings.bottleOpen && store.settings.bottleOpen.mix).toBe('in');
    const key = getTodayKey(new Date());
    // the person taps "Keep it apart" (same thing the toast action does): mark the entry and the bottle
    const e = dayEntries(store.data, key)[0];
    store.commit({
      data: { ...store.data, [key]: [{ ...e, apart: true }] },
      settings: { ...store.settings, bottleOpen: { ...(store.settings.bottleOpen as object), mix: 'apart' } },
    } as never);
    at(9, 20);
    addQuickWater(100); // new quick water is apart too
    expect(dayEntries(store.data, key).every((x) => x.apart)).toBe(true);
    expect(bottleDrunk(store.data, store.settings.bottleOpen as never, Date.now())).toBe(0);
    at(11, 0);
    bottleFinish(1000);
    expect(total()).toBe(1300); // 200 + 100 apart, plus the whole 1000 bottle
  });

  it('Home, the Water tab and the + sheet use the same quick water, so apart works from all of them', async () => {
    const shared = (await import('../../src/app/quickWater')).addQuickWater;
    expect((await import('../../src/features/water/actions')).addQuickWater).toBe(shared);
    expect((await import('../../src/features/today/actions')).addQuickWater).toBe(shared);
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/features/add/QuickSheet.tsx', 'utf8')).toContain("from '../../app/quickWater'");
  });

  it('Drank it with another amount logs that amount', () => {
    vi.useFakeTimers();
    at(9, 0);
    store.commit({ data: {}, settings: { ...store.settings, bottleOpen: null, bottle: { size: 1000 } } } as never);
    bottleStart();
    at(9, 5);
    expect(bottleStepDrank(60)).toBe(true);
    expect(total()).toBe(60);
  });
});
