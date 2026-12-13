// Medicine dose alerts (ask E, Part B #3), the tap that opens Medicines, and the gentle water streak (#8).
import { describe, expect, it } from 'vitest';
import { buildSchedule } from '../../src/lib/reminders';
import { tagAlerts } from '../../src/lib/reminders/alerts';
import { resolveGo } from '../../src/lib/home/router';
import { gentleWaterStreak } from '../../src/lib/insights';
import type { AllData, Settings } from '../../src/lib/storage/types';
import type { Med } from '../../src/lib/track/meds';

const at = (h: number, m = 0, d = 13) => new Date(2026, 11, d, h, m, 0, 0);
const ms = (h: number, m = 0, d = 13) => at(h, m, d).getTime();
const D: Med = {
  id: 'd1',
  name: 'Vitamin D',
  dose: '1 tablet',
  times: ['09:00', '21:00'],
  days: [],
  stock: 3,
  low: 5,
  on: true,
};
const S = (m: Med[] = [D], extra: Partial<Settings> = {}) => ({ meds: m, ...extra }) as unknown as Settings;
const medItems = (s: Settings, now: Date) =>
  buildSchedule({ now, settings: s, data: {}, ctx: { wake: 390 } as never }).filter((x) => /^m/.test(String(x.tag)));

describe('medicine alerts', () => {
  it('sets each dose at its time, with the dose and a running low note', () => {
    const l = medItems(S(), at(8));
    // only the next 24 hours: tomorrow's 9:00 comes on a later rebuild (or the phone's daily repeat)
    expect(l.map((x) => [x.at, x.tag])).toEqual([
      [ms(9), 'md1-0900'],
      [ms(21), 'md1-2100'],
    ]);
    expect(medItems(S(), at(10)).map((x) => x.at)).toEqual([ms(21), ms(9, 0, 14)]);
    expect(l[0]).toMatchObject({ title: 'Vitamin D', body: '1 tablet, your dose for 09:00. Running low: 3 left.' });
    expect(l[0].once).toBe('md1-0900@2026-12-13');
  });
  it('a dose ticked early is not rung that day', () => {
    const s = S([D], { medLog: { '2026-12-13': { 'd1@09:00': ms(8, 30) } } } as never);
    expect(medItems(s, at(8, 31)).map((x) => x.at)).toEqual([ms(21)]);
  });
  it('only on its days, and not when switched off', () => {
    // Dec 13 2026 is a Sunday (0); Dec 14 a Monday (1)
    expect(medItems(S([{ ...D, days: [1] }]), at(10)).map((x) => x.at)).toEqual([ms(9, 0, 14)]);
    expect(medItems(S([{ ...D, on: false }]), at(8))).toEqual([]);
  });
  it('a new time or name gives a new source, so the phone sets it again', () => {
    const a = medItems(S(), at(8))[0].src;
    const b = medItems(S([{ ...D, name: 'Vit D3' }]), at(8))[0].src;
    expect(a).not.toBe(b);
  });
  it('a tap on a dose alert opens Medicines', () => {
    const l = tagAlerts(medItems(S(), at(8)), S(), at(8));
    expect(l[0].al.go).toBe('meds');
    expect(resolveGo('meds', {} as never)).toEqual({ closeAll: true, open: 'meds' });
    expect(resolveGo('habits', {} as never)).toEqual({ closeAll: true, open: 'habits' });
    // the Today widget opens Home
    expect(resolveGo('home', {} as never)).toEqual({ closeAll: true, open: 'home' });
  });
});

describe('gentle water streak', () => {
  const w = (ml: number) => [{ id: 'w' + ml, text: 'water ' + ml + ' ml', cat: 'water', time: '10:00', createdAt: 1 }];
  const c = (data: AllData) => ({ data, target: 2000 });
  it('one missed day in a week keeps the run, a second one ends it', () => {
    const data: AllData = {
      '2026-12-09': w(2000),
      '2026-12-10': w(2000),
      '2026-12-11': w(100),
      '2026-12-12': w(2000),
      '2026-12-13': w(2000),
    };
    expect(gentleWaterStreak(c(data), at(20))).toEqual({ n: 4, frozen: ['2026-12-11'] });
    expect(gentleWaterStreak(c({ ...data, '2026-12-10': w(0) }), at(20)).n).toBe(2);
  });
  it('nothing logged is 0', () => {
    expect(gentleWaterStreak(c({}), at(20))).toEqual({ n: 0, frozen: [] });
  });
});
