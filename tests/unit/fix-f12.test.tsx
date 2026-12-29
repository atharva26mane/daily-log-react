import { describe, expect, it } from 'vitest';
import { formatDayForCopy, formatWaterEntryForCopy } from '../../src/lib/copy/dayCopy';
import { restoreEntry, retickDose, untickDose, updateEntry } from '../../src/lib/entries/entries';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';

const e = (over: Partial<Entry>): Entry => ({ id: 'a', text: 'x', cat: 'food', time: '08:00', createdAt: 1, ...over });
const D = '2026-12-10';

describe('f12 fixes', () => {
  it('editing the words drops caf and reads sleep again', () => {
    const d: AllData = { [D]: [e({ text: 'Coffee', caf: 'coffee' })] };
    expect(updateEntry(d, D, 'a', { time: '09:00' })[D][0].caf).toBe('coffee');
    expect(updateEntry(d, D, 'a', { text: 'juice' })[D][0].caf).toBeUndefined();
    const sleep = { bed: '23:00', wake: '07:00', hours: 8, quality: null, src: 'welcome' };
    const s: AllData = { [D]: [e({ cat: 'sleep', text: 'slept 23:00, woke 07:00', sleep })] };
    expect(updateEntry(s, D, 'a', { text: 'slept 01:00, woke 07:30' })[D][0].sleep).toMatchObject({ hours: 6.5 });
    expect(updateEntry(s, D, 'a', { text: 'nap' })[D][0].sleep).toBeUndefined();
  });
  it('does not restore an id twice', () => {
    const d: AllData = { [D]: [e({})] };
    expect(restoreEntry(d, { key: D, idx: 0, entry: e({}) })).toBe(d);
  });
  it('unticks and reticks a dose', () => {
    const s = { meds: [{ id: 'm1', stock: 4 }], medLog: { [D]: { 'm1@09:00': 5 } } } as unknown as Settings;
    const dose = e({ dose: 'm1@09:00' });
    const u = untickDose(s, D, dose)!;
    expect(u.settings.medLog).toEqual({});
    expect(u.settings.meds).toEqual([{ id: 'm1', stock: 5 }]);
    expect(retickDose(u.settings, D, dose, u.at)).toEqual(s);
  });
  it('copy keeps other scripts, small counts and unknown categories', () => {
    const ml = () => 300;
    expect(formatWaterEntryForCopy({ text: '300ml नींबू water', time: '09:00' }, ml)).toBe('300ml (नींबू) 09:00');
    expect(formatWaterEntryForCopy({ text: '300ml water 2 lemons B12', time: '09:00' }, ml)).toBe(
      '300ml (2 lemons b12) 09:00',
    );
    const out = formatDayForCopy({ [D]: [e({ cat: 'gone' })] }, D, new Date('2026-12-12T10:00:00'), {
      waterMl: ml,
      waterTotal: () => 0,
      cats: [],
      goal: 1,
    });
    expect(out).toContain('OTHER: 08:00 x');
  });
});
