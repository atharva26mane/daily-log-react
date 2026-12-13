// jsdom render checks of the Insights sheet, the weekly summary sheet + Home card and the badge check.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { BadgeRow, InsightsLayer, WeekCard } from '../../src/features/insights';
import { store } from '../../src/lib/storage/store';
import type { AllData } from '../../src/lib/storage/types';
import { shiftDateKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = (() => {}) as typeof window.scrollTo;

let n = 0;
const e = (text: string, cat: string, time: string) => ({ id: 'e' + ++n, text, cat, time, createdAt: n });
/** 9 goal days in a row up to yesterday, some water today, sleep + weight entries. */
function data(today: string): AllData {
  const d: AllData = {};
  for (let i = 1; i <= 9; i++)
    d[shiftDateKey(today, -i)] = [
      e('water 2600ml', 'water', '09:00'),
      e('slept 11pm woke 6:30am', 'sleep', '06:30'),
      e('weight ' + (60 + i / 10) + ' kg', 'weight', '07:00'),
    ];
  d[today] = [e('water 500ml', 'water', '08:00')];
  return d;
}

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

async function mount(at: string, today: string) {
  vi.setSystemTime(new Date(at));
  store.data = data(today);
  store.settings = { waterTarget: 2500 };
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <>
        <WeekCard />
        <BadgeRow />
        <InsightsLayer />
      </>,
    );
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  localStorage.clear();
  ui.openNames().forEach((x) => ui.close(x));
  ui.setDay(null);
  ui.setTab('home');
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('Insights sheet', () => {
  it('shows stats, 7 bars, 35 heat cells and the week note', async () => {
    await mount('2026-12-12T10:18:00', '2026-12-12');
    await act(async () => ui.open('insights'));
    expect($('#insights-modal').classList.contains('open')).toBe(true);
    expect($$('#ins-stats .ix-stat b').map((b) => b.textContent)).toEqual(['9', '9', '2300', '7/7']);
    expect($$('#ins-chart .ix-col').length).toBe(7);
    expect($('#ins-chart .ix-col.today')?.getAttribute('aria-label')).toBe('Sat 500 ml');
    expect($('#ins-chart-note').textContent).toBe('Dashed line is your goal (2500 ml). Tap a bar to open that day.');
    expect($$('#ins-heat .ix-cell').length).toBe(35);
    expect($$('#ins-heat .ix-cell.empty').length).toBe(1);
    expect($('#ins-week-note').textContent).toBe(
      '7 of 7 days logged. Goal met on 6 days. Average 2300 ml on days with water.',
    );
    expect($('#tr-seg [aria-checked="true"]').textContent).toBe('Weight');
    expect($('#tr-box .ixt-top b').textContent).toBe('60.1 kg');
  });

  it('switches trends and opens a day from a bar', async () => {
    await mount('2026-12-12T10:18:00', '2026-12-12');
    await act(async () => ui.open('insights'));
    await act(async () => $('#tr-seg [value="sleep"]').click());
    expect($('#tr-box .ixt-top b').textContent).toBe('7h 30m');
    expect($('#tr-note').textContent).toBe(
      'Dark bars are 7 hours or more. Read from entries like "slept 11pm woke 6:30".',
    );
    await act(async () => $('#tr-seg [value="stool"]').click());
    expect($('#tr-box .ixt-empty').textContent).toBe('No stool entries yet.');
    await act(async () => ($$('#ins-chart .ix-col')[0] as HTMLElement).click());
    expect(ui.isOpen('insights')).toBe(false);
    expect(ui.day).toBe('2026-12-06');
  });
});

describe('weekly summary', () => {
  it('shows the Home card on Sunday evening and hides it for the week', async () => {
    await mount('2026-12-13T19:00:00', '2026-12-13');
    const card = $('#wk-card');
    expect(card.hidden).toBe(false);
    expect($('#wk-card .wk-h h3').textContent).toBe('Your week');
    expect($('#wk-card .wk-h span').textContent).toBe('Mon 7 Dec to Sun 13 Dec');
    expect($$('#wk-card .wk-grid b').map((b) => b.textContent)).toEqual(['2300', '6/7', '7/7', '0']);
    const msgs: string[] = [];
    const off = onToast((m) => msgs.push(m));
    await act(async () => $('#wk-card [data-wk="hide"]').click());
    off();
    expect($('#wk-card').hidden).toBe(true);
    expect(localStorage.getItem('dl_wk_hide_2026-12-07')).toBe('1');
    expect(msgs).toContain('Hidden until next Sunday');
  });

  it('is hidden on a Saturday; the sheet toggles this week / last week', async () => {
    await mount('2026-12-12T19:00:00', '2026-12-12');
    expect($('#wk-card').hidden).toBe(true);
    await act(async () => ui.open('weekly', { off: 0 }));
    expect($('#wk-modal .ix-head h2').textContent).toBe('Weekly summary');
    expect($('#wk-modal [value="off0"]').getAttribute('aria-checked')).toBe('true');
    expect($('#wk-modal [data-wk="hide"]')).toBeNull();
    await act(async () => $('#wk-modal [value="off1"]').click());
    expect($('#wk-modal .wks-range').textContent).toBe('Mon 30 Nov to Sun 6 Dec');
  });
});

describe('badges', () => {
  it('saves earned badges once and draws the badge row', async () => {
    await mount('2026-12-12T10:18:00', '2026-12-12');
    const b = store.settings.badges as Record<string, { on: string }>;
    expect(b.first.on).toBe('2026-12-03');
    expect(b.streak7.on).toBe('2026-12-09');
    expect(JSON.parse(localStorage.getItem('daily_log_badges_v1') || '{}').first.on).toBe('2026-12-03');
    const items = $$('.bd-list li');
    expect(items.map((li) => li.className)).toEqual(['bd on', 'bd on', 'bd']);
    expect(items[2].querySelector('small')?.textContent).toBe('Log after 3 quiet days');
  });
});
