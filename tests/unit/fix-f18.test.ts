import { beforeEach, describe, expect, it } from 'vitest';
import { backupNow, readBackupFile, resetBackupsForTest, weeklyBackupCheck } from '../../src/app/backup';
import { buildBackup, mergeBackup, readBackup, restoreCategories } from '../../src/lib/backup/backup';
import { isWeeklyName, userTag, weeklyName } from '../../src/lib/backup/weekly';
import type { PhoneBackupPlugin } from '../../src/lib/native/plugins';
import { KEYS } from '../../src/lib/storage/keys';
import { sanitizeData, sanitizeSettings } from '../../src/lib/storage/sanitize';
import { store } from '../../src/lib/storage/store';

describe('sanitize', () => {
  const good = { id: 'a', text: 't', time: '09:00', extra: 1 };

  it('drops only non-objects and repairs a broken time or text', () => {
    const out = sanitizeData({ d: [null, good, { text: 1, time: '' }, { text: 'x' }], bad: 5 });
    expect(out).toEqual({
      d: [good, { text: '1', time: '' }, { text: 'x', time: '00:00' }],
    });
    const same = { d: [good] };
    expect(sanitizeData(same)).toBe(same);
    expect(sanitizeData(null)).toEqual({});
  });

  it('drops broken settings items, keeps unknown fields', () => {
    const todo = { text: 'a', due: '2026-01-01', time: '', x: 2 };
    const out = sanitizeSettings({
      name: 5,
      future: { a: 1 },
      todos: [null, todo, { text: 'no due' }],
      plans: [{ title: 'p' }, { title: 'q', steps: [null, { text: 's' }] }],
      catCustom: [{ id: 'c' }, { id: 'd', name: 'D' }],
      reminders: { water: { on: true }, custom: [null, { time: '08:00' }, { time: 8 }] },
    });
    expect(out).toEqual({
      future: { a: 1 },
      todos: [todo],
      plans: [{ title: 'q', steps: [{ text: 's' }] }],
      catCustom: [{ id: 'd', name: 'D' }],
      reminders: { water: { on: true }, custom: [{ time: '08:00' }] },
    });
    const same = { todos: [todo] };
    expect(sanitizeSettings(same)).toBe(same);
  });
});

describe('restore', () => {
  it('keeps every entry field, refuses bad times, brings custom categories back', () => {
    const cat = { id: 'c_gym1', name: 'Gym', color: '#000', keywords: ['gym'] };
    const e = {
      id: 'a',
      text: 't',
      cat: cat.id,
      time: '25:99',
      createdAt: 1,
      signal: true as const,
      dose: 2,
      apart: true as const,
    };
    const imported = readBackup(buildBackup({ '2026-01-01': [e] }, new Date(), { catCustom: [cat] }));
    expect(Object.keys(imported)).toEqual(['2026-01-01']);
    const s = restoreCategories({}, imported);
    expect(s.catCustom).toEqual([cat]);
    expect(restoreCategories(s, imported)).toBe(s);
    expect(mergeBackup({}, imported, [cat.id])['2026-01-01'][0]).toEqual({ ...e, time: '00:00' });
  });
});

describe('weekly backups on a shared phone', () => {
  const files: { name: string; at: number; text: string }[] = [];
  const p: PhoneBackupPlugin = {
    async save(o) {
      files.push({ ...o, at: Date.now() });
    },
    async list() {
      return { files: files.map(({ name, at }) => ({ name, at })) };
    },
    async read(o) {
      return { text: files.find((f) => f.name === o.name)?.text };
    },
    async remove(o) {
      files.splice(
        files.findIndex((f) => f.name === o.name),
        1,
      );
    },
  };
  beforeEach(() => {
    localStorage.clear();
    resetBackupsForTest();
    files.length = 0;
    store.data = { '2026-01-01': [] };
  });

  it('tags by account, hides and never removes the other account files', async () => {
    const other = weeklyName('2026-01-01', userTag('other'));
    const old = weeklyName('2025-12-01');
    files.push({ name: other, at: Date.now(), text: 'theirs' }, { name: old, at: 1, text: 'old' });
    localStorage.setItem(KEYS.uid, 'me');
    expect(await weeklyBackupCheck(p)).toBe(true);
    for (let d = 2; d <= 6; d++) await backupNow(p, new Date(2026, 0, d, 12));
    const mine = files.filter((f) => f.name.includes(userTag('me')));
    expect(mine).toHaveLength(4);
    expect(mine.every((f) => isWeeklyName(f.name))).toBe(true);
    expect(files.map((f) => f.name)).toEqual(expect.arrayContaining([other, old]));
    expect(await readBackupFile(other, p)).toBeNull();
    expect(await readBackupFile(old, p)).toBe('old');
  });
});
