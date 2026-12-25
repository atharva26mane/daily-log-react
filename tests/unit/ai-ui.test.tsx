// jsdom render checks of the AI page (sheet 'ai'), the memory sheet and the AI undo bar, plus the small lib
// hooks the page uses (sendChat onThinking / onDebug / getWorld, aiWhyText).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { AiLayer } from '../../src/features/ai';
import { _resetChat } from '../../src/features/ai/chatStore';
import { sendChat, type ChatDeps } from '../../src/lib/ai/chat';
import { AiClient, aiWhyText, type AiServerResult } from '../../src/lib/ai/client';
import { DEFAULT_UI, type ChatMsg } from '../../src/lib/ai/types';
import { store } from '../../src/lib/storage/store';
import { getTodayKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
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

describe('AI page markup', () => {
  it('opens as the old #chat-modal with header, greeting, tones, starters and the typing row', async () => {
    expect($('#chat-modal').classList.contains('open')).toBe(false);
    await openAi();
    const ov = $('#chat-modal');
    expect(ov.classList.contains('open')).toBe(true);
    expect(ov.classList.contains('v3-empty')).toBe(true);
    const sheet = $('#chat-modal .sheet');
    expect(sheet.className).toBe('sheet chat-sheet r2-page');
    expect(sheet.getAttribute('aria-label')).toBe('Talk to AI');
    expect($('#ai-title').textContent).toBe('AI');
    expect($('#chat-plan-btn').getAttribute('aria-pressed')).toBe('false');
    expect($('#ai-hello-h').textContent).toBe('Good morning');
    expect($('#ai-hello-p').textContent).toBe('What happened today?');
    expect($('#ai-status-line').textContent).toBe('Ready when you are');
    expect($$('#ai-tone-row [role="radio"]').map((b) => b.dataset.aiTone)).toEqual(['calm', 'coach', 'short']);
    expect($('#ai-tone-row [data-ai-tone="calm"]').getAttribute('aria-checked')).toBe('true');
    expect($$('#chat-log .r2-start button').length).toBe(4);
    expect($('#chat-log .r2-hint-empty').textContent).toContain('Example:');
    expect($('#chat-input').getAttribute('placeholder')).toBe('Tell me what you did...');
    expect($('#chat-send-btn').classList.contains('empty')).toBe(true);
    expect($$('#ai-chips [data-ai-chip]').length).toBeGreaterThan(0);
    expect(document.body.classList.contains('ai-open')).toBe(true);
  });

  it('the ... menu turns plan mode on; the pill turns it off', async () => {
    await openAi();
    await click($('#ai-menu-btn'));
    expect($('#ai-menu').classList.contains('open')).toBe(true);
    expect($('#ai-menu-btn').getAttribute('aria-expanded')).toBe('true');
    await click($('#ai-menu [data-v3="plan"]'));
    expect($('#ai-menu').classList.contains('open')).toBe(false);
    expect($('#ai-menu-plan').textContent).toBe('On');
    expect($('#chat-plan-btn').getAttribute('aria-pressed')).toBe('true');
    expect($('#chat-input').getAttribute('placeholder')).toBe('Tell me a goal to plan...');
    expect($('#chat-plan-btn').getAttribute('aria-pressed')).toBe('true');
    await click($('#chat-plan-btn'));
    expect($('#chat-plan-btn').getAttribute('aria-pressed')).toBe('false');
  });

  it('tone buttons save the tone', async () => {
    await openAi();
    await click($('#ai-tone-row [data-ai-tone="short"]'));
    expect(store.settings.aiTone).toBe('short');
    expect($('#ai-tone-row [data-ai-tone="short"]').getAttribute('aria-checked')).toBe('true');
  });

  it('Back closes the page', async () => {
    await openAi();
    await click($('#ai-back'));
    expect(ui.isOpen('ai')).toBe(false);
    expect(document.body.classList.contains('ai-open')).toBe(false);
  });
});

describe('chat', () => {
  it('a plain water line makes a card; Add saves it with a toast', async () => {
    store.settings = { ...store.settings, aiAutoWater: false };
    await openAi();
    await type('Drank 500 ml water');
    expect($('#chat-send-btn').classList.contains('empty')).toBe(false);
    expect($('#chat-modal').classList.contains('v3-typing')).toBe(true);
    await click($('#chat-send-btn'));
    await flush(10);
    expect(($('#chat-input') as HTMLInputElement).value).toBe('');
    expect($('#chat-log .r2-msg--user').textContent).toBe('Drank 500 ml water');
    const card = $('#chat-log .r2-card');
    expect(card).toBeTruthy();
    expect(card.querySelector('.r2-big b')!.textContent).toContain('ml');
    expect($('#ai-status-line').textContent).toBe('Tap Apply or Skip');
    await click(card.querySelector('[data-act="add"]') as HTMLElement);
    const list = store.data[getTodayKey(NOW)] || [];
    expect(list.length).toBe(1);
    expect(list[0].cat).toBe('water');
    expect(toasts).toContain('Added');
    expect($('#chat-log .r2-card .r2-state').getAttribute('data-v3')).toBe('Saved');
  });

  it('a meal reminder card shows the meal and gap, both editable, and saves the link', async () => {
    await openAi();
    await type('remind me to take vitamin D after lunch');
    await click($('#chat-send-btn'));
    await flush(10);
    const card = $('#chat-log .r2-card');
    expect(card.querySelector('.r2-card-cat')!.textContent).toBe('Reminder · 20 min after lunch · every day');
    expect(card.querySelector('.r2-card-text')!.textContent).toBe('take vitamin D');
    expect(card.querySelector('[data-meal="lunch"]')!.classList.contains('on')).toBe(true);
    await click(card.querySelector('[data-gap="30"]') as HTMLElement);
    expect($('#chat-log .r2-card .r2-card-cat').textContent).toBe('Reminder · 30 min after lunch · every day');
    await click($('#chat-log .r2-card [data-meal="dinner"]'));
    await click($('#chat-log .r2-card [data-rel="before"]'));
    expect($('#chat-log .r2-card .r2-card-cat').textContent).toBe('Reminder · 30 min before dinner · every day');
    await click($('#chat-log .r2-card [data-act="add"]'));
    const c = store.settings.reminders!.custom![0];
    expect(c.label).toBe('take vitamin D');
    expect(c.meal).toEqual({ meal: 'dinner', rel: 'before', gap: 30 });
    expect(c.time).toBe('20:00');
    expect(c.days).toEqual([]);
    expect(toasts.join('|')).toContain('30 min before dinner');
    expect($('#chat-log .r2-card [data-gap]')).toBeNull();
  });

  it('save water right away: the card is added by itself, with Undo for 5 s', async () => {
    await openAi();
    await type('Drank 500 ml water');
    await click($('#chat-send-btn'));
    await flush(700);
    expect((store.data[getTodayKey(NOW)] || []).length).toBe(1);
    expect($('#chat-log .r2-autotext').textContent).toBe('Saved 500 ml of water.');
    await click($('#chat-log [data-v3undo]'));
    expect((store.data[getTodayKey(NOW)] || []).length).toBe(0);
    expect(toasts).toContain('Undone. Nothing was saved.');
  });

  it('AI off for the account: the plain off message, no card', async () => {
    await openAi();
    await type('How is my day going?');
    await click($('#chat-send-btn'));
    await flush(10);
    const ai = $$('#chat-log .r2-msg--ai');
    expect(ai[ai.length - 1].textContent).toContain(
      'AI is not switched on for your account yet. Ask the admin to turn on AI access for you.',
    );
  });

  it('opening with {send} sends the text', async () => {
    store.settings = { ...store.settings, aiAutoWater: false };
    await openAi({ send: 'water 250' });
    await flush(200);
    expect($('#chat-log .r2-msg--user').textContent).toBe('water 250');
  });

  it('Skip chip skips every waiting card', async () => {
    store.settings = { ...store.settings, aiAutoWater: false };
    await openAi();
    await type('Drank 500 ml water');
    await click($('#chat-send-btn'));
    await flush(10);
    const skip = $$('#ai-chips [data-ai-chip]').find((b) => b.dataset.aiSkip === '1')!;
    expect(skip.textContent).toBe('Skip');
    await click(skip);
    expect($('#chat-log .r2-card').classList.contains('is-off')).toBe(true);
    expect((store.data[getTodayKey(NOW)] || []).length).toBe(0);
  });

  it('Clear empties the chat', async () => {
    store.settings = { ...store.settings, aiAutoWater: false };
    await openAi();
    await type('water 250');
    await click($('#chat-send-btn'));
    await flush(10);
    await click($('#ai-menu-btn'));
    await click($('#ai-menu [data-v3="clear"]'));
    expect($$('#chat-log .r2-msg').length).toBe(0);
    expect($('#chat-modal').classList.contains('v3-empty')).toBe(true);
  });
});

describe('memory sheet', () => {
  it('lists notes, removes one, and forgets all on the second tap', async () => {
    store.settings = { ...store.settings, aiNotes: ['wakes at 7', 'bottle is 1 litre'] };
    await act(async () => ui.open('memory'));
    expect($('#mem-modal .sheet').getAttribute('aria-label')).toBe('What the AI remembers');
    expect($$('#mem-body .r2-note-row').map((l) => l.textContent)).toEqual(['wakes at 7', 'bottle is 1 litre']);
    await click($('#mem-body [data-mdel="0"]'));
    expect(store.settings.aiNotes).toEqual(['bottle is 1 litre']);
    await click($('#mem-clear'));
    expect($('#mem-clear').textContent).toBe('Tap again');
    await click($('#mem-clear'));
    expect(store.settings.aiNotes).toEqual([]);
    expect($('#mem-body p').textContent).toContain('Nothing yet.');
  });
});

describe('lib hooks used by the page', () => {
  it('aiWhyText', () => {
    expect(aiWhyText(null)).toBe('');
    expect(aiWhyText({ ai: false })).toContain('not switched on');
    expect(aiWhyText({ ai: true })).toContain('could not be reached');
  });

  it('sendChat calls onThinking before the AI call, onDebug on failure, and reads the world again after', async () => {
    vi.useRealTimers();
    const order: string[] = [];
    const client = new AiClient({
      isOn: () => true,
      server: async () => {
        order.push('server');
        return { why: 'busy', detail: 'x' } as AiServerResult;
      },
      sleep: async () => {},
    });
    const w0 = { data: {}, settings: {}, ui: { ...DEFAULT_UI } };
    const w1 = { data: { x: [] }, settings: {}, ui: { ...DEFAULT_UI } };
    const deps: ChatDeps = {
      client,
      now: NOW,
      dayKey: getTodayKey(NOW),
      alertsOn: false,
      viewingPastDay: false,
      planMode: false,
      onThinking: () => order.push('thinking'),
      onDebug: (d) => order.push('debug:' + d.slice(0, 6)),
      getWorld: () => w1,
    };
    const h: ChatMsg[] = [];
    const r = await sendChat('how is my plan going this week then', h, w0, deps);
    expect(order[0]).toBe('thinking');
    expect(order).toContain('server');
    expect(order[order.length - 1].startsWith('debug:')).toBe(true);
    expect(r.calledAi).toBe(true);
    expect(r.world).toBe(w1);
  });
});
