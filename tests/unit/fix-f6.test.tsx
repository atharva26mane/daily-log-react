// @vitest-environment jsdom
// f6: the AI screen upgrades (memory page, stop, waiting bar, date lines, brief, growing box).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { AiLayer } from '../../src/features/ai';
import { _resetChat, chat, sendChat, STOPPED_MSG } from '../../src/features/ai/chatStore';
import { saveDraft } from '../../src/features/states/draft';
import { store } from '../../src/lib/storage/store';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T09:00:00');
let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = (el: HTMLElement) => act(async () => el.click());
const box = () => $('#chat-input') as HTMLTextAreaElement;
const openAi = () => act(async () => ui.open('ai', true));

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW });
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
  store.data = {};
  store.settings = { onboarded: 'done' } as typeof store.settings;
  cloud.me = { uid: 'u', email: 'a@example.com', name: 'A', status: 'approved', ai: false, admin: false };
  _resetChat();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AiLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  cloud.me = null;
  vi.useRealTimers();
});

describe('AI screen', () => {
  it('opens the memory page from the menu; add, pin and switch off', async () => {
    await openAi();
    await click($('#ai-menu [data-v3="memory"]'));
    const input = $('#mem-add') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'I wake at 7');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click($('#mem-add-btn'));
    expect(store.settings.aiNotes).toEqual(['I wake at 7']);
    await click($('#mem-body [data-mpin="0"]'));
    expect($('#mem-body [data-mpin="0"]').getAttribute('aria-pressed')).toBe('true');
    await click($('#mem-on'));
    expect(($('#mem-add') as HTMLInputElement).disabled).toBe(true);
  });

  it('a follow-up chip keeps the typed draft; morning brief shows', async () => {
    saveDraft('ai-chat', 'half a line');
    store.data = {
      [shiftDateKey(getTodayKey(NOW), -1)]: [{ id: 'a', cat: 'food', text: 'poha', time: '09:00' }],
    } as typeof store.data;
    await act(async () => root.unmount());
    root = createRoot(host);
    await act(async () => root.render(<AiLayer />));
    await openAi();
    expect($('.r2-brief-card').textContent).toContain('water');
    await click($('.r2-brief-chips [data-follow]'));
    expect(box().tagName).toBe('TEXTAREA');
    expect(box().value).toBe('half a line');
  });

  it('Stop restores the line; a second line waits while busy', async () => {
    cloud.me = { ...cloud.me!, ai: true };
    vi.spyOn(cloud, 'aiOn').mockReturnValue(true);
    vi.spyOn(cloud, 'aiServer').mockReturnValue(new Promise(() => {}));
    saveDraft('ai-chat', 'tell me something nice');
    await act(async () => root.unmount());
    root = createRoot(host);
    await act(async () => root.render(<AiLayer />));
    await openAi();
    await click($('#chat-send-btn'));
    expect(chat.busy).toBe(true);
    await click($('#chat-stop-btn'));
    expect(chat.busy).toBe(false);
    expect(box().value).toBe('tell me something nice');
    expect($('.r2-msg.is-stopped').textContent).toContain(STOPPED_MSG);
    await act(async () => void vi.advanceTimersByTime(2000));
    await click($('#chat-send-btn'));
    await act(async () => void sendChat('and one more'));
    expect(chat.waiting).toEqual(['and one more']);
    await click($('#ai-menu [data-v3="clear"]'));
    expect(chat.history).toEqual([]);
    expect(chat.busy).toBe(false);
    vi.restoreAllMocks();
  });

  it('shows date lines and the waiting bar, and Dismiss skips all', async () => {
    const card = (text: string) =>
      ({ cat: 'notes', text, time: '09:00', day: 'today', status: 'pending', dayKey: getTodayKey(NOW) }) as const;
    await openAi();
    await act(async () => {
      chat.history.push(
        { role: 'user', text: 'old', at: NOW.getTime() - 86400000 },
        { role: 'model', text: 'two', at: NOW.getTime(), proposals: [{ ...card('a') }, { ...card('b') }] },
      );
      ui.close('ai');
    });
    await openAi();
    expect(Array.from(document.querySelectorAll('.r2-day'), (e) => e.textContent)).toEqual(['Yesterday', 'Today']);
    expect($('.r2-pending').textContent).toContain('2 waiting to add');
    await click($('#chat-pending-skip'));
    expect($('.r2-pending')).toBeNull();
  });
});
