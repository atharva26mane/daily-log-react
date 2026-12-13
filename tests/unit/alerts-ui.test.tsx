// Settings > Alerts (call-like or normal for each kind, how long it vibrates), the reminder's own alert choice,
// the Settings and Reminders rows that open it, the once-only full screen question, and urine visits saved from
// the widget.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addVisits } from '../../src/app/native';
import { ui } from '../../src/app/ui';
import { AlertsSheet, FullScreenAsk, FS_WHY } from '../../src/features/reminders/Alerts';
import { RemindersLayer, withAlert } from '../../src/features/reminders';
import { SettingsPage } from '../../src/features/settings';
import { store } from '../../src/lib/storage/store';
import type { CustomReminder } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const on = (s: string) => $(s + ' [aria-checked="true"]').textContent;
async function click(el: Element | null) {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
}
async function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-13T10:00:00'));
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { onboarded: 'done', name: 'Asha Rao', profile: { wake: '06:30', bed: '23:00' } };
  store.emit();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('Settings > Alerts', () => {
  it('all four kinds start Call-like, 2 min; your picks are saved', async () => {
    await mount(<AlertsSheet />);
    await act(async () => ui.open('alerts'));
    expect($('#al-modal .sheet').getAttribute('aria-label')).toBe('Alerts');
    ['water', 'bottle', 'reminder', 'todo'].forEach((k) => expect(on('#al-' + k)).toBe('Call-like'));
    expect($('#al-h-water').textContent).toBe('Water sips');
    expect($('#al-h-bottle').textContent).toBe('Bottle steps');
    expect($('#al-h-todo').textContent).toBe('To-dos');
    expect(on('#al-len')).toBe('2 min');
    expect(Array.from(document.querySelectorAll('#al-len button')).map((b) => b.textContent)).toEqual([
      '30 s',
      '1 min',
      '2 min',
      'Until tapped',
    ]);
    expect($('#al-note').textContent).toContain('never rings');
    await click($('#al-todo [data-v="normal"]'));
    await click($('#al-len [data-secs="0"]'));
    expect(store.settings.alerts).toEqual({ todo: 'normal' });
    expect(store.settings.callSecs).toBe(0);
    expect(on('#al-todo')).toBe('Normal');
    expect(on('#al-len')).toBe('Until tapped');
    // the web app has no phone rows
    expect(document.querySelector('#al-fs')).toBeNull();
    expect(document.querySelector('#al-test')).toBeNull();
  });

  it('Quiet for today: off by default; on covers All, then the kinds you pick; Turn off now', async () => {
    vi.setSystemTime(new Date('2026-12-13T22:00:00'));
    await mount(<AlertsSheet />);
    await act(async () => ui.open('alerts'));
    const sw = $('#al-quiet') as HTMLInputElement;
    expect(sw.checked).toBe(false);
    expect(document.querySelector('#al-quiet-kinds')).toBeNull();
    expect(document.querySelector('#al-quiet-off')).toBeNull();
    expect($('#al-quiet-note').textContent).toContain('4:00 AM');
    await click(sw);
    expect(store.settings.quietToday).toEqual({ day: '2026-12-13', kinds: 'all' });
    expect(($('#al-quiet') as HTMLInputElement).checked).toBe(true);
    expect($('#al-quiet-row').textContent).toContain('Quiet until 4:00 AM');
    const pressed = () =>
      Array.from(document.querySelectorAll('#al-quiet-kinds [aria-pressed="true"]')).map((b) => b.textContent);
    expect(pressed()).toEqual(['All']);
    await click($('#al-quiet-kinds [data-k="water"]'));
    await click($('#al-quiet-kinds [data-k="todo"]'));
    expect(store.settings.quietToday!.kinds).toEqual(['water', 'todo']);
    expect(pressed()).toEqual(['Water sips', 'To-dos']);
    await click($('#al-quiet-kinds [data-k="all"]'));
    expect(pressed()).toEqual(['All']);
    await click($('#al-quiet-off'));
    expect(store.settings.quietToday).toBeUndefined();
    expect(($('#al-quiet') as HTMLInputElement).checked).toBe(false);
  });
  it('Quiet for today from yesterday shows as off after 4 AM', async () => {
    store.settings = { ...store.settings, quietToday: { day: '2026-12-12', kinds: 'all' } };
    await mount(<AlertsSheet />);
    await act(async () => ui.open('alerts'));
    expect(($('#al-quiet') as HTMLInputElement).checked).toBe(false);
    expect(document.querySelector('#al-quiet-off')).toBeNull();
  });
  it('Settings and Reminders show the summary and open it', async () => {
    store.settings = { ...store.settings, alerts: { water: 'normal' }, callSecs: 30 };
    await mount(
      <>
        <SettingsPage />
        <RemindersLayer />
      </>,
    );
    expect($('#set-alerts-val').textContent).toBe('Call-like for 3 of 4, 30 s');
    await act(async () => ui.open('reminders'));
    expect($('#rem-alerts-val').textContent).toBe('Call-like for 3 of 4, 30 s');
    await click($('#rem-alerts-row'));
    expect(ui.isOpen('reminders')).toBe(false);
    expect(ui.isOpen('alerts')).toBe(true);
  });

  it('a reminder can pick its own style; Default follows Reminders', async () => {
    await mount(<RemindersLayer />);
    await act(async () => ui.open('reminders'));
    expect(on('#rem-alert')).toBe('Default (Call-like)');
    ($('#rem-label') as HTMLInputElement).value = 'Pill';
    ($('#rem-time') as HTMLInputElement).value = '09:00';
    await click($('#rem-alert [data-a="normal"]'));
    await click($('#rem-add'));
    expect(store.settings.reminders?.custom?.[0]).toMatchObject({ label: 'Pill', alert: 'normal' });
    expect(on('#rem-alert')).toBe('Default (Call-like)');
    await click($('.r4-rem b'));
    expect(on('#re-alert')).toBe('Normal');
    await click($('#re-alert [data-a="default"]'));
    await click($('[data-save]'));
    expect(store.settings.reminders?.custom?.[0].alert).toBeUndefined();
  });

  it('withAlert changes only that reminder', () => {
    const list: CustomReminder[] = [
      { id: 'a', label: 'A', time: '09:00', days: [], on: true, alert: 'call' },
      { id: 'b', label: 'B', time: '10:00', days: [], on: true },
    ];
    expect(withAlert(list, 'b', 'normal')[1].alert).toBe('normal');
    expect(withAlert(list, 'a', 'default')[0]).not.toHaveProperty('alert');
    expect(withAlert(list, 'a', 'default')[1]).toBe(list[1]);
  });

  it('full screen question: the reason, a button to settings and Not now', async () => {
    await mount(<FullScreenAsk />);
    await act(async () => ui.open('fs-ask'));
    expect($('#fs-ask-why').textContent).toBe(FS_WHY);
    expect($('#fs-ask-open').textContent).toBe('Open settings');
    await click($('#fs-ask-later'));
    expect(ui.isOpen('fs-ask')).toBe(false);
  });
});

describe('urine visits from the widget', () => {
  it('saved on their own day with the colour, once', () => {
    const a = new Date('2026-12-13T09:10:00').getTime();
    const b = new Date('2026-12-13T02:00:00').getTime(); // before 4 AM: still the 12th
    expect(
      addVisits(
        [
          [a, 3],
          [b, 0],
        ],
        () => 0.5,
      ),
    ).toBe(2);
    expect(store.data['2026-12-13']).toHaveLength(1);
    expect(store.data['2026-12-13'][0]).toMatchObject({ urine: 3, createdAt: a, time: '09:10' });
    expect(store.data['2026-12-12'][0]).toMatchObject({ urine: 0, createdAt: b });
    expect(addVisits([[a, 3]])).toBe(0);
    expect(store.data['2026-12-13']).toHaveLength(1);
  });
});
