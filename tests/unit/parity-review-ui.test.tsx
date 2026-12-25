// jsdom checks for the fixes from the old-vs-new screenshot review (docs: /parity/review.md):
// the Settings page keeps the Home look under it, the rows that closed the old Settings page first,
// the Water sizes row text, and the AI page's v3-typing class after a send.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { AiLayer } from '../../src/features/ai';
import { _resetChat } from '../../src/features/ai/chatStore';
import { SettingsPage } from '../../src/features/settings';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
let root: Root | null = null;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;

async function click(el: Element | null) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
}
async function tick(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
async function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}
/** Settings is shown over `from`, like a tap on the Settings tab. */
async function toSettings(from: 'home' | 'water' | 'history') {
  await act(async () => {
    ui.setTab(from);
    ui.setTab('settings');
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  document.body.className = '';
  ui.openNames().forEach((n) => ui.close(n));
  ui.setDay(null);
  ui.setTab('home');
  store.data = {};
  store.settings = { onboarded: 'done', name: 'Asha Rao', profile: { wake: '06:30', bed: '23:00' } };
  store.emit();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  host?.remove();
  vi.useRealTimers();
});

describe('Settings page over Home', () => {
  it('Settings opens from More now, so there is no Home or Water look under it', async () => {
    document.body.classList.add('hx-home');
    await toSettings('home');
    await mount(<SettingsPage />);
    await tick(1);
    expect(document.body.classList.contains('hx-home')).toBe(false);
    expect(document.body.classList.contains('hx-water')).toBe(false);
    expect(document.body.classList.contains('set-page')).toBe(true);
  });

  it('no Home look over History or a past day', async () => {
    document.body.classList.add('hx-home');
    await toSettings('history');
    await mount(<SettingsPage />);
    await tick(1);
    expect(document.body.classList.contains('hx-home')).toBe(false);
    await act(async () => root!.unmount());
    root = null;

    document.body.classList.add('hx-home');
    await act(async () => ui.setDay('2026-12-01'));
    await toSettings('home');
    await mount(<SettingsPage />);
    await tick(1);
    expect(document.body.classList.contains('hx-home')).toBe(false);
  });

  it('Water sizes row shows "Glass 200 · Cup 250 · Katori 100" (old label)', async () => {
    await toSettings('home');
    await mount(<SettingsPage />);
    expect($('#set-wsz-val').textContent).toBe('Glass 200 · Cup 250 · Katori 100');
  });
});

describe('rows that closed the old Settings page first', () => {
  it('Lock, Feedback and Admin close the page, then open their sheet at once', async () => {
    for (const [row, sheet] of [
      ['set-lock-row', 'lock'],
      ['set-fb-row', 'feedback'],
      ['set-admin-row', 'admin'],
    ] as const) {
      await toSettings('home');
      // the Admin row shows for an admin only
      cloud.me = {
        uid: 'u',
        email: 'me@example.com',
        name: 'Me',
        status: 'approved',
        ai: false,
        admin: row === 'set-admin-row',
      };
      await mount(<SettingsPage />);
      await click($('#' + row));
      expect(ui.tab).toBe('more'); // Settings opens from More, so the page under it is More
      expect(ui.isOpen(sheet)).toBe(true);
      await act(async () => {
        ui.close(sheet);
        root!.unmount();
      });
      root = null;
      host.remove();
    }
  });

  it('Water sizes, Categories, My plan, AI memory and Bottle open after the old short wait', async () => {
    for (const [row, sheet, wait] of [
      ['set-wsz-row', 'water-sizes', 140],
      ['set-cats-row', 'categories', 120],
      ['set-plan-row', 'onboarding', 150],
      ['set-mem-row', 'memory', 140],
      ['set-bottle-row', 'bottle', 140],
    ] as const) {
      await toSettings('water');
      await mount(<SettingsPage />);
      if (!$('#' + row)) await click($('#set-adv-row')); // What the AI remembers is under Advanced
      await click($('#' + row));
      expect(ui.tab).toBe('more');
      expect(ui.isOpen(sheet)).toBe(false);
      await tick(wait);
      expect(ui.isOpen(sheet)).toBe(true);
      await act(async () => {
        ui.close(sheet);
        root!.unmount();
      });
      root = null;
      host.remove();
    }
  });

  it('Theme and Backup keep the Settings page under the sheet', async () => {
    await toSettings('home');
    await mount(<SettingsPage />);
    await click($('#set-theme-row'));
    expect(ui.tab).toBe('settings');
    expect(ui.isOpen('theme')).toBe(true);
    await act(async () => ui.close('theme'));
    await click($('#set-backup-row'));
    expect(ui.tab).toBe('settings');
    expect(ui.isOpen('backup')).toBe(true);
  });
});

describe('AI page v3-typing', () => {
  beforeEach(() => {
    cloud.me = { uid: 'u', email: 'me@example.com', name: 'Me', status: 'approved', ai: false, admin: false };
    _resetChat();
  });
  afterEach(() => {
    cloud.me = null;
  });

  it('stays on after a send (old box emptied without an input event) and goes off when the page closes', async () => {
    store.settings = { ...store.settings, aiAutoWater: false };
    await mount(<AiLayer />);
    await act(async () => ui.open('ai'));
    expect($('#chat-modal').classList.contains('v3-typing')).toBe(false);
    const inp = $('#chat-input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inp, 'Drank 500 ml water');
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect($('#chat-modal').classList.contains('v3-typing')).toBe(true);
    await click($('#chat-send-btn'));
    await tick(10);
    expect(inp.value).toBe('');
    expect($('#chat-modal').classList.contains('v3-typing')).toBe(true);
    await act(async () => ui.close('ai'));
    await act(async () => ui.open('ai'));
    expect($('#chat-modal').classList.contains('v3-typing')).toBe(false);
  });

  it('a chip sends with v3-typing on', async () => {
    await mount(<AiLayer />);
    await act(async () => ui.open('ai'));
    const chip = $('#ai-chips [data-ai-chip]:not([data-ai-skip])');
    await click(chip);
    await tick(10);
    expect($('#chat-modal').classList.contains('v3-typing')).toBe(true);
  });
});
