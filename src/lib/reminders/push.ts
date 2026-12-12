// "Alerts on this phone" in Settings > Reminders. Ports the push-switch rules of the reminders block
// (old index.html ~6636-6720): the local flag, what the switch shows, the toasts and the VAPID key decode.
// Real delivery (service worker push, native local notifications) is Phase 5.

export const VAPID_PUB =
  'BCZGNjg_MOwSmBMavDZfpwrqkl58SyrbVJJ5gQmGiR1-4zG9a6uypjUHWk2_Am-HclHwCz38x-9n2hfnpk2mdOY';

/** `daily_log_push_v1` === '1': alerts were turned on on this device. */
export function subscribedHere(stored: string | null): boolean {
  return stored === '1';
}

/** The switch is on when turned on here and (native, or the browser permission is granted). */
export function pushChecked(subscribed: boolean, native: boolean, permission: string | null): boolean {
  return subscribed && (native ? true : permission === 'granted');
}

export const PUSH_TOASTS = {
  nativeBlocked: 'Alerts are blocked. Allow notifications for Daily Log in phone settings.',
  noBrowser: 'This browser cannot show alerts. Open the site in Chrome.',
  webBlocked: 'Alerts are blocked. Allow notifications for this site in Chrome settings.',
  failed: 'Could not turn on alerts',
  turnOnFirst: 'Turn on alerts first',
  testSoon: 'Test alert in 2 seconds',
  testFailed: 'Could not show the test alert',
} as const;

export const TEST_ALERT = { title: 'Daily Log', body: 'Alerts work on this phone.' } as const;

/** URL-safe base64 -> bytes (old `b64`), for `applicationServerKey`. */
export function b64ToBytes(s: string): Uint8Array {
  const p = '='.repeat((4 - (s.length % 4)) % 4);
  const b = (s + p).replace(/-/g, '+').replace(/_/g, '/');
  const r = atob(b);
  const o = new Uint8Array(r.length);
  for (let i = 0; i < r.length; i++) o[i] = r.charCodeAt(i);
  return o;
}
