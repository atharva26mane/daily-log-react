// Settings rows that are plain rules: name, daily water goal, vibration, copy button, text size, offline banner,
// weather sky and "Update app". Ports the settings sheet (old index.html ~5895-5918), the polish block
// (~7458-7500: offline banner, vibration, copy button, text size) and the weather sky block (~7290-7360).
// Storage of the raw values is done by the caller (KEYS.haptics, KEYS.copyBtn, KEYS.textSize, KEYS.weather).

export const NAME_MAX = 24;
/** Settings name box: trimmed, max 24. */
export function cleanName(v: string): string {
  return v.trim().slice(0, NAME_MAX);
}

export const WATER_MIN = 500;
export const WATER_MAX = 6000;
export const WATER_STEP = 250;
/** Daily goal stepper: clamp 500..6000 (no rounding to 250, as in the old app). */
export function clampWater(v: number): number {
  return Math.min(WATER_MAX, Math.max(WATER_MIN, v));
}
export function stepWater(cur: number, dir: 1 | -1): number {
  return clampWater(cur + dir * WATER_STEP);
}

// ---------- vibration ----------

/** Vibration is on unless the stored value is 'off'. */
export function hapticsOn(stored: string | null): boolean {
  return stored !== 'off';
}
export function toggleHaptics(stored: string | null): 'on' | 'off' {
  return stored === 'off' ? 'on' : 'off';
}
export function hapticsLabel(stored: string | null): 'On' | 'Off' {
  return stored === 'off' ? 'Off' : 'On';
}
/** Buzz when vibration is turned back on. */
export const HAPTICS_ON_BUZZ = 20;
/** Little tap on these buttons. */
export const TAP_BUZZ = 8;
export const TAP_SELECTOR =
  '.quick-btn,.act,.card-add-btn,.chip-add,.btn-primary,.cchip,.prop-btn,.chat-send,.shell,.empty-btn';

/** The old wrapper around navigator.vibrate: does nothing when vibration is off. */
export function vibrateIf(
  stored: string | null,
  vib: ((p: number | number[]) => boolean) | null,
  p: number | number[],
): boolean {
  if (stored === 'off' || !vib) return false;
  return vib(p);
}

// ---------- copy button ----------

/** "Show Copy button": on unless stored 'off'. Off hides Copy today and Last 3 days (body.no-copy). */
export function copyButtonOn(stored: string | null): boolean {
  return stored !== 'off';
}

// ---------- text size ----------

export const TEXT_SIZES = [
  ['', 'Normal'],
  ['l', 'Large'],
  ['xl', 'Extra large'],
] as const;
export type TextSize = (typeof TEXT_SIZES)[number][0];

export function textSizeLabel(stored: string | null): string {
  const v = stored || '';
  const f = TEXT_SIZES.filter((x) => x[0] === v)[0] || TEXT_SIZES[0];
  return f[1];
}
/** Tap cycles Normal -> Large -> Extra large -> Normal. Unknown values go to Large (index 0 + 1). */
export function nextTextSize(stored: string | null): TextSize {
  const v = stored || '';
  let i = 0;
  TEXT_SIZES.forEach((x, k) => {
    if (x[0] === v) i = k;
  });
  return TEXT_SIZES[(i + 1) % TEXT_SIZES.length][0];
}

// ---------- offline banner ----------

export const OFFLINE_TEXT = 'You are offline. Entries stay on this phone and sync when you reconnect.';
export const ONLINE_TEXT = 'Back online. Syncing now.';
export const ONLINE_HIDE_MS = 1800;

/** What the banner does on an online/offline event. */
export function offlineBanner(
  online: boolean,
  shown: boolean,
): { text: string; show: boolean; hideAfter: number | null } | null {
  if (online) return shown ? { text: ONLINE_TEXT, show: true, hideAfter: ONLINE_HIDE_MS } : null;
  return { text: OFFLINE_TEXT, show: true, hideAfter: null };
}

// ---------- weather sky ----------

export type WxKind = 'clear' | 'cloud' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'storm';

/** Open-Meteo weather code -> sky kind. */
export function wxKind(c: number): WxKind {
  if (c === 0 || c === 1) return 'clear';
  if (c === 2 || c === 3) return 'cloud';
  if (c === 45 || c === 48) return 'fog';
  if (c >= 51 && c <= 57) return 'drizzle';
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return 'rain';
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return 'snow';
  if (c >= 95) return 'storm';
  return 'clear';
}

/** Stored weather (`daily_log_wx_v1`). */
export interface WxCache {
  lat: number;
  lon: number;
  code: number;
  temp: number;
  t: number;
}

export const WX_STALE_MS = 30 * 60 * 1000;
export const WX_REFRESH_MS = 10 * 60 * 1000;
export const WX_FIRST_MS = 1500;
export const WX_GEO_OPTIONS = { timeout: 12000, maximumAge: 3600000 } as const;

export function wxUrl(lat: number, lon: number): string {
  return (
    'https://api.open-meteo.com/v1/forecast?latitude=' +
    lat.toFixed(2) +
    '&longitude=' +
    lon.toFixed(2) +
    '&current=weather_code,temperature_2m'
  );
}

/** Build the cache entry from an Open-Meteo answer; null when it has no `current`. */
export function wxFromApi(lat: number, lon: number, json: unknown, nowMs: number): WxCache | null {
  const c = (json as { current?: { weather_code?: unknown; temperature_2m?: unknown } } | null)?.current;
  if (!c) return null;
  return { lat, lon, code: Number(c.weather_code), temp: Number(c.temperature_2m), t: nowMs };
}

export function wxStale(w: WxCache, nowMs: number): boolean {
  return nowMs - w.t > WX_STALE_MS;
}

/** Settings row value: "21° · cloud", "On" (no reading yet) or "Off". */
export function wxLabel(on: boolean, w: WxCache | null): string {
  return on ? (w ? Math.round(w.temp) + '° · ' + wxKind(w.code) : 'On') : 'Off';
}

export const WX_TOASTS = {
  noGeo: 'This phone cannot share its location',
  allow: 'Allow location to see your weather',
  failed: 'Could not get weather',
  denied: 'Location was not allowed',
} as const;

// ---------- update app ----------

export const UPDATING = 'Updating…';
/** After clearing the service worker and caches the app reloads this address. */
export function updateUrl(pathname: string, nowMs: number): string {
  return pathname + '?u=' + nowMs;
}
