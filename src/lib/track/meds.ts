// Medicines and supplements (Part B #3): a schedule (times and days), a "taken" tick per dose, a stock count that
// goes down by one per dose and a "running low" note at a number you choose. Kept in the synced settings as `meds`
// (the list) and `medLog` (day -> "<med id>@<HH:MM>" -> when it was ticked). A tick also adds a normal
// "medicines" entry, so the day's log and Copy Today show it.
import type { AllData, Settings } from '../storage/types';
import { keyToDate, type DayKey, type HHMM } from '../time/day';

export interface Med {
  id: string;
  name: string;
  /** "1 tablet", "5 ml" (optional) */
  dose?: string;
  /** dose times, "HH:MM" */
  times: HHMM[];
  /** weekdays (0 = Sunday); empty = every day */
  days: number[];
  /** how many are left; null = not counted */
  stock: number | null;
  /** "running low" at this many left; null = no note */
  low: number | null;
  on: boolean;
  /** the day it was added: no doses before it (absent on older ones) */
  created?: DayKey;
}

export const MED_NOTE =
  'This is a reminder list, not medical advice. Ask your doctor or pharmacist about your medicines.';
export const MED_MAX_TIMES = 6;
/** What the app says when asked how much medicine to take: never a number, always the label or a doctor. */
export const DOSE_ASK_LINE = 'Please check the label, or ask your doctor or pharmacist about the dose.';

export function meds(s: Settings): Med[] {
  const a = Array.isArray(s.meds) ? (s.meds as Med[]) : [];
  return a.filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string');
}
type MedLog = Record<DayKey, Record<string, number>>;
function medLog(s: Settings): MedLog {
  return s.medLog && typeof s.medLog === 'object' ? (s.medLog as MedLog) : {};
}

const T = /^([01]?\d|2[0-3]):([0-5]\d)$/;
/** "9:00" -> "09:00"; '' when not a time. */
export function cleanTime(t: string): HHMM {
  const m = T.exec(String(t || '').trim());
  return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
}

/** What is wrong with a medicine form; '' when fine. */
export function medCheck(m: { name: string; times: string[]; stock: string; low: string }): string {
  if (!m.name.trim()) return 'Give it a name.';
  if (m.name.trim().length > 40) return 'Keep the name under 40 letters.';
  const ts = m.times.map(cleanTime);
  if (!ts.length || ts.some((t) => !t)) return 'Pick at least one time.';
  if (new Set(ts).size !== ts.length) return 'Two doses have the same time.';
  if (ts.length > MED_MAX_TIMES) return 'Up to ' + MED_MAX_TIMES + ' times a day.';
  const st = m.stock.trim();
  if (st && (!/^\d+$/.test(st) || +st > 9999)) return 'Stock should be a whole number, like 30.';
  const lo = m.low.trim();
  if (lo && (!/^\d+$/.test(lo) || +lo > 999)) return '"Running low at" should be a whole number, like 5.';
  if (lo && !st) return 'Add how many you have to get a running low note.';
  return '';
}

/** Is this medicine taken on that day (its weekday is one of its days)? */
export function medDue(m: Med, k: DayKey): boolean {
  return m.on !== false && (!m.days || !m.days.length || m.days.indexOf(keyToDate(k).getDay()) >= 0);
}

export interface Dose {
  med: Med;
  time: HHMM;
  /** "<med id>@<HH:MM>" */
  key: string;
  /** when it was ticked (ms), 0 = not yet */
  at: number;
}

/** That day's doses in time order. */
export function dosesOn(s: Settings, k: DayKey): Dose[] {
  const log = medLog(s)[k] || {};
  const out: Dose[] = [];
  meds(s).forEach((m) => {
    if (!medDue(m, k) || (m.created && k < m.created)) return;
    (m.times || []).forEach((t) => {
      const key = m.id + '@' + t;
      out.push({ med: m, time: t, key, at: +log[key] || 0 });
    });
  });
  return out.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : a.med.name.localeCompare(b.med.name)));
}

export function isLow(m: Med): boolean {
  return m.stock != null && m.low != null && m.stock <= m.low;
}
/** "Vitamin D: 4 left" for each medicine at or under its number; empty when none. */
export function lowLines(s: Settings): string[] {
  return meds(s)
    .filter((m) => m.on !== false && isLow(m))
    .map((m) => m.name + ': ' + m.stock + ' left');
}

/** The day's "medicines" entry for a tick. */
export function doseText(m: Med): string {
  return m.name + (m.dose ? ', ' + m.dose : '');
}

/**
 * Tick or untick one dose. Ticking takes one from the stock (never below 0) and adds a "medicines" entry with the
 * dose's key; unticking puts it back and removes that entry.
 */
export function toggleDose(
  s: Settings,
  data: AllData,
  k: DayKey,
  medId: string,
  time: HHMM,
  now: Date,
  entryTime: HHMM,
): { settings: Settings; data: AllData; taken: boolean } {
  const m = meds(s).find((x) => x.id === medId);
  if (!m) return { settings: s, data, taken: false };
  const key = medId + '@' + time;
  const log = { ...medLog(s) };
  const day = { ...(log[k] || {}) };
  const list = Array.isArray(data[k]) ? data[k] : [];
  const taken = !day[key];
  let stock = m.stock;
  let entries = list;
  if (taken) {
    day[key] = now.getTime();
    if (stock != null) stock = Math.max(0, stock - 1);
    entries = list.concat({
      id: now.getTime() + '-m' + Math.random().toString(36).slice(2, 6),
      text: doseText(m),
      cat: 'medicines',
      time: entryTime,
      createdAt: now.getTime(),
      dose: key,
    });
  } else {
    delete day[key];
    if (stock != null) stock = stock + 1;
    entries = list.filter((e) => e.dose !== key);
  }
  if (Object.keys(day).length) log[k] = day;
  else delete log[k];
  const list2 = meds(s).map((x) => (x.id === medId ? { ...x, stock } : x));
  return {
    settings: { ...s, meds: list2, medLog: log },
    data: { ...data, [k]: entries },
    taken,
  };
}

/** Dose keys that changed because a time was edited: old "<id>@<HH:MM>" -> new. */
function retimed(before: Med | undefined, m: Med): Map<string, string> {
  const out = new Map<string, string>();
  if (!before) return out;
  const gone = (before.times || []).filter((t) => !m.times.includes(t)).sort();
  const added = m.times.filter((t) => !(before.times || []).includes(t)).sort();
  gone.slice(0, added.length).forEach((t, i) => out.set(m.id + '@' + t, m.id + '@' + added[i]));
  return out;
}

/** Save a new or changed medicine. A dose whose time was edited keeps its ticks. */
export function medSave(s: Settings, m: Med): Settings {
  const list = meds(s);
  const i = list.findIndex((x) => x.id === m.id);
  const next = i < 0 ? list.concat(m) : list.map((x) => (x.id === m.id ? m : x));
  const moved = retimed(list[i], m);
  if (!moved.size) return { ...s, meds: next };
  const log: MedLog = {};
  Object.entries(medLog(s)).forEach(([k, day]) => {
    log[k] = Object.fromEntries(Object.entries(day).map(([key, at]) => [moved.get(key) || key, at]));
  });
  return { ...s, meds: next, medLog: log };
}
/** The same edit for the ticks' log entries, so unticking still removes them. Same `data` when nothing moved. */
export function medRetimeEntries(s: Settings, data: AllData, m: Med): AllData {
  const moved = retimed(
    meds(s).find((x) => x.id === m.id),
    m,
  );
  if (!moved.size) return data;
  let out = data;
  Object.keys(data).forEach((k) => {
    const list = data[k];
    if (!Array.isArray(list) || !list.some((e) => moved.has(String(e.dose)))) return;
    out = { ...out, [k]: list.map((e) => (moved.has(String(e.dose)) ? { ...e, dose: moved.get(String(e.dose)) } : e)) };
  });
  return out;
}
export function medRemove(s: Settings, id: string): Settings {
  return { ...s, meds: meds(s).filter((x) => x.id !== id) };
}

/** Keep the tick log short: 60 days. */
export function medLogTrim(s: Settings, today: DayKey, cut: DayKey): Settings {
  const log = medLog(s);
  const keys = Object.keys(log);
  if (!keys.some((k) => k < cut)) return s;
  const out: MedLog = {};
  keys.forEach((k) => {
    if (k >= cut && k <= today) out[k] = log[k];
  });
  return { ...s, medLog: out };
}
