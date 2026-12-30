// The water totals use the user's own glass and cup sizes (Settings > Water sizes), not the 200 / 250 ml defaults.
import { beforeEach, describe, expect, it } from 'vitest';
import { mlOf } from '../../src/features/water/model';
import { getWaterTotal, extractWaterMl, waterTotalOf } from '../../src/lib/water/amount';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

const SET = { waterSizes: { glass: 300, cup: 180, katori: 120 } } as unknown as Settings;
const KEY = '2026-12-24';
const DATA = { [KEY]: [{ id: 'a', text: 'a glass', cat: 'water', time: '10:00' }, { id: 'b', text: '1 cup', cat: 'water', time: '11:00' }] } as unknown as AllData;

beforeEach(() => {
  store.commit({ data: DATA, settings: SET });
});

describe('water totals follow the user settings', () => {
  it('the settings change the amounts of glasses and cups', () => {
    expect(extractWaterMl('a glass', SET)).toBe(300);
    expect(extractWaterMl('a glass')).toBe(200);
    expect(getWaterTotal(DATA[KEY] as never, SET)).toBe(480);
    expect(waterTotalOf(DATA, KEY, SET)).toBe(480);
  });
  it('the store-backed helper in the water model uses the saved sizes', () => {
    expect(mlOf({ text: 'a glass' })).toBe(300);
    expect(mlOf({ text: '1 cup' })).toBe(180);
  });
});
