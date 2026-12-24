// Deep links: where `?go=`, `?join=`, widget/notification links and service worker messages land.
// Ports the deep-link block (old index.html ~8005-8103: `go`, `fromUrl`, sw message), the extra targets
// (~8454-8466) and the native `appUrlOpen` / `getLaunchUrl` parsing of the auth block (~6428-6448).
// The NEW app uses its own scheme (src/lib/config.ts NATIVE_SCHEME), never the old com.atharva.dailylog.
import { NATIVE_SCHEME } from '../config';

export type GoRoute =
  | 'todo'
  | 'leaderboard'
  | 'chat'
  | 'reminders'
  | 'settings'
  | 'water'
  | 'plans'
  | 'snippets'
  | 'waterplan'
  | 'bottle'
  | 'meds'
  | 'habits'
  | 'weight'
  | 'home'
  /** the design before the living worlds (the way out, also ?look=classic) */
  | 'classic';

export interface GoContext {
  /** `window.__wp` exists (water plan v1 port loaded). */
  hasWaterPlan: boolean;
  /** `__wp.on()` */
  waterPlanOn: boolean;
  /** A sheet (`.overlay.open`) is open. */
  overlayOpen: boolean;
}

export interface GoResult {
  /** Close every open sheet first. */
  closeAll: boolean;
  /** What to open; null = nothing. */
  open: GoRoute | null;
}

/** Old `window.__go(target)` after both blocks wrapped it. Unknown targets do nothing. */
export function resolveGo(target: unknown, ctx: GoContext): GoResult | null {
  const t = String(target || '').toLowerCase();
  if (t === 'plans') return { closeAll: true, open: 'plans' };
  if (t === 'snippets') return { closeAll: true, open: 'snippets' };
  if (t === 'waterplan' || (t === 'water' && ctx.hasWaterPlan && ctx.waterPlanOn && !ctx.overlayOpen)) {
    if (ctx.hasWaterPlan) return { closeAll: false, open: 'waterplan' };
  }
  if (t === 'bottle') return { closeAll: true, open: 'bottle' };
  if (t === 'meds' || t === 'habits' || t === 'weight') return { closeAll: true, open: t };
  // the Today widget: back to today's Home
  if (t === 'classic') return { closeAll: true, open: 'classic' };
  if (t === 'home') return { closeAll: true, open: 'home' };
  switch (t) {
    case 'todo':
      return { closeAll: true, open: 'todo' };
    case 'leaderboard':
      // OLD-BUG: the old code checks `window.__lb`, which nothing sets, so this closes sheets and opens
      // nothing (FEATURES 40). Kept as-is.
      return { closeAll: true, open: null };
    case 'chat':
      return { closeAll: true, open: 'chat' };
    case 'reminders':
      return { closeAll: true, open: 'reminders' };
    case 'settings':
      return { closeAll: true, open: 'settings' };
    case 'water':
      // scroll to top and pulse the tank for 1.4 s
      return { closeAll: true, open: 'water' };
    default:
      return null;
  }
}

export const WATER_PULSE_MS = 1400;
/** The router waits up to 6 s for the app to be ready. */
export const GO_WAIT_MS = 6000;
/** `?go=` and the pending invite are handled 400 ms after load. */
export const GO_AFTER_LOAD_MS = 400;
/** A widget launch link opens its target 1.2 s after start. */
export const LAUNCH_GO_DELAY_MS = 1200;

/** Clean a typed or linked group code: upper case, A-Z and 0-9 only, max 6. */
export function cleanJoinCode(raw: string | null | undefined): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
}

export interface UrlLinks {
  /** `?go=` value (raw), or null. */
  go: string | null;
  /** A full 6-character join code to keep in `daily_log_pending_join_v1`, or null. */
  join: string | null;
  /** The query should be removed from the address bar (history.replaceState). */
  clean: boolean;
}

/** Old `fromUrl()`: read `?go=` and `?join=` from location.search. */
export function readUrlLinks(search: string): UrlLinks {
  const q = new URLSearchParams(search);
  const j = cleanJoinCode(q.get('join'));
  const g = q.get('go');
  return {
    go: g,
    join: j.length === 6 ? j : null,
    clean: !!(j || g || q.has('join') || q.has('go')),
  };
}

export type NativeLink =
  { kind: 'go'; target: string } | { kind: 'auth'; code: string } | { kind: 'authError' } | { kind: 'other' };

/** A deep link the app was opened with while running (`appUrlOpen`). null = not our scheme / bad URL. */
export function parseAppUrl(url: string, scheme: string = NATIVE_SCHEME): NativeLink | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== scheme + ':') return null;
  if (u.host === 'go') {
    const tg = u.pathname.replace(/^\/+/, '');
    return tg ? { kind: 'go', target: tg } : { kind: 'other' };
  }
  const code = u.searchParams.get('code');
  if (code) return { kind: 'auth', code };
  if (u.searchParams.get('error') || u.hash.indexOf('error') >= 0) return { kind: 'authError' };
  return { kind: 'other' };
}

/** Widget link the app was launched with (`getLaunchUrl`). Opened once per URL per session (`dl_launch_go`). */
export function launchGo(
  url: string | null | undefined,
  lastLaunch: string | null,
): { target: string; remember: string } | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  // As in the old code, the launch URL's scheme is not checked, only `go` as host.
  if (u.host !== 'go') return null;
  const tg = u.pathname.replace(/^\/+/, '');
  if (!tg || lastLaunch === url) return null;
  return { target: tg, remember: url };
}

/** Service worker message `{type:'go', go}` -> target. */
export function swGoMessage(data: unknown): string | null {
  const d = (data || {}) as { type?: unknown; go?: unknown };
  return d.type === 'go' && d.go ? String(d.go) : null;
}

/** `<scheme>://go/<target>` as the widgets and notifications build it (Java `WidgetUtil.open`). */
export function goLink(target: string, scheme: string = NATIVE_SCHEME): string {
  return scheme + '://go/' + target;
}
