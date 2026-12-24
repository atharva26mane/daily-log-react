// The phone side of the page (src/app/native.ts) with fake plugins: widget push only when changed, widget water into
// the 4 AM day, the screenshot block, wp2 level gate + signals + plan reminders to the phone, the LocalNotifications
// schedule (dedupe, alerts flag, channels, tap -> go), the Settings switch and test alert.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createNative,
  currentSchedule,
  nativeAlertsOn,
  nativeTestAlert,
  schedSoon,
  SCHED_DEBOUNCE_MS,
  SCHED_FIRST_MS,
  startNative,
  TEST_ALERT_ID,
  REMINDER_CHANNELS,
  WATER_CHANNELS,
  type NativeDeps,
  type Notes,
  PHONE_TAKE_EVERY_MS,
} from '../../src/app/native';
import { widgetBridge, wp2Bridge, type PhoneSetupPlugin } from '../../src/lib/native/plugins';
import { PUSH_TOASTS } from '../../src/lib/reminders/push';
import { store } from '../../src/lib/storage/store';
import type { Settings } from '../../src/lib/storage/types';

const T0 = new Date(2026, 2, 10, 9, 0, 0); // Tue 10 Mar 2026, 09:00
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
async function tick(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  await flush();
}

function fakeWidget(pending: { ml?: number; list?: string } = { ml: 0, list: '[]' }) {
  return {
    update: vi.fn<(o: { json: string }) => Promise<void>>(async () => {}),
    takePending: vi.fn(async () => {
      const r = pending;
      pending = { ml: 0, list: '[]' };
      return r;
    }),
    info: vi.fn(async () => ({ level: 4 })),
    secure: vi.fn<(o: { on: boolean }) => Promise<void>>(async () => {}),
  };
}
function fakeWp2(level = 4, signals = '[]') {
  return {
    info: vi.fn(async () => ({ level, snoozeMin: 15 })),
    setReminders: vi.fn<(o: { json: string }) => Promise<void>>(async () => {}),
    update: vi.fn<(o: { json: string }) => Promise<void>>(async () => {}),
    takeSignals: vi.fn(async () => {
      const r = { list: signals };
      signals = '[]';
      return r;
    }),
  };
}
function fakeNotes(o: { display?: string; exact?: string; pending?: number[] } = {}) {
  let tap: ((e: unknown) => void) | null = null;
  const n = {
    getPending: vi.fn(async () => ({ notifications: (o.pending || []).map((id) => ({ id, title: '', body: '' })) })),
    cancel: vi.fn(async () => {}),
    schedule: vi.fn<(o: { notifications: Record<string, unknown>[] }) => Promise<{ notifications: [] }>>(async () => ({
      notifications: [],
    })),
    createChannel: vi.fn<(c: unknown) => Promise<void>>(async () => {}),
    checkPermissions: vi.fn(async () => ({ display: o.display || 'granted' })),
    requestPermissions: vi.fn(async () => ({ display: o.display || 'granted' })),
    checkExactNotificationSetting: vi.fn(async () => ({ exact_alarm: o.exact || 'granted' })),
    changeExactNotificationSetting: vi.fn(async () => ({ exact_alarm: 'granted' })),
    addListener: vi.fn(async (_ev: string, f: (e: unknown) => void) => {
      tap = f;
      return { remove: async () => {} };
    }),
  };
  return { n, tapWith: (e: unknown) => tap && tap(e) };
}

let toasts: string[];
let gone: string[];
function deps(p: Partial<NativeDeps>): NativeDeps {
  return {
    widget: null,
    wp2: null,
    notes: null,
    go: (t) => gone.push(t),
    toast: (m) => toasts.push(m),
    unseenSnippets: () => 2,
    rand3: () => 'abc',
    askGeo: async () => {},
    ...p,
  };
}
const rem = (id: string, time: string) => ({ id, label: 'Pills ' + id, time, days: [], on: true });
const quiet: Settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [] } };

let stop: (() => void) | null = null;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  localStorage.clear();
  store.data = {};
  store.settings = { ...quiet };
  toasts = [];
  gone = [];
  document.body.innerHTML = '';
});
afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
});

describe('home-screen widgets (WidgetBridge)', () => {
  it('takes widget water into the 4 AM day, toasts, and pushes the summary once', async () => {
    const at = new Date(2026, 2, 10, 2, 30).getTime(); // 02:30 belongs to the day before (4 AM rule)
    const w = fakeWidget({ ml: 0, list: JSON.stringify([[at, 250]]) });
    stop = createNative(deps({ widget: w })).start();
    await tick(1500);
    expect(w.takePending).toHaveBeenCalledTimes(1);
    expect(store.data['2026-03-09']).toEqual([
      { id: at + '-w0abc', text: 'water 250ml', cat: 'water', time: '02:30', createdAt: at },
    ]);
    expect(toasts).toEqual(['Added 250 ml from your widget']);
    await tick(800);
    const sent = w.update.mock.calls.map((c) => JSON.parse(c[0].json));
    expect(sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ day: '2026-03-10', waterMl: 0, goal: 2500, snippets: 2, todos: [] });
    // the 60 s timer finds nothing new: no second send
    await tick(61000);
    expect(w.update).toHaveBeenCalledTimes(1);
    // a change is sent 800 ms later
    store.data = { '2026-03-10': [{ id: 'x', text: 'water 300ml', cat: 'water', time: '08:00', createdAt: 1 }] };
    store.saveData();
    await tick(799);
    expect(w.update).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(JSON.parse(w.update.mock.calls[1][0].json).waterMl).toBe(300);
  });

  it('hidden page pushes at once; visible again takes widget water', async () => {
    const w = fakeWidget();
    stop = createNative(deps({ widget: w })).start();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(w.update).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    await flush();
    expect(w.takePending).toHaveBeenCalledTimes(1);
  });

  it('blocks screenshots only while the snippet viewer shows, calling the phone only on a change', async () => {
    const w = fakeWidget();
    const v = document.createElement('div');
    v.id = 'sn-view';
    v.hidden = true;
    document.body.appendChild(v);
    stop = createNative(deps({ widget: w })).start();
    await tick(1200);
    expect(w.secure).not.toHaveBeenCalled();
    v.hidden = false;
    await tick(400);
    await tick(400);
    expect(w.secure.mock.calls).toEqual([[{ on: true }]]);
    v.hidden = true;
    await tick(400);
    expect(w.secure.mock.calls).toEqual([[{ on: true }], [{ on: false }]]);
  });

  it('asks for notifications 2.5 s after start when not granted', async () => {
    const w = fakeWidget();
    const { n } = fakeNotes({ display: 'prompt' });
    const geo = vi.fn(async () => {});
    stop = createNative(deps({ widget: w, notes: n as unknown as Notes, askGeo: geo })).start();
    await tick(2499);
    expect(n.requestPermissions).not.toHaveBeenCalled();
    await tick(1);
    expect(n.requestPermissions).toHaveBeenCalledTimes(1);
    expect(geo).toHaveBeenCalledTimes(1);
  });
});

describe('water plan v2 on the phone (Wp2Bridge)', () => {
  it('level 3 app: never called beyond info()', async () => {
    const p = fakeWp2(3);
    const api = createNative(deps({ wp2: p }));
    stop = api.start();
    await tick(35000);
    expect(p.info).toHaveBeenCalledTimes(1);
    expect(p.takeSignals).not.toHaveBeenCalled();
    expect(p.update).not.toHaveBeenCalled();
    expect(api.wp2IsReady()).toBe(false);
  });

  it('level 4: takes widget signals into settings and pushes the summary only when changed', async () => {
    const at = T0.getTime() - 10 * 60000;
    const p = fakeWp2(4, JSON.stringify([[at, 'urine', 3]]));
    const api = createNative(deps({ wp2: p }));
    stop = api.start();
    await tick(1200);
    expect(api.wp2IsReady()).toBe(true);
    expect(store.settings.wp2?.sig).toEqual([{ kind: 'urine', v: 3, at }]);
    expect(p.update).toHaveBeenCalledTimes(1);
    expect(p.update.mock.calls[0][0].json).toBe('{}'); // plan off (no wake / sleep times)
    await tick(30000);
    // the start, the 30 s check and the 5 s checks while the app is in front (live updates)
    expect(p.takeSignals).toHaveBeenCalledTimes(2 + 6);
    expect(p.update).toHaveBeenCalledTimes(1);
  });

  it('a signal from the widget while the app is in front shows within 5 seconds', async () => {
    const p = fakeWp2(4, '[]');
    const api = createNative(deps({ wp2: p }));
    stop = api.start();
    await tick(1200);
    const at = T0.getTime() + 1000;
    p.takeSignals.mockResolvedValueOnce({ list: JSON.stringify([[at, 'urine', 2]]) });
    await tick(PHONE_TAKE_EVERY_MS);
    expect(store.settings.wp2?.sig).toEqual([{ kind: 'urine', v: 2, at }]);
  });
});

describe('alerts scheduled on the phone (LocalNotifications)', () => {
  it('first schedule after 3 + 4 s: clears pending, sends custom reminders with the screen to open', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes({ pending: [3, 4] });
    stop = createNative(deps({ notes: n as unknown as Notes })).start();
    await tick(SCHED_FIRST_MS + SCHED_DEBOUNCE_MS - 1);
    expect(n.schedule).not.toHaveBeenCalled();
    await tick(1);
    expect(n.cancel).toHaveBeenCalledWith({ notifications: [{ id: 3 }, { id: 4 }] });
    const list = n.schedule.mock.calls[0][0].notifications;
    expect(list.map((x) => [x.id, x.title, x.body, (x.extra as { go: string }).go])).toEqual([
      [1, 'Pills 1a', 'Your reminder for 18:00', 'reminders'], // tomorrow's 18:00 is past the 30 h horizon
    ]);
    expect((list[0].schedule as { at: Date; allowWhileIdle: boolean }).at.getTime()).toBe(
      new Date(2026, 2, 10, 18, 0).getTime(),
    );
    expect((list[0].schedule as { allowWhileIdle: boolean }).allowWhileIdle).toBe(true);
    expect(list[0].channelId).toBe('reminders'); // high, with vibration
    expect(n.createChannel.mock.calls.map((c) => c[0])).toEqual(WATER_CHANNELS.concat(REMINDER_CHANNELS));
  });

  it('your own reminders still buzz on silent: their times go to the phone, cleared when alerts are off', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes({ pending: [] });
    const setup = { setBuzz: vi.fn((o: { json: string }) => Promise.resolve(void o)) };
    stop = createNative(deps({ notes: n as unknown as Notes, setup: setup as unknown as PhoneSetupPlugin })).start();
    await tick(SCHED_FIRST_MS + SCHED_DEBOUNCE_MS);
    expect(setup.setBuzz).toHaveBeenCalledTimes(1);
    expect(JSON.parse(setup.setBuzz.mock.calls[0][0].json)).toEqual([new Date(2026, 2, 10, 18, 0).getTime()]);
    stop();
    localStorage.removeItem('daily_log_push_v1');
    stop = createNative(deps({ notes: n as unknown as Notes, setup: setup as unknown as PhoneSetupPlugin })).start();
    await tick(SCHED_FIRST_MS + SCHED_DEBOUNCE_MS);
    expect(JSON.parse(setup.setBuzz.mock.calls[1][0].json)).toEqual([]);
  });

  it('a change with the same schedule is skipped; schedSoon forces a resend', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes();
    const api = createNative(deps({ notes: n as unknown as Notes }));
    stop = api.start();
    await tick(7000);
    expect(n.schedule).toHaveBeenCalledTimes(1);
    store.saveSettings(); // same reminders
    await tick(4000);
    expect(n.schedule).toHaveBeenCalledTimes(1);
    api.schedSoon();
    await tick(4000);
    expect(n.schedule).toHaveBeenCalledTimes(2);
  });

  it('alerts off on this phone: cancels everything and schedules nothing', async () => {
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes({ pending: [1] });
    const p = fakeWp2(4);
    stop = createNative(deps({ notes: n as unknown as Notes, wp2: p })).start();
    await tick(8000);
    expect(n.cancel).toHaveBeenCalled();
    expect(n.schedule).not.toHaveBeenCalled();
    expect(p.setReminders).toHaveBeenCalledWith({ json: '[]' });
  });

  it('plan reminders (wp2 on) go to the phone, the rest stay with the notification plugin', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    store.settings = {
      profile: { wake: '07:00', bed: '23:00' },
      reminders: { water: { on: true, mode: 'smart' }, custom: [rem('1a', '18:00')] },
    };
    const plan = currentSchedule(new Date());
    expect(plan.some((x) => x.wp2)).toBe(true);
    const { n } = fakeNotes();
    const p = fakeWp2(4);
    stop = createNative(deps({ notes: n as unknown as Notes, wp2: p })).start();
    await tick(8000);
    const toPhone = JSON.parse(p.setReminders.mock.calls[p.setReminders.mock.calls.length - 1][0].json);
    expect(toPhone.length).toBe(plan.filter((x) => x.wp2).length);
    expect(Object.keys(toPhone[0]).sort()).toEqual(['at', 'body', 'end', 'id', 'ml', 'title']);
    expect(toPhone[0].id).toBe(Math.floor(toPhone[0].at / 60000) % 2000000000);
    const local = n.schedule.mock.calls[n.schedule.mock.calls.length - 1][0].notifications;
    expect(local.every((x) => x.title === 'Pills 1a')).toBe(true);
  });

  it('level 6: every reminder goes to the phone with its source and the live list', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes();
    const p = fakeWp2(6);
    stop = createNative(deps({ notes: n as unknown as Notes, wp2: p })).start();
    await tick(8000);
    const last = p.setReminders.mock.calls[p.setReminders.mock.calls.length - 1][0] as { json: string; live?: string };
    const toPhone = JSON.parse(last.json);
    expect(toPhone.map((x: { title: string }) => x.title)).toEqual(['Pills 1a']);
    expect(toPhone[0].src).toMatch(/^c1a:/);
    expect(toPhone[0].rep).toBe(127);
    expect(toPhone[0].hm).toBe(18 * 60);
    expect(JSON.parse(last.live || '[]')).toEqual([toPhone[0].src]);
    // nothing left for the notification plugin
    const calls = n.schedule.mock.calls;
    expect(calls.length === 0 || calls[calls.length - 1][0].notifications.length === 0).toBe(true);
  });

  it('a change from sync (newest wins) re-sets the phone: the old time and its snooze go', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes();
    const p = fakeWp2(6);
    stop = createNative(deps({ notes: n as unknown as Notes, wp2: p })).start();
    await tick(8000);
    const before = p.setReminders.mock.calls.length;
    const oldSrc = JSON.parse(p.setReminders.mock.calls[before - 1][0].json)[0].src;
    // what a sync pull does: new settings land in the store and listeners hear it
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '19:30')] } };
    store.saveSettings();
    await tick(SCHED_DEBOUNCE_MS + 1000);
    expect(p.setReminders.mock.calls.length).toBeGreaterThan(before);
    const last = p.setReminders.mock.calls[p.setReminders.mock.calls.length - 1][0] as { json: string; live?: string };
    const list = JSON.parse(last.json);
    expect(list.map((x: { at: number }) => x.at)).toEqual([new Date(2026, 2, 10, 19, 30).getTime()]);
    expect(JSON.parse(last.live || '[]')).not.toContain(oldSrc);
  });

  it('"Keep this one silent": another app sends the alerts, this one sets none', async () => {
    localStorage.setItem('daily_log_push_v1', '1');
    localStorage.setItem('dl_alerts_from', 'other');
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes({ pending: [1] });
    const p = fakeWp2(6);
    stop = createNative(deps({ notes: n as unknown as Notes, wp2: p })).start();
    await tick(8000);
    expect(n.schedule).not.toHaveBeenCalled();
    expect(p.setReminders).toHaveBeenCalledWith({ json: '[]', off: true });
  });

  it('a tapped notification opens its screen', async () => {
    const { n, tapWith } = fakeNotes();
    stop = createNative(deps({ notes: n as unknown as Notes })).start();
    await flush();
    tapWith({ actionId: 'tap', notification: { id: 1, extra: { go: 'water' } } });
    tapWith({ actionId: 'tap', notification: { id: 2, extra: { go: '' } } });
    tapWith({ actionId: 'tap', notification: { id: 9999 } });
    expect(gone).toEqual(['water']);
  });
});

describe('Settings > Reminders in the app', () => {
  it('turn on: blocked notifications give the phone-settings toast', async () => {
    const { n } = fakeNotes({ display: 'denied' });
    const api = createNative(deps({ notes: n as unknown as Notes }));
    expect(await api.enableAlerts()).toBe(false);
    expect(toasts).toEqual([PUSH_TOASTS.nativeBlocked]);
    expect(localStorage.getItem('daily_log_push_v1')).toBeNull();
  });

  it('turn on: asks for exact alarms when missing, sets the flag and schedules', async () => {
    store.settings = { reminders: { water: { on: false, mode: 'smart' }, custom: [rem('1a', '18:00')] } };
    const { n } = fakeNotes({ exact: 'denied' });
    const api = createNative(deps({ notes: n as unknown as Notes }));
    expect(await api.enableAlerts()).toBe(true);
    await flush();
    expect(n.changeExactNotificationSetting).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('daily_log_push_v1')).toBe('1');
    expect(n.schedule).toHaveBeenCalledTimes(1);
  });

  it('test alert: id 9999 in 2 s, or "turn on alerts first"', async () => {
    const ok = fakeNotes();
    await createNative(deps({ notes: ok.n as unknown as Notes })).testAlert();
    const one = ok.n.schedule.mock.calls[0][0].notifications[0];
    expect(one.id).toBe(TEST_ALERT_ID);
    expect((one.schedule as { at: Date }).at.getTime()).toBe(T0.getTime() + 2000);
    expect(toasts).toEqual([PUSH_TOASTS.testSoon]);
    const off = fakeNotes({ display: 'denied' });
    await createNative(deps({ notes: off.n as unknown as Notes })).testAlert();
    expect(toasts[1]).toBe(PUSH_TOASTS.turnOnFirst);
  });
});

describe('website', () => {
  it('nothing native starts and the helpers are safe to call', async () => {
    expect(widgetBridge()).toBeNull();
    expect(wp2Bridge()).toBeNull();
    const off = startNative();
    off();
    expect(() => schedSoon()).not.toThrow();
    expect(await nativeAlertsOn()).toBe(false);
    await nativeTestAlert();
    expect(toasts).toEqual([]); // the real toast bus, not the fake one
  });
});
