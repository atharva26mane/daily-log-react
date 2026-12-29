import { describe, expect, it } from 'vitest';
import { gentleWaterBest, gentleWaterStreak } from '../../src/lib/insights/streaks';
import { parseWeight, sleepHours } from '../../src/lib/insights/trends';
import { freezeStreak } from '../../src/lib/track/freeze';
import { dosesOn, medRetimeEntries, medSave, toggleDose, type Med } from '../../src/lib/track/meds';
import { bedMin, nights } from '../../src/lib/track/sleepInsights';
import type { Entry } from '../../src/lib/storage/types';
import { keyToDate, shiftDateKey } from '../../src/lib/time/day';

const E = (cat: string, text: string, time: string): Entry => ({ id: text + time, cat, text, time, createdAt: 0 });
const med: Med = { id: 'm1', name: 'D', times: ['09:00'], days: [], stock: 10, low: null, on: true };

describe('fix f14', () => {
  it('a weekly habit missed two due days in a row has no streak', () => {
    const due = (k: string) => keyToDate(k).getDay() === 1;
    const done = (k: string) => k === '2026-01-05';
    expect(freezeStreak(due, done, '2026-12-29', '2026-01-05').n).toBe(0);
  });
  it('editing a ticked time keeps the tick, the stock and the entry', () => {
    const k = '2026-12-10';
    const a = toggleDose({ meds: [med] }, {}, k, 'm1', '09:00', new Date('2026-12-10T09:00'), '09:00');
    const next = { ...(a.settings.meds as Med[])[0], times: ['10:00'] };
    const data = medRetimeEntries(a.settings, a.data, next);
    const s = medSave(a.settings, next);
    expect(dosesOn(s, k)[0].at).toBeGreaterThan(0);
    const b = toggleDose(s, data, k, 'm1', '10:00', new Date(), '10:00');
    expect(b.taken).toBe(false);
    expect(b.data[k]).toEqual([]);
    expect((b.settings.meds as Med[])[0].stock).toBe(10);
  });
  it('no doses before the medicine was added', () => {
    const s = { meds: [{ ...med, created: '2026-12-10' }] };
    expect(dosesOn(s, '2026-12-09')).toEqual([]);
    expect(dosesOn(s, '2026-12-10')).toHaveLength(1);
  });
  it('a day with no water logged is unknown, not zero', () => {
    const data = { '2026-12-10': [E('sleep', 'slept 11pm woke 7am', '07:00')] };
    expect(nights(data, {}, new Date('2026-12-10T12:00'))[0].water).toBeNaN();
  });
  it('best streak counts freezes', () => {
    const data: Record<string, Entry[]> = {};
    [0, 1, 2, 4, 5].forEach((i) => (data[shiftDateKey('2026-11-02', i)] = [E('water', 'water 3000ml', '10:00')]));
    const c = { data, target: 2000 };
    const now = new Date('2026-12-10T12:00');
    expect(gentleWaterStreak(c, now).n).toBe(0);
    expect(gentleWaterBest(c, now)).toBe(5);
  });
  it('pairs last evening with this morning, never this morning with tonight', () => {
    const data = {
      '2026-12-09': [E('sleep', 'woke 6am', '06:00'), E('sleep', 'slept 11pm', '23:00')],
      '2026-12-10': [E('sleep', 'woke 6:30am', '06:35'), E('sleep', 'slept 10pm', '22:00')],
    };
    expect(sleepHours(data, '2026-12-09')).toBeNaN();
    expect(sleepHours(data, '2026-12-10')).toBe(7.5);
    expect(bedMin(data, '2026-12-10')).toBe(23 * 60);
  });
  it('a bed time noted in the morning after the wake still counts', () => {
    const data = { d: [] as Entry[], '2026-12-10': [E('sleep', 'woke 7am', '07:00'), E('sleep', 'slept 11pm', '07:05')] };
    expect(sleepHours(data, '2026-12-10')).toBe(8);
  });
  it('reads a comma decimal', () => {
    expect(parseWeight('72,5 kg')).toBe(72.5);
    expect(parseWeight('weight 72,5')).toBe(72.5);
  });
});
