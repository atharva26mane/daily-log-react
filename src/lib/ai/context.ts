// Extra context for the AI and the small title line of to-do / reminder / plan cards.
// Ported from the old index.html `__aiCtx` (~8612-8626), `REP` and `__propLabel` (~8577-8584).
import { getDayEntries } from '../entries/entries';
import type { AllData, Settings } from '../storage/types';
import { getTodayKey, shiftDateKey, DAYS, NEW_DAY_HOUR } from '../time/day';
import { friendlyDue } from '../nlp/when';
import { mealGapText, mealOf } from '../reminders/meal';
import { memCtx } from './memory';
import { t12 } from './page';
import { planCtx, propLabelPlan } from './plans';
import { todoLabel } from './todoAdd';
import type { Proposal } from './types';

export interface AiCtxDeps {
  /** The bottle area's line for the AI (old window.__bottleCtx). */
  bottleCtx?: () => string;
}

/** USUAL ITEMS (last 30 days), REMINDERS SET, bottle, PLANS and memory. */
export function aiCtx(data: AllData, settings: Settings, now: Date, deps: AiCtxDeps = {}): string {
  const t = getTodayKey(now);
  const freq: Record<string, number> = {};
  const out: string[] = [];
  for (let i = 0; i < 30; i++)
    getDayEntries(data, shiftDateKey(t, -i)).forEach((e) => {
      if (['food', 'medicines', 'fibre'].indexOf(e.cat) < 0) return;
      const k = e.cat + '|' + e.text.toLowerCase().trim().slice(0, 40);
      freq[k] = (freq[k] || 0) + 1;
    });
  const by: Record<string, string[]> = {};
  Object.keys(freq)
    .sort((a, b) => freq[b] - freq[a])
    .forEach((k) => {
      const c = k.split('|')[0];
      by[c] = by[c] || [];
      if (by[c].length < 6 && freq[k] >= 2) by[c].push(k.split('|')[1]);
    });
  const u = Object.keys(by)
    .filter((c) => by[c].length)
    .map((c) => c + ': ' + by[c].join(', '));
  if (u.length) out.push("USUAL ITEMS (the user's own words, reuse these names): " + u.join(' | '));
  const custom = (settings.reminders && settings.reminders.custom) || [];
  out.push(
    'REMINDERS SET:\n' +
      (custom.length
        ? custom
            .map(
              (x) =>
                '- ' +
                x.label +
                ' at ' +
                x.time +
                ' ' +
                (x.days && x.days.length ? x.days.map((d) => DAYS[d]).join(',') : 'every day') +
                (x.on === false ? ' (off)' : ''),
            )
            .join('\n')
        : '(none)'),
  );
  if (deps.bottleCtx) out.push(deps.bottleCtx());
  out.push(planCtx(settings));
  const mc = memCtx(settings);
  if (mc) out.push(mc);
  return out.join('\n');
}

export const REPEAT_LABEL: Readonly<Record<string, string>> = {
  daily: 'every day',
  weekdays: 'weekdays',
  weekends: 'weekends',
  today: 'today only',
  tomorrow: 'tomorrow only',
};
const EVERY_DAY_RE = /\b(every ?day|daily|each day|roz|every morning|every night|every evening)\b/i;

/** Title line of a to-do, reminder or plan card (old __propLabel). */
export function propLabel(p: Proposal, now: Date): string {
  if (p.cat === 'plan') return propLabelPlan(p, now);
  if (p.cat === 'todo')
    return (
      'To-do · ' +
      (p.due
        ? friendlyDue(p.due, now)
        : (p.when === 'today' || p.when === 'daily') && EVERY_DAY_RE.test(p.text || '')
          ? 'Every day'
          : todoLabel(p.when || '')) +
      (p.time ? ' · ' + (t12(p.time) || p.time) : '')
    );
  if (p.remove) return 'Remove reminder · "' + (p.replaces || p.text) + '"';
  const rep =
    p.repeat && Object.prototype.hasOwnProperty.call(REPEAT_LABEL, p.repeat) ? REPEAT_LABEL[p.repeat] : 'every day';
  const meal = mealOf(p);
  return (
    'Reminder · ' +
    (meal ? mealGapText(meal) : t12(p.time) || p.time) +
    ' · ' +
    (p.due ? friendlyDue(p.due, now) : rep) +
    (p.replaces ? ' · changes "' + p.replaces + '"' : '')
  );
}

/** Ask E: the question on a card whose time today has already passed. */
export const PASSED_ASK = 'Today has passed: set for tomorrow?';
/**
 * A waiting reminder or to-do card for today only, whose time is already past: it would never ring today, so the
 * card asks to move it to tomorrow (a daily or weekly reminder simply starts at its next time).
 */
export function timePassed(p: Proposal, now: Date): boolean {
  if (p.status !== 'pending' || p.remove || p.meal || !/^\d{2}:\d{2}$/.test(p.time || '')) return false;
  const today = getTodayKey(now);
  const forToday =
    p.cat === 'reminder'
      ? p.due
        ? p.due === today
        : p.repeat === 'today'
      : p.cat === 'todo'
        ? p.due
          ? p.due === today
          : p.when === 'today' && !EVERY_DAY_RE.test(p.text || '')
        : false;
  if (!forToday) return false;
  const [h, m] = (p.time || '').split(':').map(Number);
  const at = new Date(now);
  at.setHours(h, m, 0, 0);
  // a time between midnight and the new-day hour belongs to this app day's night, still ahead
  if (h < NEW_DAY_HOUR && now.getHours() >= NEW_DAY_HOUR) at.setDate(at.getDate() + 1);
  return at.getTime() <= now.getTime();
}
/** "Set for tomorrow" on that card. */
export function toTomorrow<T extends Proposal>(p: T, now: Date): T {
  const due = shiftDateKey(getTodayKey(now), 1);
  if (p.cat === 'reminder') return { ...p, repeat: 'tomorrow', due: p.due ? due : p.due };
  return { ...p, when: 'tomorrow', due };
}
