// Counters: things a person marks many times a day ("Bad words": Stopped myself / It came out). Not a to-do list.
// Kept in the synced settings as `counters` and `countLog` (add-only keys: an older app leaves them alone).
// Every tap has its own id, so two phones merge without losing or doubling a mark.
import type { Settings } from '../storage/types';
import type { DayKey } from '../time/day';

export const COUNT_LOOKS = ['slate', 'tune'] as const;
export type CountLook = (typeof COUNT_LOOKS)[number];
export const MARK_MAX = 4;
export const COUNTER_MAX = 8;
export const NAME_MAX = 30;
export const LABEL_MAX = 20;
/** Which colour token a mark uses: 0..3. */
export type MarkTone = 0 | 1 | 2 | 3;

export interface Mark {
  id: string;
  label: string;
  tone: MarkTone;
}
export interface Counter {
  id: string;
  name: string;
  look: CountLook;
  marks: Mark[];
  created: DayKey;
  /** When it was last added or edited: two phones keep the newest edit. */
  at?: number;
}
export interface Tap {
  i: string;
  c: string;
  m: string;
  t: number;
}

const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function counters(s: Settings): Counter[] {
  const a = Array.isArray(s.counters) ? (s.counters as Counter[]) : [];
  return a.filter((c) => c && typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.marks));
}
export function countLog(s: Settings): Record<DayKey, Tap[]> {
  return s.countLog && typeof s.countLog === 'object' ? (s.countLog as Record<DayKey, Tap[]>) : {};
}
export function tapsOn(s: Settings, counterId: string, k: DayKey): Tap[] {
  const d = countLog(s)[k];
  return Array.isArray(d) ? d.filter((t) => t && t.c === counterId).sort((a, b) => a.t - b.t) : [];
}
export function markCounts(s: Settings, c: Counter, k: DayKey): number[] {
  const taps = tapsOn(s, c.id, k);
  return c.marks.map((m) => taps.filter((t) => t.m === m.id).length);
}
export function addTap(s: Settings, counterId: string, markId: string, k: DayKey, now = Date.now()): Settings {
  const log = countLog(s);
  const tap: Tap = { i: newId('t'), c: counterId, m: markId, t: now };
  return { ...s, countLog: { ...log, [k]: (log[k] || []).concat(tap) } };
}
/** Takes back the newest tap of this counter on that day. */
export function undoTap(s: Settings, counterId: string, k: DayKey): Settings {
  const last = tapsOn(s, counterId, k).pop();
  if (!last) return s;
  const log = { ...countLog(s) };
  const rest = log[k].filter((t) => t.i !== last.i);
  if (rest.length) log[k] = rest;
  else delete log[k];
  return { ...s, countLog: log };
}

export interface CounterDraft {
  name: string;
  look: CountLook;
  marks: string[];
}
/** '' when the draft can be saved, else what to tell the person. */
export function counterCheck(d: CounterDraft, list: readonly Counter[], id?: string): string {
  const n = d.name.trim();
  if (!n) return 'Give it a name.';
  if (n.length > NAME_MAX) return 'Keep the name under ' + NAME_MAX + ' letters.';
  if (list.some((c) => c.id !== id && c.name.trim().toLowerCase() === n.toLowerCase()))
    return 'You have this one already.';
  if (!id && list.length >= COUNTER_MAX) return 'Up to ' + COUNTER_MAX + ' counters.';
  const m = d.marks.map((x) => x.trim()).filter(Boolean);
  if (!m.length) return 'Add at least one mark.';
  if (m.length > MARK_MAX) return 'Up to ' + MARK_MAX + ' marks.';
  if (m.some((x) => x.length > LABEL_MAX)) return 'Keep each mark under ' + LABEL_MAX + ' letters.';
  if (new Set(m.map((x) => x.toLowerCase())).size !== m.length) return 'Two marks have the same name.';
  return '';
}
/** Add (no id) or edit. A mark that keeps its place or its name keeps its id, so old taps stay. */
export function counterSave(s: Settings, d: CounterDraft, today: DayKey, id?: string): Settings {
  const list = counters(s);
  if (counterCheck(d, list, id)) return s;
  const old = list.find((c) => c.id === id);
  const labels = d.marks.map((x) => x.trim()).filter(Boolean);
  const used = new Set<string>();
  const byName = labels.map((l) => {
    const m = old?.marks.find((x) => x.label.toLowerCase() === l.toLowerCase());
    if (m) used.add(m.id);
    return m;
  });
  const marks: Mark[] = labels.map((label, i) => {
    let keep = byName[i];
    const same = old?.marks[i];
    if (!keep && same && !used.has(same.id)) {
      keep = same;
      used.add(same.id);
    }
    return { id: keep?.id || newId('m'), label, tone: i as MarkTone };
  });
  const c: Counter = {
    id: old?.id || newId('c'),
    name: d.name.trim(),
    look: d.look,
    marks,
    created: old?.created || today,
    at: Date.now(),
  };
  return { ...s, counters: old ? list.map((x) => (x.id === c.id ? c : x)) : list.concat(c) };
}
export function counterRemove(s: Settings, id: string): Settings {
  const log: Record<DayKey, Tap[]> = {};
  Object.entries(countLog(s)).forEach(([k, taps]) => {
    const n = (taps || []).filter((t) => t.c !== id);
    if (n.length) log[k] = n;
  });
  return { ...s, counters: counters(s).filter((c) => c.id !== id), countLog: log };
}
