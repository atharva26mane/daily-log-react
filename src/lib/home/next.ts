// Home "what's next": late to-dos, Next up card and Later today list.
// Ports the home-next block (old index.html ~2779-2876): nowMin, toMin, clock, inWords, items, what,
// nextCard, row and the list part of draw. DOM, click wiring and animation stay in Phase 4.
import type { CustomReminder, Todo } from '../storage/types';
import { keyToDate } from '../time/day';

/** Minutes of the day where 00:00-03:59 count as 1440+ (home-next `nowMin`). */
export function homeNowMin(now: Date): number {
  const m = now.getHours() * 60 + now.getMinutes();
  return m < 240 ? m + 1440 : m;
}

/** "HH:MM" -> day minutes (00:00-03:59 -> 1440+), null when it is not a clock time (home-next `toMin`). */
export function homeToMin(t: string | null | undefined): number | null {
  if (!/^\d{1,2}:\d{2}$/.test(t || '')) return null;
  const p = String(t).split(':');
  const m = +p[0] * 60 + +p[1];
  return m < 240 ? m + 1440 : m;
}

/** Day minutes -> "3:05 pm" (home-next `clock`). */
export function clock12(m: number | null): string {
  // Math.round(null) is 0 in the old code, so a missing time reads "12:00 am".
  const v = Math.round(Number(m)) % 1440;
  const h = Math.floor(v / 60);
  const mi = v % 60;
  return (h % 12 || 12) + ':' + String(mi).padStart(2, '0') + ' ' + (h < 12 ? 'am' : 'pm');
}

/** Minutes until -> "now" / "in 25 min" / "in 1 h 5 min" (home-next `inWords`). */
export function inWords(d: number): string {
  d = Math.round(d);
  if (d <= 0) return 'now';
  if (d < 60) return 'in ' + d + ' min';
  const h = Math.floor(d / 60);
  const r = d % 60;
  return 'in ' + h + ' h' + (r ? ' ' + r + ' min' : '');
}

/** The part of `__wp2ui.plan()` that Home reads (owned by the water plan port). */
export interface HomeWp2Plan {
  next?: { now?: boolean; at: number; ml: number; i: number } | null;
  slots?: Array<{ i: number; start: number; state: string; planned: number }>;
}

/** One item of `__bottlePace.homeItems()` (owned by the bottle pace port). */
export interface HomeBottleItem {
  kind: 'bottle';
  at: number;
  ml: number;
  due: boolean;
  by: string;
  size: number;
  /** "Drink to mark 2 by 11:30 am" (bottle steps). */
  what?: string;
  /** The line under it. */
  sub?: string;
}

export type HomeItem =
  | { kind: 'water'; at: number; ml: number; due?: boolean; first?: boolean }
  | HomeBottleItem
  | { kind: 'todo'; id: string; text: string; at: number | null }
  | { kind: 'rem'; text: string; at: number; why?: string };

export interface LateTodo {
  kind: 'todo';
  id: string;
  text: string;
  why: string;
}

export interface HomeItemsInput {
  now: Date;
  todayKey: string;
  todos: readonly Todo[] | undefined;
  /** `why`: the meal line of a meal-linked reminder ("After lunch · moved to 13:52"); its `time` is today's. */
  reminders: readonly (CustomReminder & { why?: string })[] | undefined;
  /** `__wp2ui.plan()` or null when the plan is off. */
  plan: HomeWp2Plan | null;
  /** `__bottlePace.homeItems()`; a non-empty list replaces the plan sips. */
  bottle: readonly HomeBottleItem[] | null;
}

export interface HomeItems {
  timed: HomeItem[];
  open: HomeItem[];
  late: LateTodo[];
  plan: HomeWp2Plan | null;
}

/** Everything still to come today, in time order (home-next `items`). */
export function homeItems(inp: HomeItemsInput): HomeItems {
  let out: HomeItem[] = [];
  const now = homeNowMin(inp.now);
  const key = inp.todayKey;
  let P = inp.plan;
  const BP = inp.bottle;
  if (BP && BP.length) {
    out = out.concat(BP);
    P = null;
  }
  if (P && P.next)
    out.push({ kind: 'water', at: P.next.now ? now : P.next.at, ml: P.next.ml, due: !!P.next.now, first: true });
  if (P && P.slots)
    P.slots
      .filter((s) => s.state !== 'past' && s.planned > 0 && !(P.next && P.next.i === s.i))
      .forEach((s) => out.push({ kind: 'water', at: s.start, ml: s.planned }));
  const late: LateTodo[] = [];
  (inp.todos || [])
    .filter((t) => t && !t.done && t.due && t.due <= key)
    .forEach((t) => {
      const m = homeToMin(t.time);
      if (t.due < key) late.push({ kind: 'todo', id: t.id, text: t.text, why: 'from an earlier day' });
      else if (m === null) out.push({ kind: 'todo', id: t.id, text: t.text, at: null });
      else if (m < now) late.push({ kind: 'todo', id: t.id, text: t.text, why: 'was due at ' + clock12(m) });
      else out.push({ kind: 'todo', id: t.id, text: t.text, at: m });
    });
  const dow = keyToDate(key).getDay(); // the weekday of the 4 AM day
  (inp.reminders || [])
    .filter((r) => r && r.on !== false && (!r.days || !r.days.length || r.days.indexOf(dow) >= 0))
    .forEach((r) => {
      const m = homeToMin(r.time);
      if (m !== null && m >= now)
        out.push(
          r.why
            ? { kind: 'rem', text: r.label || 'Reminder', at: m, why: r.why }
            : { kind: 'rem', text: r.label || 'Reminder', at: m },
        );
    });
  const timed = out
    .filter((x) => x.at !== null)
    .sort((a, b) => (a.at as number) - (b.at as number) || (a.kind === 'water' ? -1 : 1));
  const open = out.filter((x) => x.at === null);
  return { timed, open, late, plan: P };
}

/** Text of an item (home-next `what`). `bottleLabel` is `__bottlePace.label`. */
export function itemText(x: HomeItem, bottleLabel?: (ml: number) => string): string {
  if (x.kind === 'water') return 'drink ' + x.ml + ' ml';
  if (x.kind === 'bottle') return x.what || (bottleLabel ? bottleLabel(x.ml) : x.ml + ' ml');
  return x.text;
}

export type NextAction =
  | { act: 'log'; label: string; ml: number }
  | { act: 'bstep'; label: 'Done' }
  | { act: 'water'; label: 'Water plan' | 'Bottle plan' }
  | { act: 'done'; label: 'Mark done'; id: string }
  | { act: 'todos'; label: 'To-do list' };

export interface NextCard {
  /** "Due now" or "11:00 am". */
  time: string;
  /** "in 42 min", null when due. */
  inText: string | null;
  what: string;
  sub: string;
  actions: NextAction[];
}

/** The Next up card (home-next `nextCard`). `sipText` is `__wp.sipText`. */
export function nextCard(
  x: HomeItem,
  now: Date,
  opts: { sipText?: (ml: number) => string; bottleLabel?: (ml: number) => string } = {},
): NextCard {
  const nowM = homeNowMin(now);
  const due = (x.kind === 'water' || x.kind === 'bottle') && !!x.due;
  // OLD-BUG: an untimed to-do as the first item has at = null, so it reads "12:00 am" and "now".
  const at = x.at;
  const card: NextCard = {
    time: due ? 'Due now' : clock12(at),
    inText: due ? null : inWords(Number(at) - nowM),
    what: itemText(x, opts.bottleLabel),
    sub: '',
    actions: [],
  };
  if (x.kind === 'bottle') {
    card.sub = 'From your ' + x.size + ' ml bottle. Finish by ' + x.by;
    card.actions = [
      { act: 'bstep', label: 'Done' },
      { act: 'water', label: 'Bottle plan' },
    ];
  } else if (x.kind === 'water') {
    let c = '';
    try {
      c = opts.sipText ? opts.sipText(x.ml) : '';
    } catch {
      c = '';
    }
    card.sub = c ? c.charAt(0).toUpperCase() + c.slice(1) : 'From your water plan';
    card.actions = [
      { act: 'log', label: 'Log ' + x.ml + ' ml', ml: x.ml },
      { act: 'water', label: 'Water plan' },
    ];
  } else if (x.kind === 'todo') {
    card.sub = 'To-do';
    card.actions = [
      { act: 'done', label: 'Mark done', id: x.id },
      { act: 'todos', label: 'To-do list' },
    ];
  } else card.sub = 'Reminder';
  return card;
}

export interface LaterRow {
  time: string;
  text: string;
  small: 'To-do' | 'Water plan' | 'Bottle' | 'Reminder';
  icon: 'tick' | 'drop' | 'bell';
  /** Set for to-do rows (they get a tick button). */
  id?: string;
}

/** A row of Later today (home-next `row`). */
export function laterRow(x: HomeItem, bottleLabel?: (ml: number) => string): LaterRow {
  const time = x.at === null ? 'any time' : clock12(x.at);
  if (x.kind === 'todo') return { time, text: x.text, small: 'To-do', icon: 'tick', id: x.id };
  return {
    time,
    text: itemText(x, bottleLabel),
    small: x.kind === 'water' ? 'Water plan' : x.kind === 'bottle' ? 'Bottle' : 'Reminder',
    icon: x.kind === 'water' || x.kind === 'bottle' ? 'drop' : 'bell',
  };
}

export const ALL_SET = { what: 'All set', sub: 'Nothing else is planned for today.' } as const;

export interface HomeView {
  late: LateTodo[];
  /** null -> show ALL_SET. */
  first: HomeItem | null;
  /** Up to 8 Later today rows. */
  later: HomeItem[];
  /** Show the "See the whole day" button. */
  more: boolean;
}

/** What Home shows below the greeting (list part of home-next `draw`). */
export function homeView(I: HomeItems): HomeView {
  const first = I.timed[0] || I.open[0] || null;
  const rest = I.timed.concat(I.open).filter((x) => x !== first);
  // Water lives on the Water tab, so here only the next two sips show.
  let sips = 0;
  const show = rest.filter((x) => (x.kind !== 'water' && x.kind !== 'bottle') || ++sips <= 2);
  return {
    late: I.late,
    first,
    later: show.slice(0, 8),
    more: show.length > 0 && rest.length > Math.min(show.length, 8),
  };
}
