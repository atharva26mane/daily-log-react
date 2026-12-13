// jsdom render checks of the Send feedback sheet (old #fb-modal): words, empty box on each open, the 3-character rule,
// the insert into `feedback`, close + "Thank you. Sent.", and "Could not send. Try again." on an error.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { FeedbackLayer } from '../../src/features/feedback';
import { fakeSupabase, type FakeCall, type Reply } from './fake-supabase';

const sb = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../src/lib/supabase/client', () => ({ getSupabase: () => sb.client }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let toasts: string[];
let offToast: () => void;
let calls: FakeCall[];
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });
function useDb(reply: (c: FakeCall) => Reply) {
  const f = fakeSupabase(reply);
  sb.client = f.client;
  calls = f.calls;
}
async function typeText(v: string) {
  const ta = $('#fb-text') as HTMLTextAreaElement;
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  await act(async () => {
    set.call(ta, v);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
async function send() {
  await act(async () => $('#fb-send').click());
  await flush();
}

beforeEach(async () => {
  ui.openNames().forEach((n) => ui.close(n));
  cloud.me = { uid: 'u1', email: 'test@example.com', name: 'Test', status: 'approved', ai: false, admin: false };
  toasts = [];
  offToast = onToast((m) => toasts.push(m));
  useDb(() => ({}));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<FeedbackLayer />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  cloud.me = null;
});

describe('Send feedback sheet', () => {
  it('draws the old sheet', async () => {
    expect($('#fb-modal').classList.contains('open')).toBe(false);
    await act(async () => ui.open('feedback'));
    expect($('#fb-modal').classList.contains('open')).toBe(true);
    expect($('#fb-modal .sheet').getAttribute('aria-label')).toBe('Send feedback');
    expect($('#fb-modal .sheet').className).toBe('sheet settings-sheet r5-sheet');
    expect($('#fb-modal .sheet-title').textContent).toBe('Send feedback');
    expect($('#fb-close').textContent).toBe('Close');
    expect($('#fb-modal .set-note').textContent).toBe(
      'Tell me what is confusing, missing or broken. I read every message.',
    );
    const ta = $('#fb-text') as HTMLTextAreaElement;
    expect(ta.className).toBe('fb-text r5-textarea');
    expect(ta.maxLength).toBe(1500);
    expect(ta.rows).toBe(6);
    expect(ta.placeholder).toBe('Your message');
    expect($('#fb-send').className).toBe('ds-btn ds-btn--primary ds-btn--block');
    expect($('#fb-send').textContent).toBe('Send feedback');
  });

  it('needs at least 3 characters', async () => {
    await act(async () => ui.open('feedback'));
    await typeText('  hi  ');
    await send();
    expect(toasts).toEqual(['Write a message first']);
    expect(calls).toEqual([]);
    expect(ui.isOpen('feedback')).toBe(true);
  });

  it('saves to the feedback table, closes and thanks; the box is empty next time', async () => {
    await act(async () => ui.open('feedback'));
    await typeText('  The water tank is too small  ');
    await send();
    expect(calls).toEqual([
      {
        table: 'feedback',
        op: 'insert',
        arg: { user_id: 'u1', name: 'Test', email: 'test@example.com', message: 'The water tank is too small' },
      },
    ]);
    expect(ui.isOpen('feedback')).toBe(false);
    expect(toasts).toEqual(['Thank you. Sent.']);
    await act(async () => ui.open('feedback'));
    expect(($('#fb-text') as HTMLTextAreaElement).value).toBe('');
  });

  it('keeps the sheet open when the save fails', async () => {
    useDb(() => ({ error: { message: 'down' } }));
    await act(async () => ui.open('feedback'));
    await typeText('Please add dark mode');
    await send();
    expect(toasts).toEqual(['Could not send. Try again.']);
    expect(ui.isOpen('feedback')).toBe(true);
    expect(($('#fb-text') as HTMLTextAreaElement).value).toBe('Please add dark mode');
  });

  it('Close and the backdrop close it', async () => {
    await act(async () => ui.open('feedback'));
    await act(async () => $('#fb-close').click());
    expect(ui.isOpen('feedback')).toBe(false);
    await act(async () => ui.open('feedback'));
    await act(async () => $('#fb-modal').click());
    expect(ui.isOpen('feedback')).toBe(false);
  });
});
