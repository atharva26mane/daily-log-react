// Counters across two phones, backup and sanitising.
import { describe, expect, it } from 'vitest';
import { buildBackup, readBackup, restoreCategories } from '../../src/lib/backup/backup';
import { sanitizeSettings } from '../../src/lib/storage/sanitize';
import type { Settings } from '../../src/lib/storage/types';
import { mergeFrom, trackDeletes } from '../../src/lib/sync/merge';
import {
  addTap,
  counterRemove,
  counters,
  counterSave,
  countLog,
  markCounts,
  undoTap,
} from '../../src/lib/track/counters';

const DAY = '2026-12-30';
/** A change on one phone, with its tombstones, as the store's commit does it. */
let clock = 1000;
function change(s: Settings, fn: (s: Settings) => Settings): Settings {
  const next = fn(s);
  const tombs = trackDeletes({ data: {}, settings: s }, { data: {}, settings: next }, (clock += 1000));
  return tombs ? { ...next, tombs } : next;
}
const merge = (local: Settings, cloud: Settings) =>
  mergeFrom({ data: {}, settings: local }, { data: {}, settings: cloud, updated_at: 'x' }).settings;

const start = () => {
  const s = change({}, (x) => counterSave(x, { name: 'Words', look: 'slate', marks: ['Stopped', 'Out'] }, DAY));
  const c = counters(s)[0];
  return { s, c, a: c.marks[0].id, b: c.marks[1].id };
};
const total = (s: Settings) => (countLog(s)[DAY] || []).length;

describe('counters across two phones', () => {
  it('keeps the taps of both, once each', () => {
    const { s, c, a, b } = start();
    const p = change(s, (x) => addTap(x, c.id, a, DAY, 1));
    const q = change(s, (x) => addTap(x, c.id, b, DAY, 2));
    const m = merge(p, q);
    expect(markCounts(m, c, DAY)).toEqual([1, 1]);
    expect(markCounts(merge(m, q), c, DAY)).toEqual([1, 1]);
  });

  it('an undone tap stays undone', () => {
    const { s, c, a } = start();
    const both = change(
      change(s, (x) => addTap(x, c.id, a, DAY, 1)),
      (x) => addTap(x, c.id, a, DAY, 2),
    );
    const p = change(both, (x) => undoTap(x, c.id, DAY));
    expect(total(merge(p, both))).toBe(1);
    expect(total(merge(both, p))).toBe(1);
  });

  it('a deleted counter stays deleted, without a tombstone per tap', () => {
    const { s, c, a } = start();
    let both = s;
    for (let i = 0; i < 20; i++) both = change(both, (x) => addTap(x, c.id, a, DAY, i));
    const p = change(both, (x) => counterRemove(x, c.id));
    expect(Object.keys(p.tombs as object)).toEqual(['cn:' + c.id]);
    const q = change(both, (x) => addTap(x, c.id, a, DAY, 99));
    for (const m of [merge(p, q), merge(q, p)]) {
      expect(counters(m)).toEqual([]);
      expect(total(m)).toBe(0);
    }
  });

  it('the newest edit wins, and keeps a mark that was tapped on the other phone', () => {
    const { s, c, a, b } = start();
    let p = change(s, (x) =>
      counterSave(x, { name: 'Words', look: 'slate', marks: ['Stopped', 'Out', 'Almost'] }, DAY, c.id),
    );
    const added = counters(p)[0].marks[2].id;
    p = change(p, (x) => addTap(x, c.id, added, DAY, 1));
    const q = change(s, (x) =>
      counterSave(x, { name: 'Swearing', look: 'tune', marks: ['Stopped', 'Out'] }, DAY, c.id),
    );
    const newer = { ...q, counters: [{ ...counters(q)[0], at: counters(p)[0].at! + 5 }] };
    for (const m of [merge(p, newer), merge(newer, p)]) {
      const got = counters(m)[0];
      expect(got.name).toBe('Swearing');
      expect(got.marks.map((x) => x.id)).toEqual([a, b, added]);
      expect(got.marks.map((x) => x.tone)).toEqual([0, 1, 2]);
    }
  });

  it('a removed mark stays removed, even with taps', () => {
    const { s, c, a, b } = start();
    const both = change(s, (x) => addTap(x, c.id, b, DAY, 1));
    const p = change(both, (x) => counterSave(x, { name: 'Words', look: 'slate', marks: ['Stopped'] }, DAY, c.id));
    expect(counters(merge(p, both))[0].marks.map((x) => x.id)).toEqual([a]);
    expect(counters(merge(both, p))[0].marks.map((x) => x.id)).toEqual([a]);
  });

  it('many undone taps do not push out other deletes', () => {
    const tombs: Record<string, number> = { 'e:old': 1 };
    for (let i = 0; i < 900; i++) tombs['k:c:t' + i] = 10 + i;
    const out = merge({ tombs }, {}).tombs as Record<string, number>;
    expect(out['e:old']).toBe(1);
    expect(Object.keys(out)).toHaveLength(301);
  });
});

describe('counters in backup and sanitising', () => {
  it('goes out and comes back, also after a delete', () => {
    const { s, c, a } = start();
    const full = change(s, (x) => addTap(x, c.id, a, DAY, 1));
    const file = readBackup(buildBackup({}, new Date(), full));
    expect(Object.keys(file)).toEqual([]);
    const back = restoreCategories({}, file);
    expect(counters(back)).toEqual(counters(full));
    expect(countLog(back)).toEqual(countLog(full));
    expect(restoreCategories(back, file)).toBe(back);
    const deleted = change(full, (x) => counterRemove(x, c.id));
    const restored = change(deleted, (x) => restoreCategories(x, file));
    expect(total(merge(restored, deleted))).toBe(1);
    expect(counters(merge(restored, deleted))).toHaveLength(1);
  });

  it('drops only broken items and keeps a clean object as it is', () => {
    const { s, c, a } = start();
    const good = addTap(s, c.id, a, DAY, 1);
    expect(sanitizeSettings(good)).toBe(good);
    const bad = sanitizeSettings({
      counters: [null, { id: 'x' }, { id: 'c', name: 'N', look: '?', marks: [null, { id: 'm', label: 'L' }] }],
      countLog: { [DAY]: [null, { i: 't', c: 'c', m: 'm', t: 1 }, { i: 'u' }], other: 5 },
    });
    expect(bad.counters).toEqual([{ id: 'c', name: 'N', look: 'slate', marks: [{ id: 'm', label: 'L', tone: 0 }] }]);
    expect(bad.countLog).toEqual({ [DAY]: [{ i: 't', c: 'c', m: 'm', t: 1 }] });
    expect(sanitizeSettings({ countLog: 'no', counters: 3 })).toEqual({});
  });

  it('a heavy year: size of the two keys', () => {
    const { s, c, a } = start();
    const one = addTap(s, c.id, a, DAY, Date.now());
    const bytes = JSON.stringify(countLog(one)[DAY][0]).length + 1;
    console.log('bytes per tap', bytes, 'per year at 50/day', bytes * 50 * 365);
    expect(bytes).toBeLessThan(90);
  });
});
