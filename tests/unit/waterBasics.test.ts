// Water amounts, the tank, quick buttons, widget water and the nudge banner.
// Water-amount cases are ported from the water rows of old tests/ai-tests.js (localParse water cases
// and the "named water sizes" block); the rest are new edge-case tests for the ported logic.
import { describe, expect, it } from 'vitest';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import {
  extractWaterMl,
  getWaterTotal,
  parseWaterAmount,
  waterAsk,
  waterTotalOf,
  waterUnits,
  waterUnitsText,
} from '../../src/lib/water/amount';
import {
  crabToast,
  hms,
  lastWaterDate,
  pourBuzz,
  pourCommits,
  pourDrop,
  pourMl,
  pourTip,
  shells,
  shouldCelebrate,
  sinceText,
  tankView,
  tide,
} from '../../src/lib/water/tank';
import {
  quickButtons,
  quickWaterEntry,
  setQuickButton,
  shouldPlop,
  stepQuick,
  toggleSound,
  validateWaterSizes,
  waterSizesLabel,
  widgetWaterEntries,
} from '../../src/lib/water/quick';
import { nudge } from '../../src/lib/water/nudge';

const w = (id: string, text: string, time: string, cat = 'water'): Entry => ({ id, text, cat, time, createdAt: 1 });
const DEF = waterUnits({});

describe('parseWaterAmount (old ai-tests water rows)', () => {
  const cases: [string, number, boolean, string][] = [
    ['water 200', 200, true, ''],
    ['water 250ml', 250, true, ''],
    ['2 glass water', 400, true, ''],
    ['1 katori water', 100, true, ''],
    ['1 cup water', 250, true, ''],
    ['half litre water', 500, true, ''],
    ['1.5 litre water', 1500, true, ''],
    ['water 300 at 8:30 am', 300, true, ''],
    ['water', 0, false, 'none'],
    ['drank water', 0, false, 'none'],
    ['drank some water', 0, false, 'none'],
    ['water 9000', 9000, false, 'range'],
    ['water 5', 5, false, 'unit'],
    ['1 bottle water', 0, false, 'bottle'],
    ['water bottle', 0, false, 'bottle'],
    ['ek glass paani', 200, true, ''],
    ['do katori', 200, true, ''],
    ['one ml', 0, false, 'none'], // word numbers are not taken for ml or litres
    ['2 kg water 300', 300, true, ''], // weights are not water
  ];
  it.each(cases)('%s -> %d ml', (text, ml, ok, why) => {
    expect(parseWaterAmount(text, DEF)).toEqual({ ml, ok, why });
  });
  it('named sizes follow Settings > Water sizes and My water bottle', () => {
    const U = waterUnits({ waterSizes: { glass: 180, cup: 300, katori: 150 }, bottle: { size: 750 } });
    expect(
      ['1 katori water', '1 glass water', '1 cup water', '1 bottle water', '2 glass water'].map(
        (t) => parseWaterAmount(t, U).ml,
      ),
    ).toEqual([150, 180, 300, 750, 360]);
  });
  it('bottle with no My water bottle set asks; a bad saved size falls back', () => {
    expect(parseWaterAmount('1 bottle water', waterUnits({ bottle: undefined })).why).toBe('bottle');
    const bad = waterUnits({ waterSizes: { glass: 5, cup: 'x' as unknown as number } });
    expect(parseWaterAmount('1 glass water', bad).ml).toBe(200);
    expect(bad.cup).toBe(250);
  });
  it('questions and the AI size line', () => {
    expect(waterAsk('range', 9000)).toMatch(/too much or too little/);
    expect(waterAsk('bottle')).toMatch(/bottle size/);
    expect(waterAsk('none')).toMatch(/^How much water/);
    expect(waterUnitsText(DEF)).toBe(
      '1 katori = 100ml, 1 glass = 200ml, 1 cup = 250ml (bottle size is not set: ask the user for the ml)',
    );
    expect(waterUnitsText({ ...DEF, bottle: 750 })).toMatch(/, 1 bottle = 750ml$/);
  });
});

describe('extractWaterMl and totals', () => {
  it('old entries like "2 glass water" still count 200 each, whatever the sizes', () => {
    expect(extractWaterMl('2 glass water')).toBe(400);
    expect(extractWaterMl('glass of water')).toBe(200);
  });
  it('litres, ml, bare numbers and clock times', () => {
    expect(extractWaterMl('water 1.5 l')).toBe(1500);
    expect(extractWaterMl('water 250ml and 1 litre')).toBe(1250);
    expect(extractWaterMl('water 300 at 10:30')).toBe(300);
    expect(extractWaterMl('water at 10:30')).toBe(0);
    expect(extractWaterMl('water 6000')).toBe(0);
    expect(extractWaterMl('')).toBe(0);
    expect(extractWaterMl(null)).toBe(0);
  });
  it('totals count water entries only', () => {
    const list = [
      w('1', 'water 250ml', '07:00'),
      w('2', 'tea 200ml', '08:00', 'food'),
      w('3', 'water 2 glass', '09:00'),
    ];
    expect(getWaterTotal(list)).toBe(650);
    const data: AllData = { '2026-03-10': list };
    expect(waterTotalOf(data, '2026-03-10')).toBe(650);
    expect(waterTotalOf(data, '2026-03-11')).toBe(0);
  });
});

describe('tank', () => {
  it('view numbers', () => {
    expect(tankView(0, 2500)).toEqual({ total: 0, pct: 0, done: false, sub: '2500 ml to go of 2500', drop: 120 });
    expect(tankView(1250, 2500)).toMatchObject({ pct: 50, drop: 50 });
    expect(tankView(3000, 2500)).toMatchObject({ pct: 100, done: true, sub: 'Target reached (2500 ml)', drop: 0 });
  });
  it('celebrates once, only when crossing the goal today', () => {
    expect(shouldCelebrate(false, true, false, '', '2026-03-10')).toBe(true);
    expect(shouldCelebrate(null, true, false, '', '2026-03-10')).toBe(false);
    expect(shouldCelebrate(false, true, false, '2026-03-10', '2026-03-10')).toBe(false);
    expect(shouldCelebrate(false, true, true, '', '2026-03-10')).toBe(false);
  });
  it('since last water (water before 4 AM is the next calendar day)', () => {
    expect(hms(3725)).toBe('01:02:05');
    expect(hms(-5)).toBe('00:00:00');
    const es = [w('1', 'water 200ml', '09:00'), w('2', 'water 200ml', '01:30')];
    expect(lastWaterDate(es, '2026-03-10')).toEqual(new Date(2026, 2, 11, 1, 30));
    expect(sinceText([w('1', 'water 200ml', '09:00')], '2026-03-10', new Date(2026, 2, 10, 10, 1, 5), false)).toBe(
      'Since last water 01:01:05',
    );
    expect(sinceText([], '2026-03-10', new Date(2026, 2, 10, 10, 0), false)).toBe('No water logged yet today');
    expect(sinceText([w('1', 'water 200ml', '11:00')], '2026-03-10', new Date(2026, 2, 10, 10, 0), false)).toBe(
      'Since last water --:--:--',
    );
    expect(sinceText([], '2026-03-10', new Date(), true)).toBeNull();
  });
  it('7 shells, oldest first, with labels', () => {
    const data: AllData = {
      '2026-03-09': [w('1', 'water 2600ml', '09:00')],
      '2026-03-10': [w('2', 'water 500ml', '09:00')],
    };
    const s = shells(data, '2026-03-10', '2026-03-09', 2500);
    expect(s).toHaveLength(7);
    expect(s[0].key).toBe('2026-03-04');
    expect(s[5]).toMatchObject({
      key: '2026-03-09',
      day: 'Mon',
      met: true,
      sel: true,
      ml: '2600',
      label: 'Mon, 2600 ml water, target reached',
    });
    expect(s[6]).toMatchObject({ met: false, ml: '500', label: 'Tue, 500 ml water' });
    expect(s[0]).toMatchObject({ empty: true, ml: '-', label: 'Wed, nothing logged' });
  });
  it('tide, crab and pour', () => {
    expect(tide(1300, 2500)).toBe(52);
    expect(tide(9000, 2500)).toBe(100);
    expect(crabToast(100, 2500)).toBe('Water so far: 100 ml');
    expect(crabToast(2500, 2500)).toBe('Target reached. Nice work!');
    expect(pourMl(160, 200)).toBe(1000);
    expect(pourMl(80, 200)).toBe(500);
    expect(pourMl(-20, 200)).toBe(0);
    expect(pourMl(999, 200)).toBe(1000);
    expect(pourTip(0)).toBe('Drag up to pour');
    expect(pourTip(250)).toBe('+250 ml');
    expect(pourBuzz(40, 50)).toBe(true);
    expect(pourBuzz(50, 90)).toBe(false);
    expect(pourDrop(0, 0, 2500)).toBe(120);
    expect(pourDrop(1000, 250, 2500)).toBe(50);
    expect(pourCommits(9)).toBe(false);
    expect(pourCommits(10)).toBe(true);
  });
});

describe('quick buttons, sizes and widget water', () => {
  const now = new Date(2026, 2, 10, 9, 5);
  it('a quick add makes "water N ml" at the current time', () => {
    const e = quickWaterEntry(250, now, () => 0.123456789);
    expect(e).toEqual({
      id: now.getTime() + '-' + (0.123456789).toString(36).slice(2, 7),
      text: 'water 250ml',
      cat: 'water',
      time: '09:05',
      createdAt: now.getTime(),
    });
    expect(extractWaterMl(e.text)).toBe(250);
  });
  it('buttons, steps and saving one', () => {
    expect(quickButtons({})).toEqual([100, 200, 250, 500]);
    expect(quickButtons({ quickMl: [500, 250, 200, 100] })).toEqual([500, 250, 200, 100]);
    expect(quickButtons({ quickMl: [5, 250, 200, 100] })).toEqual([100, 200, 250, 500]);
    expect(quickButtons({ quickMl: [100, 200] })).toEqual([100, 200, 250, 500]);
    expect(stepQuick(90, '+')).toBe(100);
    expect(stepQuick(100, '+')).toBe(150);
    expect(stepQuick(10, '-')).toBe(10);
    expect(stepQuick(2000, '+')).toBe(2000);
    expect(setQuickButton({}, 2, 300)).toEqual({ quickMl: [100, 200, 300, 500], toast: 'Button set to +300 ml' });
  });
  it('water sizes sheet refuses a bad value and saves good ones', () => {
    expect(validateWaterSizes({ glass: 220, cup: 5, katori: 120 })).toEqual({
      ok: false,
      toast: 'Each size must be between 10 and 2000 ml',
    });
    expect(validateWaterSizes({ glass: '220', cup: 260.4, katori: 120 })).toEqual({
      ok: true,
      sizes: { glass: 220, cup: 260, katori: 120 },
      toast: 'Water sizes saved',
    });
    expect(waterSizesLabel({ waterSizes: { glass: 220, cup: 260, katori: 120 } } as Settings)).toBe(
      'Glass 220 · Cup 260 · Katori 120',
    );
  });
  it('sound and plop', () => {
    expect(toggleSound(null)).toBe('on');
    expect(toggleSound('on')).toBe('off');
    expect(shouldPlop(100, 300, 5000, false)).toBe(true);
    expect(shouldPlop(null, 300, 5000, false)).toBe(false);
    expect(shouldPlop(100, 300, 2000, false)).toBe(false);
    expect(shouldPlop(300, 300, 5000, false)).toBe(false);
  });
  it('widget water: each tap at its own time and day (4 AM rule), plus an old-style ml at now', () => {
    const t1 = new Date(2026, 2, 10, 2, 15).getTime(); // still the 9th
    const t2 = new Date(2026, 2, 10, 9, 0).getTime();
    const r = widgetWaterEntries(100, [[t1, 200], [t2, 250.4], [0, 100], 'x', [t2, 0]], now.getTime(), () => 0.5);
    expect(r.total).toBe(550);
    expect(r.toast).toBe('Added 550 ml from your widget');
    expect(r.adds.map((a) => [a.key, a.entry.time, a.entry.text])).toEqual([
      ['2026-03-09', '02:15', 'water 200ml'],
      ['2026-03-10', '09:00', 'water 250ml'],
      ['2026-03-10', '09:05', 'water 100ml'],
    ]);
    expect(r.adds[0].entry.id.startsWith(t1 + '-w0')).toBe(true);
    expect(widgetWaterEntries(0, null, 1).toast).toBeNull();
  });
});

describe('water nudge banner', () => {
  const S: Settings = { profile: { wake: '06:30', bed: '23:00' } };
  const at = (h: number, m: number) => new Date(2026, 2, 10, h, m);
  const base = { target: 2500, settings: S, wpOn: false, past: false };
  it('hidden on a past day, with the plan on, or at night', () => {
    expect(nudge({ ...base, entries: [], now: at(10, 0), past: true })).toBeNull();
    expect(nudge({ ...base, entries: [], now: at(10, 0), wpOn: true })).toBeNull();
    expect(nudge({ ...base, entries: [], now: at(5, 0) })).toBeNull();
    expect(nudge({ ...base, entries: [], now: at(23, 45) })).toBeNull();
  });
  it('goal done', () => {
    expect(nudge({ ...base, entries: [w('1', 'water 2500ml', '09:00')], now: at(23, 45) })).toEqual({
      t: 'Water goal done',
      sub: 'Sip only when you feel thirsty.',
    });
  });
  it('meal soon', () => {
    expect(nudge({ ...base, entries: [], now: at(12, 30) })).toEqual({
      t: 'Lunch in 30 min',
      sub: 'Only small sips now, then a proper glass about 30 minutes after you eat.',
    });
  });
  it('after food', () => {
    const r = nudge({
      ...base,
      entries: [w('1', 'water 250ml', '07:00'), w('2', 'poha', '09:30', 'food')],
      now: at(10, 0),
    });
    expect(r).toEqual({ t: 'Good time for ~250 ml', sub: 'Your meal was 30 min ago. A glass now settles well.' });
    const r2 = nudge({ ...base, entries: [w('2', 'poha', '09:50', 'food')], now: at(10, 0) });
    expect(r2?.sub).toBe('Wait a few minutes after eating, then take a glass.');
  });
  it('no water yet, time for water, on track', () => {
    expect(nudge({ ...base, entries: [], now: at(10, 0) })).toEqual({
      t: 'No water yet today',
      sub: 'Start with a glass (about 250 ml).',
    });
    expect(
      nudge({
        ...base,
        entries: [w('1', 'water 250ml', '07:00')],
        now: at(10, 5),
        gap: { gap: 90, reasons: ['it is hot today'] },
      }),
    ).toEqual({
      t: 'Time for ~250 ml',
      sub: 'It is hot today. It has been 3h 05m since your last water.',
    });
    expect(nudge({ ...base, entries: [w('1', 'water 2400ml', '09:30')], now: at(10, 0) })).toEqual({
      t: 'On track',
      sub: 'Next glass around 11:00. 100 ml to go.',
    });
  });
});
