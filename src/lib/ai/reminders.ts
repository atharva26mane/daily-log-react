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

/** "water", "the water reminder", "my water alert": the built-in water reminder, not a custom one. */
function isWaterName(name: string | undefined): boolean {
  const k = String(name || '')
    .toLowerCase()
    .replace(/\b(reminders?|alerts?)\b/g, ' ')
    .replace(/^\s*(the|my)\b/, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return k === 'water';
}

/** The gap in minutes a water change asks for: a number in the words ("10"), or "00:10" read as a time. */
function waterGapOf(p: { text: string; time?: string }): number {
  const fromText = /\b(\d{1,3})\b/.exec(p.text || '');
  if (fromText) return +fromText[1];
  const t = /^00:(\d{2})$/.exec(p.time || '');
  return t ? +t[1] : 0;
}

/** Changes reminders.water (its gap in minutes is kept in `mode`). Never adds a custom reminder. */
function waterChange(
  settings: Settings,
  p: Pick<Proposal, 'text' | 'time' | 'remove'>,
): { settings: Settings; toast: string } {
  const rr = remOf(settings);
  if (p.remove) {
    return {
      settings: { ...settings, reminders: { ...rr, water: { ...rr.water, on: false } } },
      toast: 'Water reminder turned off',
    };
  }
  const gap = waterGapOf(p);
  if (gap < 10 || gap > 180) {
    return { settings, toast: 'Say how often the water reminder should ring, from 10 to 180 minutes' };
  }
  return {
    settings: { ...settings, reminders: { ...rr, water: { ...rr.water, on: true, mode: String(gap) } } },
    toast: 'Water reminder set to every ' + gap + ' min',
  };
}

/** The one custom reminder a name means. Several with the same name: the time picks one, else the user is asked. */
function resolveOne(
  list: readonly CustomReminder[],
  name: string,
  loose: boolean,
  time?: string,
): { found: CustomReminder[]; ask: string } {
  const m = matchReminders(list, name, loose);
  if (m.ambiguous.length) return { found: [], ask: whichToast(m.ambiguous) };
  let f = m.found;
  if (f.length > 1 && time) {
    const same = f.filter((x) => x.time === time);
    if (same.length === 1) f = same;
  }
  if (f.length > 1) {
    const label = f[0].label;
    return {
      found: [],
      ask: 'More than one reminder called "' + label + '". Say its time too, for example "' + label + ' at ' + f[0].time + '".',
    };
  }
  return { found: f, ask: '' };
}

/** Old __remAdd(p). */
export function remAdd(
  settings: Settings,
  p: Pick<Proposal, 'text' | 'time' | 'repeat' | 'replaces' | 'remove' | 'once' | 'due' | 'meal'>,
  env: RemAddEnv,
): { settings: Settings; toast: string } {
  const target = p.replaces || p.text;
  const hasCustomWater = remOf(settings).custom.some((x) => (x.label || '').trim().toLowerCase() === 'water');
  if (isWaterName(target) && !hasCustomWater) return waterChange(settings, p);
  const rr = remOf(settings);
  if (p.remove) {
    const hit = resolveOne(rr.custom, target, true, p.time);
    if (hit.ask) return { settings, toast: hit.ask };
    const custom = rr.custom.filter((x) => !hit.found.includes(x));
    return {
      settings: { ...settings, reminders: { ...rr, custom } },
      toast: hit.found.length ? 'Reminder removed' : 'No reminder with that name',
    };
  }
  // a meal-linked reminder follows each day's meal, so it is always a repeating one
  const meal = mealOf(p);
  const once = !meal && (p.repeat === 'today' || p.repeat === 'tomorrow' || p.due || p.once);
  if (once) {
    // a one-time reminder that names an existing reminder moves that reminder's time instead of adding a to-do
    const hit = resolveOne(rr.custom, target, !!p.replaces);
    if (hit.ask) return { settings, toast: hit.ask };
    if (hit.found.length && p.time) {
      const ex: CustomReminder = { ...hit.found[0], time: p.time, on: true };
      delete ex.meal;
      if (p.replaces) ex.label = p.text;
      const custom = rr.custom.map((x) => (x === hit.found[0] ? ex : x));
      return { settings: { ...settings, reminders: { ...rr, custom } }, toast: 'Reminder updated' };
    }
    const today = getTodayKey(env.now);
    const n = nextDue(p.due || (p.repeat === 'tomorrow' ? shiftDateKey(today, 1) : today), p.time, env.now);
    const r = todoAdd(settings, p.text, 'today', p.time, n.due, env);
    return {
      settings: r.settings,
      toast: setToast(p.time, n.moved, env.alertsOn),
    };
  }
  // no repeat given: an existing reminder keeps its days
  const days =
    p.repeat === 'weekdays' ? [1, 2, 3, 4, 5] : p.repeat === 'weekends' ? [0, 6] : p.repeat ? [] : undefined;
  // a new reminder only updates one with exactly its name; "replaces" may name an existing one loosely
  const hit = resolveOne(rr.custom, target, !!p.replaces);
  if (hit.ask) return { settings, toast: hit.ask };
  const ex = hit.found[0];
  let custom: CustomReminder[];
  if (ex) {
    const nx: CustomReminder = { ...ex, time: p.time, days: days ?? ex.days, on: true };
    if (p.replaces) nx.label = p.text;
    if (meal) nx.meal = meal;
    else delete nx.meal;
    custom = rr.custom.map((x) => (x === ex ? nx : x));
  } else {
    custom = rr.custom.concat([
      {
        id: env.now.getTime().toString(36) + (env.rand || Math.random)().toString(36).slice(2, 4),
        label: p.text,
        time: p.time,
        days: days ?? [],
        on: true,
        src: 'ai',
        ...(meal ? { meal } : {}),
      },
    ]);
  }
  return {
    settings: { ...settings, reminders: { ...rr, custom } },
    toast: ex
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
/** Minutes of an "HH:MM" time, or NaN when there is no valid time (such an entry is left out of the median). */
const toMin = (t: unknown): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || ''));
  return m ? +m[1] * 60 + +m[2] : NaN;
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
      const mn = toMin(e.time);
      if (Number.isFinite(mn)) o.mins.push(mn);
    });
  }
  const keys = Object.keys(by).filter(
    (n) =>
      Object.keys(by[n].days).length >= 3 &&
      by[n].mins.length > 0 &&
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
