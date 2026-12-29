// @vitest-environment jsdom
// Talk to AI states: the typed draft survives a restart and goes once sent; accessible names.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { AiLayer } from '../../src/features/ai';
import { _resetChat } from '../../src/features/ai/chatStore';
import { readDraft, saveDraft } from '../../src/features/states/draft';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const box = () => document.querySelector('#chat-input') as HTMLInputElement;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { onboarded: 'done' } as typeof store.settings;
  cloud.me = { uid: 'u', email: 'a@example.com', name: 'A', status: 'approved', ai: false, admin: false };
  _resetChat();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  cloud.me = null;
});

async function open() {
  await act(async () => root.render(<AiLayer />));
  await act(async () => ui.open('ai', true));
}

describe('AI chat box', () => {
  it('brings a saved draft back and clears it once sent', async () => {
    saveDraft('ai-chat', 'had 2 rotis');
    await open();
    expect(box().value).toBe('had 2 rotis');
    await act(async () => (document.querySelector('#chat-send-btn') as HTMLElement).click());
    expect(box().value).toBe('');
    expect(readDraft('ai-chat')).toBe('');
  });

  it('names the box and the send button', async () => {
    await open();
    expect(box().getAttribute('aria-label')).toBe('Message for the AI');
    expect(document.querySelector('#chat-send-btn')?.getAttribute('aria-label')).toBe('Send');
  });
});
