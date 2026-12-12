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
}

function isPlan(x: SchedItem | null | undefined): x is SchedItem & { w2: { end: number; ml: number } } {
  return !!(x && x.wp2 && x.w2);
}

/** `setReminders({json})` payload for the plan reminders. */
export function remindersJson(items: readonly SchedItem[]): string {
  return JSON.stringify(
    items.filter(isPlan).map((x): NativeReminder => ({
      id: wp2ReminderId(x.at),
      at: x.at,
      end: x.w2.end,
      ml: x.w2.ml,
      title: x.title,
      body: x.body,
    })),
  );
}

/**
 * Split the schedule: when ready, plan reminders go to the phone (`toPhone` json) and the rest stays with the
 * notification plugin. When not ready everything stays and nothing is sent.
 */
export function splitReminders(
  list: readonly (SchedItem | null)[],
  ready: boolean,
): { rest: (SchedItem | null)[]; toPhone: string | null } {
  if (!ready) return { rest: list.slice(), toPhone: null };
  const mine = list.filter((x): x is SchedItem => isPlan(x));
  const rest = list.filter((x) => !isPlan(x));
  return { rest, toPhone: remindersJson(mine) };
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
