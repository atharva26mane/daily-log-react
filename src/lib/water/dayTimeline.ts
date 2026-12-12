// The pull-down "Your day" timeline on the Water tab.
// Port of old index.html dayRows / drawPd (~10199-10225) and the pull thresholds (~10229-10245).
import type { CustomReminder, Entry, Todo } from '../storage/types';
import { sortEntries, type DayKey } from '../time/day';
import { dayMin, fmtMl, hm } from '../waterPlan/v1/util';

export interface DayRow {
  m: number;
  kind: string;
  text: string;
  done?: true;
}

/** An upcoming water plan (v1) drink, as `window.__wp.today().L.upcoming` gives it. */
export interface PlanDrink {
  at: number;
  amt: number;
  kind: string;
  label: string;
}

export function dayRows(o: {
  key: DayKey;
  entries: readonly Entry[];
  /** Upcoming drinks of the old water plan when it is on (else []). */
  planUpcoming: readonly PlanDrink[];
  todos: readonly Todo[];
  reminders: readonly CustomReminder[];
  /** Day minutes now (01:30 = 1530). */
  nowMin: number;
}): DayRow[] {
  const rows: DayRow[] = [];
  sortEntries(o.entries).forEach((e) => {
    const m = dayMin(e.time);
    if (m !== null) rows.push({ m, kind: e.cat, text: e.text, done: true });
  });
  o.planUpcoming
    .filter((s) => s.amt > 0)
    .slice(0, 8)
    .forEach((s) => {
      rows.push({
        m: s.at,
        kind: 'plan',
        text: 'Drink ' + s.amt + ' ml' + (s.kind !== 'sip' ? ' (' + s.label.toLowerCase() + ')' : ''),
      });
    });
  o.todos
    .filter((t) => !t.done && t.due <= o.key && t.time)
    .forEach((t) => {
      const m = dayMin(t.time);
      if (m !== null) rows.push({ m, kind: 'todo', text: t.text });
    });
  o.reminders
    .filter((x) => x.on !== false)
    .forEach((x) => {
      const m = dayMin(x.time);
      if (m !== null && m > o.nowMin) rows.push({ m, kind: 'rem', text: x.label });
    });
  return rows.sort((a, b) => a.m - b.m);
}

export type DayListItem =
  { now: true; time: string } | { now: false; time: string; label: string; text: string; later: boolean; kind: string };

/** Rows with the "Now" row placed before the first later row (or at the end). Empty list = "Nothing yet today...". */
export function dayList(
  rows: readonly DayRow[],
  nowMin: number,
  catName: (id: string) => string | undefined,
): DayListItem[] {
  const out: DayListItem[] = [];
  let placed = false;
  rows.forEach((r) => {
    if (!placed && r.m > nowMin) {
      out.push({ now: true, time: hm(nowMin) });
      placed = true;
    }
    const label =
      r.kind === 'plan'
        ? 'Planned'
        : r.kind === 'todo'
          ? 'To-do'
          : r.kind === 'rem'
            ? 'Reminder'
            : catName(r.kind) || r.kind;
    out.push({ now: false, time: hm(r.m), label, text: r.text, later: r.m > nowMin, kind: r.kind });
  });
  if (!placed) out.push({ now: true, time: hm(nowMin) });
  return rows.length ? out : [];
}

export const DAY_EMPTY = 'Nothing yet today. Your day will show up here as you log.';

/** "1,200 of 2,500 ml water, 6 things logged" */
export function daySummary(total: number, target: number, count: number): string {
  return fmtMl(total) + ' of ' + fmtMl(target) + ' ml water, ' + count + ' things logged';
}

/** Pull more than 120 px to open; the hint changes past 120 px. The pull starts after 12 px, mostly vertical. */
export const PULL_OPEN_PX = 120;
export function pullHint(pull: number): string {
  return pull > PULL_OPEN_PX ? 'Let go to see your day' : 'Pull to see your day';
}
