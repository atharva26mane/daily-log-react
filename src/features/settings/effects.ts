// App-wide effects that belong to Settings rows: the vibration wrapper and tap buzz, the Copy button body class,
// text size, and the weather sky. Ports the polish block (old index.html ~7472-7491) and the weather sky block
// (~7290-7360). Mounted once from the always-mounted layer (see src/features/reminders/index.tsx).
import { useEffect } from 'react';
import { applyBodyClasses, bodyView, readTheme } from '../../app/body';
import { ui } from '../../app/ui';
import { toast } from '../../components/toast';
import {
  copyButtonOn,
  TAP_BUZZ,
  TAP_SELECTOR,
  vibrateIf,
  WX_FIRST_MS,
  WX_GEO_OPTIONS,
  WX_REFRESH_MS,
  WX_TOASTS,
  wxFromApi,
  wxKind,
  wxStale,
  wxUrl,
  type WxCache,
} from '../../lib/settings/settings';
import { KEYS } from '../../lib/storage/keys';
import { lsGet, lsJson } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import { startNewLookNotice } from './newLook';
import { setSettings, setPrefJson, redraw } from '../../app/actions';

/** Old `navigator.vibrate` wrapper: does nothing while Vibration is off. Installed once. */
let origVib: ((p: number | number[]) => boolean) | null | undefined;
export function installVibration(): void {
  if (origVib !== undefined) return;
  const n = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  origVib = n.vibrate ? n.vibrate.bind(navigator) : null;
  try {
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: (p: number | number[]) => vibrateIf(lsGet(KEYS.haptics), origVib || null, p),
    });
  } catch {
    /* ignore */
  }
}

/** Guarded buzz, like the old `buzz` helpers. */
export function buzz(p: number | number[]): void {
  try {
    const n = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
    if (n.vibrate) n.vibrate(p);
  } catch {
    /* ignore */
  }
}

/** Re-apply theme / text size body classes the way the shell does. */
export function reapplyBody(): void {
  applyBodyClasses({ theme: readTheme(), view: bodyView(ui.tab, ui.day) });
}

export function drawCopyClass(): void {
  document.body.classList.toggle('no-copy', !copyButtonOn(lsGet(KEYS.copyBtn)));
}

// ---------- weather sky ----------

export function readWx(): WxCache | null {
  return lsJson<WxCache | null>(KEYS.weather, null);
}
export function wxOn(): boolean {
  const w = store.settings.weather;
  return !!(w && w.on);
}
// The old applyWx also added the .wx-rain / .wx-snow / .wx-fog / .wx-flash layers inside every .sky-fx; here the
// today page's SkyFx renders them (src/features/today/Scene.tsx) and only body[data-wx] is set.
function applyWx(kind: string | null): void {
  if (kind) document.body.dataset.wx = kind;
  else delete document.body.dataset.wx;
}
async function fetchWx(lat: number, lon: number): Promise<WxCache | null> {
  try {
    const r = await fetch(wxUrl(lat, lon));
    const o = wxFromApi(lat, lon, await r.json(), Date.now());
    if (!o) return null;
    setPrefJson(KEYS.weather, o);
    return o;
  } catch {
    return null;
  }
}
export async function refreshWx(): Promise<void> {
  if (!wxOn()) {
    applyWx(null);
    redraw(KEYS.weather);
    return;
  }
  let w = readWx();
  if (!w) {
    applyWx(null);
    redraw(KEYS.weather);
    fetchHere();
    return;
  }
  if (wxStale(w, Date.now())) {
    const n = await fetchWx(w.lat, w.lon);
    if (n) w = n;
  }
  applyWx(wxKind(w.code));
  redraw(KEYS.weather);
}
let locating = false;
/** On but no reading yet (GPS or network failed before, or On came from the cloud): try again, without toasts. */
function fetchHere(): void {
  if (locating || !navigator.geolocation) return;
  locating = true;
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const o = await fetchWx(pos.coords.latitude, pos.coords.longitude);
      locating = false;
      if (o) void refreshWx();
    },
    () => {
      locating = false;
    },
    WX_GEO_OPTIONS,
  );
}
/** The Weather sky row. */
export function setWx(on: boolean): void {
  setSettings({ ...store.settings, weather: { on } });
  if (!on) {
    refreshWx();
    return;
  }
  if (!navigator.geolocation) {
    toast(WX_TOASTS.noGeo);
    setSettings({ ...store.settings, weather: { on: false } });
    return;
  }
  toast(WX_TOASTS.allow);
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const o = await fetchWx(pos.coords.latitude, pos.coords.longitude);
      if (!o) {
        toast(WX_TOASTS.failed);
        return;
      }
      refreshWx();
    },
    (err) => {
      // only a real "no" (code 1) turns it off; no signal or a timeout keeps it on and tries again later
      if (err?.code !== 1) {
        toast(WX_TOASTS.failed);
        return;
      }
      setSettings({ ...store.settings, weather: { on: false } });
      toast(WX_TOASTS.denied);
    },
    WX_GEO_OPTIONS,
  );
}

/** Background effects: vibration wrapper, tap buzz, copy class, text size, weather timer. */
export function useSettingsEffects(): void {
  useEffect(() => {
    installVibration();
    drawCopyClass();
    reapplyBody();
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t && t.closest && t.closest(TAP_SELECTOR)) buzz(TAP_BUZZ);
    };
    document.addEventListener('pointerdown', down, { passive: true });
    // wait for sign-in / cloud settings before the first read
    const first = setTimeout(refreshWx, WX_FIRST_MS);
    const every = setInterval(refreshWx, WX_REFRESH_MS);
    const vis = () => {
      if (!document.hidden) refreshWx();
    };
    document.addEventListener('visibilitychange', vis);
    const offNotice = startNewLookNotice();
    return () => {
      offNotice();
      document.removeEventListener('pointerdown', down);
      clearTimeout(first);
      clearInterval(every);
      document.removeEventListener('visibilitychange', vis);
    };
  }, []);
}
