// Settings rows that are plain rules: name, daily water goal, vibration, copy button, text size, offline banner,
// weather sky and "Update app". Ports the settings sheet (old index.html ~5895-5918), the polish block
// (~7458-7500: offline banner, vibration, copy button, text size) and the weather sky block (~7290-7360).
// Storage of the raw values is done by the caller (KEYS.haptics, KEYS.copyBtn, KEYS.textSize, KEYS.weather).
import type { Settings } from '../storage/types';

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

/**
 * "Show copy buttons": off by default since the Home restyle (old PR #15); on only when stored 'on'. Off hides
 * Copy today and Last 3 days (body.no-copy).
 */
export function copyButtonOn(stored: string | null): boolean {
  return stored === 'on';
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

// ---------- settings page rows (Phase 4) ----------

/** Sign out row (old `signOut`): the first tap arms it for 4 s, the second signs out. */
export const SIGNOUT = {
  idle: 'This device',
  arm: 'Tap again to confirm',
  busy: 'Signing out...',
  armMs: 4000,
} as const;

/** Account row: the email, or "Signed in". */
export function accountName(email: string | null | undefined): string {
  return email || 'Signed in';
}

/** Water sound (`daily_log_sound_v1`): on only when stored 'on'. */
export function soundOn(stored: string | null): boolean {
  return stored === 'on';
}

export function onOff(on: boolean): 'On' | 'Off' {
  return on ? 'On' : 'Off';
}

/** "My water bottle" row. */
export function bottleRowText(size: number): string {
  return size ? size + ' ml' : 'Not set';
}

/** "What the AI remembers" row (old `drawMemRow`). */
export function memRowText(n: number): string {
  return n ? n + (n === 1 ? ' thing' : ' things') : 'Nothing yet';
}

/** "Categories" row (old cats `draw`). */
export function catsRowText(nCustom: number): string {
  return nCustom ? nCustom + ' of your own' : 'Add, rename, hide';
}

/** Old static "Version 63" next to Update app. */
export const APP_BUILD = 'Version 63';

// ---------- AI settings sheet ----------

export function aiStatusText(on: boolean): string {
  return on ? 'AI is ON for your account (server).' : 'AI is OFF for your account. Ask the admin to switch it on.';
}

export interface DiagLine {
  ok: boolean | null;
  text: string;
}
/** "Check my AI access" lines before the test call (old `__aiDiagRun`). `null` me = not signed in. */
export function diagLines(
  me: { email: string; status: string; ai: boolean; admin: boolean } | null,
  aiOn: boolean,
): DiagLine[] {
  if (!me) return [{ ok: false, text: 'Not signed in' }];
  return [
    { ok: true, text: 'Signed in as ' + me.email },
    { ok: me.status === 'approved', text: me.status === 'approved' ? 'Account approved' : 'Account is not approved' },
    {
      ok: !!me.ai || !!me.admin,
      text:
        me.ai || me.admin
          ? 'AI access switch is on'
          : 'AI access switch is OFF for this account (admin must turn it on)',
    },
    {
      ok: aiOn,
      text: aiOn ? 'Server AI is on for this account' : 'Server AI is off (not approved, or the AI switch is off)',
    },
  ];
}
export function diagCallLine(ok: boolean, route: string, secs: number, err: string): DiagLine {
  return ok
    ? { ok: true, text: 'AI call worked via ' + route + ' (' + secs.toFixed(1) + ' s)' }
    : { ok: false, text: 'AI call failed: ' + (err || 'no answer') };
}

/** The switches under the AI settings tone row (old ai-v2 `drawSettings`). */
export type AiSwitchId =
  | 'ai-set-start'
  | 'ai-set-speak'
  | 'ai-set-water'
  | 'ai-set-ck'
  | 'ai-set-ck-wake'
  | 'ai-set-ck-meals'
  | 'ai-set-ck-sleep';

export interface AiSwitchRow {
  id: AiSwitchId;
  label: string;
  sub: string;
  on: boolean;
}
export interface AiMoreModel {
  look: 'dark' | 'light';
  chat: AiSwitchRow[];
  checkins: AiSwitchRow[];
}

export function aiMoreModel(s: Settings): AiMoreModel {
  const cs = s.checkinSlots || {};
  return {
    look: s.aiLook === 'light' ? 'light' : (s.aiLook as 'dark') || 'dark',
    chat: [
      {
        id: 'ai-set-start',
        label: 'Starter ideas',
        sub: 'Show quick ideas above the typing box when the chat is empty',
        on: s.aiStarters !== false,
      },
      { id: 'ai-set-speak', label: 'Read replies aloud', sub: 'Your phone speaks each new answer', on: !!s.aiSpeak },
      {
        id: 'ai-set-water',
        label: 'Save water right away',
        sub: 'When you tell me only water, I save it, and you get 5 seconds to undo',
        on: s.aiAutoWater !== false,
      },
    ],
    checkins: [
      {
        id: 'ai-set-ck',
        label: 'Show check-ins',
        sub: 'Quick cards that pop up at the right times',
        on: s.checkinCards !== false,
      },
      {
        id: 'ai-set-ck-wake',
        label: 'After waking up',
        sub: 'Sleep, recovery, urine colour, meal times, medicines',
        on: cs.wake !== false,
      },
      {
        id: 'ai-set-ck-meals',
        label: 'Before meals',
        sub: 'What you ate, meal time, how you feel',
        on: cs.breakfast !== false || cs.lunch !== false || cs.dinner !== false,
      },
      {
        id: 'ai-set-ck-sleep',
        label: 'Before sleep',
        sub: 'Dinner, your day, to-dos for tomorrow',
        on: cs.sleep !== false,
      },
    ],
  };
}

/** A switch changed: the new settings (always writes checkinSlots, like the old handler). Toast "Saved". */
export function applyAiSwitch(s: Settings, id: AiSwitchId, checked: boolean): Settings {
  const n: Settings = { ...s };
  const cs = Object.assign({}, s.checkinSlots || {});
  if (id === 'ai-set-start') n.aiStarters = checked;
  else if (id === 'ai-set-speak') n.aiSpeak = checked;
  else if (id === 'ai-set-water') n.aiAutoWater = checked;
  else if (id === 'ai-set-ck') n.checkinCards = checked;
  else if (id === 'ai-set-ck-wake') cs.wake = checked;
  else if (id === 'ai-set-ck-meals') cs.breakfast = cs.lunch = cs.dinner = checked;
  else if (id === 'ai-set-ck-sleep') cs.sleep = checked;
  n.checkinSlots = cs;
  return n;
}

// ---------- dynamic water plan box in Profile (old wp2 `drawSettings`) ----------

export function wp2SetNote(ok: boolean, maxPerHour: number, stopBeforeBedMin: number): string {
  return ok
    ? 'Hourly sips that adjust after every drink, up to ' +
        maxPerHour +
        ' ml an hour, none in the last ' +
        stopBeforeBedMin / 60 +
        ' hours before bed. Off brings back the old plan.'
    : 'Set your wake and sleep times below to turn this on.';
}

/** A time box in the wp2 box changed (`wp2-wake`, `wp2-bed`, `wp2-breakfast`, ...). */
export function applyWp2Time(s: Settings, id: string, value: string): Settings {
  const v = value || '';
  if (id === 'wp2-wake' || id === 'wp2-bed') {
    return { ...s, profile: { ...(s.profile || {}), [id === 'wp2-wake' ? 'wake' : 'bed']: v } };
  }
  return { ...s, mealTimes: { ...(s.mealTimes || {}), [id.replace('wp2-', '')]: v } };
}

/** "Export backup file" in the phone app. */
export const EXPORT_SAVED = 'Saved in Downloads, in the Daily Log Next folder';

/** Second question when signing out would delete entries the account does not have yet. */
export const SIGNOUT_UNSENT =
  'Some entries are not saved to your account yet. If you sign out now, they are deleted from this phone for good. Sign out anyway?';
