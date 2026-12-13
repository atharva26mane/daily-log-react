// Call-like alerts (Settings > Alerts): each kind of alert (water sips, bottle steps, reminders, to-dos) is either
// "Call-like" (full screen, also over the lock screen, vibration only, big Drank it / Done and Snooze buttons) or
// "Normal" (a plain notification). Each of your own reminders can pick its own; by default it follows the kind.
// The phone does the alert itself (android-shell/native/java: WaterReminders, CallAlertActivity, ReminderCore).
import type { CustomReminder, Settings } from '../storage/types';
import { getTodayKey, keyToDate, NEW_DAY_HOUR, shiftDateKey } from '../time/day';
import type { ScheduleItem } from './schedule';

export type AlertKind = 'water' | 'bottle' | 'reminder' | 'todo';
export type AlertStyle = 'call' | 'normal';

export const ALERT_KINDS: readonly { kind: AlertKind; label: string }[] = [
  { kind: 'water', label: 'Water sips' },
  { kind: 'bottle', label: 'Bottle steps' },
  { kind: 'reminder', label: 'Reminders' },
  { kind: 'todo', label: 'To-dos' },
];
export const STYLE_LABEL: Record<AlertStyle, string> = { call: 'Call-like', normal: 'Normal' };

/** How long a call-like alert vibrates (seconds; 0 = until tapped). Same choices as ReminderCore.callSecs. */
export const CALL_LENGTHS: readonly { secs: number; label: string }[] = [
  { secs: 30, label: '30 s' },
  { secs: 60, label: '1 min' },
  { secs: 120, label: '2 min' },
  { secs: 0, label: 'Until tapped' },
];
export const CALL_SECS_DEFAULT = 120;
/** First app level whose phone side has call-like alerts, bottle step buttons and the Urine widget. */
export const CALLS_LEVEL = 5;
/** Snooze lengths the phone uses (ReminderCore.snoozeMin). */
export const SNOOZE_SIP_MIN = 10;
export const SNOOZE_OTHER_MIN = 10;

export function callSecs(s: Settings): number {
  const v = s.callSecs;
  return v === 30 || v === 60 || v === 120 || v === 0 ? v : CALL_SECS_DEFAULT;
}
export function callLengthLabel(secs: number): string {
  const f = CALL_LENGTHS.filter((x) => x.secs === secs)[0];
  return f ? f.label : '2 min';
}

/** The choice for a whole kind. Call-like unless you picked Normal. */
export function kindStyle(s: Settings, kind: AlertKind): AlertStyle {
  const a = s.alerts && s.alerts[kind];
  return a === 'normal' ? 'normal' : 'call';
}

/** A reminder's own choice, or the Reminders choice when it has none. */
export function reminderStyle(s: Settings, x: Pick<CustomReminder, 'alert'>): AlertStyle {
  return x.alert === 'call' || x.alert === 'normal' ? x.alert : kindStyle(s, 'reminder');
}

/**
 * Once, after the update: every reminder you already had becomes Call-like. Everything else on it (name, time, days,
 * meal) stays. Returns null when it already ran.
 */
export function migrateAlerts(s: Settings): Settings | null {
  if (s.alertsMigrated) return null;
  const r = s.reminders;
  const custom = r && Array.isArray(r.custom) ? r.custom.map((x) => ({ ...x, alert: 'call' as const })) : null;
  return {
    ...s,
    alertsMigrated: true,
    ...(r && custom ? { reminders: { ...r, custom } } : {}),
  };
}

/** What kind of alert a scheduled item is, from its tag. 'note' = the bottle's "Finished it?" nudge. */
export function itemKind(x: Pick<ScheduleItem, 'tag'> & { wp2?: unknown }): AlertKind | 'note' {
  const t = String(x.tag || '');
  if (x.wp2 || t === 'water') return 'water';
  if (/^bp\d/.test(t)) return 'bottle';
  if (t === 'bottle') return 'note';
  if (t.indexOf('todo') === 0 || t.indexOf('td') === 0 || t.charAt(0) === 't') return 'todo';
  return 'reminder';
}

/** The screen a tap on the alert opens. */
export function itemGo(kind: AlertKind | 'note'): string {
  return kind === 'todo' ? 'todo' : kind === 'reminder' ? 'reminders' : 'water';
}

/** What the phone needs to show one alert its way. */
export interface AlertInfo {
  kind: AlertKind | 'note';
  call: boolean;
  secs: number;
  /** Water for "Drank it" (bottle steps); 0 = a "Done" button. */
  ml: number;
  /** The mark to drink to (bottle steps), 0 = none. */
  mark: number;
  go: string;
  /** Quiet for today covers it: until this time (the next 4 AM) it is a silent plain notification (no buzz, no full screen). */
  quietEnd?: number;
}

/** The style of one scheduled item: its reminder's own choice, else its kind's. The bottle nudge follows bottle steps. */
export function itemStyle(s: Settings, x: ScheduleItem & { wp2?: unknown }): AlertStyle {
  const k = itemKind(x);
  if (k === 'reminder') {
    const id = String(x.tag || '').slice(1);
    const r =
      s.reminders && Array.isArray(s.reminders.custom) ? s.reminders.custom.filter((c) => c.id === id)[0] : null;
    return r ? reminderStyle(s, r) : kindStyle(s, 'reminder');
  }
  return kindStyle(s, k === 'note' ? 'bottle' : k);
}

// ---------- Quiet for today ----------
export const QUIET_LABEL = 'Quiet for today';

/** 4:00 AM after `now`: when today's day ends (the 4 AM day change). */
export function quietUntil(now: Date): number {
  const d = keyToDate(shiftDateKey(getTodayKey(now), 1));
  d.setHours(NEW_DAY_HOUR, 0, 0, 0);
  return d.getTime();
}
/** Is Quiet for today on right now? It is only on for the day it was turned on (until 4 AM). */
export function quietOn(s: Settings, now: Date): boolean {
  const q = s.quietToday;
  return !!q && q.day === getTodayKey(now);
}
/** The kinds it covers now ([] when it is off). */
export function quietKinds(s: Settings, now: Date): AlertKind[] {
  if (!quietOn(s, now)) return [];
  const k = s.quietToday!.kinds;
  if (k === 'all' || !Array.isArray(k)) return ALERT_KINDS.map((x) => x.kind);
  return ALERT_KINDS.map((x) => x.kind).filter((x) => k.indexOf(x) >= 0);
}
/** Turn it on for today, covering `kinds` (all by default). */
export function quietStart(s: Settings, now: Date, kinds: 'all' | AlertKind[] = 'all'): Settings {
  return { ...s, quietToday: { day: getTodayKey(now), kinds } };
}
/** Turn it off (early, or at the day change). */
export function quietStop(s: Settings): Settings {
  const n = { ...s };
  delete n.quietToday;
  return n;
}
/** Tap on a kind chip: "All" picks every kind; a single kind toggles (none left = back to All). */
export function quietToggle(cur: 'all' | AlertKind[], pick: AlertKind | 'all'): 'all' | AlertKind[] {
  if (pick === 'all') return 'all';
  const all = ALERT_KINDS.map((x) => x.kind);
  const set = cur === 'all' ? all.slice() : cur.slice();
  const i = set.indexOf(pick);
  if (cur === 'all') return [pick];
  if (i >= 0) set.splice(i, 1);
  else set.push(pick);
  if (!set.length || set.length === all.length) return 'all';
  return all.filter((x) => set.indexOf(x) >= 0);
}
/** "Quiet until 4:00 AM" while on. */
export function quietLine(s: Settings, now: Date): string {
  return quietOn(s, now) ? 'Quiet until 4:00 AM' : '';
}

/**
 * Adds `al` (how the phone shows it) to each item. Bottle steps carry their ml and mark in `bstep`.
 * Quiet for today: items of the kinds it covers, due before 4 AM, come as silent plain notifications.
 */
export function tagAlerts<T extends ScheduleItem>(
  list: readonly T[],
  s: Settings,
  now: Date = new Date(),
): (T & { al: AlertInfo })[] {
  const secs = callSecs(s);
  const qk = quietKinds(s, now);
  const qEnd = qk.length ? quietUntil(now) : 0;
  return list.map((x) => {
    const kind = itemKind(x as T & { wp2?: unknown });
    const bs = (x as { bstep?: { ml: number; mark: number | null } }).bstep;
    const al: AlertInfo = {
      kind,
      call: itemStyle(s, x) === 'call',
      secs,
      ml: kind === 'bottle' && bs ? bs.ml : 0,
      mark: kind === 'bottle' && bs && bs.mark ? bs.mark : 0,
      go: kind === 'reminder' && /^m.+-\d{4}$/.test(String(x.tag || '')) ? 'meds' : itemGo(kind),
    };
    const k2: AlertKind = kind === 'note' ? 'bottle' : kind;
    if (qk.indexOf(k2) >= 0 && x.at < qEnd) al.quietEnd = qEnd;
    return { ...x, al };
  });
}

/** A short line for the Alerts row: "Call-like for all, 2 min" / "Call-like for 3 of 4, 1 min". */
export function alertsSummary(s: Settings, now: Date = new Date()): string {
  if (quietOn(s, now)) return 'Quiet until 4:00 AM';
  const n = ALERT_KINDS.filter((k) => kindStyle(s, k.kind) === 'call').length;
  if (!n) return 'Normal for all';
  return (
    'Call-like for ' +
    (n === ALERT_KINDS.length ? 'all' : n + ' of ' + ALERT_KINDS.length) +
    ', ' +
    callLengthLabel(callSecs(s))
  );
}

/** Show the one-time "allow full screen alerts" question: in the app, call-like in use, not allowed, not asked yet. */
export function askFullScreenNow(o: {
  native: boolean;
  level: number;
  anyCall: boolean;
  allowed: boolean | undefined;
  asked: boolean;
}): boolean {
  return o.native && o.level >= CALLS_LEVEL && o.anyCall && o.allowed === false && !o.asked;
}
export function anyCall(s: Settings): boolean {
  if (ALERT_KINDS.some((k) => kindStyle(s, k.kind) === 'call')) return true;
  const c = s.reminders && Array.isArray(s.reminders.custom) ? s.reminders.custom : [];
  return c.some((x) => reminderStyle(s, x) === 'call');
}
