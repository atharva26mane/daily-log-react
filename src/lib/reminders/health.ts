// Reminder health check (Settings > Alerts > Health check) and the warning cards that point to it.
// Pure rules here; the phone's answer comes from PhoneSetupPlugin.status() (level 6 adds the battery restriction,
// Android's standby bucket, the maker, each notification category, the owner's other apps and the alarm count).
// Rechecked on every app open and resume, and every time a reminder is saved (schedSoon).
import { useSyncExternalStore } from 'react';
import { phoneSetup } from '../native/plugins';
import { KEYS } from '../storage/keys';
import { lsGet } from '../storage/local';
import type { SetupStatus } from '../native/phoneSetup';

export interface HealthStatus extends SetupStatus {
  /** "Restricted" battery use (Android 9+), which is also what Samsung's deep sleeping apps sets. */
  restricted?: boolean;
  /** Android's standby bucket: 45 = restricted (alarms held back), 50 = never used. 0 = unknown. */
  bucket?: number;
  /** The phone maker, lower case ("samsung"). */
  maker?: string;
  sdk?: number;
  /** Every notification category of the app, on or off in phone settings. */
  channels?: { id: string; name: string; on: boolean }[];
  /** The owner's other apps installed on this phone (package names). */
  others?: string[];
  /** Reminders the phone holds now: planned and snoozed, and when the next alarm rings (0 = none). */
  planned?: number;
  snoozed?: number;
  nextAt?: number;
}

/** The owner's apps that can send the same alerts, by package name. */
export const OWN_APPS: Record<string, string> = {
  'com.atharva.dailylog': 'Daily Log',
  'com.atharva.dailylog.next': 'Daily Log Next',
  'com.daily.parn': 'Parn',
};
/** Standby bucket from which Android holds back alarms. */
export const BUCKET_RESTRICTED = 45;

export const SAMSUNG_STEPS =
  'On Samsung: Settings, Battery, Background usage limits. Take Daily Log Next off Sleeping apps and Deep sleeping apps, and add it to Never sleeping apps.';
export const BATTERY_STEPS = 'In App info, open Battery and pick Unrestricted.';
export const DUP_TITLE = 'Alerts are on in more than one app';
export const WARN_TITLE = 'Some reminders may not ring';

/** "here" (or not chosen) = this app sends reminders and water alerts; "other" = another app does, this one is silent. */
export function alertsFromHere(stored: string | null): boolean {
  return stored !== 'other';
}

export function batteryOk(st: HealthStatus): boolean {
  return st.battery && !st.restricted && !((st.bucket || 0) >= BUCKET_RESTRICTED);
}
export function isSamsung(st: HealthStatus | null): boolean {
  return !!st && (st.maker || '') === 'samsung';
}
/** The owner's other apps on this phone, by name. */
export function otherApps(st: HealthStatus | null): string[] {
  return ((st && st.others) || []).map((p) => OWN_APPS[p] || p);
}

export type HealthFix = 'notes' | 'exact' | 'full' | 'battery' | 'channel' | 'apps' | null;
export interface HealthItem {
  key: string;
  label: string;
  ok: boolean;
  /** One short line: what it does, or how to fix it. */
  sub: string;
  fix: HealthFix;
  /** For fix 'channel': which category. */
  channel?: string;
}

export interface HealthCtx {
  /** Any call-like alert in use (then full screen alerts matter). */
  anyCall: boolean;
  /** The stored "This app sends my alerts" choice (KEYS.alertsFrom). */
  from: string | null;
  /** Alerts on this phone (Settings > Reminders switch). */
  alertsOn: boolean;
}

function when(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm');
}

/** Each line of the health check, green or red, in a fixed order. Empty before the phone answered. */
export function healthItems(st: HealthStatus | null, c: HealthCtx): HealthItem[] {
  if (!st) return [];
  const out: HealthItem[] = [
    {
      key: 'notes',
      label: 'Notifications',
      ok: st.notes,
      sub: st.notes ? 'Allowed' : 'Turned off for this app: no reminder can show',
      fix: 'notes',
    },
    {
      key: 'exact',
      label: 'Alarms and reminders',
      ok: st.exact,
      sub: st.exact ? 'Reminders ring on their minute' : 'Off: reminders can come late',
      fix: 'exact',
    },
  ];
  if (st.fullScreen !== undefined)
    out.push({
      key: 'full',
      label: 'Full screen alerts',
      ok: st.fullScreen || !c.anyCall,
      sub: st.fullScreen
        ? 'Allowed'
        : c.anyCall
          ? 'Off: call-like alerts come as a normal notification'
          : 'Off (you use no call-like alerts)',
      fix: 'full',
    });
  const bOk = batteryOk(st);
  out.push({
    key: 'battery',
    label: 'Battery and sleeping apps',
    ok: bOk,
    sub: bOk
      ? 'The phone lets the app wake up for reminders'
      : isSamsung(st)
        ? 'The phone may put the app to sleep. ' + SAMSUNG_STEPS
        : 'The phone may put the app to sleep. ' + BATTERY_STEPS,
    fix: 'battery',
  });
  (st.channels || []).forEach((ch) =>
    out.push({
      key: 'ch-' + ch.id,
      label: ch.name,
      ok: ch.on,
      sub: ch.on ? 'Notification category on' : 'Turned off in phone settings: these alerts never show',
      fix: 'channel',
      channel: ch.id,
    }),
  );
  if (st.planned !== undefined) {
    const n = (st.planned || 0) + (st.snoozed || 0);
    out.push({
      key: 'alarms',
      label: 'Alerts set on the phone',
      ok: !c.alertsOn || n > 0 || !alertsFromHere(c.from),
      sub:
        n > 0
          ? n + (n === 1 ? ' alert' : ' alerts') + (st.nextAt ? ', next at ' + when(st.nextAt) : '')
          : c.alertsOn && alertsFromHere(c.from)
            ? 'None set right now. Open Reminders to check they are on.'
            : 'None (alerts are off here)',
      fix: null,
    });
  }
  const others = otherApps(st);
  if (others.length) {
    const here = alertsFromHere(c.from);
    out.push({
      key: 'apps',
      label: 'This app sends my alerts',
      ok: c.from !== null,
      sub:
        c.from === null
          ? others.join(' and ') + ' can send the same alerts too. Pick one.'
          : here
            ? 'Yes. ' + others.join(' and ') + ' should be off for alerts.'
            : 'No, ' + others.join(' or ') + ' sends them. This app stays silent.',
      fix: 'apps',
    });
  }
  return out;
}

/** The red lines that can stop reminders (shown on the warning card); empty = all fine. */
export function healthProblems(st: HealthStatus | null, c: HealthCtx): HealthItem[] {
  if (!c.alertsOn || !alertsFromHere(c.from)) return [];
  return healthItems(st, c).filter((x) => !x.ok && x.key !== 'apps');
}
/** The "more than one app" card: another of the owner's apps is installed and no choice was made yet. */
export function showDupCard(st: HealthStatus | null, c: HealthCtx): boolean {
  return !!st && otherApps(st).length > 0 && c.from === null && c.alertsOn;
}
/** The warning card's line: what is wrong, in a few words. */
export function warnText(p: readonly HealthItem[]): string {
  if (!p.length) return '';
  if (p.length === 1) return p[0].label + ': ' + p[0].sub.split('. ')[0] + '.';
  // the names as the health check shows them, so each one is easy to find there
  return p.length + ' things on this phone can stop reminders: ' + p.map((x) => x.label).join(', ') + '. Tap Fix.';
}

// ---------- the phone's latest answer, shared by the card and the health check ----------
let cur: HealthStatus | null = null;
const subs = new Set<() => void>();
let busy = false;
/** Ask the phone again (app open, resume, reminder saved). Does nothing on the website. */
export function healthRefresh(): void {
  const p = phoneSetup();
  if (!p || busy) return;
  busy = true;
  p.status().then(
    (s) => {
      busy = false;
      healthSet(s as HealthStatus);
    },
    () => {
      busy = false;
    },
  );
}
export function healthSet(s: HealthStatus | null): void {
  cur = s;
  subs.forEach((f) => f());
}
/** Browser automation only: a saved phone answer, so the health check and the cards can be seen on the website. */
export function healthTestBoot(): void {
  try {
    if (typeof navigator === 'undefined' || !navigator.webdriver) return;
    const j = lsGet(KEYS.healthTest);
    if (j) healthSet(JSON.parse(j) as HealthStatus);
  } catch {
    /* not a test */
  }
}
export function healthNow(): HealthStatus | null {
  return cur;
}
export function useHealth(): HealthStatus | null {
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => cur,
    () => cur,
  );
}
