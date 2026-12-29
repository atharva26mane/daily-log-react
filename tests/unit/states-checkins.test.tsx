// Added UI states of the check-in deck and the Forest sheet: draft, names, empty forest, keyboard pick.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ui } from '../../src/app/ui';
import { CheckinsLayer } from '../../src/features/checkins';
import { ForestLayer } from '../../src/features/forest';
import { readDraft, saveDraft } from '../../src/features/states/draft';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = (s: string) => act(async () => $(s).click());

async function mount(node: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
}

beforeEach(() => {
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { waterTarget: 2500 };
  store.emit();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

describe('check-in deck', () => {
  it('keeps the typed to-do as a draft and clears it on Add', async () => {
    saveDraft('checkin-todo', 'call bank');
    await mount(<CheckinsLayer />);
    await act(async () => ui.open('checkin', 'sleep'));
    for (let i = 0; i < 12 && !$('form[data-form="todo"]'); i++) {
      await click('[data-ck="skip"]');
      await act(async () => new Promise((r) => setTimeout(r, 450)));
    }
    const input = $('form[data-form="todo"] input') as HTMLInputElement;
    expect(input.value).toBe('call bank');
    await click('form[data-form="todo"] button');
    expect(input.value).toBe('');
    expect(readDraft('checkin-todo')).toBe('');
  }, 20000);
});

describe('forest sheet', () => {
  it('says when nothing is planted and picks a day from the keyboard', async () => {
    await mount(<ForestLayer />);
    await act(async () => ui.open('forest'));
    expect(document.body.textContent).toContain('Log water to grow your first tree.');
    const day = $('.fr-c');
    expect(day.getAttribute('tabindex')).toBe('0');
    await act(async () => {
      day.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect($('.fr-c').getAttribute('aria-pressed')).toBe('true');
  });
});
