// Reminders made from chat / check-in cards. Ports `window.__remAdd` and `rem()` (index.html ~8585-8604).
// Pure: returns the new custom list, an optional to-do to add (one-off reminders become to-dos) and the toast.
import type { CustomReminder } from '../storage/types';
import { dateToKey, getTodayKey, keyToDate, NEW_DAY_HOUR, shiftDateKey, shortDate } from '../time/day';

export interface RemProposal {
  text: string;
  time?: string;
  repeat?: 'daily' | 'weekdays' | 'weekends' | 'today' | 'tomorrow' | string;
  replaces?: string;
  remove?: boolean;
  due?: string;
  once?: boolean;
}

export interface RemAddCtx {
  now: Date;
  /** old `alertsOn()`: native -> daily_log_push_v1 === '1'; web -> Notification permission granted */
  alertsOn: boolean;
  /** id maker; default base-36 time + 2 random letters */
  newId?: () => string;
}

export interface RemAddResult {
  custom: CustomReminder[];
  /** a one-off: call todoAdd(text, 'today', time, due) */
  todo: { text: string; when: 'today'; time: string | undefined; due: string } | null;
  toast: string;
  /** the custom list changed (save settings, redraw, reschedule) */
  changed: boolean;
}

const norm = (t: string | undefined) =>
  String(t || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
const hasWords = (a: string, b: string) => (' ' + a + ' ').includes(' ' + b + ' ');

/**
 * The reminders a name means. Exact label first; else (with `loose`) one label that shares it as whole words.
 * An empty name matches nothing; several partial matches are returned as `ambiguous` and nothing is picked.
 */
export function matchReminders<T extends { label?: string }>(
  list: readonly T[],
  name: string,
  loose: boolean,
): { found: T[]; ambiguous: T[] } {
  const none = { found: [] as T[], ambiguous: [] as T[] };
  const raw = norm(name);
  if (!raw) return none;
  let found = list.filter((x) => norm(x.label) === raw);
  if (found.length || !loose) return { ...none, found };
  // "the tea reminder" means "tea"
  const key = norm(raw.replace(/\breminders?\b/g, ' ').replace(/^\s*(the|my)\b/, ' '));
  if (!key) return none;
  found = list.filter((x) => norm(x.label) === key);
  if (found.length) return { ...none, found };
  const near = list.filter((x) => {
    const l = norm(x.label);
    return !!l && (hasWords(l, key) || hasWords(key, l));
  });
  return near.length > 1 ? { ...none, ambiguous: near } : { ...none, found: near };
}

export const whichToast = (list: readonly { label?: string }[]): string =>
  'More than one reminder matches: ' + list.map((x) => x.label).join(', ') + '. Say the full name.';

/**
 * A one-off whose time is already over moves to the next time the clock shows it. A day runs from 4 AM,
 * so 1:00 on day D is in the night after D. `moved` is the word to show ("today", "tomorrow"), else ''.
 */
export function nextDue(due: string, time: string | undefined, now: Date): { due: string; moved: string } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(time || ''));
  if (!m) return { due, moved: '' };
  const at = (k: string) => {
    const d = keyToDate(k);
    d.setDate(d.getDate() + (+m[1] < NEW_DAY_HOUR ? 1 : 0));
    d.setHours(+m[1], +m[2], 0, 0);
    return d;
  };
  if (at(due).getTime() > now.getTime()) return { due, moved: '' };
  let next = getTodayKey(now);
  if (at(next).getTime() <= now.getTime()) next = shiftDateKey(next, 1);
  const day = dateToKey(at(next));
  const moved =
    day === dateToKey(now) ? 'today' : day === shiftDateKey(dateToKey(now), 1) ? 'tomorrow' : 'on ' + shortDate(day);
  return { due: next, moved };
}

export const setToast = (time: string | undefined, moved: string, alertsOn: boolean): string => {
  const when = moved ? ' ' + moved + ' (the earlier time has passed)' : '';
  return alertsOn
    ? 'Reminder set for ' + time + when
    : 'Saved' + (moved ? ' for ' + time + when : '') + '. Turn on alerts in Settings > Reminders to get notified';
};

export function remAdd(custom: readonly CustomReminder[] | undefined, p: RemProposal, c: RemAddCtx): RemAddResult {
  const list = (custom || []).map((x) => ({ ...x }));
  if (p.remove) {
    const m = matchReminders(list, p.replaces || p.text, true);
    if (m.ambiguous.length) return { custom: list, todo: null, toast: whichToast(m.ambiguous), changed: false };
    const left = list.filter((x) => !m.found.includes(x));
    // the old code saves and reschedules even when nothing matched
    return {
      custom: left,
      todo: null,
      toast: m.found.length ? 'Reminder removed' : 'No reminder with that name',
      changed: true,
    };
  }
  const once = p.repeat === 'today' || p.repeat === 'tomorrow' || p.due || p.once;
  if (once) {
    const today = getTodayKey(c.now);
    const n = nextDue(p.due || (p.repeat === 'tomorrow' ? shiftDateKey(today, 1) : today), p.time, c.now);
    return {
      custom: list,
      todo: { text: p.text, when: 'today', time: p.time, due: n.due },
      toast: setToast(p.time, n.moved, c.alertsOn),
      changed: false,
    };
  }
  const days = p.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : p.repeat === 'weekends' ? [0, 6] : [];
  // a new reminder only updates one with exactly its name; "replaces" may name an existing one loosely
  const m = matchReminders(list, p.replaces || p.text, !!p.replaces);
  if (m.ambiguous.length) return { custom: list, todo: null, toast: whichToast(m.ambiguous), changed: false };
  const ex = m.found[0];
  if (ex) {
    delete ex.meal; // a set clock time ends the meal link
    ex.time = p.time as string;
    ex.days = days;
    ex.on = true;
    if (p.replaces) ex.label = p.text;
  } else {
    const id = c.newId ? c.newId() : c.now.getTime().toString(36) + Math.random().toString(36).slice(2, 4);
    list.push({ id, label: p.text, time: p.time as string, days, on: true, src: 'ai' });
  }
  return {
    custom: list,
    todo: null,
    toast: ex
      ? 'Reminder updated'
      : c.alertsOn
        ? 'Reminder added'
        : 'Added. Turn on alerts in Settings > Reminders to get notified',
    changed: true,
  };
}
