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
  it('draws the old page structure: header, hero, proverb, cards, shore', async () => {
    await mount();
    expect($('#main-screen.screen.active')).toBeTruthy();
    expect($('.hm-bg .hm-top').querySelectorAll('.hm-star').length).toBe(16);
    expect($('.sky .sky-fx').querySelectorAll('.star').length).toBe(22);
    expect($('#tod-canvas')).toBeTruthy();
    expect($('#header-date').textContent).toBe('Saturday');
    expect($('#header-label').classList.contains('hide-date')).toBe(true);
    expect($('#clock').textContent).toMatch(/Asha$/);
    expect($('#hx .hx-hero .hx-hi').textContent).toBe('good morning.');
    expect($('#hx .hx-date').textContent).toBe(
      NOW.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
    );
    expect($('#hx-proverb').textContent).toBe(proverbFor(NOW.getTime()));
    expect($('#proverb-text').textContent).toBe(proverbFor(NOW.getTime()));
    expect($('#hx-wtitle .hx-hi').textContent).toBe('today’s water.');
    expect($('#hx .hx-set .hx-what').textContent).toBe('all set.');
    // water card first with its total, then food
    const cards = $$('#cards-container .card .card-title');
    expect(cards.map((c) => c.textContent)).toEqual(['Water', 'Food']);
    expect($('#cards-container .card-total').textContent).toBe('500 ml');
    expect($$('#cards-container .entry-item').length).toBe(2);
    expect($('#cards-container .more .more-title').textContent).toBe('Add to another category');
    expect($$('#shells .shell').length).toBe(7);
    expect($('#shells .shell.sel').dataset.date).toBe('2026-12-12');
    expect($('#shore').style.getPropertyValue('--tide')).toBe('20');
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
    expect($('#hx-friends .hf-lab').textContent).toBe('Friends');
    expect($('#hx-friends .hf-go').textContent).toBe('Join');
    await click($('#hx-friends'));
    expect(ui.isOpen('friends')).toBe(true);
  });

  it('next up shows a timed to-do and a late one gets a Done pill', async () => {
    const s = {
      waterTarget: 2500,
      todos: [
        { id: 't1', text: 'Call the bank', when: 'today', due: '2026-12-12', time: '11:00', done: false },
        { id: 't2', text: 'Pay rent', when: 'today', due: '2026-12-11', done: false },
        { id: 't3', text: 'Gym', when: 'today', due: '2026-12-12', time: '18:30', done: false },
      ],
    } as unknown as Settings;
    await mount(data(), s);
    expect($('#hx .hx-next .hx-what').textContent).toBe('Call the bank');
    expect($('#hx .hx-next .hx-time').textContent).toBe('11:00 am');
    expect($('#hx .hx-next .hx-in').textContent).toBe('in 42 min');
    expect($('#hx .hx-urg .hx-t').textContent).toBe('Pay rentfrom an earlier day');
    expect($('#hx .hx-later .hx-row .hx-rx').textContent).toBe('GymTo-do');
    expect($('#hx .hx-later .td-check').getAttribute('aria-label')).toBe('Mark done: Gym');
    await click($('#hx .hx-next [data-hx="todos"]'));
    expect(ui.isOpen('todos')).toBe(true);
  });

  it('Done on a late to-do slides it away and the next redraw drops it, even while the clock stands still', async () => {
    // Date is frozen in this file (only Date is faked), like the e2e fixed clock: the 700 ms hold must end by its timer.
    const s = {
      waterTarget: 2500,
      todos: [{ id: 't2', text: 'Pay rent', when: 'today', due: '2026-12-11', done: false }],
    } as unknown as Settings;
    await mount(data(), s);
    expect($$('#hx .hx-urg').length).toBe(1);
    await click($('#hx .hx-urg [data-hx="done"]'));
    expect($('#hx .hx-urg').classList.contains('hx-out')).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 760));
    });
    expect($$('#hx .hx-urg').length).toBe(0);
    expect((store.settings.todos as { done?: boolean }[])[0].done).toBe(true);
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

  it('tapping a shell opens that day', async () => {
    await mount();
    await click($('#shells .shell[data-date="2026-12-10"]'));
    expect(ui.day).toBe('2026-12-10');
  });
});
