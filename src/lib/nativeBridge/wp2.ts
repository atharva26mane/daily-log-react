// Water plan v2 on the phone (Wp2Bridge plugin), the page side. Ports `ready`, `id`, `send`, `take`, `clear`,
// `push` (only when changed) and `takeSignals` of the old "wp2-native" block (old index.html ~13668-13714).
// The plan, its reminders and `nativeSummary()` come from the waterPlan area; here we only shape what is sent.
import { NATIVE_NEEDED } from './constants';

/** The plugin is used only on a level 4+ app that has it (a level 3 app is never called). */
export function wp2Ready(level: number, hasPlugin: boolean): boolean {
  return level >= NATIVE_NEEDED && hasPlugin;
}

/** `info()` answer -> level (0 when missing or failing). */
export function wp2Level(info: unknown): number {
  const r = info as { level?: unknown } | null | undefined;
  return +((r && r.level) as number) || 0;
}

/** Reminder id on the phone: whole minutes of `at`, kept under 2e9. */
export function wp2ReminderId(at: number): number {
  return Math.floor(at / 60000) % 2000000000;
}

/** A scheduled reminder as the notification code builds it; plan reminders carry `wp2` and `w2`. */
export interface SchedItem {
  at: number;
  title: string;
  body: string;
  wp2?: unknown;
  w2?: { end: number; ml: number };
  [k: string]: unknown;
}

export interface NativeReminder {
  id: number;
  at: number;
  end: number;
  ml: number;
  title: string;
  body: string;
  /** App level 5+: the kind (water, bottle, reminder, todo, note), call-like or not, its length, mark and screen. */
  kind?: string;
  call?: boolean;
  secs?: number;
  mark?: number;
  go?: string;
  /** "Quiet for today": until this time (the next 4 AM) it shows as a silent notification, no buzz and no full screen. */
  quietEnd?: number;
  /** Level 6+: "<tag>:<version>" of the reminder it comes from (a change or a delete drops its snooze on the phone). */
  src?: string;
  /** Level 6+: "<tag>@<4 AM day>": shown at most once that day even if its time moves (meal-linked reminders). */
  once?: string;
  /** Level 6+: repeats on these days (bit 0 = Sunday) at local minute `hm`; the phone sets the next one by itself. */
  rep?: number;
  hm?: number;
}

/** How the phone shows an item (src/lib/reminders/alerts.ts `tagAlerts`), only on a level 5+ app. */
interface Al {
  kind: string;
  call: boolean;
  secs: number;
  ml: number;
  mark: number;
  go: string;
  quietEnd?: number;
}
function alOf(x: SchedItem): Al | null {
  const a = x.al as Al | undefined;
  return a && typeof a === 'object' && typeof a.kind === 'string' ? a : null;
}

function isPlan(x: SchedItem | null | undefined): x is SchedItem & { w2: { end: number; ml: number } } {
  return !!(x && x.wp2 && x.w2);
}
/**
 * Goes to the phone: plan reminders, and on a level 5+ app also bottle steps and every call-like alert.
 * On a level 6+ app (`all`) every tagged alert goes, so each one has Snooze and Done and one alarm.
 */
function toPhone(x: SchedItem | null | undefined, all = false): x is SchedItem {
  if (!x) return false;
  if (isPlan(x)) return true;
  const a = alOf(x);
  return !!a && (all || a.call || !!a.quietEnd || a.kind === 'bottle');
}
/** The level 6 fields an item carries (only the ones it has). */
function extra(x: SchedItem): Partial<NativeReminder> {
  const o: Partial<NativeReminder> = {};
  if (typeof x.src === 'string' && x.src) o.src = x.src;
  if (typeof x.once === 'string' && x.once) o.once = x.once;
  if (typeof x.rep === 'number' && x.rep > 0 && typeof x.hm === 'number' && x.hm >= 0 && x.hm < 1440) {
    o.rep = x.rep;
    o.hm = x.hm;
  }
  return o;
}

/** How long a non-plan alert stays useful (a restart later than this drops it). */
export const ALERT_KEEP_MS = 3 * 3600000;
/** Bottle steps: shown up to 30 min late, then the next step takes over. */
export const BOTTLE_KEEP_MS = 30 * 60000;

/** Phone id of a non-plan alert: its minute times 7 plus 1..6 from its tag, so it never meets a plan id or another kind. */
export function alertId(at: number, tag: string): number {
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) % 6;
  return (Math.floor(at / 60000) * 7 + 1 + h) % 2000000000;
}

/** `setReminders({json})` payload for what the phone shows by itself. */
export function remindersJson(items: readonly SchedItem[], all = false): string {
  const out = items.filter((x) => toPhone(x, all)).map((x) => (all ? { ...one(x), ...extra(x) } : one(x)));
  // Two alerts of one minute can hash to one id and the phone keeps only one: the second takes a free slot of that
  // minute. The first keeps alertId, which the phone's own repeats use too (ReminderCore.alertId).
  const used = new Set<number>();
  for (const r of out) {
    const base = Math.floor(r.at / 60000) * 7;
    for (let s = 1; used.has(r.id) && s <= 6; s++) r.id = base + s;
    for (let k = 1; used.has(r.id); k++) r.id = base + k * 1000000000;
    used.add(r.id);
  }
  return JSON.stringify(out);
  function one(x: SchedItem): NativeReminder {
    const a = alOf(x);
    if (isPlan(x)) {
      const r: NativeReminder = {
        id: wp2ReminderId(x.at),
        at: x.at,
        end: x.w2.end,
        ml: x.w2.ml,
        title: x.title,
        body: x.body,
      };
      if (!a) return r;
      const w: NativeReminder = { ...r, kind: 'water', call: a.call, secs: a.secs, mark: 0, go: 'water' };
      return a.quietEnd ? { ...w, quietEnd: a.quietEnd } : w;
    }
    const al = a as Al;
    const out: NativeReminder = {
      id: alertId(x.at, String(x.tag || '')),
      at: x.at,
      end: x.at + (al.kind === 'bottle' ? BOTTLE_KEEP_MS : ALERT_KEEP_MS),
      ml: al.ml,
      title: x.title,
      body: x.body,
      kind: al.kind,
      call: al.call,
      secs: al.secs,
      mark: al.mark,
      go: al.go,
    };
    return al.quietEnd ? { ...out, quietEnd: al.quietEnd } : out;
  }
}

/**
 * Split the schedule: when ready, plan reminders (and, on a level 5+ app, bottle steps and call-like alerts) go to the
 * phone (`toPhone` json) and the rest stays with the notification plugin. When not ready everything stays and nothing is sent.
 */
export function splitReminders(
  list: readonly (SchedItem | null)[],
  ready: boolean,
  all = false,
): { rest: (SchedItem | null)[]; toPhone: string | null } {
  if (!ready) return { rest: list.slice(), toPhone: null };
  const mine = list.filter((x): x is SchedItem => toPhone(x, all));
  const rest = list.filter((x) => !toPhone(x, all));
  return { rest, toPhone: remindersJson(mine, all) };
}

/** `clear()`: empty list when ready, else nothing. */
export function clearJson(ready: boolean): string | null {
  return ready ? '[]' : null;
}

/** `update({json})` payload for the plan summary, or null when unchanged / not ready. */
export function wp2Payload(summary: unknown, last: string, ready: boolean): { json: string } | null {
  if (!ready) return null;
  const j = JSON.stringify(summary);
  return j === last ? null : { json: j };
}

/** One body-signal tap from the widget: `[ms, kind, v]`. */
export type SignalTap = [number, string, number];

/** `takeSignals()` answer -> list (empty on bad JSON). */
export function parseSignals(r: unknown): unknown[] {
  const s = (r as { list?: unknown } | null | undefined)?.list;
  try {
    const v: unknown = JSON.parse(typeof s === 'string' && s ? s : '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export const WP2_INIT_MS = 1200;
export const WP2_PUSH_DEBOUNCE_MS = 800;
export const WP2_SIGNALS_EVERY_MS = 30000;

/** `takeVisits()` answer -> [[ms, level 0-3], ...] (bad rows and bad JSON dropped). */
export function parseVisits(r: unknown): [number, 0 | 1 | 2 | 3][] {
  return parseSignals(r)
    .filter(
      (e): e is [number, 0 | 1 | 2 | 3] =>
        Array.isArray(e) && Number(e[0]) > 0 && [0, 1, 2, 3].indexOf(Number(e[1])) >= 0,
    )
    .map((e) => [Number(e[0]), Number(e[1]) as 0 | 1 | 2 | 3]);
}
