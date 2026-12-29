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
  private dirty = false;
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
        this.firstSyncOver();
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
    // nothing is sent up until the cloud's copy has been looked at, so another device's changes are not written over
    this.firstSync = new Promise<void>((done) => (this.endFirstSync = done));
    this.openApp();
    this.setupUi();
    return true;
  }
  private firstSync: Promise<void> | null = null;
  private endFirstSync: () => void = () => {};
  private firstSyncOver() {
    if (!this.firstSync) return;
    this.firstSync = null;
    this.endFirstSync();
  }

  private offline() {
    this.firstSyncOver();
    const c = this.getCache();
    if (c && c.status === 'approved' && this.savedSessionUid() === c.uid) {
      this.me = c;
      this.openApp();
      this.setupUi();
      this.markReady();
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
      this.wipeLocal();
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
      this.firstSyncOver();
      const c = this.getCache();
      if (c && c.uid === uid && c.status === 'approved' && this.savedSessionUid() === uid) {
        this.me = c;
        this.openApp();
        this.setupUi();
        this.markReady();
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
      this.firstSyncOver();
      this.stopPoll();
      this.setGate('blocked');
    } else {
      this.firstSyncOver();
      this.setGate('pending');
      this.startPoll();
    }
  }

  private async enter() {
    if (this.gate !== 'open') this.setGate('loading');
    this.setupUi();
    await Promise.race([this.syncOnLogin(), timeout(8000, undefined)]);
    store.setLocal(KEYS.uid, this.me!.uid, { quiet: true });
    this.firstSyncOver();
    this.openApp();
    this.markReady();
    if (this.dirty) this.markDirty(); // changed while the first look at the cloud was still going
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
  private async push() {
    const sb = this.sb;
    const me = this.me;
    if (!sb || !me || me.status !== 'approved') return;
    clearTimeout(this.timer);
    if (this.firstSync && !this.pushingFirst) {
      this.dirty = true;
      return;
    }
    try {
      const r = await sb
        .from('user_data')
        .upsert({ user_id: me.uid, data: store.data, settings: store.settings })
        .select('updated_at')
        .single();
      if (r.error) throw r.error;
      store.setLocal(KEYS.sync, String(Date.parse((r.data as { updated_at: string }).updated_at)), { quiet: true });
      this.dirty = false;
      this.setSync('Synced');
    } catch {
      this.dirty = true;
      this.setSync('Waiting for internet');
    }
  }
  private async fetchRow(): Promise<{ row: CloudRow | null; ok: boolean }> {
    try {
      const r = await this.sb!.from('user_data')
        .select('data,settings,updated_at')
        .eq('user_id', this.me!.uid)
        .maybeSingle();
      if (r.error) return { row: null, ok: false };
      return { row: (r.data as CloudRow) || null, ok: true };
    } catch {
      return { row: null, ok: false };
    }
  }
  /** Set while the first sync itself sends (the only push allowed before it is over). */
  private pushingFirst = false;
  private async syncOnLogin() {
    const { row, ok } = await this.fetchRow();
    if (!ok) return;
    const firstHere = lsGet(KEYS.uid) !== this.me!.uid || !lsGet(KEYS.sync);
    const act = decide(row, firstHere, Number(lsGet(KEYS.sync)) || 0, this.dirty);
    if (act === 'push-new') {
      if (!hasData(store.data) && !store.settings.onboarded) {
        // a brand new person: start clean, without the personal categories
        const h = [...(store.settings.catHidden || [])];
        if (h.indexOf('gudlax') < 0) h.push('gudlax');
        this.applyLocal({ data: store.data, settings: { ...store.settings, catHidden: h } });
      }
      await this.pushFirst();
      return;
    }
    this.applyRow(act, row!);
    if (act === 'merge-push' || act === 'push') await this.pushFirst();
    this.setSync('Synced');
  }
  private async pushFirst() {
    this.pushingFirst = true;
    try {
      await this.push();
    } finally {
      this.pushingFirst = false;
    }
  }
  private applyRow(act: string, row: CloudRow) {
    if (act === 'merge-push') {
      const m = mergeFrom({ data: store.data, settings: store.settings }, row);
      this.applyLocal(m);
    } else if (act === 'replace') {
      const m = replaceWith(row);
      this.applyLocal(m);
      store.setLocal(KEYS.sync, String(Date.parse(row.updated_at)), { quiet: true });
    }
  }
  /** A newer row from the cloud (another device or the website), applied the same way a pull applies it. */
  applyRemote(row: CloudRow) {
    this.applyRow(this.dirty ? 'merge-push' : 'replace', row);
  }
  async pull() {
    if (!this.sb || !this.me || this.me.status !== 'approved' || Date.now() - this.lastPull < 20000) return;
    this.lastPull = Date.now();
    const { row } = await this.fetchRow();
    if (!row) return;
    const ts = Date.parse(row.updated_at);
    if (ts > (Number(lsGet(KEYS.sync)) || 0)) {
      if (this.dirty) {
        this.applyRow('merge-push', row);
        await this.push();
      } else this.applyRow('replace', row);
      this.setSync('Synced');
    }
  }
  /** Old window.__cloud.dirty(): called after every local save. */
  markDirty = () => {
    if (this.mute || !this.me || this.me.status !== 'approved') return;
    this.dirty = true;
    this.setSync('Saving');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.push(), 2500);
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
    if (this.dirty) this.push();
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
  wipeLocal() {
    wipeDrafts();
    store.wipe([KEYS.data, KEYS.settings, KEYS.uid, KEYS.sync, KEYS.auth, ...LEGACY_AI_KEYS]);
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
  /** Settings "Sign out" (after the confirm tap): pushes unsent changes first. */
  async signOut() {
    this.signingOut = true;
    try {
      if (this.firstSync) await Promise.race([this.firstSync, timeout(8000, undefined)]);
      if (this.dirty) await this.push();
    } catch {
      /* ignore */
    }
    try {
      await this.sb?.auth.signOut({ scope: 'local' });
    } catch {
      /* ignore */
    }
    await this.quietPhone();
    this.wipeLocal();
    (this.hooks.reload || (() => location.reload()))();
  }
  /** Gate "Sign out" (pending / blocked screens). */
  async plainSignOut() {
    this.signingOut = true;
    try {
      await this.sb?.auth.signOut({ scope: 'local' });
    } catch {
      /* ignore */
    }
    await this.quietPhone();
    this.wipeLocal();
    (this.hooks.reload || (() => location.reload()))();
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
