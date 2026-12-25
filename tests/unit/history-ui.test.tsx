// jsdom render checks of the History tab: calendar, day panel, search, best/worst, all-days list, opening a day.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { HistoryPage } from '../../src/features/history';
import { TodosLayer } from '../../src/features/todos';
import { store } from '../../src/lib/storage/store';
import type { AllData } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = (() => {}) as typeof window.scrollTo;

const NOW = new Date('2026-12-12T10:18:00');
let n = 0;
const e = (text: string, cat: string, time: string) => ({ id: 'e' + ++n, text, cat, time, createdAt: n });
function data(): AllData {
  return {
    '2026-12-12': [e('water 500ml', 'water', '08:00'), e('poha', 'food', '09:00')],
    '2026-12-10': [
      e('water 2600ml', 'water', '09:00'),
      e('dal rice', 'food', '13:00'),
      e('weight 61 kg', 'weight', '07:00'),
    ],
    '2026-12-08': [e('water 1000ml', 'water', '10:00')],
    '2026-11-20': [e('banana shake', 'food', '17:00')],
    '2026-10-01': [e('old day banana', 'food', '12:00')],
  };
}

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  store.data = data();
  store.settings = { waterTarget: 2500 };
  store.emit();
  ui.setTab('history');
  ui.setDay(null);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <>
        <HistoryPage />
        <TodosLayer />
      </>,
    );
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('History page', () => {
  it('keeps the screen, title, header button and section ids', () => {
    expect($('#history-screen').className).toBe('screen active ds-body hist');
    expect($('#history-screen h1').textContent).toBe('History');
    expect($('#close-history-btn').textContent).toBe('Today');
    expect($('#hist-all-btn').textContent).toBe('View all days');
    expect($('#hist-open-search').getAttribute('aria-label')).toBe('Search entries');
    expect($('#hist-open-bw').getAttribute('aria-label')).toBe('Best and worst day');
    // search, best and worst day and all days wait in sheets; the weekly summary lives in Insights only
    expect($('#p5-search')).toBeNull();
    expect($('#p5-bwcard')).toBeNull();
    expect($('#p5-all')).toBeNull();
    expect($('#wk-hist')).toBeNull();
  });

  it('picks today on first open, so the entries logged today are listed', () => {
    expect($('[data-k="2026-12-12"]').getAttribute('aria-pressed')).toBe('true');
    expect($('#p5-day .ds-h3').textContent).toBe('Saturday 12 Dec 2026');
    expect($$('#p5-line .hist-row').map((b) => b.dataset.edit)).toEqual(['2026-12-12', '2026-12-12']);
    expect($('#p5-line').textContent).toContain('poha');
  });

  it('draws the calendar month with goal ring, today mark and future days', () => {
    expect($('#p5-cal .hist-cal-head h2').textContent).toBe('December 2026');
    expect(($('#p5-cal [data-nav="1"]') as HTMLButtonElement).disabled).toBe(true);
    expect(($('#p5-cal [data-nav="-1"]') as HTMLButtonElement).disabled).toBe(false);
    expect($$('#p5-cal .hist-dow').length).toBe(7);
    expect($$('#p5-cal .hist-d.pad').length).toBe(1); // 1 Dec 2026 is a Tuesday
    expect($('[data-k="2026-12-10"]').classList.contains('met')).toBe(true);
    expect($('[data-k="2026-12-12"]').classList.contains('today')).toBe(true);
    expect(($('[data-k="2026-12-13"]') as HTMLButtonElement).disabled).toBe(true);
    expect($$('[data-k="2026-12-10"] .hist-dots i').length).toBe(3);
  });

  it('changes month with the arrows and selects a day', async () => {
    await act(async () => $('#p5-cal [data-nav="-1"]').click());
    expect($('#p5-cal .hist-cal-head h2').textContent).toBe('November 2026');
    expect($('#p5-cal .hist-grid').classList.contains('slide-r')).toBe(true);
    await act(async () => $('#p5-cal [data-nav="1"]').click());
    await act(async () => $('[data-k="2026-12-10"]').click());
    expect($('[data-k="2026-12-10"]').getAttribute('aria-pressed')).toBe('true');
    const day = $('#p5-day');
    expect(day.hidden).toBe(false);
    expect($('#p5-day .ds-h3').textContent).toBe('Thursday 10 Dec 2026');
    expect($('#p5-day .hist-sub').textContent).toBe('2600 ml · 3 entries');
    // in time order: 07:00 weight, 09:00 water, 13:00 dal rice
    expect($$('#p5-line .hist-tx').map((x) => x.textContent)).toEqual(['weight 61 kg', 'water 2600ml', 'dal rice']);
    expect($('#p5-day .ds-btn--primary').textContent).toBe('Open day');
    await act(async () => $('[data-k="2026-12-10"]').click());
    expect($('#p5-day').hidden).toBe(true);
  });

  it('searches after 150 ms and clears', async () => {
    await act(async () => $('#hist-open-search').click());
    expect($('#p5-count').textContent).toBe('Type a word, or pick a category or dates.');
    expect($('#p5-clear')).toBeNull();
    const q = $('#p5-q') as HTMLInputElement;
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(q, 'banana');
      q.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 200));
    });
    expect($('#p5-count').textContent).toBe('2 results');
    expect($$('#p5-results .hist-row').map((b) => b.dataset.open)).toEqual(['2026-11-20', '2026-10-01']);
    expect($('#p5-results .hist-meta span').textContent).toBe('Fri 20 Nov 2026');
    await act(async () => $('#p5-clear').click());
    expect($('#p5-count').textContent).toBe('Type a word, or pick a category or dates.');
  });

  it('shows best and worst of this week', async () => {
    await act(async () => $('#hist-open-bw').click());
    const rows = $$('#p5-bwcard .hist-bw-row');
    expect(rows.length).toBe(2);
    expect(rows[0].classList.contains('best')).toBe(true);
    expect(rows[0].dataset.open).toBe('2026-12-10');
    expect(rows[1].dataset.open).toBe('2026-12-08');
    const chip = $$('#p5-bwcard .ds-chip').find((b) => b.textContent === 'Last month');
    await act(async () => chip!.click());
    expect($('#p5-bwcard .hist-note').textContent).toBe('Not enough days yet. It needs 2 finished days with entries.');
  });

  it('lists all days and opens one on Home', async () => {
    await act(async () => $('#hist-all-btn').click());
    const items = $$('#history-list .hist-day-row');
    expect(items.map((b) => b.dataset.date)).toEqual(['2026-12-12', '2026-12-10', '2026-12-08', '2026-11-20']);
    expect(items[0].querySelector('.hist-day-main b')?.textContent).toBe('Saturday (today)');
    expect(items[0].querySelector('.hist-day-side span:last-child')?.textContent).toBe('2 entries');
    await act(async () => items[1].click());
    expect(ui.day).toBe('2026-12-10');
    expect(ui.tab).toBe('home');
  });

  it('All days shows the last 30 days; Show more adds 30 more days and then goes away', async () => {
    await act(async () => $('#hist-all-btn').click());
    const dates = () => $$('#history-list .hist-day-row').map((b) => b.dataset.date);
    expect(dates()).not.toContain('2026-10-01'); // 72 days ago
    expect($('#p5-more').textContent).toBe('Show more');
    await act(async () => $('#p5-more').click()); // 60 days: still not there
    expect(dates()).not.toContain('2026-10-01');
    expect($('#p5-more')).not.toBeNull();
    await act(async () => $('#p5-more').click()); // 90 days
    expect(dates()).toContain('2026-10-01');
    expect($('#p5-more')).toBeNull();
  });

  it('a line of the picked day opens its edit sheet', async () => {
    const open = vi.spyOn(ui, 'open');
    await act(async () => $$('#p5-line .hist-row')[1].click());
    expect(open).toHaveBeenCalledWith('entry', { day: '2026-12-12', id: $$('#p5-line .hist-row')[1].dataset.id });
    open.mockRestore();
  });

  it('an old day is view only: its lines open the day, nothing to swipe', async () => {
    await act(async () => $('#p5-cal [data-nav="-1"]').click());
    await act(async () => $('#p5-cal [data-nav="-1"]').click());
    await act(async () => $('[data-k="2026-10-01"]').click());
    expect($('#p5-line')).toBeNull();
    expect($$('#p5-day .hist-list button').map((b) => b.dataset.open)).toEqual(['2026-10-01']);
    expect($('#p5-day .ds-btn--primary').textContent).toBe('View day');
  });

  it('marks a day older than 30 days as view only', async () => {
    await act(async () => ui.setDay('2026-10-01'));
    expect(document.body.classList.contains('day-ro')).toBe(true);
    await act(async () => ui.setDay(null));
    expect(document.body.classList.contains('day-ro')).toBe(false);
  });
});
