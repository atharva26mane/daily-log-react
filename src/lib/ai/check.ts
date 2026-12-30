// Checks on every AI chat answer before cards are shown. Ported 1:1 from the old index.html (~3754-3800):
// `nearNow`, `cardTimesOk`, `checkChatOut`.
import { visibleIds, type CategoryState } from '../categories/categories';
import { getCurrentHHMM, timeToSortMinutes } from '../time/day';
import type { Settings } from '../storage/types';
import { replyTimes, timesMatch } from '../nlp/times';
import { extractWaterMl, parseWaterAmount, waterAsk } from './water';

/** A card time within 15 minutes of now is fine even if the user did not say it. */
export function nearNow(hhmm: string, now: Date): boolean {
  const a = timeToSortMinutes(hhmm);
  const b = timeToSortMinutes(getCurrentHHMM(now));
  return Math.abs(a - b) <= 15;
}

/**
 * Every card time must be one the user said (or be near now), and must appear in the AI's own sentence
 * (a time with no am/pm counts as both).
 */
export function cardTimesOk(
  out: { reply?: unknown },
  userText: string,
  cards: ReadonlyArray<{ time?: string }>,
  now: Date,
): boolean {
  const ut = replyTimes(userText);
  const userOk = !ut.length || cards.every((c) => !c.time || ut.indexOf(c.time) >= 0 || nearNow(c.time, now));
  return userOk && timesMatch(out.reply, cards);
}

export interface AiEntryOut {
  text: string;
  category: string;
  time?: string;
  day?: string;
  [k: string]: unknown;
}

/** The parsed AI chat answer (only what the checks look at is typed). */
export interface ChatOut {
  reply: string;
  action?: 'propose' | 'add_pending' | 'none';
  open?: string;
  remember?: unknown;
  summary?: unknown;
  plan?: unknown;
  reminders?: Array<{
    label: string;
    time?: string;
    repeat?: string;
    replaces?: string;
    remove?: boolean;
    meal?: string;
    rel?: string;
    gap?: number;
  }>;
  todos?: Array<{ text: string; when?: string; time?: string }>;
  actions?: Array<{ name: string; args?: Record<string, unknown> }>;
  entries?: AiEntryOut[];
}

export type ChatCheck =
  { bad: true; debug: string } | { ask: string; debug?: string } | { ok: true; entries: AiEntryOut[] };

/** Returns { bad } (wrong shape), { ask } (ask the user, show no cards) or { ok, entries }. */
export function checkChatOut(out: unknown, userText: string, st: CategoryState, settings: Settings): ChatCheck {
  const bad = (d: string): ChatCheck => ({ bad: true, debug: 'wrong shape: ' + d });
  if (!out || typeof out !== 'object' || Array.isArray(out)) return bad('not an object');
  const o = out as Record<string, unknown>;
  if (typeof o.reply !== 'string' || !o.reply.trim() || o.reply.length > 1500) return bad('reply');
  for (const k of ['entries', 'todos', 'reminders']) {
    const v = o[k];
    if (v != null && (!Array.isArray(v) || v.length > 10)) return bad(k);
  }
  if (o.action != null && !['propose', 'add_pending', 'none'].includes(o.action as string)) return bad('action');
  const rawEntries = (o.entries || []) as unknown[];
  for (const e of rawEntries) {
    const x = e as Record<string, unknown> | null;
    if (
      !x ||
      typeof x !== 'object' ||
      typeof x.text !== 'string' ||
      typeof x.category !== 'string' ||
      x.text.length > 300
    )
      return bad('entry');
    if (x.time != null && typeof x.time !== 'string') return bad('entry time');
  }
  const acts = o.actions;
  if (
    acts != null &&
    (!Array.isArray(acts) ||
      acts.length > 8 ||
      acts.some((a) => {
        const x = a as Record<string, unknown> | null;
        return (
          !x ||
          typeof x !== 'object' ||
          typeof x.name !== 'string' ||
          (x.args != null && (typeof x.args !== 'object' || Array.isArray(x.args)))
        );
      }))
  )
    return bad('actions');
  for (const e of (o.todos || []) as unknown[])
    if (!e || typeof (e as Record<string, unknown>).text !== 'string') return bad('to-do');
  for (const e of (o.reminders || []) as unknown[])
    if (!e || typeof (e as Record<string, unknown>).label !== 'string') return bad('reminder');
  if (o.action === 'add_pending') return { ok: true, entries: [] };

  const ids = visibleIds(st);
  const entries = (rawEntries as AiEntryOut[]).filter((e) => e.text.trim()).map((e) => ({ ...e, text: e.text.trim() }));
  const askTime = { ask: 'I am not sure about the time. What time should I use? For example "3:45 pm".' };
  for (const e of entries) {
    if (!ids.includes(e.category))
      return {
        ask:
          'I am not sure which category "' +
          e.text.slice(0, 40) +
          '" belongs to. Tell me the category, for example "food" or "medicines".',
        debug: 'unknown category "' + String(e.category).slice(0, 30) + '"',
      };
    if (e.time && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(e.time)) return { debug: 'bad time "' + e.time + '"', ...askTime };
  }
  const waters = entries.filter((e) => e.category === 'water');
  for (const e of waters) {
    const w = parseWaterAmount(e.text, settings);
    if (!w.ok)
      return { ask: waterAsk(w.why, w.ml), debug: 'water "' + e.text.slice(0, 40) + '" -> ' + (w.why || 'bad') };
    if (extractWaterMl(e.text) !== w.ml) e.text = 'water ' + w.ml + 'ml';
  }
  if (waters.length) {
    // the amount the user typed (out of range or not) must match the cards, however many water cards there are
    const uw = parseWaterAmount(userText, settings);
    const cardMl = waters.reduce((sum, e) => sum + extractWaterMl(e.text), 0);
    if (uw.why === 'negative') return { ask: waterAsk('negative'), debug: 'water below zero' };
    if (uw.why === 'range' && uw.ml !== cardMl)
      return {
        ask: waterAsk('range', uw.ml),
        debug: 'water typed ' + uw.ml + ' vs cards ' + cardMl + ' (out of range)',
      };
    if (uw.why === 'none' || (uw.ml > 0 && uw.ml !== cardMl))
      return {
        ask: 'How much water was it? For example "250 ml" or "1 glass".',
        debug: 'water amount does not match what you wrote (' + (uw.ml || 'none') + ' vs ' + cardMl + ')',
      };
  }
  return { ok: true, entries };
}
