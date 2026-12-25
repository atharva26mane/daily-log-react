// jsdom render checks of the admin panel (old #admin-modal): who sees it, the people list order, chips and buttons,
// Approve / Block / AI access calls and toasts, the "N waiting" badge, and the feedback list with Delete.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { AdminLayer } from '../../src/features/admin';
import { adminBadge } from '../../src/lib/admin/badge';
import { fakeSupabase, type FakeCall, type Reply } from './fake-supabase';

const sb = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../src/lib/supabase/client', () => ({ getSupabase: () => sb.client }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse('2026-12-12T10:18:00Z');
const ME = '00000000-0000-4000-8000-000000000001';
const iso = (msAgo: number) => new Date(NOW - msAgo).toISOString();
const PEOPLE = [
  {
    id: 'b1',
    email: 'b@x.com',
    name: 'Blocked Bo',
    status: 'blocked',
    ai_access: false,
    created_at: iso(9e8),
    last_seen: iso(9e8),
  },
  {
    id: ME,
    email: 'atharva26mane@gmail.com',
    name: 'Admin',
    status: 'approved',
    ai_access: true,
    created_at: iso(5e9),
    last_seen: iso(10000),
  },
  {
    id: 'a1',
    email: 'a@x.com',
    name: 'Asha',
    status: 'approved',
    ai_access: true,
    created_at: iso(3e8),
    last_seen: iso(7200000),
  },
  {
    id: 'p1',
    email: 'p@x.com',
    name: null,
    status: 'pending',
    ai_access: false,
    created_at: iso(600000),
    last_seen: iso(600000),
  },
];
const FEEDBACK = [
  { id: 'f1', name: 'Asha', email: 'a@x.com', message: 'Old note', created_at: iso(86400000) },
  { id: 'f2', name: '', email: 'p@x.com', message: 'Newest <b>note</b>', created_at: iso(60000) },
];

let root: Root;
let host: HTMLDivElement;
let toasts: string[];
let offToast: () => void;
let calls: FakeCall[];
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  });

function useDb(reply: (c: FakeCall) => Reply) {
  const f = fakeSupabase(reply);
  sb.client = f.client;
  calls = f.calls;
}
const okDb = (c: FakeCall): Reply => {
  if (c.table === 'profiles' && c.op === 'select' && c.arg === 'id') return { count: 1 };
  if (c.table === 'profiles' && c.op === 'select') return { data: PEOPLE.map((p) => ({ ...p })) };
  if (c.table === 'feedback' && c.op === 'select') return { data: FEEDBACK.map((f) => ({ ...f })) };
  return {};
};

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<AdminLayer />));
  await flush();
}
async function openAdmin() {
  await act(async () => ui.open('admin'));
  await flush();
}

beforeEach(() => {
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  ui.openNames().forEach((n) => ui.close(n));
  cloud.me = { uid: ME, email: 'atharva26mane@gmail.com', name: 'Admin', status: 'approved', ai: true, admin: true };
  toasts = [];
  offToast = onToast((m) => toasts.push(m));
  adminBadge.set(0);
  useDb(okDb);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  cloud.me = null;
  vi.restoreAllMocks();
});

describe('Admin panel', () => {
  it('is not there for anyone but the admin', async () => {
    cloud.me = { uid: 'u2', email: 'someone@x.com', name: 'S', status: 'approved', ai: false, admin: false };
    await mount();
    await openAdmin();
    expect($('#admin-modal')).toBeNull();
    expect(calls.length).toBe(0);
  });

  it('sets the "N waiting" badge right after the admin signs in', async () => {
    await mount();
    expect(calls[0]).toMatchObject({ table: 'profiles', op: 'select', arg: 'id', eq: ['status', 'pending'] });
    expect(adminBadge.get()).toBe('1 waiting');
  });

  it('lists people: waiting, then approved, then blocked, with the old chips, words and buttons', async () => {
    await mount();
    await openAdmin();
    expect($('#admin-modal').classList.contains('open')).toBe(true);
    expect($('#admin-modal .sheet').getAttribute('aria-label')).toBe('Admin');
    expect($('#admin-modal .sheet-title').textContent).toBe('Admin');
    expect($('#adm-close').textContent).toBe('Done');
    const cards = $$('#adm-list .adm-card');
    expect(cards.map((c) => c.querySelector('b')!.textContent)).toEqual([
      'No name',
      'Admin (you)',
      'Asha',
      'Blocked Bo',
    ]);
    expect(cards.map((c) => c.querySelector('.adm-chip')!.className)).toEqual([
      'adm-chip st-pending',
      'adm-chip st-approved',
      'adm-chip st-approved',
      'adm-chip st-blocked',
    ]);
    expect(cards[0].querySelector('.adm-chip')!.textContent).toBe('Waiting');
    expect(cards[0].querySelector('.adm-meta')!.textContent).toBe('Last active 10 min ago. Joined 10 min ago.');
    expect(cards[0].querySelector('.adm-mail')!.textContent).toBe('p@x.com');
    expect(
      Array.from(cards[0].querySelectorAll('button')).map((b) => [b.textContent, b.className, b.dataset.a]),
    ).toEqual([
      ['Approve', 'ds-btn ds-btn--secondary adm-btn main', 'approve'],
      ['Approve with AI', 'ds-btn ds-btn--secondary adm-btn main', 'approve-ai'],
      ['Block', 'ds-btn ds-btn--danger adm-btn', 'block'],
    ]);
    expect(cards[1].querySelector('.adm-actions')).toBeNull();
    expect(cards[2].querySelector('button')!.textContent).toBe('Block');
    const sw = cards[2].querySelector('.adm-ai input') as HTMLInputElement;
    expect(cards[2].querySelector('.adm-ai')!.textContent).toBe('AI access');
    expect(sw.checked).toBe(true);
    expect(Array.from(cards[3].querySelectorAll('button')).map((b) => b.textContent)).toEqual(['Approve']);
    expect(adminBadge.get()).toBe('1 waiting');
    expect($$('#admin-modal .r5-note').map((n) => n.textContent)).toContain(
      "You see name, email and last active. Never anyone's logs.",
    );
  });

  it('Approve with AI saves, toasts "Saved" and reloads the list', async () => {
    await mount();
    await openAdmin();
    const before = calls.length;
    await act(async () => $('#adm-list [data-a="approve-ai"][data-id="p1"]').click());
    await flush();
    expect(calls[before]).toEqual({
      table: 'profiles',
      op: 'update',
      arg: { status: 'approved', ai_access: true },
      eq: ['id', 'p1'],
    });
    expect(calls[before + 1]).toMatchObject({ table: 'profiles', op: 'select' });
    expect(toasts).toEqual(['Saved']);
  });

  it('Block on a failed save toasts "Could not save"', async () => {
    await mount();
    await openAdmin();
    useDb((c) => (c.op === 'update' ? { error: { message: 'no' } } : okDb(c)));
    await act(async () => $('#adm-list [data-a="block"][data-id="a1"]').click());
    await flush();
    expect(calls[0]).toMatchObject({ op: 'update', arg: { status: 'blocked', ai_access: false }, eq: ['id', 'a1'] });
    expect(toasts).toEqual(['Could not save']);
  });

  it('the AI access switch saves at once and flips back when the save fails', async () => {
    await mount();
    await openAdmin();
    const sw = () => $('#adm-list input[data-a="ai"][data-id="a1"]') as HTMLInputElement;
    await act(async () => sw().click());
    await flush();
    expect(calls.at(-1)).toEqual({ table: 'profiles', op: 'update', arg: { ai_access: false }, eq: ['id', 'a1'] });
    expect(sw().checked).toBe(false);
    expect(toasts).toEqual(['AI access off']);
    useDb((c) => (c.op === 'update' ? { error: { message: 'no' } } : okDb(c)));
    await act(async () => sw().click());
    await flush();
    expect(sw().checked).toBe(false);
    expect(toasts).toEqual(['AI access off', 'Could not save']);
  });

  it('shows the load error and the empty list', async () => {
    useDb((c) => (c.op === 'select' && c.arg !== 'id' ? { error: { message: 'x' } } : okDb(c)));
    await mount();
    await openAdmin();
    expect($('#adm-list').textContent).toBe('Could not load people. Try again.');
    expect($('#adm-fb').textContent).toBe('Could not load feedback.');
    useDb((c) => (c.op === 'select' && c.arg !== 'id' ? { data: [] } : okDb(c)));
    await act(async () => ui.close('admin'));
    await openAdmin();
    expect($('#adm-list').textContent).toBe('Nobody yet.');
    expect($('#adm-fb').textContent).toBe('No feedback yet.');
  });

  it('shows all feedback newest first and deletes one', async () => {
    await mount();
    await openAdmin();
    const rows = $$('#adm-fb .adm-fb');
    expect(rows.map((r) => r.querySelector('b')!.textContent)).toEqual(['p@x.com', 'Asha']);
    expect(rows[0].textContent).toContain(': Newest <b>note</b>');
    expect(rows[0].querySelector('small')!.textContent).toBe(
      'p@x.com - ' + new Date(FEEDBACK[1].created_at).toLocaleString(),
    );
    const before = calls.length;
    await act(async () => (rows[1].querySelector('[data-fbdel]') as HTMLElement).click());
    await flush();
    expect(calls[before]).toEqual({ table: 'feedback', op: 'delete', eq: ['id', 'f1'] });
    expect(calls[before + 1]).toMatchObject({ table: 'feedback', op: 'select' });
  });

  it('Done and the backdrop close it', async () => {
    await mount();
    await openAdmin();
    await act(async () => $('#adm-close').click());
    expect(ui.isOpen('admin')).toBe(false);
    await openAdmin();
    await act(async () => $('#admin-modal').click());
    expect(ui.isOpen('admin')).toBe(false);
  });
});
