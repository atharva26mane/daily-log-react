// Ask G on the real AI page (jsdom): the owner's chat of 14 Dec gives one reply per message, the same two cards
// change on each correction, Add all saves exactly them, a correction after adding can be undone, and the drink
// card's cups stepper works.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { AiLayer } from '../../src/features/ai';
import { _resetChat } from '../../src/features/ai/chatStore';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-14T11:32:00');
let root: Root;
let host: HTMLDivElement;
let toasts: string[] = [];
let offToast: () => void;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AiLayer />));
}
async function openAi(arg?: unknown) {
  await act(async () => ui.open('ai', arg === undefined ? true : arg));
}
async function type(v: string) {
  const inp = $('#chat-input') as HTMLInputElement;
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(inp, v);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function click(el: HTMLElement) {
  await act(async () => {
    el.click();
  });
}
async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW });
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
  store.data = {};
  store.settings = { onboarded: 'done' } as typeof store.settings;
  store.emit();
  cloud.me = { uid: 'u', email: 'me@example.com', name: 'Me', status: 'approved', ai: false, admin: false };
  _resetChat();
  toasts = [];
  offToast = onToast((m) => toasts.push(m));
  await mount();
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  cloud.me = null;
  vi.useRealTimers();
});

async function enter(times = 1) {
  const inp = $('#chat-input') as HTMLInputElement;
  await act(async () => {
    for (let i = 0; i < times; i++)
      inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await flush(10);
}
async function say(t: string, times = 1) {
  await type(t);
  await enter(times);
}
const aiBubbles = () => $$('#chat-log .r2-msg--ai');
const cards = () => $$('#chat-log .r2-card');
const meals = () => $$('#chat-log .r2-card .r2-big b[data-meal]').map((b) => b.getAttribute('data-meal'));
const saved = () => store.data[getTodayKey(NOW)] || [];

describe("the owner's chat of 14 Dec on the AI page", () => {
  it('one send (even a double Enter) = one reply; the same 2 cards change; Add all saves exactly them', async () => {
    await openAi();
    await say('i had 2 idlis at 11pm today and adrak chai also', 2);
    expect($$('#chat-log .r2-msg--user').length).toBe(1);
    expect(aiBubbles().length).toBe(1);
    expect(cards().length).toBe(2);
    expect(meals()).toEqual(['dinner']);
    expect(cards()[0].querySelector('.r2-big small')!.textContent).toBe('11:00 pm');
    expect(cards()[1].querySelector('.r2-big b')!.textContent).toBe('Adrak chai');
    expect(cards()[1].querySelector('.r2-cups-n')!.textContent).toBe('1 cup');
    expect($('#chat-log .r2-all').textContent).toBe('Add all (2)');
    expect(cards().map((c) => c.querySelector('.r2-card-cat')!.textContent)).toEqual([
      'Food · Dinner · 23:00',
      'Drink · 23:00 · caffeine',
    ]);

    await say('sorry 11 am as midday snack');
    expect(aiBubbles().length).toBe(2);
    expect(cards().length).toBe(2);
    expect(meals()).toEqual(['snack']);
    expect(cards()[0].querySelector('.r2-big small')!.textContent).toBe('11:00 am');
    expect(aiBubbles()[1].textContent).toContain('Changed to Snack at 11:00 am.');
    expect(cards()[0].querySelector('.r2-card-cat')!.textContent).toBe('Food · Snack · 11:00');

    await say('not lunch but snack');
    await say('You are adding it as Lunch');
    expect(aiBubbles().length).toBe(4);
    expect(cards().length).toBe(2);
    expect(meals()).toEqual(['snack']);
    expect(aiBubbles()[3].textContent).toContain('Nothing new was added');

    await click($('#chat-log .r2-all'));
    expect(saved().map((e) => [e.text, e.time, e.meal || e.caf])).toEqual([
      ['2 idlis', '11:00', 'snack'],
      ['1 cup adrak chai', '11:00', 'chai'],
    ]);
  });

  it('the cups stepper changes the drink card before adding', async () => {
    await openAi();
    await say('2 idlis and adrak chai');
    const plus = $('#chat-log .r2-cups-btn[data-cups="1"]');
    const minus = $('#chat-log .r2-cups-btn[data-cups="-1"]') as HTMLButtonElement;
    expect(minus.disabled).toBe(true);
    await click(plus);
    expect($('#chat-log .r2-cups-n').textContent).toBe('2 cups');
    await click($('#chat-log .r2-all'));
    expect(saved().map((e) => e.text)).toEqual(['2 idlis', '2 cups adrak chai']);
    expect($('#chat-log .r2-cups')).toBeNull(); // no stepper once added
  });

  it('a correction after Add all changes the saved entries and the AI undo bar puts them back', async () => {
    await openAi();
    await say('i had 2 idlis at 11pm today and adrak chai also');
    await click($('#chat-log .r2-all'));
    const ids = saved().map((e) => e.id);
    await say('sorry 11 am as midday snack');
    expect(saved().map((e) => e.id)).toEqual(ids);
    expect(saved().map((e) => e.time)).toEqual(['11:00', '11:00']);
    expect($('#ai-undo').classList.contains('show')).toBe(true);
    await click($('#ai-undo button') as HTMLElement);
    expect(saved().map((e) => e.id)).toEqual(ids);
    expect(saved().map((e) => [e.time, e.meal])).toEqual([
      ['23:00', 'dinner'],
      ['23:00', undefined],
    ]);
    expect(meals()).toEqual(['dinner']);
  });
});
