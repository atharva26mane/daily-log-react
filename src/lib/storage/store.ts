// The app's one store: data, settings and this phone's own choices (the other keys), read and written with the
// exact old keys and shapes. Mirrors the old globals `allData` and `SETTINGS` and the functions loadData/saveData/
// loadSettings/saveSettings/restoreFromMirror.
// Live updates (docs/LIVE-UPDATES.md): every change goes through `commit` (data, settings) or `setLocal` (the other
// keys). Each saves, tells the cloud sync, and sends one change to every listener: the screens (useStore), the
// widgets and the alarms. Sync, coming back to the app and the 4 AM day change use the same path. Only files in
// src/lib/storage write to storage (tests/unit/live-guard.test.ts checks it).
import { KEYS, LEGACY_AI_KEYS } from './keys';
import { lsDel, lsGet, lsSet } from './local';
import { mirrorGet, mirrorSet } from './mirror';
import type { AllData, Settings } from './types';
import { isHousekeeping, mergeFrom, trackDeletes } from '../sync/merge';
import { sanitizeData, sanitizeSettings } from './sanitize';

/** Stored text that should be a JSON object and is not (cut off, or damaged). */
function broken(raw: string | null): boolean {
  if (!raw) return false;
  try {
    const v = JSON.parse(raw);
    return !v || typeof v !== 'object' || Array.isArray(v);
  } catch {
    return true;
  }
}
/** Mirror flag: localStorage was full, so the mirror holds the newer copy. */
const unsavedKey = (key: string) => key + ':unsaved';

type Listener = () => void;

/** Where a change came from. */
export type ChangeSource = 'user' | 'sync' | 'resume' | 'day' | 'phone' | 'boot';
/** One change: which parts moved, and from where. */
export interface Change {
  data: boolean;
  settings: boolean;
  /** other storage keys that changed (this phone's own choices) */
  local: string[];
  source: ChangeSource;
}
type ChangeListener = (c: Change) => void;

export function parseData(raw: string | null): AllData {
  if (!raw) return {};
  try {
    return sanitizeData(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function parseSettings(raw: string | null): Settings {
  try {
    return sanitizeSettings(JSON.parse(raw || '{}'));
  } catch {
    return {};
  }
}

export function loadData(): AllData {
  return parseData(lsGet(KEYS.data));
}

export function loadSettings(): Settings {
  return parseSettings(lsGet(KEYS.settings));
}

/** Clamp the water goal exactly like the old WATER_TARGET_ML. */
export function waterTargetOf(s: Settings): number {
  return Math.min(6000, Math.max(500, Number(s.waterTarget) || 2500));
}

class Store {
  data: AllData = {};
  settings: Settings = {};
  private listeners = new Set<Listener>();
  private changeListeners = new Set<ChangeListener>();
  /** The last change sent (for tests and the audit). */
  lastChange: Change | null = null;
  /** Called after every local save (the cloud sync marks itself dirty here). `minor`: bookkeeping only. */
  onSaved: ((minor?: boolean) => void) | null = null;
  /** localStorage refused the last write (full): memory and the mirror hold the newer copy. */
  private unsaved = { data: false, settings: false };
  /** The stored text is broken and the mirror has not been looked at yet: nothing is written over either. */
  private bad = { data: false, settings: false };
  get damaged(): boolean {
    return this.bad.data || this.bad.settings;
  }
  /** Called when localStorage is full (old: toast "Could not save data (storage full)"). */
  onSaveError: ((msg: string) => void) | null = null;
  private version = 0;

  init(): void {
    LEGACY_AI_KEYS.forEach((k) => {
      lsDel(k);
      mirrorSet(k, null);
    });
    this.bad = { data: broken(lsGet(KEYS.data)), settings: broken(lsGet(KEYS.settings)) };
    this.unsaved = { data: false, settings: false };
    // a damaged log: take the cloud's copy in again at the next sync instead of sending ours over it
    if (this.damaged) lsDel(KEYS.sync);
    this.data = loadData();
    this.settings = loadSettings();
    this.emit({ data: true, settings: true, local: [], source: 'boot' });
  }

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getVersion = (): number => this.version;

  /** Every change, with which parts moved (widgets and alarms listen here). */
  onChange = (fn: ChangeListener): (() => void) => {
    this.changeListeners.add(fn);
    return () => this.changeListeners.delete(fn);
  };

  /** Tell every screen and listener that something changed (one redraw). */
  emit(c: Change = { data: true, settings: true, local: [], source: 'user' }): void {
    this.version++;
    this.lastChange = c;
    this.listeners.forEach((l) => l());
    this.changeListeners.forEach((l) => {
      try {
        l(c);
      } catch {
        /* a listener never stops the others */
      }
    });
  }

  private write(part: 'data' | 'settings'): boolean {
    if (this.bad[part]) return true;
    const key = KEYS[part];
    const raw = JSON.stringify(this[part]);
    const ok = lsSet(key, raw);
    void mirrorSet(key, raw);
    if (!ok || this.unsaved[part]) void mirrorSet(unsavedKey(key), ok ? null : '1');
    this.unsaved[part] = !ok;
    return ok;
  }

  private writeData(): void {
    if (!this.write('data')) this.onSaveError?.('Could not save data (storage full)');
  }

  private writeSettings(): void {
    this.write('settings');
  }

  /**
   * The one way to change data and settings: new values in, saved, the cloud told (not for a sync), one change out.
   * Always give new objects (never change the old ones in place), so every view sees that they changed.
   */
  commit(next: { data?: AllData; settings?: Settings }, source: ChangeSource = 'user'): void {
    const d = next.data !== undefined;
    const st = next.settings !== undefined;
    if (!d && !st) return;
    const prev = { data: this.data, settings: this.settings };
    const now = {
      data: d ? (next.data as AllData) : prev.data,
      settings: st ? (next.settings as Settings) : prev.settings,
    };
    const tombs = source === 'sync' ? null : trackDeletes(prev, now, Date.now());
    const minor = source !== 'sync' && isHousekeeping(prev, now);
    this.data = now.data;
    this.settings = tombs ? { ...now.settings, tombs } : now.settings;
    if (d) this.writeData();
    if (st || tombs) this.writeSettings();
    if (source !== 'sync') this.onSaved?.(minor);
    this.emit({ data: d, settings: st, local: [], source });
  }

  /** Change data with a function of the current data. */
  updateData(fn: (d: AllData) => AllData, source: ChangeSource = 'user'): void {
    this.commit({ data: fn(this.data) }, source);
  }

  /** Change some settings (a new settings object). */
  patchSettings(patch: Partial<Settings>, source: ChangeSource = 'user'): void {
    this.commit({ settings: { ...this.settings, ...patch } }, source);
  }

  /** Save the data as it is now (after a change made with `commit` elsewhere is not enough, e.g. a retry). */
  saveData(): void {
    this.commit({ data: { ...this.data } });
  }

  /** Save the settings as they are now. */
  saveSettings(): void {
    this.commit({ settings: { ...this.settings } });
  }

  /** Write both without telling the cloud (used when a pull replaces local data: old `applyLocal` with mute). */
  writeQuiet(): void {
    this.commit({ data: { ...this.data }, settings: { ...this.settings } }, 'sync');
  }

  /** One of this phone's own choices (theme, sounds, alerts on here, ...): the stored text, or null. */
  local(key: string): string | null {
    return lsGet(key);
  }

  /** Set (or with null, clear) one of this phone's own choices; every view that shows it updates. */
  setLocal(key: string, value: string | null, opts: { quiet?: boolean } = {}): boolean {
    if (lsGet(key) === value) return true;
    let ok = true;
    if (value == null) lsDel(key);
    else ok = lsSet(key, value);
    if (!opts.quiet) this.emit({ data: false, settings: false, local: [key], source: 'user' });
    return ok;
  }

  /** setLocal with a JSON value. */
  setLocalJson(key: string, value: unknown, opts: { quiet?: boolean } = {}): boolean {
    return this.setLocal(key, JSON.stringify(value), opts);
  }

  /** Something every screen draws from changed outside storage (the page's theme class, the weather sky): redraw. */
  touch(keys: string[], source: ChangeSource = 'user'): void {
    this.emit({ data: false, settings: false, local: keys, source });
  }

  /**
   * Sign out: these keys go from this phone (and the safety copy); data and settings empty out on every screen.
   * Resolves when the safety copy is gone too (wait for it before a reload).
   */
  wipe(keys: readonly string[]): Promise<void> {
    const gone: Promise<void>[] = [];
    keys.forEach((k) => {
      lsDel(k);
      gone.push(mirrorSet(k, null));
      if (k === KEYS.data || k === KEYS.settings) gone.push(mirrorSet(unsavedKey(k), null));
    });
    const d = keys.includes(KEYS.data);
    const st = keys.includes(KEYS.settings);
    if (d) {
      this.data = {};
      this.bad.data = this.unsaved.data = false;
    }
    if (st) {
      this.settings = {};
      this.bad.settings = this.unsaved.settings = false;
    }
    this.emit({
      data: d,
      settings: st,
      local: keys.filter((k) => k !== KEYS.data && k !== KEYS.settings),
      source: 'sync',
    });
    return Promise.all(gone).then(() => {});
  }

  /**
   * Read data and settings again from storage (back from the background, another tab, the phone wrote while the
   * app was closed, the 4 AM day change). Sends one change, also when nothing moved (`force`), so everything
   * worked out from the clock is worked out again.
   */
  reload(source: ChangeSource, force = false): boolean {
    const moved = { data: false, settings: false };
    (['data', 'settings'] as const).forEach((part) => {
      // a write that failed is tried again; the old stored text never replaces what is in memory
      if (this.unsaved[part]) return void this.write(part);
      const raw = lsGet(KEYS[part]);
      if (!raw || this.bad[part] || raw === JSON.stringify(this[part])) return;
      if (broken(raw)) {
        if (Object.keys(this[part]).length) return void this.write(part);
        this.bad[part] = true;
        void this.restoreFromMirror();
        return;
      }
      if (part === 'data') this.data = parseData(raw);
      else this.settings = parseSettings(raw);
      moved[part] = true;
    });
    const any = moved.data || moved.settings;
    if (any || force) this.emit({ ...moved, local: [], source });
    return any;
  }

  get waterTarget(): number {
    return waterTargetOf(this.settings);
  }

  /**
   * Bring data back from IndexedDB when localStorage lost it, holds broken text, or was too full for the last
   * write. Returns true when restored.
   */
  async restoreFromMirror(): Promise<boolean> {
    let restored = false;
    for (const part of ['data', 'settings'] as const) {
      try {
        const key = KEYS[part];
        const cur = lsGet(key);
        const bad = broken(cur);
        const newer = !!(await mirrorGet(unsavedKey(key)));
        if (bad || newer || (part === 'data' && !cur)) {
          const raw = await mirrorGet(key);
          if (raw && !broken(raw)) {
            this.bad[part] = false;
            if (part === 'data') {
              // anything added since the start is kept (a stale stored copy is not)
              const saved = parseData(raw);
              this.data = newer
                ? saved
                : mergeFrom({ data: saved, settings: {} }, { data: this.data, updated_at: '' }).data;
            } else this.settings = parseSettings(raw);
            this.write(part);
            restored = true;
          }
        } else if (cur) void mirrorSet(key, cur);
      } catch {
        /* ignore */
      }
      if (this.bad[part]) {
        this.bad[part] = false;
        if (Object.keys(this[part]).length) this.write(part);
      }
    }
    if (restored) {
      this.emit({ data: true, settings: true, local: [], source: 'boot' });
      this.onSaved?.();
    }
    return restored;
  }
}

export const store = new Store();
