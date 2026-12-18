// In-app updates for the Android app (no new APK for normal changes).
// How it works: every merge to main also publishes `update.json` + `web-bundle.zip` next to the APK (see
// .github/workflows/android-next.yml). The app checks update.json when it opens, downloads the zip quietly, and
// shows "Update ready, Restart". If a new version fails to start, the updater plugin goes back to the last good one
// by itself (that is what notifyAppReady() is for). A change to the phone part (new permissions, plugins) still
// needs a new APK; the website part never does.
import { isNative } from './platform';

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

export type UpdateResult = 'none' | 'ready' | 'error' | 'web';

let pending: { id: string; version: string } | null = null;
let busy = false;
let lastCheck = 0;
const listeners = new Set<(version: string | null) => void>();

/** Called when a downloaded update is waiting (version) or after it was applied (null). */
export function onUpdateReady(fn: (version: string | null) => void): () => void {
  listeners.add(fn);
  if (pending) fn(pending.version);
  return () => listeners.delete(fn);
}
const tell = () => listeners.forEach((f) => f(pending ? pending.version : null));

export function updateWaiting(): boolean {
  return !!pending;
}

/** Look for a newer version and download it (not apply it). */
export async function checkForUpdate(): Promise<UpdateResult> {
  if (!isNative()) return 'web';
  if (busy) return pending ? 'ready' : 'none';
  busy = true;
  lastCheck = Date.now();
  try {
    const { CapacitorHttp } = await import('@capacitor/core');
    const res = await CapacitorHttp.get({
      url: UPDATE_MANIFEST_URL + '?t=' + Date.now(),
      headers: { 'Cache-Control': 'no-cache' },
    });
    const m = res.status === 200 ? parseManifest(res.data) : null;
    if (!m) return 'error';
    if (!isNewer(m, BUILD_ID)) return 'none';
    if (pending && pending.version === m.version) return 'ready';
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    const b = await CapacitorUpdater.download({ url: m.url, version: m.version });
    pending = { id: b.id, version: m.version };
    tell();
    return 'ready';
  } catch {
    return 'error';
  } finally {
    busy = false;
  }
}

/** Switch to the downloaded version (the page reloads). */
export async function applyUpdate(): Promise<void> {
  if (!pending) return;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    await CapacitorUpdater.set({ id: pending.id });
  } catch {
    pending = null;
    tell();
  }
}

/** Once, after the app has drawn its first screen. */
export async function startUpdates(): Promise<void> {
  if (!isNative()) return;
  try {
    const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
    // tells the updater "this version started fine"; without it the updater goes back to the last good one
    await CapacitorUpdater.notifyAppReady();
    setTimeout(() => void checkForUpdate(), 4000);
    const { App } = await import('@capacitor/app');
    await App.addListener('resume', () => {
      if (Date.now() - lastCheck > 30 * 60 * 1000) void checkForUpdate();
    });
  } catch {
    /* the updater must never stop the app */
  }
}
