// States of the + sheet and Add / Edit entry: field error, one entry on rapid taps, success, drafts, greyed reason.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { AddLayer } from '../../src/features/add';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
const TODAY = getTodayKey(NOW);
let root: Root;
let host: HTMLDivElement;
let toasts: string[] = [];
let off: () => void;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const input = (s: string) => $(s) as HTMLInputElement;
const click = (s: string) => act(async () => $(s).click());
const open = (name: string, arg?: unknown) => act(async () => ui.open(name, arg ?? true));
const close = (name: string) => act(async () => ui.close(name));
const type = (s: string, v: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call($(s), v);
    $(s).dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW });
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
  store.data = {};
  store.settings = { onboarded: 'done' } as typeof store.settings;
  store.emit();
  cloud.me = null;
  toasts = [];
  off = onToast((m) => toasts.push(m));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AddLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  off();
  vi.useRealTimers();
});

describe('add states', () => {
  it('empty Save is explained by the field, and typing clears it', async () => {
    await open('entry', {});
    await click('#save-entry-btn');
    expect($('#entry-text-error').textContent).toBe('Type what happened first.');
    expect($('#entry-text-input').getAttribute('aria-invalid')).toBe('true');
    await type('#entry-text-input', 'w');
    expect($('#entry-text-error')).toBeNull();
  });

  it('rapid taps make one entry and say Added', async () => {
    await open('entry', {});
    await type('#entry-text-input', 'water 300');
    await act(async () => {
      $('#save-entry-btn').click();
      $('#save-entry-btn').click();
    });
    expect(store.data[TODAY].length).toBe(1);
    expect(toasts).toEqual(['Added']);
  });

  it('typed text stays on close, goes on save, and never replaces an edited entry', async () => {
    await open('entry', {});
    await type('#entry-text-input', 'water 300');
    await close('entry');
    await open('entry', {});
    expect(input('#entry-text-input').value).toBe('water 300');
    expect(input('#entry-cat-select').value).toBe('water');
    await click('#save-entry-btn');
    const id = store.data[TODAY][0].id;
    await open('entry', {});
    expect(input('#entry-text-input').value).toBe('');
    await type('#entry-text-input', 'half typed');
    await close('entry');
    await open('entry', { day: TODAY, id });
    expect(input('#entry-text-input').value).toBe('water 300');
  });

  it('the Ask AI box keeps its draft until it is sent', async () => {
    await open('add');
    await type('#qa-input', 'how was my week');
    await close('add');
    await open('add');
    expect(input('#qa-input').value).toBe('how was my week');
    await act(async () => ($('#qa-ask') as HTMLFormElement).requestSubmit());
    await open('add');
    expect(input('#qa-input').value).toBe('');
  });

  it('the greyed Reset button says why', async () => {
    await open('add');
    await click('#qa-edit');
    expect($('.qa-ed-foot').textContent).toContain('These are the default tiles.');
  });
});
