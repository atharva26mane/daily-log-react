// Sign-in gate and sync (src/lib/sync/cloud.ts), against a fake Supabase client. Ports the old auth block
// (index.html ~6134-6516): boot, offline open, new user on this phone, touch_me, pending poll (15 s), sync on
// login, push (2.5 s debounce, background, online), pull (at most every 20 s), the dirty flag and sign out.
import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cloud } from '../../src/lib/sync/cloud';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

const UID = 'u1';
const e = (id: string) => ({ id, text: id, cat: 'food', time: '09:00', createdAt: 1 });

interface Row {
  data: AllData | null;
  settings: Settings | null;
  updated_at: string;
}
interface Prof {
  email?: string;
  name?: string;
  status: string;
  ai_access?: boolean;
}

function fakeSb() {
  const s = {
    session: {
      user: { id: UID, email: 'Asha@Example.com', user_metadata: { full_name: 'Asha K' } as Record<string, string> },
    } as { user: { id: string; email?: string; user_metadata?: Record<string, string> } } | null,
    prof: { email: 'asha@example.com', name: 'Asha', status: 'approved', ai_access: false } as Prof | null,
    profArray: true,
    touchError: false,
    row: null as Row | null,
    rowError: false,
    updatedAt: '2026-12-12T10:00:00.000Z',
    upsertError: false,
    upserts: [] as { user_id: string; data: AllData; settings: Settings }[],
    rpc: [] as { name: string; args: unknown }[],
    fetches: 0,
    signOuts: 0,
    authCb: null as null | ((ev: string) => void),
  };
  const client = {
    auth: {
      onAuthStateChange(cb: (ev: string) => void) {
        s.authCb = cb;
        return { data: { subscription: { unsubscribe() {} } } };
      },
      getSession: async () => ({ data: { session: s.session } }),
      signOut: async () => {
        s.signOuts++;
        return { error: null };
      },
    },
    rpc: async (name: string, args: unknown) => {
      s.rpc.push({ name, args });
      if (s.touchError) return { data: null, error: { message: 'down' } };
      return { data: s.prof && s.profArray ? [s.prof] : s.prof, error: null };
    },
    from(table: string) {
      return {
        upsert(v: { user_id: string; data: AllData; settings: Settings }) {
          return {
            select: () => ({
              single: async () => {
                s.upserts.push(JSON.parse(JSON.stringify(v)));
                return s.upsertError
                  ? { data: null, error: { message: 'offline' } }
                  : { data: { updated_at: s.updatedAt }, error: null };
              },
            }),
          };
        },
        select: () => ({
          eq: () => ({
            maybeSingle: async () => {
              if (table === 'profiles') return { data: null, error: null };
              s.fetches++;
              return s.rowError ? { data: null, error: { message: 'x' } } : { data: s.row, error: null };
            },
          }),
        }),
      };
    },
  };
  return { s, client: client as unknown as SupabaseClient };
}

function setup(over: Partial<ReturnType<typeof fakeSb>['s']> = {}) {
  const f = fakeSb();
  Object.assign(f.s, over);
  const reload = vi.fn();
  const cloud = new Cloud(async () => f.client, { reload, onApplied: vi.fn() });
  store.onSaved = cloud.markDirty;
  return { ...f, cloud, reload };
}
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const cached = (status = 'approved') =>
  localStorage.setItem(
    KEYS.auth,
    JSON.stringify({ uid: UID, email: 'asha@example.com', name: 'Asha', status, ai: false, admin: false }),
  );
const savedSession = (uid = UID) =>
  localStorage.setItem('sb-xapgfsajjmrtdboukjoc-auth-token', JSON.stringify({ user: { id: uid } }));
/** This phone already synced as u1 at `ts`. */
const synced = (ts: string) => {
  localStorage.setItem(KEYS.uid, UID);
  localStorage.setItem(KEYS.sync, String(Date.parse(ts)));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-12T10:18:00'));
  localStorage.clear();
  store.data = {};
  store.settings = {};
});
afterEach(() => {
  store.onSaved = null;
  vi.useRealTimers();
});

describe('sign-in gate', () => {
  it('no session: the sign-in screen', async () => {
    const { cloud } = setup({ session: null });
    await cloud.boot();
    expect(cloud.gate).toBe('signin');
    expect(cloud.me).toBeNull();
  });

  it('approved: opens, caches the profile and this phone owner, calls touch_me with the Google name', async () => {
    const { cloud, s } = setup();
    await cloud.boot();
    expect(cloud.gate).toBe('open');
    expect(s.rpc).toEqual([{ name: 'touch_me', args: { p_name: 'Asha K' } }]);
    expect(cloud.me).toEqual({
      uid: UID,
      email: 'asha@example.com',
      name: 'Asha',
      status: 'approved',
      ai: false,
      admin: false,
    });
    expect(JSON.parse(localStorage.getItem(KEYS.auth)!)).toEqual(cloud.me);
    expect(localStorage.getItem(KEYS.uid)).toBe(UID);
    expect(cloud.syncText).toBe('Synced');
  });

  it('touch_me: object data, meta.name fallback, admin email, AI flag', async () => {
    const { cloud, s } = setup({
      profArray: false,
      prof: { email: 'Atharva26mane@gmail.com', name: '', status: 'approved', ai_access: true },
    });
    s.session = { user: { id: UID, email: 'atharva26mane@gmail.com', user_metadata: { name: 'Atharva' } } };
    await cloud.boot();
    expect(s.rpc[0].args).toEqual({ p_name: 'Atharva' });
    expect(cloud.me).toMatchObject({ email: 'atharva26mane@gmail.com', name: 'Atharva', admin: true, ai: true });
    expect(cloud.aiOn()).toBe(true);
  });

  it('blocked and pending screens', async () => {
    const b = setup({ prof: { email: 'asha@example.com', status: 'blocked' } });
    await b.cloud.boot();
    expect(b.cloud.gate).toBe('blocked');
    const p = setup({ prof: { email: 'asha@example.com', status: 'pending' } });
    await p.cloud.boot();
    expect(p.cloud.gate).toBe('pending');
    expect(localStorage.getItem(KEYS.uid)).toBeNull();
  });

  it('account mismatch between Google and the profile', async () => {
    const { cloud } = setup({ prof: { email: 'other@example.com', status: 'approved' } });
    await cloud.boot();
    expect(cloud.gate).toBe('error');
    expect(cloud.gateMsg).toBe('Account mismatch. Sign out and try again.');
  });

  it('touch_me fails: opens from the cached profile when the saved session is the same person, else an error', async () => {
    const a = setup({ touchError: true });
    await a.cloud.boot();
    expect(a.cloud.gate).toBe('error');
    expect(a.cloud.gateMsg).toBe('Could not reach the server. Try again in a moment.');
    cached();
    savedSession();
    const b = setup({ touchError: true });
    await b.cloud.boot();
    expect(b.cloud.gate).toBe('open');
    expect(b.cloud.me?.uid).toBe(UID);
    expect(b.cloud.syncText).toBe('Synced');
    expect(b.s.fetches).toBe(0); // no sync on this path
  });

  it('offline start (library did not load): cached approved user with the same saved session, else an error', async () => {
    const fail = () => new Cloud(() => Promise.reject(new Error('lib')), { reload: vi.fn() });
    const a = fail();
    await a.boot();
    expect(a.gate).toBe('error');
    expect(a.gateMsg).toBe("Can't reach sign-in. Check your internet and try again.");
    cached();
    savedSession('someone-else');
    const b = fail();
    await b.boot();
    expect(b.gate).toBe('error');
    savedSession();
    const c = fail();
    await c.boot();
    expect(c.gate).toBe('open');
    expect(c.syncText).toBe('Synced');
    cached('pending');
    const d = fail();
    await d.boot();
    expect(d.gate).toBe('error');
  });

  it('library slower than 9 s counts as offline', async () => {
    const c = new Cloud(() => new Promise(() => {}), { reload: vi.fn() });
    const p = c.boot();
    expect(c.gate).toBe('loading');
    await vi.advanceTimersByTimeAsync(9000);
    await p;
    expect(c.gate).toBe('error');
  });

  it('a SIGNED_OUT event after the app opened shows sign-in, but not while signing out', async () => {
    const { cloud, s } = setup();
    await cloud.boot();
    s.authCb!('SIGNED_OUT');
    expect(cloud.gate).toBe('signin');
    const b = setup();
    await b.cloud.boot();
    const p = b.cloud.signOut();
    b.s.authCb!('SIGNED_OUT');
    expect(b.cloud.gate).toBe('open');
    await p;
  });
});

describe('new user on this phone', () => {
  it('another account signed in: local data is wiped and the page reloads, before touch_me', async () => {
    localStorage.setItem(KEYS.uid, 'old-user');
    localStorage.setItem(KEYS.data, '{"d":[]}');
    localStorage.setItem(KEYS.settings, '{}');
    localStorage.setItem(KEYS.sync, '1');
    cached();
    localStorage.setItem('daily_log_groq_key_v1', 'k');
    localStorage.setItem(KEYS.theme, 'forest');
    const { cloud, s, reload } = setup();
    await cloud.boot();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(s.rpc).toEqual([]);
    for (const k of [KEYS.uid, KEYS.data, KEYS.settings, KEYS.sync, KEYS.auth, 'daily_log_groq_key_v1'])
      expect(localStorage.getItem(k)).toBeNull();
    expect(localStorage.getItem(KEYS.theme)).toBe('forest'); // other keys stay
  });
});

describe('pending users are polled every 15 s', () => {
  it('re-checks until approved, then opens and stops polling', async () => {
    const { cloud, s } = setup({ prof: { email: 'asha@example.com', status: 'pending' } });
    await cloud.boot();
    expect(s.rpc.length).toBe(1);
    await vi.advanceTimersByTimeAsync(14999);
    expect(s.rpc.length).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.rpc.length).toBe(2);
    expect(cloud.gate).toBe('pending');
    s.prof = { email: 'asha@example.com', status: 'approved' };
    await vi.advanceTimersByTimeAsync(15000);
    expect(cloud.gate).toBe('open');
    const n = s.rpc.length;
    await vi.advanceTimersByTimeAsync(60000);
    expect(s.rpc.length).toBe(n);
  });

  it('coming back to the app while pending re-checks at once', async () => {
    const { cloud, s } = setup({ prof: { email: 'asha@example.com', status: 'pending' } });
    await cloud.boot();
    cloud.onVisibility(false);
    await flush();
    expect(s.rpc.length).toBe(2);
    expect(s.fetches).toBe(0); // no pull while pending
  });
});

describe('sync on login', () => {
  it('no cloud row, brand new person: hides the gudlax category and pushes', async () => {
    const { cloud, s } = setup();
    await cloud.boot();
    expect(store.settings.catHidden).toEqual(['gudlax']);
    expect(JSON.parse(localStorage.getItem(KEYS.settings)!).catHidden).toEqual(['gudlax']);
    expect(s.upserts.length).toBe(1);
    expect(s.upserts[0]).toEqual({ user_id: UID, data: {}, settings: { catHidden: ['gudlax'] } });
    expect(localStorage.getItem(KEYS.sync)).toBe(String(Date.parse(s.updatedAt)));
    expect(cloud.syncText).toBe('Synced');
  });

  it('no cloud row but data here (or onboarded): pushes it as it is', async () => {
    store.data = { '2026-12-12': [e('a')] };
    const a = setup();
    await a.cloud.boot();
    expect(store.settings.catHidden).toBeUndefined();
    expect(a.s.upserts[0].data).toEqual({ '2026-12-12': [e('a')] });
    store.data = {};
    store.settings = { onboarded: 'done' } as Settings;
    localStorage.clear();
    const b = setup();
    await b.cloud.boot();
    expect(store.settings.catHidden).toBeUndefined();
    expect(b.s.upserts.length).toBe(1);
  });

  it('first time on this phone: merges both ways and pushes', async () => {
    store.data = { '2026-12-12': [e('here')] };
    store.settings = { name: 'Here', waterTarget: 2000 } as Settings;
    const { cloud, s } = setup({
      row: {
        data: { '2026-12-12': [e('cloud')], '2026-12-11': [e('old')] },
        settings: { name: 'Cloud' } as Settings,
        updated_at: '2026-12-12T09:00:00.000Z',
      },
    });
    await cloud.boot();
    expect(store.data['2026-12-12'].map((x) => x.id)).toEqual(['here', 'cloud']);
    expect(store.data['2026-12-11'].map((x) => x.id)).toEqual(['old']);
    expect(store.settings).toEqual({ name: 'Cloud', waterTarget: 2000 });
    expect(JSON.parse(localStorage.getItem(KEYS.data)!)['2026-12-12'].length).toBe(2);
    expect(s.upserts.length).toBe(1);
    expect(s.upserts[0].data['2026-12-12'].length).toBe(2);
  });

  it('cloud newer, nothing unsent: replaces local data and remembers the cloud time, no push', async () => {
    synced('2026-12-12T08:00:00.000Z');
    store.data = { '2026-12-12': [e('stale')] };
    const at = '2026-12-12T09:30:00.000Z';
    const { cloud, s } = setup({ row: { data: { d: [e('fresh')] }, settings: null, updated_at: at } });
    await cloud.boot();
    expect(store.data).toEqual({ d: [e('fresh')] });
    expect(store.settings).toEqual({});
    expect(localStorage.getItem(KEYS.sync)).toBe(String(Date.parse(at)));
    expect(s.upserts.length).toBe(0);
    expect(cloud.syncText).toBe('Synced');
  });

  it('cloud not newer, nothing unsent: nothing changes and nothing is pushed', async () => {
    synced('2026-12-12T10:00:00.000Z');
    store.data = { d: [e('mine')] };
    const { cloud, s } = setup({
      row: { data: { d: [e('x')] }, settings: {}, updated_at: '2026-12-12T09:00:00.000Z' },
    });
    await cloud.boot();
    expect(store.data).toEqual({ d: [e('mine')] });
    expect(s.upserts.length).toBe(0);
    expect(cloud.gate).toBe('open');
  });

  it('cloud read fails: the app still opens, nothing is changed or pushed', async () => {
    const { cloud, s } = setup({ rowError: true });
    await cloud.boot();
    expect(cloud.gate).toBe('open');
    expect(s.upserts.length).toBe(0);
    expect(localStorage.getItem(KEYS.uid)).toBe(UID);
  });

  it('writing cloud data here does not mark it as an unsent change', async () => {
    synced('2026-12-12T08:00:00.000Z');
    const { cloud, s } = setup({
      row: { data: { d: [e('fresh')] }, settings: {}, updated_at: '2026-12-12T09:00:00.000Z' },
    });
    await cloud.boot();
    expect(cloud.syncText).toBe('Synced');
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.upserts.length).toBe(0);
  });

  it('waits for login: whenAuthed runs queued work 300 ms after the app opens', async () => {
    const { cloud } = setup();
    const fn = vi.fn();
    cloud.whenAuthed(fn);
    await cloud.boot();
    expect(fn).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('push and the dirty flag', () => {
  async function opened() {
    synced('2026-12-12T10:00:00.000Z');
    const t = setup({ row: { data: {}, settings: {}, updated_at: '2026-12-12T09:00:00.000Z' } });
    await t.cloud.boot();
    return t;
  }

  it('a save pushes 2.5 s later, once for many saves', async () => {
    const { cloud, s } = await opened();
    store.data = { d: [e('a')] };
    store.saveData();
    expect(cloud.syncText).toBe('Saving');
    await vi.advanceTimersByTimeAsync(2000);
    store.saveSettings();
    await vi.advanceTimersByTimeAsync(2499);
    expect(s.upserts.length).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(s.upserts.length).toBe(1);
    expect(s.upserts[0]).toEqual({ user_id: UID, data: { d: [e('a')] }, settings: {} });
    expect(cloud.syncText).toBe('Synced');
    expect(localStorage.getItem(KEYS.sync)).toBe(String(Date.parse(s.updatedAt)));
  });

  it('a failed push says "Waiting for internet" and stays dirty; back online pushes again', async () => {
    const { cloud, s } = await opened();
    s.upsertError = true;
    store.saveData();
    await vi.advanceTimersByTimeAsync(2500);
    expect(cloud.syncText).toBe('Waiting for internet');
    s.upsertError = false;
    cloud.onOnline();
    await flush();
    expect(s.upserts.length).toBe(2);
    expect(cloud.syncText).toBe('Synced');
    cloud.onOnline(); // clean now: nothing to send
    await flush();
    expect(s.upserts.length).toBe(2);
  });

  it('going to the background pushes unsent changes at once (only when dirty)', async () => {
    const { cloud, s } = await opened();
    cloud.onVisibility(true);
    await flush();
    expect(s.upserts.length).toBe(0);
    store.saveData();
    cloud.onVisibility(true);
    await flush();
    expect(s.upserts.length).toBe(1);
    await vi.advanceTimersByTimeAsync(5000); // the debounce timer was cleared by the push
    expect(s.upserts.length).toBe(1);
  });

  it('saves before sign-in, or by a pending user, are not pushed', async () => {
    const { cloud, s } = setup({ prof: { email: 'asha@example.com', status: 'pending' } });
    store.saveData();
    expect(cloud.syncText).toBe('');
    await cloud.boot();
    store.saveData();
    await vi.advanceTimersByTimeAsync(5000);
    expect(s.upserts.length).toBe(0);
  });

  it('sign out pushes unsent changes first, signs out on this phone, wipes and reloads', async () => {
    const { cloud, s, reload } = await opened();
    store.data = { d: [e('last')] };
    store.saveData();
    await cloud.signOut();
    expect(s.upserts.length).toBe(1);
    expect(s.upserts[0].data).toEqual({ d: [e('last')] });
    expect(s.signOuts).toBe(1);
    expect(localStorage.getItem(KEYS.data)).toBeNull();
    expect(localStorage.getItem(KEYS.uid)).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('pull', () => {
  async function opened() {
    synced('2026-12-12T10:00:00.000Z');
    const t = setup({ row: { data: {}, settings: {}, updated_at: '2026-12-12T09:00:00.000Z' } });
    await t.cloud.boot();
    t.s.fetches = 0;
    return t;
  }

  it('coming back pulls; a newer cloud row replaces local data when nothing is unsent', async () => {
    const { cloud, s } = await opened();
    store.data = { d: [e('mine')] };
    const at = '2026-12-12T10:10:00.000Z';
    s.row = { data: { d: [e('phone2')] }, settings: { name: 'P2' } as Settings, updated_at: at };
    cloud.onVisibility(false);
    await flush();
    expect(s.fetches).toBe(1);
    expect(store.data).toEqual({ d: [e('phone2')] });
    expect(store.settings).toEqual({ name: 'P2' });
    expect(localStorage.getItem(KEYS.sync)).toBe(String(Date.parse(at)));
    expect(s.upserts.length).toBe(0);
  });

  it('at most every 20 s', async () => {
    const { cloud, s } = await opened();
    await cloud.pull();
    await vi.advanceTimersByTimeAsync(19999);
    await cloud.pull();
    expect(s.fetches).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await cloud.pull();
    expect(s.fetches).toBe(2);
  });

  it('newer cloud row with unsent changes: merges and pushes', async () => {
    const { cloud, s } = await opened();
    store.data = { d: [e('mine')] };
    store.saveData();
    s.row = { data: { d: [e('phone2')] }, settings: {}, updated_at: '2026-12-12T10:10:00.000Z' };
    await cloud.pull();
    expect(store.data.d.map((x) => x.id)).toEqual(['mine', 'phone2']);
    expect(s.upserts.length).toBe(1);
    expect(s.upserts[0].data.d.length).toBe(2);
    expect(cloud.syncText).toBe('Synced');
  });

  it('an older cloud row (or none) changes nothing', async () => {
    const { cloud, s } = await opened();
    store.data = { d: [e('mine')] };
    s.row = { data: { d: [e('old')] }, settings: {}, updated_at: '2026-12-12T09:59:00.000Z' };
    await cloud.pull();
    expect(store.data).toEqual({ d: [e('mine')] });
    await vi.advanceTimersByTimeAsync(20000);
    s.row = null;
    await cloud.pull();
    expect(store.data).toEqual({ d: [e('mine')] });
    expect(s.upserts.length).toBe(0);
  });
});

describe('Android sign-in return link', () => {
  const LINK = 'com.atharva.dailylog.next://auth?code=abc123';
  function withExchange(over: { error?: boolean; slowClient?: boolean } = {}) {
    const f = fakeSb();
    f.s.session = null;
    const ex: string[] = [];
    (f.client.auth as unknown as { exchangeCodeForSession: (c: string) => Promise<unknown> }).exchangeCodeForSession =
      async (c: string) => {
        ex.push(c);
        return over.error ? { data: null, error: { message: 'bad code' } } : { data: {}, error: null };
      };
    const reload = vi.fn();
    const closeBrowser = vi.fn(async () => {});
    let loads = 0;
    const cloud = new Cloud(
      async () => {
        loads++;
        if (over.slowClient) await new Promise((r) => setTimeout(r, 2000));
        return f.client;
      },
      { reload, closeBrowser, onApplied: vi.fn() },
    );
    return { ...f, cloud, reload, closeBrowser, ex, loads: () => loads };
  }

  it('running app: swaps the code for a session, closes the browser and reloads', async () => {
    const t = withExchange();
    await t.cloud.boot();
    expect(t.cloud.gate).toBe('signin');
    await t.cloud.handleAppUrl(LINK);
    expect(t.closeBrowser).toHaveBeenCalled();
    expect(t.ex).toEqual(['abc123']);
    expect(t.reload).toHaveBeenCalledTimes(1);
  });

  it('app started by the link (Supabase not loaded yet): loads it first, then swaps the code', async () => {
    const t = withExchange({ slowClient: true });
    const p = t.cloud.handleAppUrl(LINK);
    await flush();
    expect(t.cloud.gate).toBe('loading');
    await vi.advanceTimersByTimeAsync(2000);
    await p;
    expect(t.ex).toEqual(['abc123']);
    expect(t.reload).toHaveBeenCalledTimes(1);
  });

  it('boot finding no session while the code is being swapped keeps the loading screen, not sign-in', async () => {
    const t = withExchange({ slowClient: true });
    const p = t.cloud.handleAppUrl(LINK);
    const b = t.cloud.boot();
    await vi.advanceTimersByTimeAsync(2000);
    await b;
    expect(t.cloud.gate).toBe('loading');
    await p;
    expect(t.reload).toHaveBeenCalled();
  });

  it('the same start link after the reload is not used again', async () => {
    const t = withExchange();
    await t.cloud.handleAppUrl(LINK);
    await t.cloud.handleAppUrl(LINK);
    expect(t.ex).toEqual(['abc123']);
    expect(localStorage.getItem(KEYS.authLink)).toBe(LINK);
    await t.cloud.handleAppUrl('com.atharva.dailylog.next://auth?code=next');
    expect(t.ex).toEqual(['abc123', 'next']);
  });

  it('a refused code shows "Sign-in did not finish"; a cancelled sign-in says so', async () => {
    const t = withExchange({ error: true });
    await t.cloud.handleAppUrl(LINK);
    expect(t.cloud.gate).toBe('error');
    expect(t.cloud.gateMsg).toBe('Sign-in did not finish. Try again.');
    expect(t.reload).not.toHaveBeenCalled();
    const c = withExchange();
    await c.cloud.handleAppUrl('com.atharva.dailylog.next://auth#error=access_denied');
    expect(c.cloud.gateMsg).toBe('Google sign-in was cancelled. Try again.');
  });

  it('go links still return their target; other schemes (the old app) are ignored', async () => {
    const t = withExchange();
    expect(await t.cloud.handleAppUrl('com.atharva.dailylog.next://go/water')).toBe('water');
    expect(await t.cloud.handleAppUrl('com.atharva.dailylog://auth?code=x')).toBeNull();
    expect(t.ex).toEqual([]);
  });
});

describe('saved session after the app restarts', () => {
  it('session could not be renewed for lack of internet: opens offline for the same person, no sign-in screen', async () => {
    cached();
    savedSession();
    const t = setup();
    (t.client.auth as unknown as { getSession: () => Promise<unknown> }).getSession = async () => ({
      data: { session: null },
      error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 },
    });
    await t.cloud.boot();
    expect(t.cloud.gate).toBe('open');
  });
  it('the server says the session is gone: sign-in screen', async () => {
    cached();
    savedSession();
    const t = setup();
    (t.client.auth as unknown as { getSession: () => Promise<unknown> }).getSession = async () => ({
      data: { session: null },
      error: { name: 'AuthApiError', message: 'Invalid Refresh Token', status: 400 },
    });
    await t.cloud.boot();
    expect(t.cloud.gate).toBe('signin');
  });
});
