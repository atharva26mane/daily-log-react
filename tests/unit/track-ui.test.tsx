// jsdom render checks of the new tracking screens (ask E, Part B): the Weight, Medicines and Habits sheets, the
// Home cards, the + sheet's favourite meals and caffeine rows, and the History day lines.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { TrackLayer } from '../../src/features/track';
import { TrackHome } from '../../src/features/track/HomeTrack';
import { CafRow, FavRow } from '../../src/features/track/QuickTrack';
import { DayPanel } from '../../src/features/history/DayPanel';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';
import { meds } from '../../src/lib/track/meds';
import { habits } from '../../src/lib/track/habits';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00'); // a Saturday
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
async function setVal(el: HTMLElement, v: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function open(name: string) {
  await act(async () => {
    ui.open(name);
  });
}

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
  await act(async () =>
    root.render(
      <>
        <TrackHome past={false} />
        <FavRow />
        <CafRow />
        <DayPanel sel={TODAY} />
        <TrackLayer />
      </>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  vi.useRealTimers();
});

describe('Weight sheet', () => {
  it('checks the numbers in plain words and saves a weight entry', async () => {
    await open('weight');
    await click($('#tk-w-save'));
    expect($('#tk-w-err').textContent).toBe('Type your weight in kg.');
    await setVal($('#tk-w-kg'), '500');
    await click($('#tk-w-save'));
    expect($('#tk-w-err').textContent).toBe('Weight should be between 20 and 300 kg.');
    await setVal($('#tk-w-kg'), '72.5');
    await setVal($('#tk-w-waist'), '82');
    await click($('#tk-w-save'));
    expect(store.data[TODAY].map((e) => [e.text, e.cat, e.time])).toEqual([
      ['Weight 72.5 kg, waist 82 cm', 'weight', '10:18'],
    ]);
    expect(toasts).toContain('Weight saved');
    expect($('#tk-w-stats').textContent).toContain('72.5 kg');
  });
});

describe('Medicines', () => {
  it('adds a medicine, shows it on Home, ticks a dose and counts the stock down', async () => {
    await open('meds');
    expect($('#tk-m-note').textContent).toContain('not medical advice');
    await click($('#tk-m-add'));
    await click($('#tk-m-save'));
    expect($('#tk-m-err').textContent).toBe('Give it a name.');
    await setVal($('#tk-m-name'), 'Vitamin D');
    await setVal($('#tk-m-stock'), '6');
    await setVal($('#tk-m-low'), '5');
    await click($('#tk-m-save'));
    expect(meds(store.settings)).toMatchObject([{ name: 'Vitamin D', times: ['09:00'], stock: 6, low: 5 }]);
    expect($('#tk-m-list').textContent).toContain('Vitamin D');
    // Home card: one dose today
    expect($('#tk-meds .tk-more').textContent).toContain('0 of 1');
    await click($('#tk-meds .ds-tick'));
    expect(meds(store.settings)[0].stock).toBe(5);
    expect(store.data[TODAY].map((e) => e.cat)).toEqual(['medicines']);
    expect($('#tk-meds .tk-more').textContent).toContain('1 of 1');
    expect($('#tk-low').textContent).toBe('Running low: Vitamin D: 5 left.');
    expect(toasts.some((t) => /running low/.test(t))).toBe(true);
    // untick gives the dose back
    await click($('#tk-meds .ds-tick'));
    expect(meds(store.settings)[0].stock).toBe(6);
    expect(store.data[TODAY] || []).toEqual([]);
  });
});

describe('Habits', () => {
  it('adds a habit with an icon, ticks it on Home and shows it in History', async () => {
    await open('habits');
    await click($('#tk-h-add'));
    await setVal($('#tk-h-name'), 'Read');
    await click($('.tk-icon-pick[data-icon="book"]'));
    await click($('#tk-h-save'));
    expect(habits(store.settings)).toMatchObject([{ name: 'Read', icon: 'book', days: [], created: TODAY }]);
    expect($('#tk-habits .tk-more').textContent).toContain('0 of 1');
    expect($('#p5-habits').textContent).toBe('Habits: 0 of 1 done');
    await click($('#tk-habits .ds-tick'));
    expect($('#tk-habits .tk-more').textContent).toContain('1 of 1');
    expect($('#p5-habits').textContent).toBe('Habits: 1 of 1 done, Read');
    expect($('#tk-habits .tk-streak').textContent).toContain('1');
  });
  it('a second habit with the same name is refused', async () => {
    store.settings = {
      ...store.settings,
      habits: [{ id: 'h1', name: 'Walk', icon: 'walk', days: [], created: TODAY }],
    };
    store.emit();
    await open('habits');
    await click($('#tk-h-add'));
    await setVal($('#tk-h-name'), 'walk');
    await click($('#tk-h-save'));
    expect($('#tk-h-err').textContent).toBe('You have this one already.');
  });
});

describe('+ sheet rows', () => {
  it('a caffeine tile logs a drink; past the cutoff it gets a gentle note', async () => {
    await click($('.tk-caf-btn[data-caf="chai"]'));
    expect(store.data[TODAY]).toMatchObject([{ text: 'Chai', cat: 'food', caf: 'chai' }]);
    expect(toasts.at(-1)).toBe('Logged: Chai');
    vi.setSystemTime(new Date('2026-12-12T17:30:00'));
    await click($('.tk-caf-btn[data-caf="coffee"]'));
    expect(toasts.at(-1)).toMatch(/^Logged\. It is after 4 pm/);
    expect($('#p5-caf').textContent).toBe('2 cups of caffeine, last at 5:30 pm');
  });
  it('favourite meals show most used first and log with one tap', async () => {
    store.settings = {
      ...store.settings,
      favMeals: [
        { id: 'f1', text: 'Poha', n: 1, last: 1 },
        { id: 'f2', text: 'Dal rice', n: 4, last: 1 },
      ],
    };
    await act(async () => store.emit());
    expect($$('#qa-favs .qa-fav').map((b) => b.textContent)).toEqual(['Dal rice', 'Poha']);
    await click($('.qa-fav[data-fav="f1"]'));
    expect(store.data[TODAY]).toMatchObject([{ text: 'Poha', cat: 'food' }]);
    expect(store.settings.favMeals).toMatchObject([
      { id: 'f1', n: 2 },
      { id: 'f2', n: 4 },
    ]);
  });
});
