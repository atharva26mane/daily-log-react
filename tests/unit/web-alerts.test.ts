// Wiring of the website alerts schedule in src/app/native.ts: store changes, schedSoon(), visibility, alerts on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cloud } from '../../src/app/cloud';
import { schedSoon, startWebAlerts, webAlertsOn } from '../../src/app/native';
import { WEB_SCHED_DEBOUNCE_MS } from '../../src/lib/reminders/webSchedule';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import { fakeDb } from './fake-sched-db';

let stop: () => void = () => {};
let f: ReturnType<typeof fakeDb>;
const setHidden = (h: boolean) => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 12, 10, 18));
  localStorage.clear();
  localStorage.setItem(KEYS.push, '1');
  f = fakeDb();
  vi.spyOn(cloud, 'client').mockReturnValue(f.db as unknown as SupabaseClient);
  cloud.me = { uid: 'u1', email: 'a@b.c', name: 'A', status: 'approved', ai: false, admin: false };
  stop = startWebAlerts();
});
afterEach(() => {
  stop();
  cloud.me = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('startWebAlerts', () => {
  it('a store change sends the schedule 4 s later, once', async () => {
    store.emit();
    store.emit();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS - 1);
    expect(f.calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.calls[0].op).toBe('delete');
    expect(f.calls[0].eq).toEqual([
      ['user_id', 'u1'],
      ['kind', 'sched'],
      ['sent', false],
    ]);
    const n = f.calls.length;
    store.emit();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(f.calls.length).toBe(n); // same schedule: skipped
  });

  it('the exported schedSoon() reaches the website schedule and sends even when unchanged', async () => {
    store.emit();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    const n = f.calls.length;
    schedSoon();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(f.calls.length).toBe(n * 2);
  });

  it('hidden sends at once; webAlertsOn sends at once even when unchanged', async () => {
    setHidden(true);
    await vi.advanceTimersByTimeAsync(0);
    const n = f.calls.length;
    expect(n).toBeGreaterThan(0);
    await webAlertsOn();
    expect(f.calls.length).toBe(n * 2);
    setHidden(false);
  });

  it('alerts off here or not approved: nothing', async () => {
    localStorage.removeItem(KEYS.push);
    schedSoon();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    localStorage.setItem(KEYS.push, '1');
    cloud.me = { ...cloud.me!, status: 'pending' };
    schedSoon();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(f.calls).toEqual([]);
  });

  it('after stop nothing more is sent', async () => {
    stop();
    stop = () => {};
    store.emit();
    schedSoon();
    await vi.advanceTimersByTimeAsync(WEB_SCHED_DEBOUNCE_MS);
    expect(f.calls).toEqual([]);
  });
});
