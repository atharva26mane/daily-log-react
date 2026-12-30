// Suggested replies under the chat: made from the app state, no AI call, at most 3.
// Ported from the old index.html `aiSuggest` (~4500-4530).
import { getDayEntries } from '../entries/entries';
import { isDeletion } from './actions';
import type { AllData, Settings } from '../storage/types';
import { getTodayKey, type DayKey } from '../time/day';
import type { ChatMsg, Proposal } from './types';

export interface Chip {
  label: string;
  text: string;
  /** Skip every pending card instead of sending text. */
  skip?: boolean;
}

/** What the dynamic water plan says now (old window.__wp2ui.plan()). Only these fields are read here. */
export interface Wp2NextInfo {
  next?: { now?: boolean; ml?: number } | null;
}

export interface SuggestCtx {
  now: Date;
  planMode: boolean;
  data: AllData;
  settings: Settings;
  /** The day open in the app (old activeDateKey). */
  dayKey: DayKey;
  wp2Plan?: () => Wp2NextInfo | null | undefined;
}

export function aiSuggest(history: readonly ChatMsg[], c: SuggestCtx): Chip[] {
  const out: Chip[] = [];
  const add = (label: string, text: string, extra?: Partial<Chip>) => {
    if (out.length < 3 && !out.some((x) => x.label === label || (!!text && x.text === text))) out.push({ label, text, ...(extra || {}) });
  };
  const last = history[history.length - 1];
  const pend: Proposal[] = [];
  history.forEach((m) =>
    (m.proposals || []).forEach((p) => {
      if (p.status === 'pending' && (!p.dayKey || p.dayKey === c.dayKey)) pend.push(p);
    }),
  );
  if (pend.length) {
    // "yes" applies exactly the cards that are not removals (removals wait for their own Apply),
    // so the chip is worded from that same list
    const yes = pend.filter((p) => !isDeletion(p));
    if (yes.length)
      add(yes.length > 1 ? 'Yes, add all' : yes[0].cat === 'action' ? 'Yes, apply' : 'Yes, add it', 'yes');
    add('Skip', '', { skip: true });
    return out;
  }
  if (c.planMode && !history.length) {
    add('Gain 3 kg in 3 months', 'I want to gain 3 kg in 3 months');
    add('Sleep before 11 pm', 'I want to sleep before 11 pm every day');
    add('Water goal for a month', 'I want to drink my full water goal every day for a month');
    return out;
  }
  const d = c.now;
  if (last && last.role === 'model' && /what time|which time/i.test(last.text || '')) {
    const h = d.getHours();
    const t = (h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0') + ' ' + (h < 12 ? 'am' : 'pm');
    add('Now (' + t + ')', t);
  }
  if (last && last.role === 'model' && /how much water/i.test(last.text || '')) {
    add('250 ml', 'water 250');
    add('500 ml', 'water 500');
  }
  let P: Wp2NextInfo | null | undefined = null;
  // water now and "my plan" are about today only
  const today = c.dayKey === getTodayKey(d);
  try {
    P = today && c.wp2Plan ? c.wp2Plan() : null;
  } catch {
    P = null;
  }
  let sipDone = false;
  if (P && P.next && P.next.now && (P.next.ml || 0) > 0) {
    add('Log ' + P.next.ml + ' ml', 'water ' + P.next.ml);
    sipDone = true;
  }
  const hr = d.getHours();
  if (today && !sipDone && hr >= 6 && hr < 22) {
    const nowM = hr * 60 + d.getMinutes();
    const w = getDayEntries(c.data, c.dayKey)
      .filter((e) => e.cat === 'water' && /^\d{1,2}:\d{2}$/.test(e.time || ''))
      .map((e) => {
        const p = e.time.split(':');
        return +p[0] * 60 + +p[1];
      });
    if (!w.length || nowM - Math.max(...w) >= 120) add('Log water 250', 'water 250');
  }
  if (P) {
    const ci = c.settings.wp2 && c.settings.wp2.ci && c.settings.wp2.ci[getTodayKey(d)];
    if (hr < 11 && !ci) add('Change wake time', 'Change my wake time');
    else add('How is my plan?', 'How is my plan today?');
  }
  add('Add a reminder', 'I want to add a reminder');
  if (today) add('How is my plan?', 'How is my plan today?');
  add('What did I log today?', 'What did I log today?');
  return out;
}
