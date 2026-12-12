// Dynamic water plan (wp2) - the pure parts of the Android bridge.
// Port of the old block `wp2-native` (index.html ~13668-13716): id, send (JSON shape), take (split),
// takeSignals (list parse), the bridge level check. The plugin calls themselves are Phase 4.

/** The bridge needs app level 4 or newer. */
export const WP2_NATIVE_LEVEL = 4;
export function nativeReady(level: number, hasPlugin: boolean): boolean {
  return level >= WP2_NATIVE_LEVEL && hasPlugin;
}

/** Notification id for a reminder time: whole minutes, kept under 2,000,000,000. */
export function nativeReminderId(at: number): number {
  return Math.floor(at / 60000) % 2000000000;
}

export interface NativeReminderIn {
  at: number;
  title: string;
  body: string;
  wp2?: boolean;
  w2?: { ml: number; end: number };
}
export interface NativeReminderOut {
  id: number;
  at: number;
  end: number;
  ml: number;
  title: string;
  body: string;
}

/** The JSON the phone's setReminders takes. */
export function nativeRemindersJson(items: readonly NativeReminderIn[]): string {
  return JSON.stringify(
    items.map((x): NativeReminderOut => {
      const w = x.w2 as { ml: number; end: number };
      return { id: nativeReminderId(x.at), at: x.at, end: w.end, ml: w.ml, title: x.title, body: x.body };
    }),
  );
}

/** Split the schedule: plan reminders go to the phone (`mine`), the rest stays with the notification plugin. */
export function splitSchedule<T extends { wp2?: unknown; w2?: unknown } | null | undefined>(
  list: readonly T[],
  ready: boolean,
): { mine: T[]; rest: T[] } {
  if (!ready) return { mine: [], rest: list.slice() };
  const isMine = (x: T): boolean => !!(x && x.wp2 && x.w2);
  return { mine: list.filter(isMine), rest: list.filter((x) => !isMine(x)) };
}

/** The widget answers the phone hands back: `{list: "[[ms, kind, v], ...]"}`; bad JSON gives []. */
export function parseTakenSignals(r: unknown): unknown[][] {
  let list: unknown = [];
  try {
    const raw = r && typeof r === 'object' && 'list' in r ? (r as { list?: unknown }).list : undefined;
    list = JSON.parse((typeof raw === 'string' && raw) || '[]');
  } catch {
    list = [];
  }
  return Array.isArray(list) ? list.filter((x): x is unknown[] => Array.isArray(x)) : [];
}
