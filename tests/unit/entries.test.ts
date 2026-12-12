// Entry helpers: ids, add / edit / delete + undo, the 30-day edit limit and the "Again" chips.
import { describe, expect, it } from 'vitest';
import {
  addEntry,
  againList,
  canEdit,
  defaultEntryTime,
  getDayEntries,
  makeEntry,
  newEntryId,
  removeEntry,
  restoreEntry,
  updateEntry,
  VIEW_ONLY_MSG,
} from '../../src/lib/entries/entries';
import type { AllData } from '../../src/lib/storage/types';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';

const NOW = new Date(2026, 2, 10, 10, 30);
const K = getTodayKey(NOW);

describe('entries', () => {
  it('ids: time + "-" + 5 letters', () => {
    expect(newEntryId(1700000000000, () => 0.5)).toBe('1700000000000-i');
    expect(newEntryId(1, () => 0.123456789)).toMatch(/^1-[0-9a-z]{5}$/);
    expect(makeEntry('poha', 'food', '08:00', 5, () => 0.123456789)).toEqual({
      id: newEntryId(5, () => 0.123456789),
      text: 'poha',
      cat: 'food',
      time: '08:00',
      createdAt: 5,
    });
  });
  it('add, edit, delete and undo without changing the input', () => {
    const d0: AllData = {};
    const a = makeEntry('poha', 'food', '08:00', 1, () => 0.1);
    const b = makeEntry('tea', 'food', '09:00', 2, () => 0.2);
    const d1 = addEntry(addEntry(d0, K, a), K, b);
    expect(d0).toEqual({});
    expect(getDayEntries(d1, K).map((e) => e.text)).toEqual(['poha', 'tea']);
    const d2 = updateEntry(d1, K, a.id, { text: 'upma', time: '08:15' });
    expect(d2[K][0]).toEqual({ ...a, text: 'upma', time: '08:15' });
    expect(d1[K][0].text).toBe('poha');
    expect(updateEntry(d1, K, 'nope', { text: 'x' })).toBe(d1);
    const r = removeEntry(d2, K, a.id)!;
    expect(r.undo).toEqual({ key: K, idx: 0, entry: d2[K][0] });
    expect(getDayEntries(r.data, K).length).toBe(1);
    expect(restoreEntry(r.data, r.undo)).toEqual(d2);
    expect(removeEntry(d2, K, 'nope')).toBeNull();
    const only = removeEntry(addEntry({}, K, a), K, a.id)!;
    expect(K in only.data).toBe(false);
    expect(restoreEntry(only.data, only.undo)[K]).toEqual([a]);
    expect(getDayEntries({ [K]: 'bad' } as unknown as AllData, K)).toEqual([]);
  });
  it('30-day edit limit (4 AM day)', () => {
    expect(canEdit(K, NOW)).toBe(true);
    expect(canEdit(shiftDateKey(K, -30), NOW)).toBe(true);
    expect(canEdit(shiftDateKey(K, -31), NOW)).toBe(false);
    expect(canEdit(shiftDateKey(K, 1), NOW)).toBe(false);
    expect(canEdit('2026-3-1', NOW)).toBe(false);
    expect(canEdit(null, NOW)).toBe(false);
    // 2 AM belongs to the day before
    expect(canEdit(shiftDateKey(K, -31), new Date(2026, 2, 10, 2, 0))).toBe(true);
    expect(VIEW_ONLY_MSG).toBe('Older than 30 days: view only');
    expect(defaultEntryTime(NOW)).toBe('10:30');
  });
  it('"Again" chips: most used first, then most recent, at most 6', () => {
    const e = (text: string, cat = 'food') => ({ id: text, text, cat, time: '08:00', createdAt: 1 });
    const data: AllData = {
      [K]: [e('Tea'), e('water 250ml', 'water'), e('new')],
      [shiftDateKey(K, -1)]: [e('tea '), e('poha'), e('water 250ml', 'water')],
      [shiftDateKey(K, -2)]: [e('poha'), e('a'), e('b'), e('c'), e('')],
    };
    const l = againList(data);
    expect(l.slice(0, 3)).toEqual([
      { text: 'Tea', cat: 'food', n: 2, recent: 0 },
      { text: 'water 250ml', cat: 'water', n: 2, recent: 0 },
      { text: 'poha', cat: 'food', n: 2, recent: 1 },
    ]);
    expect(l.length).toBe(6);
    expect(l[3].text).toBe('new');
    expect(againList(data, 'water')).toEqual([{ text: 'water 250ml', cat: 'water', n: 2, recent: 0 }]);
  });
});
