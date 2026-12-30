// Pure parts of the sync (old auth block ~6270). The old app runs on the same Supabase row: settings keys are only
// added, never renamed or reshaped.
import type { AllData, Entry, Settings } from '../storage/types';

export interface CloudRow {
  data?: AllData | null;
  settings?: Settings | null;
  updated_at: string;
}

// Additions for data loss (only new settings keys, so the old app is not disturbed): `tombs` remembers what was
// deleted ("e:<id>" entry, "t:<id>" to-do, "d:<id>" daily to-do, "n:<text>" AI note,
// "md:/hb:/pl:/ct:/rm:<id>" medicine, habit, plan, own category, own reminder, "m:<day>:<dose>" medicine
// tick, "h:<day>:<id>" habit tick, "cn:<id>" counter, "mk:<counter>:<mark>" counter mark, "k:<counter>:<tap>"
// undone tap) as key -> time; a negative time means it was brought back.
export type Tombs = Record<string, number>;
const TOMB_MAX = 800;
// undone taps have their own room, so many of them never push out the other deletes
const TAP_TOMB_MAX = 300;
const AI_NOTES_MAX = 20;

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const arr = <T = Obj>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const gone = (t: Tombs, k: string) => (t[k] || 0) > 0;
const noteKey = (n: unknown) => 'n:' + String(n).toLowerCase();

function joinTombs(a: unknown, b: unknown): Tombs {
  const out: Tombs = { ...(obj(a) as Tombs) };
  Object.entries(obj(b) as Tombs).forEach(([k, t]) => {
    if (!out[k] || Math.abs(t) > Math.abs(out[k])) out[k] = t;
  });
  return bound(out);
}
function bound(t: Tombs): Tombs {
  const keys = Object.keys(t);
  const taps = keys.filter((k) => k.startsWith('k:'));
  const rest = keys.filter((k) => !k.startsWith('k:'));
  if (taps.length <= TAP_TOMB_MAX && rest.length <= TOMB_MAX) return t;
  const out: Tombs = {};
  const keep = (list: string[], max: number) =>
    list
      .sort((x, y) => Math.abs(t[y]) - Math.abs(t[x]))
      .slice(0, max)
      .forEach((k) => (out[k] = t[k]));
  keep(rest, TOMB_MAX);
  keep(taps, TAP_TOMB_MAX);
  return out;
}

/** Every deletable thing present, as tombstone keys. */
function present(data: AllData, s: Settings): Set<string> {
  const out = new Set<string>();
  Object.values(data || {}).forEach((l) => arr(l).forEach((e) => e && e.id && out.add('e:' + e.id)));
  arr(s.todos).forEach((t) => t && t.id && out.add('t:' + t.id));
  arr(s.todoDaily).forEach((t) => t && t.id && out.add('d:' + t.id));
  arr<string>(s.aiNotes).forEach((n) => out.add(noteKey(n)));
  Object.entries(obj(s.medLog)).forEach(([day, v]) => Object.keys(obj(v)).forEach((id) => out.add(`m:${day}:${id}`)));
  Object.entries(obj(s.habitLog)).forEach(([day, v]) => arr<string>(v).forEach((id) => out.add(`h:${day}:${id}`)));
  LISTS.forEach(([key, p]) => arr(s[key]).forEach((x) => x && x.id && out.add(p + x.id)));
  arr(obj(s.reminders).custom).forEach((x) => x && x.id && out.add('rm:' + x.id));
  arr(s.counters).forEach((c) => {
    if (!c || !c.id) return;
    out.add('cn:' + c.id);
    arr(c.marks).forEach((x) => x && x.id && out.add(`mk:${c.id}:${x.id}`));
  });
  Object.values(obj(s.countLog)).forEach((v) => arr(v).forEach((t) => t && t.i && out.add(`k:${t.c}:${t.i}`)));
  return out;
}

/** Settings lists joined by id, with their tombstone prefix (custom reminders sit inside `reminders`). */
const LISTS = [
  ['meds', 'md:'],
  ['habits', 'hb:'],
  ['plans', 'pl:'],
  ['catCustom', 'ct:'],
] as const;

/** The tombstones after a change made on this phone; null when they stay as they were. */
export function trackDeletes(
  prev: { data: AllData; settings: Settings },
  next: { data: AllData; settings: Settings },
  now: number,
): Tombs | null {
  const tombs: Tombs = { ...(obj(prev.settings.tombs) as Tombs), ...(obj(next.settings.tombs) as Tombs) };
  const before = present(prev.data, prev.settings);
  const after = present(next.data, next.settings);
  // old ticks are trimmed by the app itself (60 days): not something the person deleted
  const old = new Date(now - 14 * 86400000).toISOString().slice(0, 10);
  let changed = false;
  before.forEach((k) => {
    if (after.has(k)) return;
    // a deleted counter takes its marks and taps along: its own tombstone covers them
    const [kind, counter] = k.split(':');
    if ((kind === 'k' || kind === 'mk') && before.has('cn:' + counter) && !after.has('cn:' + counter)) return;
    if ((k.startsWith('m:') || k.startsWith('h:')) && k.slice(2, 12) < old) return;
    tombs[k] = now;
    changed = true;
  });
  Object.keys(tombs).forEach((k) => {
    if (tombs[k] > 0 && after.has(k)) {
      tombs[k] = -now;
      changed = true;
    }
  });
  const lost = !next.settings.tombs && !!prev.settings.tombs; // settings replaced wholesale
  return changed || lost ? bound(tombs) : null;
}

/** Only bookkeeping the app redoes by itself (badges, done log, today's copies of daily to-dos)? */
export function isHousekeeping(
  prev: { data: AllData; settings: Settings },
  next: { data: AllData; settings: Settings },
): boolean {
  const j = (v: unknown) => JSON.stringify(v ?? null);
  if (prev.data !== next.data && j(prev.data) !== j(next.data)) return false;
  const a = prev.settings;
  const b = next.settings;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => j(a[k]) !== j(b[k]));
  return (
    keys.length > 0 &&
    keys.every((k) => {
      if (k === 'badges' || k === 'doneLog') return true;
      if (k !== 'todos') return false;
      const x = new Map(
        arr(a.todos)
          .filter(Boolean)
          .map((t) => [t.id, t]),
      );
      const y = new Map(
        arr(b.todos)
          .filter(Boolean)
          .map((t) => [t.id, t]),
      );
      return [...new Set([...x.keys(), ...y.keys()])].every((id) => {
        const p = x.get(id);
        const n = y.get(id);
        if (!p) return !!n!.daily && !n!.done;
        if (!n) return !!p.daily || !!p.done;
        return j(p) === j(n);
      });
    })
  );
}

/** Union by id (this phone first); `pick` chooses between two with the same id. */
function byId(a: unknown, b: unknown, pick: (l: Obj, c: Obj) => Obj = (l) => l): Obj[] {
  const out = new Map<unknown, Obj>();
  [...arr(a), ...arr(b)].forEach((x) => {
    if (!x) return;
    const id = x.id ?? JSON.stringify(x);
    const had = out.get(id);
    out.set(id, had ? pick(had, x) : x);
  });
  return [...out.values()];
}

/** Counters by id: the newest edit wins; a mark it has not seen stays when it has taps. */
function joinCounters(l: unknown, c: unknown, log: Record<string, Obj[]>, tombs: Tombs): Obj[] {
  const tapped = new Set(Object.values(log).flatMap((list) => list.map((t) => `${t.c}:${t.m}`)));
  const newest = byId(l, c, (x, y) => {
    const [win, lose] = Number(y.at || 0) > Number(x.at || 0) ? [y, x] : [x, y];
    const marks = arr(win.marks);
    const have = new Set(marks.map((m) => m.id));
    const extra = arr(lose.marks).filter(
      (m) => !have.has(m.id) && tapped.has(`${win.id}:${m.id}`) && !gone(tombs, `mk:${win.id}:${m.id}`),
    );
    if (!extra.length) return win;
    const tones = new Set(marks.map((m) => m.tone));
    const free = [0, 1, 2, 3].filter((n) => !tones.has(n));
    return { ...win, marks: marks.concat(extra.map((m) => ({ ...m, tone: free.shift() ?? m.tone }))) };
  });
  return newest
    .filter((x) => !gone(tombs, 'cn:' + x.id))
    .map((x) => {
      const marks = arr(x.marks).filter((m) => !gone(tombs, `mk:${x.id}:${m.id}`));
      return marks.length && marks.length < arr(x.marks).length ? { ...x, marks } : x;
    });
}

/** Every tap of both phones once, without undone ones and those of deleted counters. */
function joinTaps(l: unknown, c: unknown, tombs: Tombs): Record<string, Obj[]> {
  const days: Record<string, Map<unknown, Obj>> = {};
  [obj(c), obj(l)].forEach((side) =>
    Object.entries(side).forEach(([day, v]) =>
      arr(v).forEach((t) => {
        if (!t || gone(tombs, 'cn:' + t.c) || gone(tombs, `k:${t.c}:${t.i}`)) return;
        (days[day] = days[day] || new Map()).set(t.i, t);
      }),
    ),
  );
  return Object.fromEntries(
    Object.entries(days).map(([day, m]) => [day, [...m.values()].sort((x, y) => Number(x.t) - Number(y.t))]),
  );
}

/** Both phones' lists and logs put together, on top of the field-by-field settings. */
function joinSettings(l: Settings, c: Settings, out: Settings, tombs: Tombs): void {
  const has = (k: string) => l[k] != null || c[k] != null;
  const o = out as Obj;
  if (has('todos')) {
    const seen = new Set<string>();
    o.todos = byId(l.todos, c.todos, (x, y) => (!x.done && y.done ? y : x))
      .filter((t) => !gone(tombs, 't:' + t.id))
      // both phones made today's copy of the same daily to-do
      .sort((x, y) => Number(!!y.done) - Number(!!x.done))
      .filter((t) => {
        if (!t.daily) return true;
        const k = t.daily + '|' + t.due;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }
  const alive = (list: Obj[], p: string) => list.filter((x) => !gone(tombs, p + x.id));
  LISTS.forEach(([key, p]) => {
    if (has(key)) o[key] = alive(byId(l[key], c[key]), p);
  });
  const lr = obj(l.reminders);
  const cr = obj(c.reminders);
  if (lr.custom != null || cr.custom != null)
    o.reminders = { ...lr, ...cr, custom: alive(byId(lr.custom, cr.custom), 'rm:') };
  if (has('todoDaily')) o.todoDaily = byId(l.todoDaily, c.todoDaily).filter((t) => !gone(tombs, 'd:' + t.id));
  if (has('aiNotes')) {
    const seen = new Set<string>();
    o.aiNotes = [...arr<string>(c.aiNotes), ...arr<string>(l.aiNotes)]
      .filter((n) => {
        const k = noteKey(n);
        if (seen.has(k) || gone(tombs, k)) return false;
        seen.add(k);
        return true;
      })
      .slice(-AI_NOTES_MAX);
  }
  if (has('medLog')) {
    const log: Record<string, Obj> = {};
    [obj(c.medLog), obj(l.medLog)].forEach((side) =>
      Object.entries(side).forEach(([day, v]) =>
        Object.entries(obj(v)).forEach(([id, at]) => {
          if (!gone(tombs, `m:${day}:${id}`)) (log[day] = log[day] || {})[id] = at;
        }),
      ),
    );
    o.medLog = log;
  }
  if (has('habitLog')) {
    const log: Record<string, string[]> = {};
    [obj(l.habitLog), obj(c.habitLog)].forEach((side) =>
      Object.entries(side).forEach(([day, v]) =>
        arr<string>(v).forEach((id) => {
          if (gone(tombs, `h:${day}:${id}`) || log[day]?.includes(id)) return;
          (log[day] = log[day] || []).push(id);
        }),
      ),
    );
    o.habitLog = log;
  }
  const taps = joinTaps(l.countLog, c.countLog, tombs);
  if (has('countLog')) o.countLog = taps;
  if (has('counters')) o.counters = joinCounters(l.counters, c.counters, taps, tombs);
  if (has('aiMem')) {
    const a = obj(l.aiMem);
    const b = obj(c.aiMem);
    const dead: Record<string, number> = { ...(obj(b.gone) as Record<string, number>) };
    Object.entries(obj(a.gone) as Record<string, number>).forEach(([id, t]) => (dead[id] = Math.max(t, dead[id] || 0)));
    const facts = byId(a.facts, b.facts, (x, y) => (Number(y.at) > Number(x.at) ? y : x))
      .filter((f) => !(dead[String(f.id)] >= Number(f.at || 0)))
      .sort((x, y) => Number(x.at) - Number(y.at))
      .slice(-40);
    const days = new Map<unknown, Obj>();
    [...arr(b.chat), ...arr(a.chat)].forEach((m) => m && days.set(m.day, m));
    const chat = [...days.values()].sort((x, y) => (String(x.day) < String(y.day) ? -1 : 1)).slice(-14);
    const recent = Object.fromEntries(
      Object.entries(dead)
        .sort((x, y) => y[1] - x[1])
        .slice(0, 100),
    );
    o.aiMem = { ...b, ...a, facts, gone: recent, chat };
  }
}

/** One welcome sleep entry per day (two phones can each write one): the latest answer stays. */
function oneWelcomeSleep(list: Entry[]): Entry[] {
  const isW = (e: Entry) => !!e && e.cat === 'sleep' && obj(e.sleep).src === 'welcome';
  const w = list.filter(isW);
  if (w.length < 2) return list;
  const at = (e: Entry) => Number(e.editedAt || e.createdAt) || 0;
  const keep = w.reduce((x, y) => (at(y) > at(x) ? y : x));
  return list.filter((e) => !isW(e) || e === keep);
}

/** Old mergeFrom: add cloud entries whose id is missing locally; cloud settings win field by field. */
export function mergeFrom(
  local: { data: AllData; settings: Settings },
  row: CloudRow,
): { data: AllData; settings: Settings } {
  const data = local.data;
  const cd = row.data || {};
  Object.keys(cd).forEach((k) => {
    const c = cd[k] as Entry[] | unknown;
    const l = data[k];
    if (!Array.isArray(l)) {
      data[k] = c as Entry[];
      return;
    }
    if (!Array.isArray(c)) return;
    const ids: Record<string, 1> = {};
    l.forEach((e) => {
      if (e && e.id) ids[e.id] = 1;
    });
    (c as Entry[]).forEach((e) => {
      if (!e || !e.id || !ids[e.id]) l.push(e);
    });
  });
  const cs: Settings = row.settings || {};
  const tombs = joinTombs(local.settings.tombs, cs.tombs);
  Object.keys(data).forEach((k) => {
    if (!Array.isArray(data[k])) return;
    const kept = data[k].filter((e) => !(e && e.id && gone(tombs, 'e:' + e.id)));
    const one = oneWelcomeSleep(kept);
    if (one.length !== data[k].length) data[k] = one;
  });
  const settings: Settings = Object.assign({}, local.settings, cs);
  joinSettings(local.settings, cs, settings, tombs);
  if (Object.keys(tombs).length) settings.tombs = tombs;
  return { data, settings };
}

/** Old replaceWith. */
export function replaceWith(row: CloudRow): { data: AllData; settings: Settings } {
  return { data: row.data || {}, settings: row.settings || {} };
}

export function hasData(data: AllData): boolean {
  return Object.keys(data).some((k) => Array.isArray(data[k]) && data[k].length > 0);
}

export type LoginAction = 'push-new' | 'merge-push' | 'replace' | 'push' | 'nothing';

/** Decision table of the old syncOnLogin / pull. */
export function decide(row: CloudRow | null, firstHere: boolean, lastSync: number, dirty: boolean): LoginAction {
  if (!row) return 'push-new';
  const cloudTs = Date.parse(row.updated_at);
  if (firstHere) return 'merge-push';
  if (cloudTs > lastSync) return dirty ? 'merge-push' : 'replace';
  return dirty ? 'push' : 'nothing';
}
