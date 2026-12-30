import { beforeEach, describe, expect, it } from 'vitest';
import { deleteCounter, tapMark } from '../../src/features/counts/actions';
import { placeLines } from '../../src/features/more/lines';
import { clearToasts } from '../../src/components/kit';
import { countLog, counters, counterSave, markCounts } from '../../src/lib/track/counters';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';

const make = () => {
  store.settings = counterSave({}, { name: 'Bad words', look: 'slate', marks: ['Stopped', 'Out'] }, getTodayKey());
  return counters(store.settings)[0];
};
const line = () =>
  placeLines({
    data: {},
    settings: store.settings,
    goal: 2000,
    now: new Date(),
    member: false,
    snippets: { ready: false, groups: 0, loaded: false, unseen: 0 },
  }).counts;

beforeEach(() => {
  store.data = {};
  store.settings = {};
  clearToasts();
});

describe('counter actions', () => {
  it('a tap saves on today and its own undo takes back just that one', () => {
    const c = make();
    expect(line()).toBe('Nothing marked today');
    const first = tapMark(c.id, 0)!;
    tapMark(c.id, 1);
    expect(line()).toBe('2 marked today');
    first();
    first();
    expect(markCounts(store.settings, c, getTodayKey())).toEqual([0, 1]);
  });

  it('delete removes the counter and its marks', () => {
    const c = make();
    tapMark(c.id, 0);
    deleteCounter(c.id);
    expect(counters(store.settings)).toEqual([]);
    expect(countLog(store.settings)).toEqual({});
    expect(line()).toBe('None added yet');
  });
});
