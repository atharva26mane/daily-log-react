// Send feedback states: draft kept, offline, one send at a time, retry, draft cleared once sent.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { FeedbackLayer } from '../../src/features/feedback';
import { readDraft } from '../../src/features/states/draft';
import { fakeSupabase, type Reply } from './fake-supabase';

const sb = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../src/lib/supabase/client', () => ({ getSupabase: () => sb.client }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let reply: Reply;
let calls: unknown[];
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;
const click = () =>
  act(async () => {
    $('#fb-send').click();
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });

beforeEach(async () => {
  localStorage.clear();
  cloud.me = { uid: 'u1', email: 'test@example.com', name: 'Test', status: 'approved', ai: false, admin: false };
  reply = {};
  const f = fakeSupabase(() => reply);
  sb.client = f.client;
  calls = f.calls;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<FeedbackLayer />));
  await act(async () => ui.open('feedback'));
  const ta = $<HTMLTextAreaElement>('#fb-text');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(ta, 'Add dark mode');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  cloud.me = null;
  vi.restoreAllMocks();
});

describe('feedback states', () => {
  it('offline: no send, draft kept', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await click();
    expect(calls).toHaveLength(0);
    expect($('[role="alert"]').textContent).toContain('No internet');
    expect(readDraft('feedback')).toBe('Add dark mode');
  });

  it('error offers retry, then success clears the draft', async () => {
    reply = { error: { message: 'down' } };
    await click();
    expect($('#fb-send').textContent).toBe('Try again');
    reply = {};
    await click();
    expect(calls).toHaveLength(2);
    expect(readDraft('feedback')).toBe('');
    expect(ui.isOpen('feedback')).toBe(false);
  });

  it('two quick taps send once', async () => {
    await act(async () => {
      $('#fb-send').click();
      $('#fb-send').click();
      for (let i = 0; i < 8; i++) await Promise.resolve();
    });
    expect(calls).toHaveLength(1);
  });
});
