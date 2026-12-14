// jsdom render checks of the to-do card, strip, sheet and undo bar (markup ids/classes and the main clicks).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { TodoCard, TodoStrip, TodosLayer } from '../../src/features/todos';
import { swipeDelete } from '../../src/features/todos/model';
import { store } from '../../src/lib/storage/store';
import type { Todo } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
const todo = (id: string, text: string, due: string, extra: Partial<Todo> = {}): Todo => ({
  id,
  text,
  when: 'today',
  due,
  time: '',
  done: false,
  created: 1,
  ...extra,
});

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

function seed(todos: Todo[]) {
  store.data = {};
  store.settings = { todos, todoDaily: [] };
  store.emit();
}

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <>
        <TodoCard />
        <TodoStrip />
        <TodosLayer />
      </>,
    );
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('to-do card and strip', () => {
  it('shows today and the strip counts with the old ids and classes', async () => {
    seed([
      todo('a', 'buy milk', '2026-12-12', { time: '15:00' }),
      todo('b', 'call mom', '2026-12-13', { when: 'tomorrow' }),
      todo('c', 'pay rent', '2026-12-01'),
      todo('d', 'clean desk', '2026-12-12', { done: true, doneAt: NOW.getTime() - 1000 }),
    ]);
    await mount();
    const card = $('#todo-today');
    expect(card.hidden).toBe(false);
    expect(card.getAttribute('aria-label')).toBe('To-do today');
    expect($('#todo-today .td-title').textContent).toBe('Today');
    expect($('#todo-today .td-count').textContent).toBe('1 of 3');
    const rows = $$('#todo-today .td-item');
    expect(rows.map((r) => r.dataset.id)).toEqual(['c', 'a', 'd']);
    expect(rows[0].querySelector('.td-tag.late')?.textContent).toBe('Overdue');
    expect(rows[1].querySelector('.td-tag')?.textContent).toBe('3:00 pm');
    expect(rows[2].className).toBe('td-item is-done');
    expect($('#todo-strip .ts-chips').textContent).toBe('Tomorrow 1');
  });

  it('ticks a to-do: done at once, saved, list redrawn after 620 ms', async () => {
    seed([todo('a', 'buy milk', '2026-12-12')]);
    await mount();
    await act(async () => $('#todo-today .td-check').click());
    expect((store.settings.todos as Todo[])[0].done).toBe(true);
    expect($('#todo-today .td-item').classList.contains('is-done')).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 700));
    });
    expect($('#todo-today .td-title').textContent).toBe('All done today');
    expect($('#todo-today .td-alldone').textContent).toContain('Everything for today is done. Nice work.');
    expect($('#todo-today .td-bird')).not.toBeNull();
  });

  it('hides the card on a past day and shows Plan ahead when nothing is open', async () => {
    seed([]);
    await mount();
    expect($('#todo-today').hidden).toBe(true);
    expect($('#todo-strip .ts-main').textContent).toBe('Plan ahead');
    await act(async () => ui.setDay('2026-12-01'));
    expect($('#todo-strip').hidden).toBe(true);
  });
});

describe('to-do sheet', () => {
  it('opens from the strip, adds with When and time, groups and deletes', async () => {
    seed([todo('b', 'call mom', '2026-12-13', { when: 'tomorrow' })]);
    await mount();
    await act(async () => $('#todo-strip').click());
    expect($('#todo-modal').classList.contains('open')).toBe(true);
    expect($('#todo-modal .sheet').getAttribute('aria-label')).toBe('To-do list');
    expect($$('#td-when [data-when]').map((b) => b.textContent)).toEqual([
      'Today',
      'Every day',
      'Tomorrow',
      'This week',
      '2 weeks',
      'This month',
    ]);
    expect($('#td-time-label').textContent).toBe('Add a time for an alert');
    await act(async () => $('#td-when [data-when="week"]').click());
    expect($('#td-when [data-when="week"]').getAttribute('aria-checked')).toBe('true');
    const inp = $('#td-input') as HTMLInputElement;
    inp.value = 'clean room';
    await act(async () => {
      $('#td-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    const list = store.settings.todos as Todo[];
    expect(list[0].text).toBe('clean room');
    expect(list[0].when).toBe('week');
    expect(list[0].due).toBe('2026-12-20');
    expect($$('#td-list .td-sec h3').map((h) => h.textContent)).toEqual(['Tomorrow 1', 'Later 1']);
    // open a row, delete it
    const id = list[0].id;
    await act(async () => ($(`#td-list [data-id="${id}"] .td-text`) as HTMLElement).click());
    expect($(`#td-list [data-id="${id}"]`).classList.contains('open')).toBe(true);
    expect($(`#td-list [data-id="${id}"] [data-move="week"]`).className).toBe('ds-chip on');
    await act(async () => ($(`#td-list [data-id="${id}"] .td-del`) as HTMLElement).click());
    expect((store.settings.todos as Todo[]).map((t) => t.id)).toEqual(['b']);
    await act(async () => $('#td-close').click());
    expect(ui.isOpen('todos')).toBe(false);
  });

  it('shows the empty text', async () => {
    seed([]);
    await mount();
    await act(async () => ui.open('todos', {}));
    expect($('#td-list .td-empty').textContent).toBe('Nothing here yet. Write what you want to do and pick when.');
  });
});

describe('Home swipe delete undo', () => {
  it('shows #td-undo and puts the to-do back', async () => {
    seed([todo('a', 'buy milk', '2026-12-12'), todo('b', 'call mom', '2026-12-12')]);
    await mount();
    await act(async () => swipeDelete('a'));
    expect($('#td-undo').classList.contains('show')).toBe(true);
    expect((store.settings.todos as Todo[]).map((t) => t.id)).toEqual(['b']);
    await act(async () => ($('#td-undo button') as HTMLElement).click());
    expect((store.settings.todos as Todo[]).map((t) => t.id)).toEqual(['a', 'b']);
    expect($('#td-undo').classList.contains('show')).toBe(false);
  });
});
