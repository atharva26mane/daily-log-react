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
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as AllData) : {};
  } catch {
    return {};
  }
}

export function parseSettings(raw: string | null): Settings {
  try {
    const o = JSON.parse(raw || '{}');
    return o && typeof o === 'object' ? (o as Settings) : {};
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
  /** Called after every local save (the cloud sync marks itself dirty here). */
  onSaved: (() => void) | null = null;
  /** Called when localStorage is full (old: toast "Could not save data (storage full)"). */
  onSaveError: ((msg: string) => void) | null = null;
  private version = 0;

  init(): void {
    LEGACY_AI_KEYS.forEach((k) => {
      lsDel(k);
      mirrorSet(k, null);
    });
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

  private writeData(): void {
    const raw = JSON.stringify(this.data);
    if (!lsSet(KEYS.data, raw)) this.onSaveError?.('Could not save data (storage full)');
    mirrorSet(KEYS.data, raw);
  }

  private writeSettings(): void {
    const raw = JSON.stringify(this.settings);
    lsSet(KEYS.settings, raw);
    mirrorSet(KEYS.settings, raw);
  }

  /**
   * The one way to change data and settings: new values in, saved, the cloud told (not for a sync), one change out.
   * Always give new objects (never change the old ones in place), so every view sees that they changed.
   */
  commit(next: { data?: AllData; settings?: Settings }, source: ChangeSource = 'user'): void {
    const d = next.data !== undefined;
    const st = next.settings !== undefined;
    if (!d && !st) return;
    if (d) {
      this.data = next.data as AllData;
      this.writeData();
    }
    if (st) {
      this.settings = next.settings as Settings;
      this.writeSettings();
    }
    if (source !== 'sync') this.onSaved?.();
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

  /** Sign out: these keys go from this phone (and the safety copy); data and settings empty out on every screen. */
  wipe(keys: readonly string[]): void {
    keys.forEach((k) => {
      lsDel(k);
      mirrorSet(k, null);
    });
    const d = keys.includes(KEYS.data);
    const st = keys.includes(KEYS.settings);
    if (d) this.data = {};
    if (st) this.settings = {};
    this.emit({
      data: d,
      settings: st,
      local: keys.filter((k) => k !== KEYS.data && k !== KEYS.settings),
      source: 'sync',
    });
  }

  /**
   * Read data and settings again from storage (back from the background, another tab, the phone wrote while the
   * app was closed, the 4 AM day change). Sends one change, also when nothing moved (`force`), so everything
   * worked out from the clock is worked out again.
   */
  reload(source: ChangeSource, force = false): boolean {
    const rawD = lsGet(KEYS.data);
    const rawS = lsGet(KEYS.settings);
    const d = !!rawD && rawD !== JSON.stringify(this.data);
    const st = !!rawS && rawS !== JSON.stringify(this.settings);
    if (d) this.data = parseData(rawD);
    if (st) this.settings = parseSettings(rawS);
    const moved = d || st;
    if (moved || force) this.emit({ data: d, settings: st, local: [], source });
    return moved;
  }

  get waterTarget(): number {
    return waterTargetOf(this.settings);
  }

  /** If the browser wiped localStorage, bring the data back from IndexedDB. Returns true when restored. */
  async restoreFromMirror(): Promise<boolean> {
    try {
      const cur = lsGet(KEYS.data);
      if (!cur) {
        const raw = await mirrorGet(KEYS.data);
        if (raw) {
          lsSet(KEYS.data, raw);
          this.data = loadData();
          this.emit({ data: true, settings: false, local: [], source: 'boot' });
          return true;
        }
      } else {
        mirrorSet(KEYS.data, cur);
      }
    } catch {
      /* ignore */
    }
    return false;
  }
}

export const store = new Store();
