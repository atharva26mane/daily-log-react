// Reminders made from chat, and the habit-spotting offer. Ported from the old index.html
// `rem()`, `__remAdd`, `__remSkip` (~8585-8609) and `norm`, `suggest`, the chat-open offer (~8628-8650).
// Pure: returns new settings and the toast text instead of saving and showing it.
import { getDayEntries } from '../entries/entries';
import type { AllData, CustomReminder, Settings } from '../storage/types';
import { getTodayKey, pad2, shiftDateKey } from '../time/day';
import { mealGapText, mealOf } from '../reminders/meal';
import { matchReminders, nextDue, setToast, whichToast } from '../reminders/remAdd';
import { todoAdd, type TodoEnv } from './todoAdd';
import type { ChatMsg, Proposal } from './types';

/** localStorage key of the "not now" offers (old SK). */
export const REMSUG_SKIP_KEY = 'daily_log_remsug_skip_v1';
export const REMSUG_SKIP_MS = 14 * 864e5;
export type SkipMap = Record<string, number>;

/** Old rem(): reminders with the water default and a custom list. */
function remOf(s: Settings): { water: { on: boolean; mode: string }; custom: CustomReminder[] } {
  const r = s.reminders || {};
  return { ...r, water: r.water || { on: true, mode: 'smart' }, custom: r.custom || [] };
}

export interface RemAddEnv extends TodoEnv {
  /** Phone alerts allowed (old alertsOn()). */
  alertsOn: boolean;
}

/** Old __remAdd(p). */
export function remAdd(
  settings: Settings,
  p: Pick<Proposal, 'text' | 'time' | 'repeat' | 'replaces' | 'remove' | 'once' | 'due' | 'meal'>,
  env: RemAddEnv,
): { settings: Settings; toast: string } {
  if (p.remove) {
    const rr = remOf(settings);
    const m = matchReminders(rr.custom, p.replaces || p.text, true);
    if (m.ambiguous.length) return { settings, toast: whichToast(m.ambiguous) };
    const custom = rr.custom.filter((x) => !m.found.includes(x));
    return {
      settings: { ...settings, reminders: { ...rr, custom } },
      toast: m.found.length ? 'Reminder removed' : 'No reminder with that name',
    };
  }
  // a meal-linked reminder follows each day's meal, so it is always a repeating one
  const meal = mealOf(p);
  const once = !meal && (p.repeat === 'today' || p.repeat === 'tomorrow' || p.due || p.once);
  if (once) {
    const today = getTodayKey(env.now);
    const n = nextDue(p.due || (p.repeat === 'tomorrow' ? shiftDateKey(today, 1) : today), p.time, env.now);
    const r = todoAdd(settings, p.text, 'today', p.time, n.due, env);
    return {
      settings: r.settings,
      toast: setToast(p.time, n.moved, env.alertsOn),
    };
  }
  const days = p.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : p.repeat === 'weekends' ? [0, 6] : [];
  const r = remOf(settings);
  // a new reminder only updates one with exactly its name; "replaces" may name an existing one loosely
  const m = matchReminders(r.custom, p.replaces || p.text, !!p.replaces);
  if (m.ambiguous.length) return { settings, toast: whichToast(m.ambiguous) };
  const i = m.found.length ? r.custom.indexOf(m.found[0]) : -1;
  let custom: CustomReminder[];
  if (i >= 0) {
    const ex: CustomReminder = { ...r.custom[i], time: p.time, days, on: true };
    if (p.replaces) ex.label = p.text;
    if (meal) ex.meal = meal;
    else delete ex.meal;
    custom = r.custom.slice();
    custom[i] = ex;
  } else {
    custom = r.custom.concat([
      {
        id: env.now.getTime().toString(36) + (env.rand || Math.random)().toString(36).slice(2, 4),
        label: p.text,
        time: p.time,
        days,
        on: true,
        src: 'ai',
        ...(meal ? { meal } : {}),
      },
    ]);
  }
  return {
    settings: { ...settings, reminders: { ...r, custom } },
    toast:
      i >= 0
        ? 'Reminder updated'
        : env.alertsOn
          ? 'Reminder added' + (meal ? ', ' + mealGapText(meal) : '')
          : 'Added' +
            (meal ? ', ' + mealGapText(meal) : '') +
            '. Turn on alerts in Settings > Reminders to get notified',
  };
}

/** Old __remSkip: remember a skipped habit offer. */
export function remSkip(skip: SkipMap | null, p: Pick<Proposal, 'suggest'>, nowMs: number): SkipMap | null {
  if (!p.suggest) return null;
  return { ...(skip || {}), [p.suggest]: nowMs };
}

/** Old norm(): the medicine words without doses and filler words. */
export function normMed(tx: unknown): string {
  return String(tx || '')
    .toLowerCase()
    .replace(/\b\d+(\.\d+)?\s*(mg|mcg|g|ml|iu|tablets?|tabs?|caps?|capsules?)?\b/g, '')
    .replace(/\b(took|taken|had|my|the|a|one|two|tablet|pill|capsule|supplement)\b/g, '')
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
const toMin = (t: unknown) => {
  const p = String(t || '0:0').split(':');
  return +p[0] * 60 + (+p[1] || 0);
};

export interface RemSuggestion {
  key: string;
  label: string;
  time: string;
}

/** A medicine taken on 3 of the last 7 days with no reminder yet (old suggest()). */
export function remSuggest(data: AllData, settings: Settings, skip: SkipMap | null, now: Date): RemSuggestion | null {
  const sk = skip || {};
  const t = getTodayKey(now);
  const by: Record<string, { days: Record<string, 1>; mins: number[]; raw: string }> = {};
  const r = remOf(settings);
  for (let i = 0; i < 7; i++) {
    const k = shiftDateKey(t, -i);
    getDayEntries(data, k).forEach((e) => {
      if (e.cat !== 'medicines' || /not taken|skipped|missed|forgot/i.test(e.text)) return;
      const n = normMed(e.text);
      if (n.length < 3) return;
      const o = (by[n] = by[n] || { days: {}, mins: [], raw: e.text });
      o.days[k] = 1;
      o.mins.push(toMin(e.time));
    });
  }
  const keys = Object.keys(by).filter(
    (n) =>
      Object.keys(by[n].days).length >= 3 &&
      !(sk[n] && now.getTime() - sk[n] < REMSUG_SKIP_MS) &&
      !r.custom.some((x) => {
        const l = (x.label || '').toLowerCase();
        return l.indexOf(n) >= 0 || n.indexOf(l) >= 0;
      }),
  );
  if (!keys.length) return null;
  const n = keys[0];
  const mins = by[n].mins.sort((a, b) => a - b);
  const med = mins[Math.floor(mins.length / 2)];
  const m5 = Math.round(med / 5) * 5;
  const label = n
    .split(' ')
    .slice(0, 3)
    .map((w) => (w.length === 1 ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
  return { key: n, label, time: pad2(Math.floor(m5 / 60) % 24) + ':' + pad2(m5 % 60) };
}

/** The first chat message when the chat opens empty and a habit was spotted. */
export function remSuggestMessage(sg: RemSuggestion): ChatMsg {
  return {
    role: 'model',
    local: true,
    text: 'I noticed you take ' + sg.label + ' around ' + sg.time + ' on most days. Want a daily reminder for it?',
    proposals: [
      {
        cat: 'reminder',
        text: sg.label,
        time: sg.time,
        repeat: 'daily',
        replaces: '',
        suggest: sg.key,
        day: 'today',
        status: 'pending',
      },
    ],
  };
}
