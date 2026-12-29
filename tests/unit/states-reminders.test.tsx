// Reminders sheet states: field errors, draft, double tap, delete with Undo, blocked notifications.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { clearToasts, ToastHost } from '../../src/components/kit';
import { RemindersLayer } from '../../src/features/reminders';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = async (s: string) => {
  expect($(s)).toBeTruthy();
  await act(async () => $(s).click());
};
const type = async (s: string, v: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call($(s), v);
    $(s).dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const open = () => act(async () => ui.open('reminders'));
const list = () => store.settings.reminders?.custom || [];

beforeEach(async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-12T10:18:00'));
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { onboarded: 'done' };
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <>
        <RemindersLayer />
        <ToastHost />
      </>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  clearToasts();
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Reminders states', () => {
  it('says what is wrong by the field', async () => {
    await open();
    await type('#rem-time', '');
    await click('#rem-add');
    expect($('#rem-label-err').textContent).toBe('Type a name');
    expect($('#rem-time-err').textContent).toBe('Pick a full time');
    expect($('#rem-label').getAttribute('aria-invalid')).toBe('true');
    await type('#rem-label', 'Pill');
    expect($('#rem-label-err')).toBeNull();
  });

  it('keeps a draft, adds once on a double tap, then clears it', async () => {
    await open();
    await type('#rem-label', 'Pill');
    await act(async () => ui.close('reminders'));
    await act(async () => vi.advanceTimersByTime(1000));
    await open();
    expect(($('#rem-label') as HTMLInputElement).value).toBe('Pill');
    await click('#rem-add');
    await click('#rem-add');
    expect(list()).toHaveLength(1);
    expect($('#rem-label-err')).toBeNull();
    expect(Object.keys(localStorage).some((k) => k.endsWith('reminder-new'))).toBe(false);
  });

  it('delete can be undone', async () => {
    store.settings = {
      onboarded: 'done',
      reminders: { custom: [{ id: 'a', label: 'Pill', time: '09:00', days: [], on: true }] },
    };
    store.emit();
    await open();
    await click('.r4-rem b');
    await click('[data-del]');
    await click('[data-del]');
    expect(list()).toEqual([]);
    await click('.ds-toast-act');
    expect(list()).toMatchObject([{ id: 'a', label: 'Pill' }]);
  });

  it('blocked notifications say how to fix', async () => {
    vi.stubGlobal('Notification', { permission: 'denied', requestPermission: async () => 'denied' });
    await open();
    expect($('#rem-blocked').textContent).toContain('site settings');
    expect($('#rem-blocked-retry')).toBeTruthy();
  });
});
