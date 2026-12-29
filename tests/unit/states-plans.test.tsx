// States of the Plans sheet: field errors, drafts, Undo, finished and empty plans.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ui } from '../../src/app/ui';
import { clearToasts, ToastHost } from '../../src/components/kit';
import { PlansLayer } from '../../src/features/plans';
import { store } from '../../src/lib/storage/store';
import type { Plan } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = async (s: string) => act(async () => $(s).click());
const undo = async () => {
  const b = Array.from(document.querySelectorAll('button')).find((x) => x.textContent === 'Undo');
  await act(async () => b!.click());
};
const plans = () => store.settings.plans as Plan[];
const plan = (id: string, done = false): Plan => ({
  id,
  title: 'Gain 3 kg',
  why: '',
  how: '',
  due: '',
  steps: [
    { id: id + 'a', text: 'One', due: '', done },
    { id: id + 'b', text: 'Two', due: '', done },
  ],
  created: 1,
  doneAt: done ? 5 : 0,
});

async function open(list: Plan[], id?: string) {
  store.data = {};
  store.settings = { plans: list, todos: [] };
  await act(async () =>
    root.render(
      <>
        <PlansLayer />
        <ToastHost />
      </>,
    ),
  );
  await act(async () => ui.open('plans', id ?? true));
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((n) => ui.close(n));
  clearToasts();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('plans states', () => {
  it('explains a short name and a past date by the field', async () => {
    await open([]);
    await click('[data-act="mine"]');
    await click('[data-act="create"]');
    expect($('#pl-t-err').textContent).toBe('Use at least 2 letters');
    expect($('#pl-t').getAttribute('aria-invalid')).toBe('true');
    ($('#pl-t') as HTMLInputElement).value = 'Run';
    ($('#pl-d') as HTMLInputElement).value = '2000-01-01';
    await click('[data-act="create"]');
    expect($('#pl-d-err').textContent).toBe('Pick today or later');
    expect(plans()).toEqual([]);
  });

  it('keeps a new-plan draft after closing', async () => {
    await open([]);
    await click('[data-act="mine"]');
    const input = $('#pl-t') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      set.call(input, 'Read more');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => ui.close('plans'));
    await act(async () => ui.open('plans'));
    await click('[data-act="mine"]');
    expect(($('#pl-t') as HTMLInputElement).value).toBe('Read more');
    await click('[data-act="create"]');
    expect(localStorage.getItem('daily_log_draft_plan-title')).toBeNull();
  });

  it('undoes a removed step and a deleted plan', async () => {
    await open([plan('p1')], 'p1');
    await click('[data-sid="p1a"] [data-act="del"]');
    expect(plans()[0].steps.length).toBe(1);
    await undo();
    expect(plans()[0].steps.map((s) => s.text)).toEqual(['One', 'Two']);
    clearToasts();
    await click('[data-act="delplan"]');
    await click('[data-act="delplan"]');
    expect(plans()).toEqual([]);
    await undo();
    expect(plans()[0].id).toBe('p1');
  });

  it('says when a plan is finished, has no steps, or a blank step is added', async () => {
    await open([plan('p1', true)], 'p1');
    expect($('.pl-complete').textContent).toBe('All steps done. Well done!');
    await act(async () => {
      $('#pl-addstep').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect($('#pl-step-err').textContent).toBe('Type a step first');
    await act(async () => ui.close('plans'));
    await open([{ ...plan('p2'), steps: [] }], 'p2');
    expect(document.body.textContent).toContain('No steps yet');
  });
});
