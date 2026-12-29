// Sign-in, approval gate and sync, ported from the old auth block (index.html ~6134-6516).
// Same Supabase project, same tables (profiles via rpc touch_me, user_data), same timings:
// push 2.5 s after a change, pull at most every 20 s when the app comes back, pending users re-checked
// every 15 s, AI access re-checked every 90 s.
import { wipeDrafts } from '../storage/drafts';
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_EMAIL, NATIVE_AUTH_REDIRECT, NATIVE_SCHEME } from '../config';
import { KEYS, LEGACY_AI_KEYS } from '../storage/keys';
import { lsGet, lsJson } from '../storage/local';
import { store } from '../storage/store';
import type { AllData, AuthCache, Settings } from '../storage/types';
import { decide, hasData, mergeFrom, replaceWith, type CloudRow } from './merge';
import { sanitizeData, sanitizeSettings } from '../storage/sanitize';

export type GateState = 'loading' | 'signin' | 'pending' | 'blocked' | 'error' | 'open';

export interface CloudHooks {
  /** Called after cloud data replaced/merged local data (old applyLocal re-render). */
  onApplied?: () => void;
  toast?: (msg: string) => void;
  /** Open an external browser (native sign-in). */
  openBrowser?: (url: string) => Promise<void>;
  closeBrowser?: () => Promise<void>;
  isNative?: () => boolean;
  reload?: () => void;
  /** Cancel phone alerts and clear widget data (Android app). */
  quietPhone?: () => Promise<void>;
}

const timeout = <T>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

export class Cloud {
  gate: GateState = 'loading';
  gateMsg = '';
  syncText = '';
  me: AuthCache | null = null;
  /** A change made here has not reached the cloud yet. Saved, so a restart does not forget it. */
  private dirty = lsGet(KEYS.dirty) === '1';
  /** Only bookkeeping waits to be sent: a newer cloud row may simply replace it. */
  private minor = false;
  /** Counts changes, so a save does not clear `dirty` for one made while it ran. */
  private changes = 0;
  private wiping = false;
  private chain: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private lastPull = 0;
  private ready = false;
  private queue: Array<() => void> = [];
  private mute = false;
  private poll: ReturnType<typeof setInterval> | undefined;
  private booting = false;
  private signingOut = false;
  /** A sign-in return link is being swapped for a session: boot must not show the sign-in screen meanwhile. */
  private exchanging = false;
  private accessBusy = false;
  private listeners = new Set<() => void>();
  private sb: SupabaseClient | null = null;

  constructor(
    private getClient: () => Promise<SupabaseClient>,
    private hooks: CloudHooks = {},
  ) {}

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  private emit() {
    this.listeners.forEach((l) => l());
  }
  private setGate(st: GateState, msg?: string) {
    // the phone part reads this: nobody signed in means no alerts and empty widgets
    if (st === 'signin') store.setLocal(KEYS.signedOut, '1', { quiet: true });
    else if (st === 'open') store.setLocal(KEYS.signedOut, null, { quiet: true });
    this.gate = st;
    if (msg) this.gateMsg = msg;
    this.emit();
  }
  private setSync(t: string) {
    this.syncText = t;
    this.emit();
  }
  client(): SupabaseClient | null {
    return this.sb;
  }

  whenAuthed(fn: () => void) {
    if (this.ready) setTimeout(fn, 300);
    else this.queue.push(fn);
  }
  private markReady() {
    if (this.ready) return;
    this.ready = true;
    this.queue.splice(0).forEach((f) => setTimeout(f, 300));
  }
  private openApp() {
    this.setGate('open');
  }
  /** Old setupUi's sync label: filled when the app opens for a signed-in user (blank before). */
  private setupUi() {
    this.setSync(this.dirty ? 'Saving' : 'Synced');
  }

  private getCache(): AuthCache | null {
    return lsJson<AuthCache | null>(KEYS.auth, null);
  }
  /** uid in supabase-js's saved session (sb-<ref>-auth-token), used for the offline open. */
  private savedSessionUid(): string | null {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && /^sb-.*-auth-token$/.test(k)) {
          const o = JSON.parse(localStorage.getItem(k) || 'null');
          return (o && o.user && o.user.id) || null;
        }
      }
    } catch {
      /* ignore */
    }
    return null;
  }

  async boot(): Promise<void> {
    if (this.booting) return;
    this.booting = true;
    // Someone who was signed in and approved here sees their log at once; the server is asked behind it.
    if (!this.openFromSaved()) this.setGate('loading');
    try {
      this.sb = await Promise.race([this.getClient(), timeout(9000, null)]);
      if (!this.sb) throw new Error('slow');
    } catch {
      this.booting = false;
      return this.offline();
    }
    try {
      const sb = this.sb;
      sb.auth.onAuthStateChange((ev) => {
        if (ev === 'SIGNED_OUT' && this.ready && !this.signingOut) this.setGate('signin');
      });
      const r = await sb.auth.getSession();
      if (/[?&]code=|access_token=/.test(location.search + location.hash)) {
        try {
          history.replaceState(null, '', location.pathname);
        } catch {
          /* ignore */
        }
      }
      if (!r.data || !r.data.session) {
        this.booting = false;
        // The saved session could not be renewed only because there is no internet: open offline as before,
        // instead of asking to sign in again.
        if (isNetworkError(r.error)) return this.offline();
        if (this.exchanging) return;
        return this.setGate('signin');
      }
      await this.afterSession(r.data.session);
    } catch {
      this.offline();
    }
    this.booting = false;
  }

  private openFromSaved(): boolean {
    const c = this.getCache();
    if (!c || c.status !== 'approved' || this.savedSessionUid() !== c.uid) return false;
    if (lsGet(KEYS.uid) !== c.uid || !lsGet(KEYS.sync)) return false; // this phone has not taken their data yet
    if (/[?&]code=|access_token=/.test(location.search + location.hash)) return false;
    this.me = c;
    this.openApp();
    this.setupUi();
    return true;
  }
  private offline() {
    const c = this.getCache();
    if (c && c.status === 'approved' && this.savedSessionUid() === c.uid) {
      this.me = c;
      this.openApp();
      this.setupUi();
      this.markReady();
      this.retryDirty();
    } else this.setGate('error', "Can't reach sign-in. Check your internet and try again.");
  }

  private async afterSession(session: Session) {
    const sb = this.sb!;
    const u = session.user;
    const uid = u.id;
    const meta = (u.user_metadata || {}) as { full_name?: string; name?: string };
    const name = meta.full_name || meta.name || '';
    const prev = lsGet(KEYS.uid);
    if (prev && prev !== uid) {
      await this.wipeLocal();
      (this.hooks.reload || (() => location.reload()))();
      return;
    }
    let prof: { email?: string; name?: string; status: string; ai_access?: boolean } | null;
    try {
      const r = await sb.rpc('touch_me', { p_name: name });
      if (r.error) throw r.error;
      prof = Array.isArray(r.data) ? r.data[0] : r.data;
      if (!prof) throw new Error('no profile');
    } catch {
      const c = this.getCache();
      if (c && c.uid === uid && c.status === 'approved' && this.savedSessionUid() === uid) {
        this.me = c;
        this.openApp();
        this.setupUi();
        this.markReady();
        this.retryDirty();
        return;
      }
      return this.setGate('error', 'Could not reach the server. Try again in a moment.');
    }
    const mail = (prof!.email || u.email || '').toLowerCase();
    if (u.email && prof!.email && u.email.toLowerCase() !== prof!.email.toLowerCase())
      return this.setGate('error', 'Account mismatch. Sign out and try again.');
    this.me = {
      uid,
      email: mail,
      name: prof!.name || name,
      status: prof!.status,
      ai: !!prof!.ai_access,
      admin: mail === ADMIN_EMAIL,
    };
    store.setLocal(KEYS.auth, JSON.stringify(this.me), { quiet: true });
    if (this.me.status === 'approved') {
      this.stopPoll();
      await this.enter();
    } else if (this.me.status === 'blocked') {
      this.stopPoll();
      this.setGate('blocked');
    } else {
      this.setGate('pending');
      this.startPoll();
    }
  }

  private async enter() {
    this.wiping = false;
    if (this.gate !== 'open') this.setGate('loading');
    this.setupUi();
    await Promise.race([this.syncOnLogin(), timeout(8000, undefined)]);
    store.setLocal(KEYS.uid, this.me!.uid, { quiet: true });
    this.openApp();
    this.markReady();
    this.retryDirty(); // changed while the first look at the cloud was still going, or before the restart
  }
  private startPoll() {
    this.stopPoll();
    this.poll = setInterval(() => this.recheck(), 15000);
  }
  private stopPoll() {
    if (this.poll) clearInterval(this.poll);
    this.poll = undefined;
  }
  async recheck() {
    if (!this.sb) return;
    const r = await this.sb.auth.getSession();
    if (r.data && r.data.session) await this.afterSession(r.data.session);
  }

  // ---------- sync ----------
  /** Cloud data into the store through the same path as every change (no cloud save back): every screen updates. */
  private applyLocal(m: { data: AllData; settings: Settings }) {
    this.mute = true;
    try {
      store.commit({ data: m.data, settings: m.settings }, 'sync');
    } catch {
      /* ignore */
    }
    this.mute = false;
    this.hooks.onApplied?.();
  }
  private setDirty(on: boolean) {
    this.dirty = on;
    store.setLocal(KEYS.dirty, on ? '1' : null, { quiet: true });
  }
  private schedule(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.push(), ms);
  }
  private retryDirty() {
    if (!this.dirty) return;
    this.setSync('Saving');
    this.schedule(2500);
  }
  /** One sync at a time. */
  private run(mode: 'login' | 'push' | 'pull'): Promise<void> {
    const p = this.chain.then(() => this.syncNow(mode));
    this.chain = p.catch(() => {});
    return this.chain;
  }
  private push(): Promise<void> {
    clearTimeout(this.timer);
    return this.run('push');
  }
  /**
   * Every look at the cloud and every save: the row is read first, a newer one is taken in, and only then is
   * anything sent. Nothing is ever sent when the row could not be read.
   */
  private async syncNow(mode: 'login' | 'push' | 'pull') {
    const sb = this.sb;
    const me = this.me;
    if (this.wiping || !sb || !me || me.status !== 'approved') return;
    const failed = () => {
      // a first look that failed is tried again, also with nothing to send (onboarding waits for it)
      const never = !lsGet(KEYS.sync);
      if (mode === 'pull' && !this.dirty && !never) return;
      this.setSync('Waiting for internet');
      if (this.dirty || never) this.schedule(30000);
    };
    if (store.damaged) return failed();
    // without a session the row reads as empty: never take that for "no row yet"
    try {
      const s = await Promise.race([sb.auth.getSession(), timeout(9000, null)]);
      if (!s?.data?.session) return failed();
    } catch {
      return failed();
    }
    const { row, ok } = await this.fetchRow();
    if (!ok) return failed();
    if (this.wiping) return;
    const lastSync = Number(lsGet(KEYS.sync)) || 0;
    const firstHere = lsGet(KEYS.uid) !== me.uid || !lastSync;
    const act = decide(row, firstHere, lastSync, this.dirty);
    if (act === 'merge-push' || act === 'replace') {
      this.applyRow(act, row!);
      this.minor = false;
    }
    if (act === 'push-new' && (mode === 'login' || !lastSync) && !hasData(store.data) && !store.settings.onboarded) {
      // a brand new person: start clean, without the personal categories
      const h = [...(store.settings.catHidden || [])];
      if (h.indexOf('gudlax') < 0) h.push('gudlax');
      this.applyLocal({ data: store.data, settings: { ...store.settings, catHidden: h } });
    }
    // the first look worked and there is no row yet: say so (onboarding waits for this), even if the save fails
    if (!row && !lastSync) {
      store.setLocal(KEYS.sync, '1', { quiet: true });
      this.emit();
    }
    const send =
      this.dirty || this.minor || act === 'merge-push' || (act === 'push-new' && (mode === 'login' || !lastSync));
    if (!send) return this.setSync('Synced');
    // until the cloud has it, it counts as unsent (also across a restart)
    this.setDirty(true);
    const n = this.changes;
    try {
      const r = await Promise.race([
        sb
          .from('user_data')
          .upsert({ user_id: me.uid, data: store.data, settings: store.settings })
          .select('updated_at')
          .single(),
        timeout(20000, null),
      ]);
      if (!r || r.error) throw r?.error || new Error('slow');
      if (this.wiping) return;
      store.setLocal(KEYS.sync, String(Date.parse((r.data as { updated_at: string }).updated_at)), { quiet: true });
      if (this.changes !== n) return this.setSync('Saving'); // its own timer is running
      this.setDirty(false);
      this.minor = false;
      this.setSync('Synced');
    } catch {
      failed();
    }
  }
  private async fetchRow(): Promise<{ row: CloudRow | null; ok: boolean }> {
    try {
      const r = await Promise.race([
        this.sb!.from('user_data').select('data,settings,updated_at').eq('user_id', this.me!.uid).maybeSingle(),
        timeout(15000, null),
      ]);
      if (!r || r.error) return { row: null, ok: false };
      return { row: (r.data as CloudRow) || null, ok: true };
    } catch {
      return { row: null, ok: false };
    }
  }
  private syncOnLogin() {
    return this.run('login');
  }
  private applyRow(act: string, raw: CloudRow) {
    const row: CloudRow = {
      updated_at: raw.updated_at,
      data: raw.data ? sanitizeData(raw.data) : raw.data,
      settings: raw.settings ? sanitizeSettings(raw.settings) : raw.settings,
    };
    this.applyLocal(
      act === 'merge-push' ? mergeFrom({ data: store.data, settings: store.settings }, row) : replaceWith(row),
    );
    const ts = Date.parse(row.updated_at);
    if (ts) store.setLocal(KEYS.sync, String(ts), { quiet: true });
  }
  /** A newer row from the cloud (another device or the website), applied the same way a pull applies it. */
  applyRemote(row: CloudRow) {
    this.applyRow(this.dirty ? 'merge-push' : 'replace', row);
  }
  async pull() {
    if (!this.sb || !this.me || this.me.status !== 'approved' || Date.now() - this.lastPull < 20000) return;
    this.lastPull = Date.now();
    await this.run('pull');
  }
  /** Old window.__cloud.dirty(): called after every local save. */
  markDirty = (minor?: boolean) => {
    if (this.mute || this.wiping) return;
    const approved = this.me?.status === 'approved';
    if (minor) {
      if (!approved) return;
      this.minor = true;
    } else {
      this.changes++;
      // also before the session is back, on a phone that already belongs to someone
      if (approved || lsGet(KEYS.uid)) this.setDirty(true);
    }
    if (!approved) return;
    this.setSync('Saving');
    this.schedule(2500);
  };
  onVisibility(hidden: boolean) {
    if (hidden) {
      if (this.dirty) this.push();
    } else if (this.gate === 'pending') this.recheck();
    else {
      this.pull();
      this.refreshAccess(false);
    }
  }
  onOnline() {
    // opened without the sign-in library: start over now that there is internet
    if (!this.sb && this.gate === 'open') void this.boot();
    else if (this.dirty) this.push();
  }

  aiOn(): boolean {
    return !!(this.sb && this.me && this.me.status === 'approved' && (this.me.ai || this.me.admin));
  }
  async refreshAccess(manual: boolean) {
    const sb = this.sb;
    if (!sb || !this.me || this.me.status !== 'approved' || this.accessBusy) return;
    this.accessBusy = true;
    try {
      const had = this.aiOn();
      try {
        const r = (await Promise.race([
          sb.from('profiles').select('status,ai_access').eq('id', this.me.uid).maybeSingle(),
          timeout(5000, {} as { data?: null }),
        ])) as { data?: { status: string; ai_access: boolean } | null };
        if (r.data) {
          if (r.data.status === 'blocked') {
            (this.hooks.reload || (() => location.reload()))();
            return;
          }
          this.me.ai = !!r.data.ai_access;
          store.setLocal(KEYS.auth, JSON.stringify(this.me), { quiet: true });
        }
      } catch {
        /* ignore */
      }
      const has = this.aiOn();
      if (has && !had) this.hooks.toast?.('AI is now on for you');
      else if (manual) this.hooks.toast?.(has ? 'AI is on' : 'AI is off for your account');
      this.emit();
    } finally {
      this.accessBusy = false;
    }
  }

  // ---------- sign in / out ----------
  /** Before the reload of a log out: stop the phone's alarms and empty the widgets. */
  private async quietPhone() {
    store.setLocal(KEYS.signedOut, '1', { quiet: true });
    try {
      await Promise.race([this.hooks.quietPhone?.(), timeout(4000, null)]);
    } catch {
      /* signing out must not fail because of the phone part */
    }
  }
  /** Everything that belongs to this account leaves the phone; resolves when the safety copy is gone too. */
  async wipeLocal() {
    this.wiping = true;
    clearTimeout(this.timer);
    wipeDrafts();
    this.dirty = this.minor = false;
    const gone = store.wipe([
      KEYS.data,
      KEYS.settings,
      KEYS.uid,
      KEYS.sync,
      KEYS.dirty,
      KEYS.auth,
      KEYS.badges,
      KEYS.lock,
      KEYS.lbMe,
      KEYS.lbCache,
      KEYS.snSeen,
      KEYS.snGroup,
      KEYS.pendingJoin,
      KEYS.aiDebug,
      KEYS.remSugSkip,
      KEYS.morning,
      KEYS.weather,
      ...LEGACY_AI_KEYS,
    ]);
    await Promise.race([gone, timeout(3000, undefined)]);
  }
  async signIn() {
    if (!this.sb) return this.boot();
    const sb = this.sb;
    try {
      await sb.auth.signOut({ scope: 'local' });
    } catch {
      /* ignore */
    }
    if (this.hooks.isNative?.()) {
      // Google does not allow sign-in inside an app's own web view: use the browser and come back by link.
      const rn = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: NATIVE_AUTH_REDIRECT,
          skipBrowserRedirect: true,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (rn.error || !rn.data || !rn.data.url)
        return this.setGate('error', 'Google sign-in did not start. Try again.');
      try {
        await this.hooks.openBrowser?.(rn.data.url);
      } catch {
        this.setGate('error', 'Could not open the sign-in page.');
      }
      return;
    }
    const r = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } },
    });
    if (r.error) this.setGate('error', 'Google sign-in did not start. Try again.');
  }
  /**
   * Native deep link back from Google (com.atharva.dailylog.next://auth?code=...). Returns a "go" target if any.
   * Comes either while the app is running (appUrlOpen) or as the link the app was started with when Android had
   * closed it during sign-in (getLaunchUrl). The same start link comes back after the reload, so each return link
   * is handled once. Supabase is loaded first when it is not loaded yet.
   */
  async handleAppUrl(url: string): Promise<string | null> {
    try {
      const u = new URL(url);
      if (u.protocol !== `${NATIVE_SCHEME}:`) return null;
      if (u.host === 'go') return u.pathname.replace(/^\/+/, '') || null;
      if (lsGet(KEYS.authLink) === url) return null;
      // already signed in: a stray or made-up return link changes nothing
      const c = this.getCache();
      if ((this.gate === 'open' && this.me) || (c?.status === 'approved' && this.savedSessionUid() === c.uid))
        return null;
      store.setLocal(KEYS.authLink, url, { quiet: true });
      try {
        await this.hooks.closeBrowser?.();
      } catch {
        /* ignore */
      }
      const code = u.searchParams.get('code');
      if (code) {
        this.exchanging = true;
        this.setGate('loading');
        let sb = this.sb;
        if (!sb) {
          try {
            sb = await Promise.race([this.getClient(), timeout(15000, null)]);
          } catch {
            sb = null;
          }
        }
        if (!sb) {
          this.exchanging = false;
          this.setGate('error', 'Sign-in did not finish. Check your internet and try again.');
          return null;
        }
        this.sb = sb;
        const rr = await sb.auth.exchangeCodeForSession(code);
        if (rr.error) {
          this.exchanging = false;
          this.setGate('error', 'Sign-in did not finish. Try again.');
        } else (this.hooks.reload || (() => location.reload()))();
      } else if (u.searchParams.get('error') || u.hash.indexOf('error') >= 0)
        this.setGate('error', 'Google sign-in was cancelled. Try again.');
    } catch {
      this.exchanging = false;
    }
    return null;
  }
  /**
   * Settings "Sign out" (after the confirm tap): pushes unsent changes first. When they could not be sent it
   * resolves 'unsent' and does nothing; signOut({ force: true }) signs out and wipes anyway.
   */
  async signOut(opts: { force?: boolean } = {}): Promise<'unsent' | void> {
    const unsent = () => this.dirty || (!!this.me && !lsGet(KEYS.sync) && hasData(store.data));
    this.signingOut = true;
    try {
      await this.chain;
      if (unsent()) await this.push();
    } catch {
      /* ignore */
    }
    if (unsent() && !opts.force) {
      this.signingOut = false;
      return 'unsent';
    }
    this.wiping = true;
    try {
      await this.sb?.auth.signOut({ scope: 'local' });
    } catch {
      /* ignore */
    }
    await this.quietPhone();
    await this.wipeLocal();
    (this.hooks.reload || (() => location.reload()))();
  }
  /** Gate "Sign out" (pending / blocked screens): the same care for unsent entries as in Settings. */
  plainSignOut(opts: { force?: boolean } = {}): Promise<'unsent' | void> {
    return this.signOut(opts);
  }
  retry() {
    this.booting = false;
    this.boot();
  }

  /** Server AI call through the existing Edge Function `ai` (unchanged). */
  async aiServer(
    body: unknown,
    ms?: number,
  ): Promise<{ text?: string; provider?: string; model?: string; why?: string; detail?: string; status?: number }> {
    const sb = this.sb;
    if (!sb) return { why: 'auth', detail: 'not signed in' };
    const t = Math.max(4000, Math.min(ms || 20000, 28000));
    try {
      const r = (await Promise.race([
        sb.functions.invoke('ai', { body: { body, timeoutMs: t } }),
        timeout(t + 4000, { data: null, error: { name: 'Timeout' } }),
      ])) as {
        data: { text?: string; provider?: string; model?: string; why?: string; detail?: string } | null;
        error: { name?: string; message?: string; context?: Response } | null;
      };
      if (!r.error && r.data && typeof r.data.text === 'string')
        return { text: r.data.text, provider: r.data.provider, model: r.data.model };
      const e = r.error || {};
      const ctx = e.context;
      const st = ctx && ctx.status;
      let j: { why?: string; detail?: string } | null = null;
      if (r.data && r.data.why) j = r.data;
      else if (ctx && typeof ctx.json === 'function') {
        try {
          j = await ctx.json();
        } catch {
          j = null;
        }
      }
      let why =
        j && j.why
          ? j.why
          : e.name === 'Timeout'
            ? 'slow'
            : st === 429 || (st && st >= 500)
              ? 'busy'
              : st
                ? 'other'
                : 'offline';
      if ((st === 429 || (st && st >= 500)) && why !== 'busy' && why !== 'notallowed')
        why = why === 'slow' || why === 'offline' ? why : 'busy';
      return { why, detail: (j && j.detail) || e.name || e.message || 'no answer', status: st };
    } catch (x) {
      return { why: 'offline', detail: String((x as Error)?.message || x).slice(0, 80) };
    }
  }
}

/** supabase-js could not reach the server (no internet), as opposed to the server saying the session is gone. */
export function isNetworkError(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  return (e as { name?: string }).name === 'AuthRetryableFetchError';
}
