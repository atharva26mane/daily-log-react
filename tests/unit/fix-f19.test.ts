import { describe, expect, it } from 'vitest';
import { followUps, morningBrief, usualNow, type BriefSource } from '../../src/lib/ai/brief';
import type { Entry } from '../../src/lib/storage/types';

const e = (cat: string, text: string, time: string): Entry => ({ id: text + time, text, cat, time, createdAt: 0 });
// Tuesday 29 Dec 2026, 1:30 pm
const now = new Date(2026, 11, 29, 13, 30);
const todo = (id: string, due: string, extra = {}) => ({
  id,
  text: id,
  when: 'today',
  due,
  time: '' as const,
  done: false,
  created: 0,
  ...extra,
});
const src: BriefSource = {
  data: {
    '2026-12-26': [e('medicines', 'Vitamin D', '09:00'), e('food', 'Dal rice', '13:00')],
    '2026-12-27': [e('medicines', 'Vitamin D', '09:10'), e('food', 'dal rice', '13:40')],
    '2026-12-28': [e('medicines', 'Vitamin D', '09:00'), e('water', '500 ml', '10:00'), e('food', 'Poha', '08:30')],
    '2026-12-29': [e('sleep', 'slept 11pm woke 6:30am', '06:30')],
  },
  settings: {
    waterTarget: 2000,
    todos: [todo('pay bill', '2026-12-28'), todo('old daily', '2026-12-28', { daily: 'd1' })],
    reminders: {
      custom: [
        { id: 'a', label: 'Walk', time: '18:00', days: [], on: true },
        { id: 'b', label: 'Sunday only', time: '10:00', days: [0], on: true },
      ],
    },
  },
};

describe('ai brief', () => {
  it('morning brief', () => {
    const b = morningBrief(now, src);
    expect(b.water.line).toBe("Yesterday's water: 500 of 2000 ml.");
    expect(b.sleep?.hours).toBe(7.5);
    expect(b.todos.map((t) => t.id)).toEqual(['pay bill']);
    expect(b.reminders).toEqual([{ id: 'a', label: 'Walk', time: '6:00 pm' }]);
  });
  it('follow ups, and before 4 AM it is still the day before', () => {
    expect(followUps(now, src).map((f) => f.text)).toEqual([
      'I took Vitamin D',
      'What is left on my to-do list?',
      "I want to add yesterday's dinner",
    ]);
    expect(morningBrief(new Date(2026, 11, 30, 2, 0), src).water.ml).toBe(500);
  });
  it('usual food around now', () => {
    expect(usualNow(now, src)).toEqual([{ text: 'dal rice', days: 2 }]);
  });
  it('empty app gives no chips', () => {
    expect(followUps(now, { data: {}, settings: {} })).toEqual([]);
  });
});
