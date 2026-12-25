// The store's one path (docs/LIVE-UPDATES.md): commit, setLocal, reload, wipe and the change every listener hears.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { store, type Change } from '../../src/lib/storage/store';
import { KEYS } from '../../src/lib/storage/keys';
import { addEntries, patchSettings, redraw, setNote, setPref, updateSettings } from '../../src/app/actions';
import { startLive, DAY_CHECK_MS } from '../../src/app/live';

let changes: Change[] = [];
let off: () => void = () => {};
let saved = 0;

beforeEach(() => {
  localStorage.clear();
  store.init();
  changes = [];
  saved = 0;
  store.onSaved = () => saved++;
  off = store.onChange((c) => changes.push(c));
});
afterEach(() => {
  off();
  store.onSaved = null;
  vi.useRealTimers();
});

describe('commit', () => {
  it('saves, tells the cloud and sends one change', () => {
    const v = store.getVersion();
    store.commit({ settings: { waterTarget: 3000 } });
    expect(JSON.parse(localStorage.getItem(KEYS.settings)!)).toEqual({ waterTarget: 3000 });
    expect(store.getVersion()).toBe(v + 1);
    expect(saved).toBe(1);
    expect(changes).toEqual([{ data: false, settings: true, local: [], source: 'user' }]);
  });

  it('data and settings together are one change', () => {
    store.commit({ data: { '2026-12-12': [] }, settings: { waterTarget: 2000 } });
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ data: true, settings: true });
  });

  it('a sync pull does not tell the cloud again', () => {
    store.commit({ data: { a: [] } }, 'sync');
    expect(saved).toBe(0);
    expect(changes[0].source).toBe('sync');
  });

  it('nothing given: nothing happens', () => {
    store.commit({});
    expect(changes).toEqual([]);
  });

  it('always a new object, so views that compare see the change', () => {
    const before = store.settings;
    patchSettings({ waterTarget: 2200 });
    expect(store.settings).not.toBe(before);
    const s1 = store.settings;
    updateSettings((s) => ({ ...s, waterTarget: 2300 }));
    expect(store.settings).not.toBe(s1);
    const d0 = store.data;
    addEntries('2026-12-12', [{ id: 'x', text: 'Water 250ml', cat: 'water', time: '10:00', ts: 1 } as never]);
    expect(store.data).not.toBe(d0);
    expect(store.data['2026-12-12']).toHaveLength(1);
  });

  it('a listener that throws does not stop the others', () => {
    const offBad = store.onChange(() => {
      throw new Error('x');
    });
    const seen = vi.fn();
    const offSeen = store.onChange(seen);
    patchSettings({ waterTarget: 2100 });
    expect(seen).toHaveBeenCalledTimes(1);
    offBad();
    offSeen();
  });
});

describe("setLocal (this phone's own choices)", () => {
  it('saves and sends a change naming the key', () => {
    setPref(KEYS.theme, 'volcano');
    expect(localStorage.getItem(KEYS.theme)).toBe('volcano');
    expect(changes).toEqual([{ data: false, settings: false, local: [KEYS.theme], source: 'user' }]);
  });
  it('the same value again: no change', () => {
    setPref(KEYS.theme, 'volcano');
    setPref(KEYS.theme, 'volcano');
    expect(changes).toHaveLength(1);
  });
  it('null clears it', () => {
    setPref(KEYS.theme, 'volcano');
    setPref(KEYS.theme, null);
    expect(localStorage.getItem(KEYS.theme)).toBeNull();
    expect(changes).toHaveLength(2);
  });
  it('a note is saved without a redraw', () => {
    setNote('dl_opens', '3');
    expect(localStorage.getItem('dl_opens')).toBe('3');
    expect(changes).toEqual([]);
  });
  it('redraw sends a change with no save', () => {
    redraw(KEYS.theme);
    expect(changes).toEqual([{ data: false, settings: false, local: [KEYS.theme], source: 'user' }]);
  });
});

describe('reload', () => {
  it('picks up what was saved behind its back (widget, other tab)', () => {
    localStorage.setItem(KEYS.settings, JSON.stringify({ waterTarget: 4000 }));
    expect(store.reload('resume')).toBe(true);
    expect(store.settings.waterTarget).toBe(4000);
    expect(changes[0]).toMatchObject({ settings: true, data: false, source: 'resume' });
  });
  it('nothing new: no change unless forced', () => {
    expect(store.reload('resume')).toBe(false);
    expect(changes).toEqual([]);
    store.reload('day', true);
    expect(changes).toHaveLength(1);
    expect(changes[0].source).toBe('day');
  });
});

describe('wipe (sign out)', () => {
  it('empties data and settings on every screen', () => {
    store.commit({ data: { a: [] }, settings: { waterTarget: 3000 } });
    changes = [];
    store.wipe([KEYS.data, KEYS.settings, KEYS.uid]);
    expect(store.data).toEqual({});
    expect(store.settings).toEqual({});
    expect(localStorage.getItem(KEYS.data)).toBeNull();
    expect(changes).toEqual([{ data: true, settings: true, local: [KEYS.uid], source: 'sync' }]);
  });
});

describe('startLive', () => {
  it('back in the app: reads storage again and redraws', () => {
    const stop = startLive();
    localStorage.setItem(KEYS.settings, JSON.stringify({ waterTarget: 1800 }));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(store.settings.waterTarget).toBe(1800);
    expect(changes.at(-1)?.source).toBe('resume');
    stop();
  });

  it('another tab saved: reads it', () => {
    const stop = startLive();
    localStorage.setItem(KEYS.data, JSON.stringify({ '2026-12-12': [] }));
    window.dispatchEvent(new StorageEvent('storage', { key: KEYS.data, storageArea: localStorage }));
    expect(store.data).toEqual({ '2026-12-12': [] });
    expect(changes.at(-1)).toMatchObject({ data: true, source: 'sync' });
    window.dispatchEvent(new StorageEvent('storage', { key: KEYS.theme, storageArea: localStorage }));
    expect(changes.at(-1)).toMatchObject({ local: [KEYS.theme], source: 'sync' });
    stop();
  });

  it('midnight redraws too', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 23, 59, 45));
    const stop = startLive();
    vi.advanceTimersByTime(DAY_CHECK_MS);
    expect(changes.map((c) => c.source)).toEqual(['day']);
    stop();
  });

  it('the 4 AM day turn redraws while the app is open', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 13, 3, 59, 0));
    const stop = startLive();
    vi.advanceTimersByTime(DAY_CHECK_MS); // 3:59:30, still the 12th
    expect(changes).toEqual([]);
    vi.advanceTimersByTime(DAY_CHECK_MS); // 4:00:00, the 13th
    expect(changes).toHaveLength(1);
    expect(changes[0].source).toBe('day');
    vi.advanceTimersByTime(DAY_CHECK_MS);
    expect(changes).toHaveLength(1);
    stop();
  });
});
