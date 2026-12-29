// Diary entry helpers, ported from the old index.html: `getDayEntries` (~3428), the new-entry part of
// `saveEntry` (~5430, id = Date.now() + '-' + 5 base-36 letters), edit (keeps id and createdAt),
// `deleteById` + its undo (~7238, window.__delUndo) and `deleteEntry`, the 30-day edit limit
// (p5-history `canEdit`, ~10289) and the "Again" chips (`againList`, ~7121).
// Every function returns new data; the input is never changed. A day with no entries is deleted.
import { getCurrentHHMM, getTodayKey, type DayKey, type HHMM } from '../time/day';
import type { AllData, Entry, Settings } from '../storage/types';

/** Days before today that can still be changed (old EDIT_DAYS). */
export const EDIT_DAYS = 30;
/** Toast when a day is view only. */
export const VIEW_ONLY_MSG = 'Older than 30 days: view only';

/** `Date.now() + '-' + 5 random base-36 letters` (old saveEntry / addProposal / addQuickWater). */
export function newEntryId(nowMs: number = Date.now(), rand: () => number = Math.random): string {
  return `${nowMs}-${rand().toString(36).slice(2, 7)}`;
}

export function getDayEntries(data: AllData, key: DayKey): Entry[] {
  return Array.isArray(data[key]) ? data[key] : [];
}

export function makeEntry(
  text: string,
  cat: string,
  time: HHMM,
  nowMs: number = Date.now(),
  rand: () => number = Math.random,
): Entry {
  return { id: newEntryId(nowMs, rand), text, cat, time, createdAt: nowMs };
}

/** Add an entry at the end of a day. */
export function addEntry(data: AllData, key: DayKey, entry: Entry): AllData {
  return { ...data, [key]: [...getDayEntries(data, key), entry] };
}

/** Change text/cat/time of one entry; id and createdAt stay. Unknown id -> same data. */
export function updateEntry(
  data: AllData,
  key: DayKey,
  id: string,
  patch: Partial<Pick<Entry, 'text' | 'cat' | 'time'>>,
): AllData {
  const list = getDayEntries(data, key);
  const idx = list.findIndex((e) => e.id === id);
  if (idx === -1) return data;
  const next = list.slice();
  const old = list[idx];
  const e: Entry = { ...old, ...patch };
  // hidden details read from the old words go when the words or the category change
  if (e.text !== old.text || e.cat !== old.cat) {
    delete e.caf;
    if (e.sleep) {
      const sleep = e.cat === 'sleep' ? reparseSleep(e.text, e.sleep) : null;
      if (sleep) e.sleep = sleep;
      else delete e.sleep;
    }
  }
  next[idx] = e;
  return { ...data, [key]: next };
}

/** The welcome's sleep record read again from "slept 23:00, woke 07:00 (..., quality 4/5)"; null if not that. */
function reparseSleep(text: string, old: unknown): Record<string, unknown> | null {
  const m = /slept\s+([01]?\d|2[0-3]):([0-5]\d).*?woke\s+([01]?\d|2[0-3]):([0-5]\d)/i.exec(text);
  if (!m) return null;
  const mins = (+m[3] * 60 + +m[4] - (+m[1] * 60 + +m[2]) + 1440) % 1440;
  if (!mins || mins > 20 * 60) return null;
  const q = /quality\s+([1-5])\/5/i.exec(text);
  return {
    ...(old as Record<string, unknown>),
    bed: m[1].padStart(2, '0') + ':' + m[2],
    wake: m[3].padStart(2, '0') + ':' + m[4],
    hours: Math.round(mins / 6) / 10,
    quality: q ? +q[1] : null,
  };
}

/** What a delete needs to be undone: put `entry` back at `idx` of day `key`. */
export interface DeletedEntry {
  key: DayKey;
  idx: number;
  entry: Entry;
}

/** Remove one entry. Returns the new data and the undo info, or null when the id is not there. */
export function removeEntry(data: AllData, key: DayKey, id: string): { data: AllData; undo: DeletedEntry } | null {
  const list = getDayEntries(data, key);
  const i = list.findIndex((e) => e.id === id);
  if (i < 0) return null;
  const next = list.slice();
  next.splice(i, 1);
  const out = { ...data };
  if (next.length) out[key] = next;
  else delete out[key];
  return { data: out, undo: { key, idx: i, entry: list[i] } };
}

/** Undo a delete: the entry goes back at the same place (or at the end if the day got shorter). */
export function restoreEntry(data: AllData, d: DeletedEntry): AllData {
  const next = getDayEntries(data, d.key).slice();
  if (next.some((e) => e.id === d.entry.id)) return data; // sync already brought it back
  next.splice(Math.min(d.idx, next.length), 0, d.entry);
  return { ...data, [d.key]: next };
}

/** Old UTC day difference used by p5-history (b - a). */
function utcDayDiff(a: DayKey, b: DayKey): number {
  const utc = (k: DayKey) => {
    const p = k.split('-');
    return Date.UTC(+p[0], +p[1] - 1, +p[2]);
  };
  return Math.round((utc(b) - utc(a)) / 864e5);
}
const isKey = (k: unknown): k is DayKey => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);

/** Today and the 30 days before it (counted in 4 AM days) can be changed; older days are view only. */
export function canEdit(key: unknown, now: Date = new Date()): boolean {
  if (!isKey(key)) return false;
  const d = utcDayDiff(key, getTodayKey(now));
  return d >= 0 && d <= EDIT_DAYS;
}

export interface AgainItem {
  text: string;
  cat: string;
  n: number;
  /** 0 = newest of the saved days it was seen in first. */
  recent: number;
}

/**
 * "Again" chips: up to 6 of your most used lines from the last 30 saved days (count first, then most
 * recent). With `onlyCat`, only that category.
 */
export function againList(data: AllData, onlyCat?: string | null): AgainItem[] {
  const counts: Record<string, AgainItem> = {};
  try {
    const keys = Object.keys(data).sort().reverse().slice(0, 30);
    keys.forEach((k, di) => {
      (data[k] || []).forEach((e) => {
        if (!e || !e.text) return;
        if (onlyCat && e.cat !== onlyCat) return;
        const id = e.cat + '|' + e.text.trim().toLowerCase();
        if (!counts[id]) counts[id] = { text: e.text.trim(), cat: e.cat, n: 0, recent: di };
        counts[id].n++;
      });
    });
    return Object.keys(counts)
      .map((k) => counts[k])
      .sort((a, b) => b.n - a.n || a.recent - b.recent)
      .slice(0, 6);
  } catch {
    return [];
  }
}

/** Default time box value for a new entry. */
export function defaultEntryTime(now: Date = new Date()): HHMM {
  return getCurrentHHMM(now);
}

// ---- a deleted entry that was a medicine dose tick ----
type DoseLog = Record<DayKey, Record<string, number>>;

function moveStock(s: Settings, dose: string, by: number): Settings['meds'] {
  const id = dose.slice(0, dose.lastIndexOf('@'));
  return (s.meds as { id: string; stock: number | null }[] | undefined)?.map((m) =>
    m && m.id === id && m.stock != null ? { ...m, stock: Math.max(0, m.stock + by) } : m,
  );
}

/** Untick the dose of a deleted entry and give the stock back. null when the entry was not a ticked dose. */
export function untickDose(s: Settings, day: DayKey, entry: Entry): { settings: Settings; at: number } | null {
  const dose = typeof entry.dose === 'string' ? entry.dose : '';
  const log = (s.medLog || {}) as DoseLog;
  const at = dose ? log[day]?.[dose] : 0;
  if (!at) return null;
  const ticks = { ...log[day] };
  delete ticks[dose];
  const medLog = { ...log };
  if (Object.keys(ticks).length) medLog[day] = ticks;
  else delete medLog[day];
  return { settings: { ...s, medLog, meds: moveStock(s, dose, 1) }, at };
}

/** Undo of the delete: tick it again. No change when it is ticked already. */
export function retickDose(s: Settings, day: DayKey, entry: Entry, at: number): Settings {
  const dose = typeof entry.dose === 'string' ? entry.dose : '';
  const log = (s.medLog || {}) as DoseLog;
  if (!dose || log[day]?.[dose]) return s;
  return { ...s, medLog: { ...log, [day]: { ...log[day], [dose]: at } }, meds: moveStock(s, dose, -1) };
}
