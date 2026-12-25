// jsdom render checks of the today page (Home view): header, hero, next up, day cards, empty day, past day,
// view-only day, friends card, strips and the shore.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { TodayPage } from '../../src/features/today';
import { homeBus } from '../../src/features/today/homeBus';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';
import { proverbFor } from '../../src/lib/home/proverb';
import { shortDate } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = (() => {}) as typeof window.scrollTo;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const NOW = new Date('2026-12-12T10:18:00');
let n = 0;
const e = (text: string, cat: string, time: string) => ({ id: 'e' + ++n, text, cat, time, createdAt: n });
function data(): AllData {
  return {
    '2026-12-12': [e('water 500ml', 'water', '08:00'), e('poha', 'food', '09:00')],
    '2026-12-10': [e('water 2600ml', 'water', '09:00'), e('dal rice', 'food', '13:00')],
    '2026-10-01': [e('old day banana', 'food', '12:00')],
  };
}

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const click = async (el: Element) => {
  await act(async () => {
    (el as HTMLElement).click();
  });
};

async function mount(d: AllData = data(), settings: Settings = { waterTarget: 2500, name: 'Asha' } as Settings) {
  store.data = d;
  store.settings = settings;
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<TodayPage view="home" />);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((x) => ui.close(x));
  ui.setTab('home');
  ui.setDay(null);
  document.body.className = 'hx-home has-tabs';
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('today page: home view', () => {
  it('draws the old page structure: header, hero, proverb, cards', async () => {
    await mount();
    expect($('#main-screen.screen.active')).toBeTruthy();
    expect($('.hm-bg .hm-top').querySelectorAll('.hm-star').length).toBe(16);
    expect($('.sky .sky-fx').querySelectorAll('.star').length).toBe(22);
    expect($('#tod-canvas')).toBeTruthy();
    expect($('#header-date').textContent).toBe('Saturday');
    expect($('#header-label').classList.contains('hide-date')).toBe(true);
    expect($('#clock').textContent).toMatch(/Asha$/);
    // Home built from the design kit (old PR #15): sentence case greeting, kit cards
    expect($('#hx .hx-hero .hx-hi').textContent).toBe('Good morning');
    expect($('#hx .hx-hero .hx-lab').textContent).toBe('Proverb of the day');
    expect($('#hx .hx-date').textContent).toBe(
      NOW.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
    );
    expect($('#hx-proverb').textContent).toBe(proverbFor(NOW.getTime()));
    expect($('#proverb-text').textContent).toBe(proverbFor(NOW.getTime()));
    expect($('#hx-wtitle .hx-hi').textContent).toBe('Today’s water');
    // 500 ml of 2500 and nothing planned: Next up is a glass of water, never All set
    expect($('#hx-next.ds-card .hx-what').textContent).toBe('Drink 200 ml'); // the glass size (default 200 ml)
    expect($('#hx-next .ds-row-sub').textContent).toBe('A glass of water');
    expect($$('#hx-next .ds-btn--primary').map((b) => b.textContent)).toEqual(['Drank it']);
    expect($$('#hx-week .ds-day').length).toBe(7);
    expect($('#hx-week .ds-day[data-key="2026-12-12"]').getAttribute('aria-pressed')).toBe('true');
    expect($('#hx-friends').classList.contains('ds-card')).toBe(true);
    // water card first with its total, then food
    const cards = $$('#cards-container .card .card-title');
    expect(cards.map((c) => c.textContent)).toEqual(['Water', 'Food']);
    expect($('#cards-container .card-total').textContent).toBe('500 ml');
    expect($$('#cards-container .entry-item').length).toBe(2);
    expect($('#cards-container .more .more-title').textContent).toBe('Add to another category');
    expect(document.getElementById('shore')).toBeNull();
    expect($('#today-bottom-bar').style.display).toBe('block');
    expect($('#past-bottom-bar').style.display).toBe('none');
  });

  it('opens the entry sheet for a card + and for a row', async () => {
    await mount();
    await click($('#cards-container .card-add-btn[data-cat="food"]'));
    expect(ui.arg('entry')).toEqual({ day: '2026-12-12', cat: 'food' });
    const row = $$('#cards-container .entry-item').filter((r) => r.textContent?.includes('poha'))[0];
    await click(row);
    expect(ui.arg('entry')).toEqual({ day: '2026-12-12', id: row.dataset.id });
    await click($('#big-add-btn'));
    expect(ui.arg('entry')).toEqual({ day: '2026-12-12', cat: undefined });
  });

  it('empty day: "A fresh day." and +250 ml logs water', async () => {
    await mount({});
    expect($('#cards-container .empty-state').textContent).toContain('A fresh day. Nothing logged yet.');
    await click($('[data-empty="water"]'));
    const today = store.data['2026-12-12'];
    expect(today.length).toBe(1);
    expect(today[0].cat).toBe('water');
    expect($('#cards-container .card-total').textContent).toBe('250 ml');
  });

  it('Talk to AI opens the chat, friends card opens the leaderboard', async () => {
    await mount();
    await click($('#open-chat-btn'));
    expect(ui.isOpen('ai')).toBe(true);
    // one slim line: this week's points, the board opens on tap
    expect($('#hx-friends .hf-line').textContent).toMatch(/^\d+ points this week$/);
    expect($('#hx-friends').dataset.join).toBe('1');
    await click($('#hx-friends'));
    expect(ui.isOpen('friends')).toBe(true);
  });

  it('today strip: water % of goal, to-dos done/total, sleep; each one opens its place', async () => {
    await mount();
    const cards = $$('#hx > *').map((e) => e.id || e.className);
    // the strip sits right under the scene card
    expect(cards[0]).toContain('hx-hero');
    expect(cards[1]).toBe('hx-today');
    expect($('#hx-ts-water .hx-ts-v').textContent).toBe('20%'); // 500 of 2500
    expect($('#hx-ts-water .hx-ts-l').textContent).toBe('of water goal');
    expect($('#hx-ts-todos .hx-ts-l').textContent).toBe('to-dos done');
    expect($('#hx-ts-sleep .hx-ts-v').textContent).toBe('Log');
    await click($('#hx-ts-todos'));
    expect(ui.isOpen('todos')).toBe(true);
    ui.close('todos');
    await click($('#hx-ts-sleep'));
    expect(ui.isOpen('welcome')).toBe(true);
    expect(ui.arg('welcome')).toBe(2);
  });

  it('Customise Home hides and moves cards, saved in the synced settings', async () => {
    await mount();
    expect($('#hx-friends')).toBeTruthy();
    await click($('#hx-customise'));
    const row = (id: string) => $('#hc-list .hc-row[data-card="' + id + '"]');
    expect($$('#hc-list .hc-row').map((r) => r.dataset.card)).toEqual([
      'today',
      'week',
      'sleep',
      'next',
      'checkin',
      'todos',
      'friends',
    ]);
    await click(row('friends').querySelector<HTMLInputElement>('input[role="switch"]')!);
    expect(store.settings.homeLayout).toEqual({
      order: ['today', 'week', 'sleep', 'next', 'checkin', 'todos', 'friends'],
      hidden: ['friends'],
    });
    expect(document.querySelector('#hx-friends')).toBeNull();
    await click(row('next').querySelector<HTMLButtonElement>('.hc-up')!);
    expect(store.settings.homeLayout?.order?.slice(0, 4)).toEqual(['today', 'week', 'next', 'sleep']);
    expect($$('#hc-list .hc-row').map((r) => r.dataset.card)[2]).toBe('next');
    await click($('#hc-reset'));
    expect(store.settings.homeLayout).toEqual({
      order: ['today', 'week', 'sleep', 'next', 'checkin', 'todos', 'friends'],
      hidden: [],
    });
    expect($('#hx-friends')).toBeTruthy();
  });

  it("next up shows a timed to-do; today's to-dos list the late one first, then the rest", async () => {
    const s = {
      waterTarget: 2500,
      todos: [
        { id: 't1', text: 'Call the bank', when: 'today', due: '2026-12-12', time: '11:00', done: false },
        { id: 't2', text: 'Pay rent', when: 'today', due: '2026-12-11', done: false },
        { id: 't3', text: 'Gym', when: 'today', due: '2026-12-12', time: '18:30', done: false },
      ],
    } as unknown as Settings;
    await mount(data(), s);
    expect($('#hx-next .hx-what').textContent).toBe('Call the bank');
    expect($('#hx-next .hx-when').textContent).toBe('11:00 am, in 42 min');
    expect($('#hx-next .ds-btn--primary').textContent).toBe('Mark done');
    const rows = $$('#hx-todos .ds-swipe');
    expect(rows.map((r) => r.dataset.id)).toEqual(['t2', 't1', 't3']);
    expect(rows[0].classList.contains('is-late')).toBe(true);
    expect(rows[0].querySelector('.ds-row-sub')!.textContent).toBe('Overdue, from an earlier day');
    expect(rows[2].querySelector('.ds-swipe-time')!.textContent).toBe('6:30 pm');
    expect(rows[2].querySelector('.td-check')!.getAttribute('aria-label')).toBe('Done: Gym');
    expect($('#hx-todos .ds-card-head .ds-btn').textContent).toBe('See all');
    await click($('#hx-next [data-hx="todos"]'));
    expect(ui.isOpen('todos')).toBe(true);
  });

  it('Mark done on next up dims the card, ticks the to-do and the card comes back with what is next', async () => {
    // Date is frozen in this file (only Date is faked), like the e2e fixed clock: the 700 ms hold must end by its timer.
    const s = {
      waterTarget: 2500,
      todos: [{ id: 't1', text: 'Call the bank', when: 'today', due: '2026-12-12', time: '11:00', done: false }],
    } as unknown as Settings;
    await mount({ '2026-12-12': [e('water 2500ml', 'water', '08:00')] }, s);
    expect($('#hx-next .hx-what').textContent).toBe('Call the bank');
    await click($('#hx-next [data-hx="done"]'));
    expect($('#hx-next').classList.contains('hx-out')).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 760));
    });
    expect((store.settings.todos as { done?: boolean }[])[0].done).toBe(true);
    expect($('#hx-next').classList.contains('hx-out')).toBe(false);
    expect($('#hx-next .hx-what').textContent).toBe('All set');
  });

  it('ticking a late to-do in the list marks it done at once and keeps the row, now done', async () => {
    const s = {
      waterTarget: 2500,
      todos: [{ id: 't2', text: 'Pay rent', when: 'today', due: '2026-12-11', done: false }],
    } as unknown as Settings;
    await mount(data(), s);
    const tick = $('#hx-todos .ds-swipe[data-id="t2"] .ds-tick');
    expect(tick.getAttribute('aria-checked')).toBe('false');
    await click(tick);
    expect($('#hx-todos .ds-swipe[data-id="t2"]').classList.contains('is-done')).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 760));
    });
    expect((store.settings.todos as { done?: boolean }[])[0].done).toBe(true);
    const row = $('#hx-todos .ds-swipe[data-id="t2"]');
    expect(row.classList.contains('is-done')).toBe(true);
    expect(row.classList.contains('is-late')).toBe(false);
    expect(row.querySelector('.ds-row-sub')!.textContent).toBe('Done');
  });

  it('bell shows the count from Snippets, 9+ above nine', async () => {
    await mount();
    expect($('#hx-bell-n').hidden).toBe(true);
    await act(async () => homeBus.setBell(12));
    expect($('#hx-bell-n').textContent).toBe('9+');
    expect($('#hx-bell').getAttribute('aria-label')).toBe('Updates, 12 new');
    await click($('#hx-bell'));
    expect(ui.arg('snippets')).toBe('updates');
    await act(async () => homeBus.setBell(0));
  });

  it('strips: plans and forest show on today, and open their sheets', async () => {
    await mount();
    expect($('#plan-strip').hidden).toBe(false);
    expect($('#plan-strip .ps-main b').textContent).toBe('Plans');
    expect($('#fr-strip .ps-main b').textContent).toBe('Your forest');
    expect($$('#fr-strip .fr-mini-t').length).toBe(7);
    await click($('#fr-strip'));
    expect(ui.isOpen('forest')).toBe(true);
    await click($('#plan-strip'));
    expect(ui.isOpen('plans')).toBe(true);
  });
});

describe('today page: past days', () => {
  it('a past day shows "Past day, ..." and the History / Today buttons', async () => {
    await mount();
    await act(async () => ui.setDay('2026-12-10'));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
    expect($('#header-date').textContent).toBe('Thursday');
    expect($('#header-label').textContent).toBe('Past day, ' + shortDate('2026-12-10'));
    expect($('#past-actions').style.display).toBe('flex');
    expect($('#today-actions').style.display).toBe('none');
    expect(document.body.classList.contains('hx-past')).toBe(true);
    expect(document.body.classList.contains('hx-home')).toBe(false);
    expect($('#proverb').style.display).toBe('none');
    expect($('#plan-strip').hidden).toBe(true);
    expect($('#past-bottom-bar').style.display).toBe('block');
    expect($('#cards-container .card-total').textContent).toBe('2600 ml');
    await click($('#back-to-today-btn'));
    expect(ui.day).toBe(null);
    expect($('#header-date').textContent).toBe('Saturday');
  });

  it('a day older than 30 days is view only', async () => {
    await mount();
    await act(async () => ui.setDay('2026-10-01'));
    expect($('#cards-container .p5-ro').textContent).toBe('View only. This day is older than 30 days.');
    expect(document.body.classList.contains('day-ro')).toBe(true);
    await click($('#cards-container .entry-item'));
    expect(ui.isOpen('entry')).toBe(false);
  });

  it('tapping a day in the week strip opens that day', async () => {
    await mount();
    await click($('#hx-week .ds-day[data-key="2026-12-10"]'));
    expect(ui.tab).toBe('history');
  });
});
