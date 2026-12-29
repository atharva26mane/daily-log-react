// Data loss fixes: sync, sign out, deletions, merge, full or damaged storage, stray sign-in links.
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cloud } from '../../src/lib/sync/cloud';
import { mergeFrom } from '../../src/lib/sync/merge';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

const e = (id: string) => ({ id, text: id, cat: 'food', time: '09:00', createdAt: 1 });
const flush = async () => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
};

function setup() {
  const s = {
    row: null as null | { data: AllData; settings: Settings; updated_at: string },
    readError: false,
    writeError: false,
    upserts: [] as { data: AllData; settings: Settings }[],
    during: null as null | (() => void),
    session: { user: { id: 'u1', email: 'a@x.com' } } as unknown,
  };
  const client = {
    auth: {
      onAuthStateChange: () => ({}),
      getSession: async () => ({ data: { session: s.session } }),
      signOut: async () => ({}),
    },
    rpc: async () => ({ data: { email: 'a@x.com', status: 'approved' }, error: null }),
    from: () => ({
      upsert: (v: { data: AllData; settings: Settings }) => ({
        select: () => ({
          single: async () => {
            if (s.writeError) return { data: null, error: { message: 'x' } };
            s.upserts.push(JSON.parse(JSON.stringify(v)));
            s.during?.();
            return { data: { updated_at: '2026-12-12T11:00:00Z' }, error: null };
          },
        }),
      }),
      select: () => ({
        eq: () => ({
          maybeSingle: async () => (s.readError ? { data: null, error: {} } : { data: s.row, error: null }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;
  const reload = vi.fn();
  const cloud = new Cloud(async () => client, { reload });
  store.onSaved = cloud.markDirty;
  return { s, cloud, reload };
}
const synced = () => {
  localStorage.setItem(KEYS.uid, 'u1');
  localStorage.setItem(KEYS.sync, String(Date.parse('2026-12-12T10:00:00Z')));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-12T10:18:00Z'));
  localStorage.clear();
  store.init();
});
afterEach(() => {
  store.onSaved = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('sync', () => {
  it('never sends before the cloud row was read, then merges and sends', async () => {
    const t = setup();
    t.s.readError = true;
    await t.cloud.boot();
    store.commit({ data: { d: [e('mine')] } });
    await vi.advanceTimersByTimeAsync(2500);
    expect(t.s.upserts).toEqual([]);
    expect(t.cloud.syncText).toBe('Waiting for internet');
    t.s.readError = false;
    t.s.row = { data: { d: [e('history')] }, settings: {}, updated_at: '2026-12-01T00:00:00Z' };
    await vi.advanceTimersByTimeAsync(30000);
    expect(t.s.upserts[0].data.d.map((x) => x.id)).toEqual(['mine', 'history']);
    expect(t.cloud.syncText).toBe('Synced');
  });

  it('a newer row is merged before a push; a change during the save stays unsent', async () => {
    synced();
    const t = setup();
    await t.cloud.boot();
    t.s.row = { data: { d: [e('other')] }, settings: {}, updated_at: '2026-12-12T12:00:00Z' };
    t.s.during = () => {
      t.s.during = null;
      store.commit({ data: { ...store.data, d: [...store.data.d, e('late')] } });
    };
    store.commit({ data: { d: [e('mine')] } });
    await vi.advanceTimersByTimeAsync(2500);
    expect(t.s.upserts[1].data.d.map((x) => x.id)).toEqual(['mine', 'other']);
    expect(localStorage.getItem(KEYS.dirty)).toBe('1');
    expect(t.cloud.syncText).toBe('Saving');
  });

  it('unsent changes are remembered after a restart', async () => {
    synced();
    const a = setup();
    await a.cloud.boot();
    a.s.writeError = true;
    store.commit({ data: { d: [e('mine')] } });
    await vi.advanceTimersByTimeAsync(2500);
    const b = setup();
    b.s.row = { data: { d: [e('other')] }, settings: {}, updated_at: '2026-12-12T12:00:00Z' };
    await b.cloud.boot();
    expect(store.data.d.map((x) => x.id)).toEqual(['mine', 'other']);
  });

  it('bookkeeping does not turn a replace into a merge', async () => {
    synced();
    store.data = { d: [e('deleted-elsewhere')] };
    const t = setup();
    await t.cloud.boot();
    store.commit({ settings: { doneLog: { d: ['x'] } } });
    t.s.row = { data: { d: [] }, settings: {}, updated_at: '2026-12-12T12:00:00Z' };
    await vi.advanceTimersByTimeAsync(2500);
    expect(store.data.d).toEqual([]);
  });

  it('sign out keeps unsent entries unless forced; force clears every account key', async () => {
    synced();
    const t = setup();
    await t.cloud.boot();
    t.s.writeError = true;
    store.commit({ data: { d: [e('mine')] } });
    localStorage.setItem(KEYS.lock, '{}');
    localStorage.setItem(KEYS.weather, '{}');
    expect(await t.cloud.signOut()).toBe('unsent');
    expect(store.data.d.length).toBe(1);
    expect(t.reload).not.toHaveBeenCalled();
    expect(await t.cloud.signOut({ force: true })).toBeUndefined();
    for (const k of [KEYS.data, KEYS.lock, KEYS.weather, KEYS.dirty]) expect(localStorage.getItem(k)).toBeNull();
  });

  it('an expired session neither wipes nor sends', async () => {
    synced();
    const t = setup();
    await t.cloud.boot();
    const before = t.s.upserts.length;
    store.commit({ data: { d: [e('mine')] } });
    t.s.session = null;
    await vi.advanceTimersByTimeAsync(2500);
    expect(t.s.upserts.length).toBe(before);
    expect(store.data.d.length).toBe(1);
  });

  it('a junk sign-in link while signed in is ignored', async () => {
    synced();
    const t = setup();
    await t.cloud.boot();
    await t.cloud.handleAppUrl('com.atharva.dailylog.next://auth?code=junk');
    await flush();
    expect(t.cloud.gate).toBe('open');
  });
});

describe('first sync of a new account', () => {
  it('marks it done and tells subscribers, even when the save fails; a failed read is retried', async () => {
    const t = setup();
    t.s.readError = true;
    await t.cloud.boot();
    expect(localStorage.getItem(KEYS.sync)).toBeNull();
    const seen = vi.fn(() => localStorage.getItem(KEYS.sync));
    t.cloud.subscribe(seen);
    t.s.readError = false;
    t.s.writeError = true;
    await vi.advanceTimersByTimeAsync(30000);
    expect(localStorage.getItem(KEYS.sync)).toBe('1');
    expect(seen.mock.results.some((r) => r.value === '1')).toBe(true);
  });
});

describe('merge and deletions', () => {
  it('deleted entries, to-dos and notes stay deleted; restoring brings them back', () => {
    const todo = { id: 't1', text: 'a', when: 'today', due: '2026-12-12', time: '' as const, done: false, created: 1 };
    store.commit({ data: { d: [e('a'), e('b')] }, settings: { todos: [todo], aiNotes: ['likes tea'] } });
    store.commit({ data: { d: [e('b')] }, settings: { ...store.settings, todos: [], aiNotes: [] } });
    const row = { data: { d: [e('a')] }, settings: { todos: [todo], aiNotes: ['likes tea'] }, updated_at: '' };
    const m = mergeFrom({ data: structuredClone(store.data), settings: store.settings }, row);
    expect(m.data.d.map((x) => x.id)).toEqual(['b']);
    expect(m.settings.todos).toEqual([]);
    expect(m.settings.aiNotes).toEqual([]);
    store.commit({ data: { d: [e('a'), e('b')] } });
    expect((store.settings.tombs as Record<string, number>)['e:a']).toBeLessThan(0);
  });

  it('unions logs, to-dos and AI memory; one welcome sleep entry', () => {
    const w = (id: string, at: number) => ({ ...e(id), cat: 'sleep', createdAt: at, sleep: { src: 'welcome' } });
    const m = mergeFrom(
      {
        data: { d: [w('s1', 1)] },
        settings: {
          medLog: { d: { 'm@09:00': 1 } },
          habitLog: { d: ['h1'] },
          aiMem: { facts: [{ id: 'f1', at: 1 }], gone: { f2: 5 }, chat: [] },
        },
      },
      {
        data: { d: [w('s2', 2)] },
        settings: {
          medLog: { d: { 'm@21:00': 2 } },
          habitLog: { d: ['h2'] },
          aiMem: { facts: [{ id: 'f2', at: 2 }], gone: {}, chat: [{ day: 'd', text: 'x' }] },
        },
        updated_at: '',
      },
    );
    expect(m.data.d.map((x) => x.id)).toEqual(['s2']);
    expect(Object.keys((m.settings.medLog as Record<string, object>).d).sort()).toEqual(['m@09:00', 'm@21:00']);
    expect((m.settings.habitLog as Record<string, string[]>).d).toEqual(['h1', 'h2']);
    expect(m.settings.aiMem).toMatchObject({ facts: [{ id: 'f1' }], chat: [{ day: 'd' }] });
  });
});

describe('lists made on two phones', () => {
  const x = (id: string) => ({ id, name: id, title: id, time: '09:00', steps: [] });
  const make = (id: string) =>
    ({
      meds: [x(id)],
      habits: [x(id)],
      plans: [x(id)],
      catCustom: [x(id)],
      reminders: { custom: [x(id)] },
    }) as unknown as Settings;
  const ids = (s: Settings) =>
    [s.meds, s.habits, s.plans, s.catCustom, s.reminders?.custom].map((l) => (l as { id: string }[]).map((i) => i.id));

  it('keeps both, and keeps a deleted one deleted', () => {
    const m = mergeFrom({ data: {}, settings: make('here') }, { settings: make('there'), updated_at: '' });
    expect(ids(m.settings)).toEqual(Array(5).fill(['here', 'there']));
    store.commit({ settings: make('gone') });
    store.commit({ settings: { ...store.settings, ...make('kept') } });
    const n = mergeFrom({ data: {}, settings: store.settings }, { settings: make('gone'), updated_at: '' });
    expect(ids(n.settings)).toEqual(Array(5).fill(['kept']));
  });
});

describe('gate sign out', () => {
  it('keeps unsent entries until forced', async () => {
    synced();
    localStorage.setItem(KEYS.dirty, '1');
    store.data = { d: [e('mine')] };
    const t = setup();
    expect(await t.cloud.plainSignOut()).toBe('unsent');
    expect(store.data.d.length).toBe(1);
    await t.cloud.plainSignOut({ force: true });
    expect(store.data).toEqual({});
  });
});

describe('storage', () => {
  it('a failed write is not dropped by a reload', () => {
    store.commit({ data: { d: [e('a')] } });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    store.commit({ data: { d: [e('a'), e('b')] } });
    store.reload('resume', true);
    expect(store.data.d.length).toBe(2);
  });

  it('damaged text is left alone until the safety copy was looked at', async () => {
    localStorage.setItem(KEYS.data, '{"d":[');
    store.init();
    expect(store.damaged).toBe(true);
    store.commit({ data: { d: [e('new')] } });
    expect(localStorage.getItem(KEYS.data)).toBe('{"d":[');
    await store.restoreFromMirror();
    expect(store.damaged).toBe(false);
  });
});
