// Website alerts: the next alerts are written to the shared Supabase `reminders` table, and the server sends
// them as web push at the right time. Ports the website branch of the old `pushSchedule` and its triggers
// (old index.html ~6630-6690): `schedSoon` (4 s debounce), the `lastSig` check, the visibility hook.
// The Android app does not use this (it schedules on the phone, see src/app/native.ts).
import { scheduleSig, SOON_MS, type ScheduleItem } from './schedule';

/** Old `schedSoon`: the schedule is sent 4 s after the last change. */
export const WEB_SCHED_DEBOUNCE_MS = 4000;

/** One row of the `reminders` table written by the website. */
export interface SchedRow {
  user_id: string;
  kind: 'sched';
  due_at: string;
  title: string;
  body: string;
  tag: string;
}

type DbResult = PromiseLike<{ error: unknown }>;
export interface DbFilter extends DbResult {
  eq(column: string, value: unknown): DbFilter;
  gt(column: string, value: unknown): DbFilter;
}
/** The small part of the Supabase client this needs (a fake in tests). */
export interface SchedDb {
  from(table: 'reminders'): {
    delete(): DbFilter;
    insert(rows: SchedRow[]): DbResult;
  };
}

export interface WebScheduleDeps {
  db: () => SchedDb | null;
  me: () => { uid: string; status: string } | null;
  /** Alerts turned on on this device (`daily_log_push_v1` === '1'). */
  alertsHere: () => boolean;
  /** The next alerts (old `buildSchedule()`). */
  schedule: (now: Date) => ScheduleItem[];
}

/** Old row mapping: one `sched` row per alert, due time as ISO. */
export function schedRows(uid: string, list: readonly ScheduleItem[]): SchedRow[] {
  return list.map((x) => ({
    user_id: uid,
    kind: 'sched',
    due_at: new Date(x.at).toISOString(),
    title: x.title,
    body: x.body,
    tag: x.tag,
  }));
}

export interface WebSchedule {
  /** Old internal `schedSoon`: send in 4 s (restarts the wait). */
  soon(): void;
  /** Old `window.__schedSoon`: forget the last schedule sent, then send in 4 s. */
  schedSoon(): void;
  /** Old `pushSchedule`: send now, skipped when nothing changed. */
  push(): Promise<void>;
  /** After alerts were turned on: forget the last schedule and send now. */
  pushFresh(): Promise<void>;
  /** Old visibility hook: hidden sends now, visible sends in 4 s. */
  onVisibility(hidden: boolean): void;
  /** Stop the pending timer. */
  stop(): void;
}

export function createWebSchedule(d: WebScheduleDeps): WebSchedule {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastSig = '';
  let busy: Promise<void> | null = null;
  let again = false;

  /** One send at a time: two at once would each clear, then each write, and every alert would come twice. */
  function push(): Promise<void> {
    if (busy) {
      again = true;
      return busy;
    }
    busy = (async () => {
      do {
        again = false;
        await send();
      } while (again);
    })().finally(() => {
      busy = null;
    });
    return busy;
  }
  async function send(): Promise<void> {
    const sb = d.db();
    const me = d.me();
    if (!sb || !me || me.status !== 'approved' || !d.alertsHere()) return;
    const now = new Date();
    let list: ScheduleItem[];
    try {
      list = d.schedule(now);
    } catch {
      return;
    }
    const sig = scheduleSig(list);
    if (sig === lastSig) return;
    const rows = schedRows(me.uid, list);
    try {
      // replace this user's alerts that were not sent yet. One due right now is not in the new list (SOON_MS) and the
      // server is about to send it, so it stays.
      const del = await sb
        .from('reminders')
        .delete()
        .eq('user_id', me.uid)
        .eq('kind', 'sched')
        .eq('sent', false)
        .gt('due_at', new Date(now.getTime() + SOON_MS).toISOString());
      if (del.error) throw del.error;
      if (rows.length) {
        const ins = await sb.from('reminders').insert(rows);
        if (ins.error) throw ins.error;
      }
      lastSig = sig;
    } catch {
      /* ignore, like the old code: the next change tries again */
    }
  }
  function soon(): void {
    clearTimeout(timer);
    timer = setTimeout(() => void push(), WEB_SCHED_DEBOUNCE_MS);
  }
  return {
    soon,
    schedSoon() {
      lastSig = '';
      soon();
    },
    push,
    pushFresh() {
      lastSig = '';
      return push();
    },
    onVisibility(hidden: boolean) {
      if (hidden) {
        clearTimeout(timer);
        void push();
      } else soon();
    },
    stop() {
      clearTimeout(timer);
    },
  };
}
