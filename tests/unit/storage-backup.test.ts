import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildBackup, mergeBackup, readBackup, importConfirmText, BackupReadError } from '../../src/lib/backup/backup';
import { KEYS } from '../../src/lib/storage/keys';
import { loadData, loadSettings, store, waterTargetOf } from '../../src/lib/storage/store';
import type { AllData } from '../../src/lib/storage/types';

const fixtureText = readFileSync(resolve(__dirname, '../fixtures/sample-backup.json'), 'utf8');
const fixture = JSON.parse(fixtureText) as { version: number; exportedAt: string; data: AllData };
const CATS = ['water', 'food', 'fibre', 'gudlax', 'stool', 'medicines', 'symptoms', 'sleep', 'weight', 'notes'];

describe('storage keeps the old keys and shapes', () => {
  beforeEach(() => localStorage.clear());

  it('reads an old data object byte-for-byte', () => {
    localStorage.setItem(KEYS.data, JSON.stringify(fixture.data));
    expect(loadData()).toEqual(fixture.data);
    store.init();
    store.saveData();
    expect(JSON.parse(localStorage.getItem('daily_log_data_v1')!)).toEqual(fixture.data);
  });

  it('broken or missing values fall back like the old app', () => {
    expect(loadData()).toEqual({});
    localStorage.setItem(KEYS.data, '{oops');
    expect(loadData()).toEqual({});
    localStorage.setItem(KEYS.settings, 'null');
    expect(loadSettings()).toEqual({});
  });

  it('keeps unknown settings fields untouched', () => {
    const s = { waterTarget: 3000, futureField: { a: 1 }, todos: [] };
    localStorage.setItem(KEYS.settings, JSON.stringify(s));
    store.init();
    store.saveSettings();
    expect(JSON.parse(localStorage.getItem(KEYS.settings)!)).toEqual(s);
  });

  it('clamps the water goal 500-6000 with default 2500', () => {
    expect(waterTargetOf({})).toBe(2500);
    expect(waterTargetOf({ waterTarget: 100 })).toBe(500);
    expect(waterTargetOf({ waterTarget: 9000 })).toBe(6000);
    expect(waterTargetOf({ waterTarget: 3100 })).toBe(3100);
  });

  it('removes the old personal AI keys at start', () => {
    localStorage.setItem('daily_log_groq_key_v1', 'x');
    store.init();
    expect(localStorage.getItem('daily_log_groq_key_v1')).toBeNull();
  });
});

describe('backup file: old <-> new', () => {
  it('importing an old backup into an empty app gives identical data', () => {
    const imported = readBackup(fixtureText);
    const out = mergeBackup({}, imported, CATS);
    expect(out).toEqual(fixture.data);
  });

  it('exports in the old format and re-imports to the same data', () => {
    const text = buildBackup(fixture.data, new Date('2026-11-26T00:00:00.000Z'));
    expect(JSON.parse(text)).toEqual(fixture);
    expect(text).toBe(JSON.stringify(fixture, null, 2));
    expect(mergeBackup({}, readBackup(text), CATS)).toEqual(fixture.data);
  });

  it('merges without deleting other days and skips duplicate ids', () => {
    const base: AllData = { '2020-01-01': [{ id: 'a', text: 't', cat: 'food', time: '09:00', createdAt: 1 }] };
    const day = Object.keys(fixture.data)[0];
    const twice = mergeBackup(mergeBackup(base, readBackup(fixtureText), CATS), readBackup(fixtureText), CATS);
    expect(twice['2020-01-01']).toHaveLength(1);
    expect(twice[day]).toHaveLength(fixture.data[day].length);
  });

  it('accepts a bare day map, rejects arrays and broken JSON, keeps extra flags, maps unknown categories', () => {
    const bare = {
      '2026-01-02': [{ id: 'x', text: 'water 200ml', cat: 'water', time: '10:00', createdAt: 5, bottle: true }],
      junk: [1],
    };
    const out = mergeBackup({}, readBackup(JSON.stringify(bare)), CATS);
    expect(out['2026-01-02'][0]).toEqual({ id: 'x', text: 'water 200ml', cat: 'water', time: '10:00', createdAt: 5, bottle: true });
    expect(out.junk).toBeUndefined();
    const odd = mergeBackup({}, { '2026-01-03': [{ id: 'y', text: 'hi', cat: 'c_gone' }] }, CATS, () => 7);
    expect(odd['2026-01-03'][0]).toEqual({ id: 'y', text: 'hi', cat: 'notes', time: '00:00', createdAt: 7 });
    expect(() => readBackup('[1,2]')).toThrow(BackupReadError);
    expect(() => readBackup('{bad')).toThrow(BackupReadError);
    expect(importConfirmText({ a: 1, b: 2 })).toBe(
      'Import 2 day(s)? Matching dates will be merged without deleting other saved days.',
    );
  });
});
