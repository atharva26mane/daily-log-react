// The pull-down "Your day" timeline on the Water tab. New tests (no old test file covers it).
import { describe, expect, it } from 'vitest';
import type { CustomReminder, Entry, Todo } from '../../src/lib/storage/types';
import { DAY_EMPTY, dayList, dayRows, daySummary, pullHint } from '../../src/lib/water/dayTimeline';

const e = (id: string, text: string, cat: string, time: string): Entry => ({ id, text, cat, time, createdAt: 1 });

describe('Your day timeline', () => {
  const rows = dayRows({
    key: '2026-03-10',
    entries: [
      e('2', 'poha', 'food', '09:00'),
      e('1', 'water 250ml', 'water', '07:00'),
      e('3', 'late tea', 'food', '01:30'),
    ],
    planUpcoming: [
      { at: 630, amt: 40, kind: 'sip', label: 'Sip' },
      { at: 750, amt: 150, kind: 'pre', label: 'Before lunch' },
      { at: 770, amt: 0, kind: 'sip', label: 'Sip' },
    ],
    todos: [
      { id: 't1', text: 'Call mom', due: '2026-03-10', time: '18:00', done: false } as unknown as Todo,
      { id: 't2', text: 'Later', due: '2026-03-11', time: '18:00', done: false } as unknown as Todo,
      { id: 't3', text: 'Done one', due: '2026-03-10', time: '19:00', done: true } as unknown as Todo,
    ],
    reminders: [
      { id: 'r1', label: 'Pills', time: '21:00', days: [], on: true } as unknown as CustomReminder,
      { id: 'r2', label: 'Past', time: '08:00', days: [], on: true } as unknown as CustomReminder,
      { id: 'r3', label: 'Off', time: '22:00', days: [], on: false } as unknown as CustomReminder,
    ],
    nowMin: 600,
  });
  it('rows in day order: entries, planned drinks, open to-dos and later reminders', () => {
    expect(rows.map((r) => [r.m, r.kind, r.text])).toEqual([
      [420, 'water', 'water 250ml'],
      [540, 'food', 'poha'],
      [630, 'plan', 'Drink 40 ml'],
      [750, 'plan', 'Drink 150 ml (before lunch)'],
      [1080, 'todo', 'Call mom'],
      [1260, 'rem', 'Pills'],
      [1530, 'food', 'late tea'],
    ]);
  });
  it('the Now row goes before the first later row', () => {
    const list = dayList(rows, 600, (id) => ({ water: 'Water', food: 'Food' })[id]);
    expect(list[2]).toEqual({ now: true, time: '10:00' });
    expect(list[0]).toMatchObject({ label: 'Water', later: false, time: '07:00' });
    expect(list[3]).toMatchObject({ label: 'Planned', later: true });
    expect(list.find((x) => !x.now && x.kind === 'todo')).toMatchObject({ label: 'To-do' });
    expect(list.find((x) => !x.now && x.kind === 'rem')).toMatchObject({ label: 'Reminder' });
  });
  it('Now at the end when nothing is later; empty when there are no rows', () => {
    const list = dayList([{ m: 420, kind: 'mood', text: 'ok', done: true }], 600, () => undefined);
    expect(list).toEqual([
      { now: false, time: '07:00', label: 'mood', text: 'ok', later: false, kind: 'mood' },
      { now: true, time: '10:00' },
    ]);
    expect(dayList([], 600, () => undefined)).toEqual([]);
    expect(DAY_EMPTY).toBe('Nothing yet today. Your day will show up here as you log.');
  });
  it('summary and pull hint', () => {
    expect(daySummary(1200, 2500, 6)).toBe('1,200 of 2,500 ml water, 6 things logged');
    expect(pullHint(120)).toBe('Pull to see your day');
    expect(pullHint(121)).toBe('Let go to see your day');
  });
});
