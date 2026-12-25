// jsdom render checks of the Plans sheet (old #plan-modal): list, empty state, detail, ticks, to-dos, delete.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { PlansLayer } from '../../src/features/plans';
import { store } from '../../src/lib/storage/store';
import type { Plan, Todo } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
let root: Root;
let host: HTMLDivElement;
let toasts: string[] = [];
let off: () => void;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

const plan = (id: string, title: string, extra: Partial<Plan> = {}): Plan => ({
  id,
  title,
  why: 'To feel stronger',
  how: 'Eat one more meal a day.',
  due: '2026-12-31',
  steps: [
    { id: id + 's1', text: 'Buy peanut butter', due: '2026-12-12', done: true },
    { id: id + 's2', text: 'Add a banana shake', due: '2026-12-13', done: false },
    { id: id + 's3', text: 'Weigh in on Sunday', due: '', done: false },
  ],
  created: 1,
  doneAt: 0,
  ...extra,
});

function seed(plans: Plan[], todos: Todo[] = []) {
  store.data = {};
  store.settings = { plans, todos };
  store.emit();
}
async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<PlansLayer />));
}
const click = async (s: string) => act(async () => $(s).click());
const plans = () => store.settings.plans as Plan[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((n) => ui.close(n));
  toasts = [];
  off = onToast((m) => toasts.push(m));
});
afterEach(async () => {
  off();
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('plans sheet', () => {
  it('shows the empty state; "write it myself" shows the form; a short name is refused', async () => {
    seed([]);
    await mount();
    await act(async () => ui.open('plans'));
    expect($('#plan-modal').classList.contains('open')).toBe(true);
    expect($('#plan-modal .sheet').getAttribute('aria-label')).toBe('Plans');
    expect($('#pl-title').textContent).toBe('Plans');
    expect($('#pl-back').hidden).toBe(true);
    expect($('.pl-empty h3').textContent).toBe('No plans yet');
    expect($('.pl-empty [data-act="ai"]').textContent).toBe('Start with AI');
    await click('.pl-empty [data-act="mine"]');
    expect($('.pl-empty')).toBeNull();
    expect(document.activeElement?.id).toBe('pl-t');
    ($('#pl-t') as HTMLInputElement).value = 'a';
    await click('[data-act="create"]');
    expect(toasts).toEqual(['Give the plan a name']);
    ($('#pl-t') as HTMLInputElement).value = 'Gain 3 kg';
    ($('#pl-d') as HTMLInputElement).value = '2027-01-10';
    await click('[data-act="create"]');
    expect(plans()[0].title).toBe('Gain 3 kg');
    expect(plans()[0].due).toBe('2027-01-10');
    expect($('#pl-title').textContent).toBe('Plan');
    expect($('#pl-back').hidden).toBe(false);
  });

  it('"Start with AI" closes Plans and opens the AI page in plan mode', async () => {
    seed([]);
    await mount();
    await act(async () => ui.open('plans'));
    await click('.pl-empty [data-act="ai"]');
    expect(ui.isOpen('plans')).toBe(false);
    expect(ui.arg('ai')).toEqual({ plan: true });
  });

  it('lists active and done plans with the old card text', async () => {
    seed([plan('p1', 'Gain 3 kg'), plan('p2', 'Finish the course', { doneAt: 5 })]);
    await mount();
    await act(async () => ui.open('plans'));
    const cards = $$('.pl-card');
    expect(cards.map((c) => c.dataset.plan)).toEqual(['p1', 'p2']);
    expect(cards[0].querySelector('b')?.textContent).toBe('Gain 3 kg');
    expect(cards[0].querySelector('small')?.textContent).toBe('1 of 3 steps · goal 31 Dec · Next: Add a banana shake');
    expect((cards[0].querySelector('.pl-bar i') as HTMLElement).style.width).toBe('33%');
    expect($('#pl-body h4').textContent).toBe('Done');
  });

  it('detail: tick, to-do, add, delete step; all ticked shows "Plan complete"', async () => {
    seed([plan('p1', 'Gain 3 kg')]);
    await mount();
    await act(async () => ui.open('plans', 'p1'));
    expect($('.r5-card h3').textContent).toBe('Gain 3 kg');
    expect($('.pl-how').textContent).toBe('How to achieve itEat one more meal a day.');
    const rows = $$('.pl-step');
    expect(rows.map((r) => r.className)).toEqual(['pl-step done', 'pl-step', 'pl-step']);
    expect(rows[1].querySelector('.pl-tx small')?.textContent).toBe('tomorrow');
    // send step 2 to the to-dos
    await click('[data-sid="p1s2"] [data-act="todo"]');
    expect(toasts.at(-1)).toBe('Added to your to-dos for tomorrow');
    const td = (store.settings.todos as Todo[])[0];
    expect(td.text).toBe('Add a banana shake');
    expect(plans()[0].steps[1].todoId).toBe(td.id);
    expect($('[data-sid="p1s2"] .pl-in').textContent).toBe('In to-dos');
    // add a step
    ($('#pl-newstep') as HTMLInputElement).value = 'Sleep by 11';
    await act(async () => {
      $('#pl-addstep').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(plans()[0].steps.map((s) => s.text)).toContain('Sleep by 11');
    expect(($('#pl-newstep') as HTMLInputElement).value).toBe('');
    // remove it again
    const sid = plans()[0].steps[3].id;
    await click(`[data-sid="${sid}"] [data-act="del"]`);
    expect(plans()[0].steps.length).toBe(3);
    // tick the rest
    await click('[data-sid="p1s2"] [data-act="tog"]');
    await click('[data-sid="p1s3"] [data-act="tog"]');
    expect(toasts.at(-1)).toBe('Plan complete. Well done');
    expect(plans()[0].doneAt).toBe(NOW.getTime());
    await click('[data-sid="p1s3"] [data-act="tog"]');
    expect(plans()[0].doneAt).toBe(0);
    expect($('[data-sid="p1s3"] [data-act="tog"]').getAttribute('aria-label')).toBe('Mark done');
  });

  it('Adjust with AI and the two-tap delete (disarms after 3 s)', async () => {
    seed([plan('p1', 'Gain 3 kg')]);
    await mount();
    await act(async () => ui.open('plans', 'p1'));
    await click('[data-act="delplan"]');
    expect($('[data-act="delplan"]').textContent).toBe('Tap again');
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });
    expect($('[data-act="delplan"]').textContent).toBe('Delete plan');
    await click('[data-act="delplan"]');
    await click('[data-act="delplan"]');
    expect(plans()).toEqual([]);
    expect(toasts.at(-1)).toBe('Plan deleted');
    expect($('.pl-empty')).not.toBeNull();
    seed([plan('p1', 'Gain 3 kg')]);
    await act(async () => ui.close('plans'));
    await act(async () => ui.open('plans', 'p1'));
    await click('[data-act="adjust"]');
    expect(ui.arg('ai')).toEqual({ plan: true, text: 'Change my plan "Gain 3 kg": ' });
  });

  it('Back goes to the list; Done and the backdrop close', async () => {
    seed([plan('p1', 'Gain 3 kg')]);
    await mount();
    await act(async () => ui.open('plans'));
    await click('.pl-card');
    expect($('#pl-title').textContent).toBe('Plan');
    await click('#pl-back');
    expect($('#pl-title').textContent).toBe('Plans');
    await click('#pl-close');
    expect(ui.isOpen('plans')).toBe(false);
    await act(async () => ui.open('plans'));
    await click('#plan-modal');
    expect(ui.isOpen('plans')).toBe(false);
  });
});
