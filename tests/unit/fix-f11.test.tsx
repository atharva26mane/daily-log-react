import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ui } from '../../src/app/ui';
import { CheckinsLayer } from '../../src/features/checkins';
import { finishCheckin, restoreMeals, todayRems, windows } from '../../src/lib/checkins';
import { homeItems } from '../../src/lib/home/next';
import { nextFire } from '../../src/lib/reminders/custom';
import { mealFire } from '../../src/lib/reminders/meal';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// 12 Dec 2026 is a Saturday
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const S = (o: object = {}) => o as unknown as Settings;

describe('f11', () => {
  it('weekdays follow the 4 AM day', () => {
    // Saturday 1:00 AM reminder, seen Saturday 11 PM: rings in 2 h
    expect(nextFire({ time: '01:00', days: [6] }, at(12, 23))).toBe('in 2h');
    const s = S({ reminders: { custom: [{ id: 'a', label: 'x', time: '20:00', days: [5], on: true }] } });
    expect(todayRems(s, at(12, 1))).toHaveLength(1);
  });
  it('Home next skips reminders of other days', () => {
    const I = homeItems({
      now: at(12, 10),
      todayKey: '2026-12-12',
      todos: [],
      plan: null,
      bottle: null,
      reminders: [{ id: 'a', label: 'x', time: '20:00', days: [1], on: true }],
    });
    expect(I.timed).toEqual([]);
  });
  it('before 4 AM a meal log stays on its own day', () => {
    const data: AllData = { '2026-12-11': [{ id: 'f', cat: 'food', text: 'rice', time: '14:00', createdAt: 1 }] };
    const l = { meal: 'lunch', rel: 'after', gap: 20 } as const;
    expect(mealFire(l, data, S(), at(12, 1), 0).at).toBe(at(11, 14, 20).getTime());
    expect(mealFire(l, data, S(), at(12, 1), 1).at).toBe(at(12, 13, 20).getTime());
  });
  it('a 3:30 wake still gets the morning check-in', () => {
    const w = windows(S({ profile: { wake: '03:30' } }));
    expect(w[0].from).toBe(240);
    expect(w[0].to).toBeGreaterThan(400);
    expect(w[4]).toMatchObject({ from: 1280, to: 1560 });
  });
  it('a moved lunch is for today only', () => {
    const r = finishCheckin({
      slot: 'lunch',
      a: { time_lunch: 3 },
      done: {},
      settings: S(),
      now: at(12, 12, 30),
      wp2Available: false,
    });
    const s = S({ mealTimes: r.mealTimes, mealUndo: r.mealUndo });
    expect(restoreMeals(s, '2026-12-12')).toBeNull();
    expect(restoreMeals(s, '2026-12-13')?.mealTimes?.lunch).toBeUndefined();
    const l = { meal: 'lunch', rel: 'after', gap: 20 } as const;
    expect(mealFire(l, {}, s, at(12, 9), 1).at).toBe(at(13, 13, 20).getTime());
  });
  it('closing the deck keeps the answers', async () => {
    localStorage.clear();
    store.data = {};
    store.settings = { waterTarget: 2500 } as Settings;
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    await act(async () => root.render(<CheckinsLayer />));
    const click = (q: string) => act(async () => (document.querySelector(q) as HTMLElement).click());
    const wait = () => act(async () => new Promise((r) => setTimeout(r, 700)));
    await act(async () => ui.open('checkin', 'wake'));
    await click('[data-ck="skip"]');
    await wait();
    const card = () => document.querySelector('.ck-card[data-card]')!.getAttribute('data-card');
    const second = card();
    await click('.ck-scrim');
    await wait();
    await act(async () => ui.open('checkin', 'wake'));
    expect(card()).toBe(second);
    await act(async () => root.unmount());
    host.remove();
  }, 20000);
});
