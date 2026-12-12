// Morning card. Ports `morning()` from the round-2 block (old index.html ~10162-10188).
// Pure: returns what the card shows, or null when it is hidden. The fold timer and storage write stay in Phase 4
// (after water is logged it folds after 4 s and `daily_log_morning_v1` is set to the day key).
import type { Settings } from '../storage/types';
import { clockMin, fmtNum, nowDayMin } from './format';

export const MORNING_FOLD_MS = 4000;

export interface MorningInput {
  now: Date;
  todayKey: string;
  viewingPastDay: boolean;
  /** localStorage `daily_log_morning_v1` (day key it was hidden for). */
  hiddenFor: string | null;
  settings: Settings;
  goal: number;
  /** Water drunk today, ml. */
  waterTotal: number;
  /** `__todoStat()` -> {done, total}; null when it fails. */
  todoStat: { done: number; total: number } | null;
  /** Next amount from the water plan v1 (`__wp.today().L.due || .next`.amt) when the plan is on, else null. */
  planFirstMl: number | null;
}

export interface MorningCard {
  title: string;
  text: string;
  /** No water yet: "First glass now" with a Drank it button for `ml`. */
  drink: { ml: number } | null;
  /** Water already logged: "Nice start, N ml done." and the card folds away. */
  nice: string | null;
}

export function morningCard(inp: MorningInput): MorningCard | null {
  const pr = inp.settings.profile || {};
  // OLD-BUG: a wake time of 00:00 is 0, which is falsy, so it becomes 06:30 (390). Also wake is not
  // 4 AM-shifted while `now` is (FEATURES 40). Kept as-is.
  const wake = clockMin(pr.wake) || 390;
  const now = nowDayMin(inp.now);
  if (inp.viewingPastDay || inp.hiddenFor === inp.todayKey || now < wake - 30 || now >= 12 * 60) return null;
  const tot = inp.waterTotal;
  const bits: string[] = [];
  const mt = inp.settings.mealTimes || {};
  if (mt.lunch) bits.push('lunch ' + mt.lunch);
  if (mt.dinner) bits.push('dinner ' + mt.dinner);
  try {
    const wp = (inp.settings.waterPlan || {}) as {
      acts?: Array<{ days?: string; date?: string; label?: unknown; time?: string }>;
    };
    (wp.acts || [])
      .filter((a) => a.days !== 'once' || a.date === inp.todayKey)
      .slice(0, 2)
      .forEach((a) => bits.push(String(a.label).toLowerCase() + ' ' + a.time));
  } catch {
    /* ignore, like the old try/catch */
  }
  const td = inp.todoStat ? inp.todoStat.total - inp.todoStat.done : 0;
  const first = inp.planFirstMl !== null ? inp.planFirstMl : 250;
  const name = (inp.settings.name || '').split(' ')[0];
  return {
    title: 'Good morning' + (name ? ', ' + name : ''),
    text:
      'Today: ' +
      fmtNum(inp.goal) +
      ' ml of water' +
      (bits.length ? ', ' + bits.join(', ') : '') +
      (td ? '. ' + td + (td === 1 ? ' to-do' : ' to-dos') + ' waiting' : '') +
      '.',
    drink: tot === 0 ? { ml: first } : null,
    nice: tot === 0 ? null : 'Nice start, ' + fmtNum(tot) + ' ml done.',
  };
}
