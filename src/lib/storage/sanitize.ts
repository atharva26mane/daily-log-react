// Drops the broken items that would crash a screen or a reminder (bad sync row, hand-edited backup).
// Valid items and unknown extra fields are kept as they are; with nothing broken the same object comes back.
import type { AllData, Settings } from './types';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';
/** A time that may be left out: missing, or a string. */
const optStr = (v: unknown) => v == null || str(v);

/** The list without what `ok` refuses (`fix` may repair an item); the same list when nothing changed. */
function clean(list: unknown[], ok: (o: Obj) => boolean, fix: (o: Obj) => Obj = (o) => o): unknown[] {
  let changed = false;
  const out: unknown[] = [];
  for (const item of list) {
    if (!isObj(item) || !ok(item)) {
      changed = true;
      continue;
    }
    const next = fix(item);
    if (next !== item) changed = true;
    out.push(next);
  }
  return changed ? out : list;
}

const fixEntry = (e: Obj): Obj =>
  str(e.text) && str(e.time)
    ? e
    : { ...e, text: str(e.text) ? e.text : String(e.text ?? ''), time: str(e.time) ? e.time : '00:00' };

export function sanitizeData(data: unknown): AllData {
  if (!isObj(data)) return {};
  let changed = false;
  const out: Obj = {};
  for (const [day, list] of Object.entries(data)) {
    if (!Array.isArray(list)) {
      changed = true;
      continue;
    }
    // an entry is the person's log: only non-objects go, a broken time or text is repaired
    const next = clean(list, () => true, fixEntry);
    if (next !== list) changed = true;
    out[day] = next;
  }
  return (changed ? out : data) as AllData;
}

const fixPlan = (p: Obj): Obj => {
  const steps = clean(p.steps as unknown[], (s) => str(s.text));
  return steps === p.steps ? p : { ...p, steps };
};

const fixCounter = (c: Obj): Obj => {
  const list = c.marks as unknown[];
  let marks = clean(
    list,
    (m) => str(m.id) && str(m.label),
    (m) => ([0, 1, 2, 3].includes(m.tone as number) ? m : { ...m, tone: 0 }),
  );
  if (marks === list && (c.look === 'slate' || c.look === 'tune')) return c;
  marks = marks.slice();
  return { ...c, marks, look: c.look === 'tune' ? 'tune' : 'slate' };
};

const LISTS: Record<string, [(o: Obj) => boolean, ((o: Obj) => Obj)?]> = {
  todos: [(t) => str(t.text) && str(t.due) && !!t.due && optStr(t.time)],
  todoDaily: [(t) => str(t.text) && optStr(t.time)],
  plans: [(p) => str(p.title) && Array.isArray(p.steps), fixPlan],
  catCustom: [
    (c) => str(c.name) && !!c.name.trim(),
    (c) => (c.keywords == null || Array.isArray(c.keywords) ? c : { ...c, keywords: [] }),
  ],
  counters: [(c) => str(c.id) && str(c.name) && Array.isArray(c.marks), fixCounter],
};

/** Counter taps by day: broken taps and days go. */
function cleanCountLog(log: unknown): unknown {
  if (!isObj(log)) return undefined;
  let changed = false;
  const out: Obj = {};
  for (const [day, list] of Object.entries(log)) {
    const next = Array.isArray(list)
      ? clean(list, (t) => str(t.i) && str(t.c) && str(t.m) && Number.isFinite(t.t))
      : null;
    if (next !== list) changed = true;
    if (next && (next === list || next.length)) out[day] = next;
  }
  return changed ? out : log;
}

export function sanitizeSettings(settings: unknown): Settings {
  if (!isObj(settings)) return {};
  const out: Obj = { ...settings };
  let changed = false;
  const put = (key: string, value: unknown) => {
    if (value === out[key]) return;
    changed = true;
    if (value === undefined) delete out[key];
    else out[key] = value;
  };
  for (const [key, [ok, fix]] of Object.entries(LISTS)) {
    const v = out[key];
    if (v == null) continue;
    put(key, Array.isArray(v) ? clean(v, ok, fix) : undefined);
  }
  if (out.countLog != null) put('countLog', cleanCountLog(out.countLog));
  if (out.name != null && !str(out.name)) put('name', undefined);
  const rem = out.reminders;
  if (isObj(rem) && rem.custom != null) {
    const custom = Array.isArray(rem.custom) ? clean(rem.custom, (r) => str(r.time) && optStr(r.label)) : undefined;
    if (custom !== rem.custom) put('reminders', { ...rem, custom });
  }
  return (changed ? out : settings) as Settings;
}
