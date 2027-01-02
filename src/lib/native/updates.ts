// In-app updates for the Android app (no new APK for normal changes).
// How it works: every merge to main also publishes `update.json` + `web-bundle.zip` next to the APK (see
// .github/workflows/android-next.yml). The app checks update.json when it opens, downloads the zip quietly, and
// shows "Update ready, Restart". If a new version fails to start, the updater plugin goes back to the last good one
// by itself (that is what notifyAppReady() is for). A change to the phone part (new permissions, plugins) still
// needs a new APK; the website part never does.
import { startActivity } from '../activity';
import { KEYS } from '../storage/keys';
import { lsJson } from '../storage/local';
import { store } from '../storage/store';
import { isNative } from './platform';
import { screenBusy } from './screen';

declare const __BUILD_ID__: string;
/** Which build of the website is running (short commit id). 'dev' when run locally. */
export const BUILD_ID: string = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';

export const UPDATE_MANIFEST_URL =
  'https://github.com/atharva26mane/daily-log-react/releases/download/next-latest/update.json';

export interface UpdateManifest {
  version: string;
  url: string;
}

/** Read update.json defensively: anything odd (not JSON, missing parts, another host) gives null. */
export function parseManifest(raw: unknown): UpdateManifest | null {
  let o: unknown = raw;
  if (typeof raw === 'string') {
    try {
      o = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!o || typeof o !== 'object') return null;
  const { version, url } = o as Record<string, unknown>;
  if (typeof version !== 'string' || !/^[0-9a-f]{7,40}$/i.test(version)) return null;
  if (typeof url !== 'string' || !url.startsWith('https://github.com/atharva26mane/daily-log-react/')) return null;
  return { version, url };
}

export function isNewer(m: UpdateManifest, current: string): boolean {
  return current !== 'dev' && m.version.toLowerCase() !== current.toLowerCase();
}

/**
 * 'error': update.json could not be read. 'publishing': it is not there for now, which happens for a short while right
 * after a merge while the release is being replaced. 'download': a newer version was found but its download failed.
 */
export type UpdateResult = 'none' | 'ready' | 'error' | 'web' | 'broken' | 'publishing' | 'download';

/** The download's id in lib/activity. */
export const UPDATE_ACTIVITY = 'update';

/** update.json missing or unreadable: look once more after this long before giving up. */
export const RETRY_MS = 5000;

/** Which version was switched to, and how often. Cleared once it has started well. */
interface Tried {
  version: string;
  times: number;
}
/** A version that did not start after this many tries is not offered again (the next one is). */
export const MAX_TRIES = 2;
/** Away this long, then back: a waiting update is switched to. */
export const APPLY_AFTER_AWAY_MS = 10 * 60 * 1000;
const tried = (): Tried => lsJson<Tried>(KEYS.updateTried, { version: '', times: 0 });

let pending: { id: string; version: string } | null = null;
let running: Promise<UpdateResult> | null = null;
let lastCheck = 0;
const listeners = new Set<(version: string | null) => void>();

/** Called when a downloaded update is waiting (version) or after it was applied (null). */
export function onUpdateReady(fn: (version: string | null) => void): () => void {
  listeners.add(fn);
  if (pending) fn(pending.version);
  return () => listeners.delete(fn);
}
const tell = () => listeners.forEach((f) => f(pending ? pending.version : null));

/** Look for a newer version and download it (not apply it). */
export function checkForUpdate(): Promise<UpdateResult> {
  if (!isNative()) return Promise.resolve('web');
  // one check at a time: a second caller (the button, during the check made at opening) gets the same answer
  running ??= lookAndDownload().finally(() => {
    running = null;
  });
  return running;
}

/** update.json, asked for twice (a merge can be replacing it this very moment). 'missing' = not there both times. */
async function readManifest(): Promise<UpdateManifest | 'missing' | null> {
  const { CapacitorHttp } = await import('@capacitor/core');
  let missing = false;
  for (let i = 0; i < 2; i++) {
    if (i) await new Promise((r) => setTimeout(r, RETRY_MS));
    try {
      const res = await CapacitorHttp.get({
        url: UPDATE_MANIFEST_URL + '?t=' + Date.now(),
        headers: { 'Cache-Control': 'no-cache' },
      });
      const m = res.status === 200 ? parseManifest(res.data) : null;
      if (m) return m;
      missing = res.status === 404;
    } catch {
      missing = false;
    }
  }
  return missing ? 'missing' : null;
}

async function lookAndDownload(): Promise<UpdateResult> {
  lastCheck = Date.now();
  try {
    const m = await readManifest();
    if (m === 'missing') return 'publishing';
    if (!m) return 'error';
    if (!isNewer(m, BUILD_ID)) return 'none';
    const t = tried();
    if (t.version === m.version && t.times >= MAX_TRIES) return 'broken';
    if (pending && pending.version === m.version) return 'ready';
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    // already on the phone (downloaded before, but Restart was not tapped): use it instead of downloading again
    const have = (await CapacitorUpdater.list()).bundles.find(
      (x) => x.version === m.version && (x.status === 'success' || x.status === 'pending'),
    );
    let b = have;
    if (!b) {
      // shown above the tab bar and on the Update app row, for a download nobody asked for too
      const act = startActivity(UPDATE_ACTIVITY, 'Downloading update');
      let off: { remove(): Promise<void> } | undefined;
      try {
        off = await CapacitorUpdater.addListener('download', (e) => {
          if (e.bundle?.version && e.bundle.version !== m.version) return;
          act.update({ percent: e.percent, ...(e.percent >= 100 ? { label: 'Getting the update ready' } : {}) });
        });
      } catch {
        /* no progress from the phone: the bar just moves without a number */
      }
      try {
        b = await CapacitorUpdater.download({ url: m.url, version: m.version });
      } catch {
        return 'download';
      } finally {
        act.end();
        void off?.remove().catch(() => {});
      }
    }
    pending = { id: b.id, version: m.version };
    store.setLocal(KEYS.updateWaiting, JSON.stringify(pending), { quiet: true });
    tell();
    return 'ready';
  } catch {
    return 'error';
  }
}

/** Switch to the downloaded version (the page reloads). False = the phone could not switch to it. */
export async function applyUpdate(): Promise<boolean> {
  if (!pending) return false;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const t = tried();
    store.setLocal(
      KEYS.updateTried,
      JSON.stringify({ version: pending.version, times: t.version === pending.version ? t.times + 1 : 1 }),
    );
    await CapacitorUpdater.set({ id: pending.id });
    return true;
  } catch {
    pending = null;
    store.setLocal(KEYS.updateWaiting, null, { quiet: true });
    tell();
    return false;
  }
}

/**
 * As the app opens (main.tsx, before anything is drawn): switch to the update that was downloaded last time.
 * True = the page is reloading into it, so draw nothing. A version that keeps failing is left alone.
 */
export async function applyWaiting(): Promise<boolean> {
  const w = lsJson<{ id?: string; version?: string } | null>(KEYS.updateWaiting, null);
  if (!isNative() || !w?.id || !w.version) return false;
  const forget = () => store.setLocal(KEYS.updateWaiting, null, { quiet: true });
  const t = tried();
  if (!isNewer({ version: w.version, url: '' }, BUILD_ID) || (t.version === w.version && t.times >= MAX_TRIES)) {
    forget();
    return false;
  }
  pending = { id: w.id, version: w.version };
  await applyUpdate();
  if (!pending) forget(); // the phone no longer has it: it is downloaded again later
  return !!pending;
}

/** Is there a downloaded update that has not been switched to? */
export const hasWaiting = (): boolean => !!lsJson<{ id?: string } | null>(KEYS.updateWaiting, null)?.id;

/** Set by the crash page (app/CrashGuard.tsx): the running version is broken. */
let crashed = false;
export function markCrashed(): void {
  crashed = true;
}

/**
 * True once the app's first screen is really there and stays for a moment. React empties #root when a screen throws,
 * and the crash page calls markCrashed(), so a broken version never gets here in time and the phone goes back to the
 * last good one (the plugin waits 10 s for notifyAppReady).
 */
async function startedWell(): Promise<boolean> {
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const drawn = () => !crashed && !!document.getElementById('root')?.childElementCount;
  for (let i = 0; i < 28 && !crashed; i++) {
    if (drawn()) {
      await wait(1500);
      return drawn();
    }
    await wait(200);
  }
  return false;
}

/** A widget, notification or link asked for a screen: a reload now would lose where it goes. */
let targets = 0;
export function noteLaunchTarget(): void {
  targets++;
}
/** After coming back, this long for the tapped widget or notification to arrive before switching. */
export const APPLY_SETTLE_MS = 1500;

/** Once, from main.tsx. */
export async function startUpdates(): Promise<void> {
  if (!isNative()) return;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    // tells the updater "this version started fine"; without it the updater goes back to the last good one
    if (!(await startedWell())) return;
    await CapacitorUpdater.notifyAppReady();
    if (tried().version === BUILD_ID) store.setLocal(KEYS.updateTried, null);
    setTimeout(() => void checkForUpdate(), 4000);
    const { App } = await import('@capacitor/app');
    let leftAt = 0;
    let targetsThen = targets;
    await App.addListener('pause', () => {
      leftAt = Date.now();
      targetsThen = targets;
    });
    await App.addListener('appUrlOpen', noteLaunchTarget);
    await App.addListener('resume', () => {
      // back after a long break counts as opening the app again
      // not over an open sheet, typing or a tapped link: then it waits for the next opening
      if (pending && leftAt && Date.now() - leftAt > APPLY_AFTER_AWAY_MS) {
        setTimeout(() => {
          if (targets === targetsThen && !screenBusy()) void applyUpdate();
        }, APPLY_SETTLE_MS);
        return;
      }
      if (Date.now() - lastCheck > 30 * 60 * 1000) void checkForUpdate();
    });
  } catch {
    /* the updater must never stop the app */
  }
}
