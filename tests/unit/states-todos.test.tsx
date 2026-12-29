// UI states of the to-do sheet: wrong input, draft, double tap, delete with Undo.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ui } from '../../src/app/ui';
import { clearToasts, ToastHost } from '../../src/components/kit';
import { TodosLayer } from '../../src/features/todos';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import type { Todo } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const todos = () => store.settings.todos as Todo[];
const click = (s: string) => act(async () => $(s).click());
const submit = () =>
  act(async () => {
    $('#td-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
const type = (v: string) =>
  act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call($('#td-input'), v);
    $('#td-input').dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem(KEYS.look, 'classic'); // the worlds look already deletes with the #td-undo bar
  clearToasts();
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { todos: [], todoDaily: [] };
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <>
        <TodosLayer />
        <ToastHost />
      </>,
    );
  });
  await act(async () => ui.open('todos', {}));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('to-do states', () => {
  it('explains an empty add by the field and clears it on typing', async () => {
    await submit();
    expect($('#td-input-error').textContent).toBe('Write a to-do first.');
    expect($('#td-input').getAttribute('aria-invalid')).toBe('true');
    await type('a');
    expect($('#td-input-error')).toBeNull();
  });

  it('keeps a draft over close, clears it on add, and ignores the second tap', async () => {
    await type('buy milk');
    await act(async () => ui.close('todos'));
    await act(async () => ui.open('todos', {}));
    expect(($('#td-input') as HTMLInputElement).value).toBe('buy milk');
    await submit();
    await submit();
    expect(todos().length).toBe(1);
    expect($('#td-input-error')).toBeNull();
    expect(($('#td-input') as HTMLInputElement).value).toBe('');
  });

  it('a double tap ticks once; delete can be undone, daily pattern too', async () => {
    await click('#td-when [data-when="daily"]');
    await type('walk');
    await submit();
    await click('#td-list .td-check');
    await click('#td-list .td-check');
    expect(todos()[0].done).toBe(true);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 700));
    });
    await click('#td-done-toggle');
    await click('#td-list .td-del');
    expect(todos()).toEqual([]);
    await click('.ds-toast-act');
    expect(todos().length).toBe(1);
    expect((store.settings.todoDaily as unknown[]).length).toBe(1);
  });
});
