// jsdom render checks of the + sheet ('add') and the Add / Edit entry sheet ('entry').
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { AddLayer } from '../../src/features/add';
import { store } from '../../src/lib/storage/store';
import type { Entry } from '../../src/lib/storage/types';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
const TODAY = getTodayKey(NOW);
let root: Root;
let host: HTMLDivElement;
let toasts: string[] = [];
let offToast: () => void;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
  });
}
async function setVal(el: HTMLElement, v: string, ev = 'input') {
  await act(async () => {
    const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event(ev, { bubbles: true }));
  });
}
async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
const entry = (id: string, text: string, cat: string, time = '08:00'): Entry => ({ id, text, cat, time, createdAt: 1 });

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
  offToast = onToast((m) => toasts.push(m));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AddLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  vi.useRealTimers();
});

describe('+ sheet', () => {
  it('has the Ask AI box, Track signal, the logging tiles (the rest under More) and the categories', async () => {
    await act(async () => ui.open('add'));
    expect($('#qa-modal').classList.contains('open')).toBe(true);
    expect($('#qa-modal .sheet').className).toBe('sheet qa-sheet r2-sheet');
    expect($('#qa-modal .sheet').getAttribute('aria-label')).toBe('Quick add');
    expect($('.r2-ask h3').textContent).toBe('Ask AI');
    expect($('#qa-input').getAttribute('placeholder')).toBe('Tell me anything');
    expect($$('#qa-sugg button').length).toBe(5);
    expect($('#qa-sig .ds-row-title').textContent).toBe('Track signal');
    expect($$('#qa-tiles .qa-t').map((b) => b.dataset.qa)).toEqual([
      'water',
      'entry',
      'todo',
      'reminder',
      'checkin',
      'caffeine',
    ]);
    // Plans, Snippets and Forest are in More now, not here; no Recent row
    for (const gone of ['plans', 'snippets', 'forest'])
      expect(document.querySelector('[data-qa="' + gone + '"]')).toBeNull();
    expect($('#qa-more-row').textContent).toContain('Medicines, Habits, Weight');
    expect(document.querySelector('#qa-more')).toBeNull();
    await click($('#qa-more-row'));
    expect($$('#qa-more .qa-t').map((b) => b.dataset.qa)).toEqual(['meds', 'habits', 'weight']);
    expect($('#qa-sub-water').textContent).toBe('250 ml');
    expect($$('#qa-cats .qa-cat').length).toBeGreaterThan(5);
  });

  it('Caffeine opens its drinks under the tiles', async () => {
    await act(async () => ui.open('add'));
    expect(document.querySelector('#qa-caf')).toBeNull();
    await click($('.qa-t[data-qa="caffeine"]'));
    expect($$('#qa-caf .tk-caf-btn').length).toBe(4);
  });

  it('Edit picks the tiles and their order, saved in the synced settings', async () => {
    await act(async () => ui.open('add'));
    await click($('#qa-edit'));
    expect($$('#qa-edit-list .qa-ed-row').length).toBe(9);
    const row = (id: string) => $('#qa-edit-list [data-qa-ed="' + id + '"]');
    await click(row('weight').querySelector<HTMLElement>('input[role="switch"]')!);
    await click(row('weight').querySelector<HTMLElement>('.qa-ed-up')!);
    expect(store.settings.plusTiles?.shown).toContain('weight');
    expect(store.settings.plusTiles?.order?.slice(-2)).toEqual(['weight', 'habits']);
    await click(row('todo').querySelector<HTMLElement>('input[role="switch"]')!);
    await click($('#qa-edit'));
    const grid = $$('#qa-tiles .qa-t').map((b) => b.dataset.qa);
    expect(grid).toEqual(['water', 'entry', 'reminder', 'checkin', 'caffeine', 'weight']);
    expect($('#qa-more-row').textContent).toContain('To-do');
    await click($('#qa-edit'));
    await click($('#qa-edit-reset'));
    expect(store.settings.plusTiles?.shown).toEqual(['water', 'entry', 'todo', 'reminder', 'checkin', 'caffeine']);
  });

  it('Water adds the next sip to today and closes', async () => {
    await act(async () => ui.open('add'));
    await click($('.qa-t[data-qa="water"]'));
    expect(ui.isOpen('add')).toBe(false);
    expect(store.data[TODAY].map((e) => e.text)).toEqual(['water 250ml']);
    expect(toasts).toContain('Added 250 ml');
  });

  it('Ask AI sends the text to the AI page after closing', async () => {
    await act(async () => ui.open('add'));
    await setVal($('#qa-input'), 'Drank 500 ml water');
    await act(async () => {
      ($('#qa-ask') as HTMLFormElement).requestSubmit();
    });
    expect(ui.isOpen('add')).toBe(false);
    await flush(150);
    expect(ui.isOpen('ai')).toBe(true);
    expect(ui.arg('ai')).toEqual({ send: 'Drank 500 ml water' });
  });

  it('a category opens Add entry with that category picked', async () => {
    await act(async () => ui.open('add'));
    await click($('#qa-cats .qa-cat[data-cat="sleep"]'));
    await flush(150);
    expect(ui.isOpen('entry')).toBe(true);
    expect(($('#entry-cat-select') as HTMLSelectElement).value).toBe('sleep');
    expect($('#entry-modal [data-v][aria-checked="true"]').dataset.v).toBe('sleep');
    expect($('#auto-tag').textContent).toBe('');
  });
});

describe('Add / Edit entry', () => {
  it('adds a line with the keyword category, on today', async () => {
    await act(async () => ui.open('entry', {}));
    expect($('#modal-title').textContent).toBe('Add entry');
    expect($('#auto-tag').textContent).toBe('(auto)');
    expect(document.querySelector('#delete-entry-btn')).toBeNull();
    expect(($('#entry-time-input') as HTMLInputElement).value).toBe('10:18');
    await setVal($('#entry-text-input'), 'water 300');
    expect(($('#entry-cat-select') as HTMLSelectElement).value).toBe('water');
    expect($$('#entry-modal [data-v][aria-checked="true"]').length).toBe(0);
    await click($('#save-entry-btn'));
    await flush(0);
    expect(ui.isOpen('entry')).toBe(false);
    expect(store.data[TODAY].map((e) => [e.text, e.cat, e.time])).toEqual([['water 300', 'water', '10:18']]);
  });

  it('empty text does not save', async () => {
    await act(async () => ui.open('entry', {}));
    await click($('#save-entry-btn'));
    await flush(0);
    expect(ui.isOpen('entry')).toBe(true);
    expect(store.data[TODAY]).toBeUndefined();
  });

  it('a card + forces the category and filters Again to it', async () => {
    store.data = { [shiftDateKey(TODAY, -1)]: [entry('a', 'idli 3', 'food'), entry('b', 'water 200', 'water')] };
    await act(async () => ui.open('entry', { cat: 'food' }));
    expect($('#entry-text-input').getAttribute('placeholder')).toMatch(/^Food: /);
    expect($$('#entry-again [data-again]').map((b) => b.textContent)).toEqual(['idli 3']);
    await click($('#entry-again [data-again]'));
    expect(($('#entry-text-input') as HTMLInputElement).value).toBe('idli 3');
    await click($('#save-entry-btn'));
    await flush(0);
    expect(store.data[TODAY].map((e) => e.cat)).toEqual(['food']);
  });

  it('a food line can be saved as a favourite meal, and a favourite fills the box', async () => {
    await act(async () => ui.open('entry', { cat: 'food' }));
    await setVal($('#entry-text-input'), 'Dal rice');
    expect($('#entry-fav').textContent).toBe('Add to favourite meals');
    await click($('#entry-fav'));
    expect(store.settings.favMeals).toMatchObject([{ text: 'Dal rice', n: 0 }]);
    expect($('#entry-fav').getAttribute('aria-pressed')).toBe('true');
    await click($('#save-entry-btn'));
    await flush(0);
    expect(store.settings.favMeals).toMatchObject([{ text: 'Dal rice', n: 1 }]);
    await act(async () => ui.open('entry', { cat: 'food' }));
    await click($('#entry-favs [data-fav]'));
    expect(($('#entry-text-input') as HTMLInputElement).value).toBe('Dal rice');
  });

  it('edit changes the entry; Delete removes it', async () => {
    store.data = { [TODAY]: [entry('e1', 'idli 3', 'food', '08:30')] };
    await act(async () => ui.open('entry', { day: TODAY, id: 'e1' }));
    expect($('#modal-title').textContent).toBe('Edit entry');
    expect(($('#entry-text-input') as HTMLInputElement).value).toBe('idli 3');
    expect(($('#entry-time-input') as HTMLInputElement).value).toBe('08:30');
    expect(document.querySelector('#entry-again')).toBeNull();
    expect(document.querySelector('#delete-entry-btn')).not.toBeNull();
    await setVal($('#entry-text-input'), 'idli 4');
    await click($('#save-entry-btn'));
    await flush(0);
    expect(store.data[TODAY][0]).toMatchObject({ id: 'e1', text: 'idli 4', cat: 'food', time: '08:30' });
    await act(async () => ui.open('entry', { day: TODAY, id: 'e1' }));
    await click($('#delete-entry-btn'));
    expect(ui.isOpen('entry')).toBe(false);
    expect(store.data[TODAY]).toBeUndefined();
  });

  it('a day older than 30 days is view only', async () => {
    await act(async () => ui.open('entry', { day: shiftDateKey(TODAY, -40) }));
    expect(ui.isOpen('entry')).toBe(false);
    expect(toasts).toContain('Older than 30 days: view only');
  });

  it('picking a category by hand locks it', async () => {
    await act(async () => ui.open('entry', {}));
    await click($('#entry-modal [data-v="notes"]'));
    expect($('#auto-tag').textContent).toBe('');
    await setVal($('#entry-text-input'), 'water 300');
    expect(($('#entry-cat-select') as HTMLSelectElement).value).toBe('notes');
  });
});
