import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNative, type NativeDeps, type Notes } from '../../src/app/native';
import { ui } from '../../src/app/ui';
import { goBack, screenBusy } from '../../src/lib/native/screen';
import { takePending } from '../../src/lib/nativeBridge/widget';
import { alertId, remindersJson, type SchedItem } from '../../src/lib/nativeBridge/wp2';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';

const phone = () => {
  const widget = {
    takePending: vi.fn(async () => ({ ml: 250 })),
    update: vi.fn(async () => {}),
    secure: vi.fn(async () => {}),
  };
  const wp2 = {
    info: vi.fn(async () => ({ level: 6 })),
    takeSignals: vi.fn(async () => ({ list: '[]' })),
    takeVisits: vi.fn(async () => ({ list: '[]' })),
    setReminders: vi.fn(async () => {}),
    update: vi.fn(async () => {}),
  };
  return { widget, wp2 };
};
const make = (p: object) =>
  createNative({ unseenSnippets: () => 0, rand3: () => 'abc', toast: () => {}, ...p } as unknown as NativeDeps);

beforeEach(() => {
  localStorage.clear();
  store.data = {};
  store.settings = {};
  document.body.innerHTML = '';
  ui.openNames().forEach((n) => ui.close(n));
  ui.setTab('home');
  ui.setDay(null);
});
afterEach(() => vi.useRealTimers());

describe('signed out', () => {
  it('an expired session leaves widget taps on the phone; log out drops them', async () => {
    const { widget, wp2 } = phone();
    const api = make({ widget, wp2 });
    await api.pushSchedule();
    localStorage.setItem(KEYS.signedOut, '1');
    await api.takeWater();
    await api.takeSignals();
    expect(widget.takePending).not.toHaveBeenCalled();
    expect(wp2.takeSignals).not.toHaveBeenCalled();
    await api.quiet();
    expect(widget.takePending).toHaveBeenCalled();
    expect(store.data).toEqual({});
  });
});

it('asks the app level before the first schedule', async () => {
  const { wp2 } = phone();
  const notes = { getPending: vi.fn(async () => ({ notifications: [] })), cancel: vi.fn(), schedule: vi.fn() };
  await make({ wp2, notes: notes as unknown as Notes }).pushSchedule();
  expect(wp2.info).toHaveBeenCalledTimes(1);
});

it('two alerts of one minute get two phone ids', () => {
  const at = 1_800_000_000_000;
  expect(alertId(at, 'ca1')).toBe(alertId(at, 'ca7'));
  const al = { kind: 'reminder', call: true, secs: 60, ml: 0, mark: 0, go: 'reminders' };
  const list = ['ca1', 'ca7'].map((tag) => ({ at, title: tag, body: '', tag, al }) as SchedItem);
  const ids = (JSON.parse(remindersJson(list, true)) as { id: number }[]).map((r) => r.id);
  expect(ids[0]).toBe(alertId(at, 'ca1'));
  expect(new Set(ids).size).toBe(2);
});

describe('Back', () => {
  it('closes the top sheet, then goes Home, then exits', () => {
    const exit = vi.fn();
    ui.setTab('more');
    ui.open('ai');
    expect(screenBusy()).toBe(true);
    goBack(exit);
    expect(ui.isOpen('ai')).toBe(false);
    goBack(exit);
    expect(ui.tab).toBe('home');
    expect(exit).not.toHaveBeenCalled();
    goBack(exit);
    expect(exit).toHaveBeenCalled();
  });

  // on Home, Back with the pulled-down "Your day" panel open left the app (the panel keeps its own state)
  it('closes the "Your day" panel on Home before leaving the app', () => {
    const exit = vi.fn();
    ui.setTab('home');
    document.body.insertAdjacentHTML(
      'beforeend',
      '<section id="pd" class="open"><button id="pd-close" type="button">Close</button></section>',
    );
    const close = vi.fn(() => document.getElementById('pd')!.classList.remove('open'));
    document.getElementById('pd-close')!.addEventListener('click', close);
    expect(screenBusy()).toBe(true);
    goBack(exit);
    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).not.toHaveBeenCalled();
    goBack(exit);
    expect(exit).toHaveBeenCalled();
    document.getElementById('pd')!.remove();
  });
});

it('leaving Home and History clears a past day', () => {
  ui.setDay('2026-01-01');
  ui.setTab('history');
  expect(ui.day).toBe('2026-01-01');
  ui.setTab('more');
  expect(ui.day).toBeNull();
});

it('widget water since an apart bottle was opened stays out of it', () => {
  const list = JSON.stringify([
    [1000, 100],
    [3000, 200],
  ]);
  const out = takePending({ list }, 4000, () => 'abc', { start: 2000, mix: 'apart' });
  expect(out.map((x) => (x.entry as { apart?: boolean }).apart)).toEqual([undefined, true]);
});
