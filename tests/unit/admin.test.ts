import { describe, expect, it } from 'vitest';
import * as ad from '../../src/lib/admin/admin';
import * as fb from '../../src/lib/admin/feedback';
import { supabaseDb } from '../../src/lib/admin/db';
import type { DbClient, DbResult } from '../../src/lib/admin/db';

type Call = { table: string; op: string; arg?: unknown; opts?: unknown; eq?: [string, string] };

function fakeDb(res: DbResult) {
  const calls: Call[] = [];
  const db: DbClient = {
    from(table) {
      const filter = (c: Call) => {
        calls.push(c);
        const p = Promise.resolve(res);
        return Object.assign(p, {
          eq(col: string, v: string) {
            c.eq = [col, v];
            return p;
          },
        });
      };
      return {
        select: (cols, opts) => filter({ table, op: 'select', arg: cols, opts }),
        insert: (v) => (calls.push({ table, op: 'insert', arg: v }), Promise.resolve(res)),
        update: (v) => filter({ table, op: 'update', arg: v }),
        delete: () => filter({ table, op: 'delete' }),
      };
    },
  };
  return { db, calls };
}

const NOW = Date.parse('2026-12-12T10:00:00Z');
const person = (o: Partial<ad.Person>): ad.Person => ({
  id: 'p',
  email: 'a@x.com',
  name: 'A',
  status: 'approved',
  ai_access: false,
  created_at: '2026-12-01T10:00:00Z',
  last_seen: '2026-12-12T09:00:00Z',
  ...o,
});

describe('admin', () => {
  it('admin email check', () => {
    expect(ad.isAdmin('Atharva26Mane@Gmail.com')).toBe(true);
    expect(ad.isAdmin('someone@gmail.com')).toBe(false);
    expect(ad.isAdmin(null)).toBe(false);
  });
  it('ago', () => {
    expect(ad.adminAgo(null, NOW)).toBe('never');
    expect(ad.adminAgo('2026-12-12T09:59:00Z', NOW)).toBe('just now');
    expect(ad.adminAgo('2026-12-12T10:05:00Z', NOW)).toBe('just now'); // future clamps to 0
    expect(ad.adminAgo('2026-12-12T09:58:00Z', NOW)).toBe('2 min ago');
    expect(ad.adminAgo('2026-12-12T07:00:00Z', NOW)).toBe('3 h ago');
    expect(ad.adminAgo('2026-12-09T10:00:00Z', NOW)).toBe('3 days ago');
  });
  it('sort, badge, cards', () => {
    const rows = [
      person({ id: '1', status: 'blocked' }),
      person({ id: '2', status: 'approved', last_seen: '2026-12-10T00:00:00Z' }),
      person({ id: '3', status: 'pending' }),
      person({ id: '4', status: 'approved', last_seen: null }),
      person({ id: '5', status: 'approved', last_seen: '2026-12-11T00:00:00Z' }),
    ];
    expect(ad.sortPeople(rows).map((p) => p.id)).toEqual(['3', '5', '2', '4', '1']);
    expect(ad.peopleBadge(2)).toBe('2 waiting');
    expect(ad.peopleBadge(0)).toBe('People');
    expect(ad.personCard(person({ status: 'pending', name: null }), 'me', NOW)).toMatchObject({
      title: 'No name',
      chip: 'Waiting',
      actions: ['approve', 'approve-ai', 'block'],
      meta: 'Last active 1 h ago. Joined 11 days ago.',
    });
    expect(ad.personCard(person({ ai_access: true }), 'me', NOW)).toMatchObject({
      actions: ['block', 'ai'],
      aiOn: true,
    });
    expect(ad.personCard(person({ status: 'blocked' }), 'me', NOW).actions).toEqual(['approve']);
    expect(ad.personCard(person({ id: 'me' }), 'me', NOW)).toMatchObject({ title: 'A (you)', actions: [] });
  });
  it('patches and toasts', () => {
    expect(ad.actionPatch('approve')).toEqual({ status: 'approved' });
    expect(ad.actionPatch('approve-ai')).toEqual({ status: 'approved', ai_access: true });
    expect(ad.actionPatch('block')).toEqual({ status: 'blocked', ai_access: false });
    expect(ad.actionPatch('ai')).toBeNull();
    expect(ad.saveToast(null)).toBe('Saved');
    expect(ad.saveToast({ message: 'x' })).toBe('Could not save');
    expect(ad.aiToggleToast(null, true)).toBe('AI access on');
    expect(ad.aiToggleToast(null, false)).toBe('AI access off');
  });
  it('calls', async () => {
    const { db, calls } = fakeDb({
      data: [person({ id: '1', status: 'pending' }), person({ id: '2' })],
      error: null,
      count: 4,
    });
    expect(await ad.loadPeople(db)).toMatchObject({ waiting: 1 });
    expect(await ad.pendingCount(db)).toBe(4);
    expect(await ad.patchPerson(db, '2', { status: 'blocked' })).toBeNull();
    expect(calls).toEqual([
      { table: 'profiles', op: 'select', arg: 'id,email,name,status,ai_access,created_at,last_seen', opts: undefined },
      { table: 'profiles', op: 'select', arg: 'id', opts: { count: 'exact', head: true }, eq: ['status', 'pending'] },
      { table: 'profiles', op: 'update', arg: { status: 'blocked' }, eq: ['id', '2'] },
    ]);
    const bad = fakeDb({ data: null, error: { message: 'no' } });
    expect(await ad.loadPeople(bad.db)).toBeNull();
    expect(await ad.pendingCount(bad.db)).toBeNull();
  });
});

describe('feedback', () => {
  it('send', async () => {
    const { db, calls } = fakeDb({ data: null, error: null });
    expect(await fb.sendFeedback(db, { uid: 'u1' }, '  hi ')).toEqual({ ok: false, toast: 'Write a message first' });
    expect(calls.length).toBe(0);
    expect(await fb.sendFeedback(db, { uid: 'u1', name: 'A' }, '  works well ')).toEqual({
      ok: true,
      toast: 'Thank you. Sent.',
    });
    expect(calls[0]).toEqual({
      table: 'feedback',
      op: 'insert',
      arg: { user_id: 'u1', name: 'A', email: '', message: 'works well' },
    });
    const bad = fakeDb({ data: null, error: { message: 'x' } });
    expect(await fb.sendFeedback(bad.db, { uid: 'u1' }, 'hello')).toEqual({
      ok: false,
      toast: 'Could not send. Try again.',
    });
  });
  it('load, sort, delete', async () => {
    const rows = [
      { id: '1', name: null, email: null, message: 'old', created_at: '2026-12-01T00:00:00Z' },
      { id: '2', name: null, email: 'b@x.com', message: 'new', created_at: '2026-12-10T00:00:00Z' },
    ];
    const { db, calls } = fakeDb({ data: rows, error: null });
    const r = await fb.loadFeedback(db);
    expect(r!.map((x) => x.id)).toEqual(['2', '1']);
    expect(fb.fbWho(rows[0])).toBe('Someone');
    expect(fb.fbWho(rows[1])).toBe('b@x.com');
    expect(fb.fbSmall(rows[1]).startsWith('b@x.com - ')).toBe(true);
    await fb.deleteFeedback(db, '1');
    expect(calls[1]).toEqual({ table: 'feedback', op: 'delete', eq: ['id', '1'] });
    expect(await fb.loadFeedback(fakeDb({ data: null, error: {} }).db)).toBeNull();
  });
  it('supabase adapter forwards calls', async () => {
    const { db, calls } = fakeDb({ data: [], error: null });
    const wrapped = supabaseDb(db);
    await wrapped.from('feedback').delete().eq('id', '9');
    await wrapped.from('feedback').insert({ a: 1 });
    expect(calls).toEqual([
      { table: 'feedback', op: 'delete', eq: ['id', '9'] },
      { table: 'feedback', op: 'insert', arg: { a: 1 } },
    ]);
  });
});

describe('admin badge (Settings > Admin row)', () => {
  it('shows "N waiting" or "People" and tells listeners only on a change', async () => {
    const { adminBadge } = await import('../../src/lib/admin/badge');
    let n = 0;
    const off = adminBadge.subscribe(() => n++);
    expect(adminBadge.get()).toBe('People');
    adminBadge.set(2);
    expect(adminBadge.get()).toBe('2 waiting');
    adminBadge.set(2);
    expect(n).toBe(1);
    adminBadge.set(null);
    expect(adminBadge.get()).toBe('People');
    off();
    adminBadge.set(5);
    expect(n).toBe(2);
    adminBadge.set(0);
  });
});
