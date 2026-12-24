// Home built from the design kit (old repo PR #15, "Phase 2: Home built from the design kit", index.html at 87fa6e1,
// block home-next ~2816-2960 and home-p2). Pure parts: greeting, the first glass / next glass fallback of Next up,
// the Next up card, Today's to-dos rows, the week strip days and the check-in card. The old `items()` is homeItems().
import { cards as checkinCards } from '../checkins/cards';
import { ckEnabled, slotNow, type Slot } from '../checkins/slots';
import type { CrabPlan } from '../forest/crab';
import type { AllData, Settings, Todo } from '../storage/types';
import { getTodayKey, shiftDateKey } from '../time/day';
import { dayEntries, getWaterTotal } from '../water/amount';
import { clock12, homeNowMin, homeToMin, inWords, type HomeItem, type HomeItems } from './next';

/** Sentence case greeting on the scene card (p2 `greet`). */
export function homeGreetingP2(now: Date): string {
  const h = now.getHours();
  return h < 4
    ? 'Good night'
    : h < 12
      ? 'Good morning'
      : h < 17
        ? 'Good afternoon'
        : h < 21
          ? 'Good evening'
          : 'Good night';
}

export const cap = (s: string | null | undefined): string => {
  const t = String(s || '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

/** The fallback water item (p2 `fallbackSip`): the first glass of the morning, or a next glass while the goal is open. */
export interface FallbackSip {
  kind: 'water';
  at: number;
  ml: number;
  due: boolean;
  plan?: boolean;
  firstGlass?: boolean;
  glass?: boolean;
}

/** A Next up item: one of homeItems() or the fallback glass. */
export type NextItem = HomeItem | FallbackSip;

export interface FallbackInput {
  now: Date;
  /** Today's water so far (ml). */
  waterTotal: number;
  /** WATER_TARGET_ML. */
  goal: number;
  settings: Settings;
  /** The v1 water plan (`__wp.on()`, `__wp.today().L`), see home/inputs crabPlan. */
  v1: CrabPlan | null;
  /** Glass size (waterUnits().glass). */
  glass: number;
}

/**
 * With no water plan for today, the first glass of the morning is still due now (the old "Good morning" card's job),
 * and while today's goal is not met there is always a next glass. So "All set" only shows when nothing is left.
 */
export function fallbackSip(I: Pick<HomeItems, 'timed' | 'open'>, inp: FallbackInput): FallbackSip | null {
  try {
    const tot = inp.waterTotal;
    const goal = inp.goal;
    if (tot >= goal) return null;
    const pr = (inp.settings.profile || {}) as { wake?: string; bed?: string };
    const now = homeNowMin(inp.now);
    const wake = homeToMin(pr.wake) || 390;
    const bed = homeToMin(pr.bed) || 1380;
    if (now < wake - 30 || now > bed) return null;
    let ml = 250;
    try {
      const L = inp.v1;
      if (L && L.on) {
        const s = L.due || L.next;
        if (s && s.amt > 0)
          return {
            kind: 'water',
            at: L.due ? now : Math.max(now, Math.round(s.at)),
            ml: s.amt,
            due: !!L.due,
            plan: true,
          };
      }
    } catch {
      /* ignore, like the old try */
    }
    if (inp.glass > 0) ml = inp.glass;
    if (tot === 0 && now < 12 * 60) return { kind: 'water', at: now, ml, due: true, firstGlass: true };
    if (!I.timed.length && !I.open.length) return { kind: 'water', at: now, ml, due: true, glass: true };
  } catch {
    /* ignore */
  }
  return null;
}

/** p2 `draw`: the first item, or the fallback glass when nothing is due yet and the glass comes first. */
export function pickNext(I: Pick<HomeItems, 'timed' | 'open'>, fb: FallbackSip | null): NextItem | null {
  // an open bottle drives Next up: no extra glass next to its steps
  if (I.timed.some((x) => x.kind === 'bottle')) fb = null;
  let first: NextItem | null = I.timed[0] || I.open[0] || null;
  const due = first && 'due' in first ? !!first.due : false;
  if (!first || !due) {
    // `fb.at <= first.at`: an untimed to-do has at null, which the old code compared as 0
    if (fb && (fb.due || !first || fb.at <= Number(first.at))) first = fb;
  }
  return first;
}

/** Text of a Next up item (p2 `what`). */
export function nextWhat(x: NextItem, bottleLabel?: (ml: number) => string): string {
  if (x.kind === 'water') return 'Drink ' + x.ml + ' ml';
  if (x.kind === 'bottle') return x.what || cap(bottleLabel ? bottleLabel(x.ml) : x.ml + ' ml');
  return x.text;
}

export type NextAct = 'log' | 'bstep' | 'done' | 'water' | 'todos' | 'rems';
export interface NextButton {
  act: NextAct;
  label: string;
  icon?: 'check' | 'drop';
  ml?: number;
  id?: string;
}
export interface NextCardP2 {
  /** "Due now", "Any time today" (a to-do with no time) or "11:00 am, in 42 min". */
  when: string;
  icon: 'list' | 'bell' | 'drop';
  /** Icon colour token. */
  color: string;
  what: string;
  sub: string;
  /** The one filled button (none for a reminder). */
  primary: NextButton | null;
  ghost: NextButton;
}

/** The Next up card (p2 `nextCard`). `sipText` is `__wp.sipText`. */
export function nextCardP2(
  x: NextItem,
  now: Date,
  opts: { sipText?: (ml: number) => string; bottleLabel?: (ml: number) => string } = {},
): NextCardP2 {
  const nowM = homeNowMin(now);
  const due = (x.kind === 'water' || x.kind === 'bottle') && !!x.due;
  // a to-do with no time has at = null (the old page read "12:00 am, now")
  const when = due ? 'Due now' : x.at === null ? 'Any time today' : clock12(x.at) + ', ' + inWords(Number(x.at) - nowM);
  const icon = x.kind === 'todo' ? 'list' : x.kind === 'rem' ? 'bell' : 'drop';
  const color = x.kind === 'todo' ? 'var(--accent)' : x.kind === 'rem' ? 'var(--cat-meds)' : 'var(--cat-water)';
  const card: NextCardP2 = {
    when,
    icon,
    color,
    what: nextWhat(x, opts.bottleLabel),
    sub: '',
    primary: null,
    ghost: { act: 'water', label: 'Water plan' },
  };
  if (x.kind === 'bottle') {
    card.sub = x.sub || 'From your ' + x.size + ' ml bottle. Finish by ' + x.by;
    card.primary = { act: 'bstep', label: 'Drank it', icon: 'drop', ml: x.ml };
    card.ghost = { act: 'water', label: 'Bottle plan' };
  } else if (x.kind === 'water') {
    let c = '';
    try {
      c = opts.sipText ? opts.sipText(x.ml) : '';
    } catch {
      c = '';
    }
    const f = x as FallbackSip;
    card.sub = f.firstGlass
      ? 'Your first glass of the day'
      : f.glass
        ? 'A glass of water'
        : c
          ? cap(c)
          : 'From your water plan';
    card.primary = { act: 'log', label: 'Drank it', icon: 'drop', ml: x.ml };
    card.ghost = { act: 'water', label: 'Water plan' };
  } else if (x.kind === 'todo') {
    card.sub = 'To-do';
    card.primary = { act: 'done', label: 'Mark done', icon: 'check', id: x.id };
    card.ghost = { act: 'todos', label: 'To-do list' };
  } else {
    card.sub = (x.kind === 'rem' && x.why) || 'Reminder';
    card.ghost = { act: 'rems', label: 'Reminders' };
  }
  return card;
}

/** Next up with nothing left (p2 `setCard`). */
export const ALL_SET_P2 = { what: 'All set', sub: 'Nothing else is planned for today.' } as const;

// ---------- Today's to-dos ----------

export interface TodoRow {
  id: string;
  text: string;
  done: boolean;
  late: boolean;
  sub: string;
  /** "11:00 am", null when the to-do has no time. */
  time: string | null;
}
export interface TodoRows {
  rows: TodoRow[];
  /** "See all" or "See all 9". */
  seeAll: string;
}

/** Calendar date of a ms time (the old `dk`, not the 4 AM day). */
function calKey(ms: number): string {
  const d = new Date(ms);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/**
 * Today's to-dos (p2 `drawTodos`): open ones (earlier days first, then by time), then the ones done today.
 * Six open at most, and two done ones when there is room. Null when there is nothing to show.
 * `dayOf`: which day a tick belongs to (the previous Home uses the calendar date, the worlds the 4 AM day).
 */
export function todoRows(
  todos: readonly Todo[] | undefined,
  now: Date,
  dayOf: (ms: number) => string = calKey,
): TodoRows | null {
  const key = getTodayKey(now);
  let all: Todo[] = [];
  try {
    all = (todos || []).filter((t) => t && t.due && t.due <= key);
  } catch {
    all = [];
  }
  const nowM = homeNowMin(now);
  const tk = (t: Todo) => t.time || '99';
  const ord = (a: Todo, b: Todo) =>
    (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || (tk(a) < tk(b) ? -1 : tk(a) > tk(b) ? 1 : 0);
  const open = all.filter((t) => !t.done).sort(ord);
  const done = all.filter((t) => t.done && t.doneAt && dayOf(t.doneAt) === dayOf(now.getTime()));
  if (!open.length && !done.length) return null;
  const list = open.slice(0, 6).concat(done.slice(0, open.length >= 6 ? 0 : 2));
  const rows = list.map((t): TodoRow => {
    const m = homeToMin(t.time);
    const late = !t.done && (t.due < key || (m !== null && m < nowM));
    const sub = t.done
      ? 'Done'
      : t.due < key
        ? 'Overdue, from an earlier day'
        : late
          ? 'Overdue, was due at ' + clock12(m)
          : t.daily
            ? 'Every day'
            : 'To-do';
    return { id: String(t.id), text: t.text, done: !!t.done, late, sub, time: m !== null ? clock12(m) : null };
  });
  const more = open.length + done.length - rows.length;
  return { rows, seeAll: more > 0 ? 'See all ' + (open.length + done.length) : 'See all' };
}

// ---------- week strip ----------

export interface HomeWeekDay {
  key: string;
  name: string;
  date: number;
  /** Share of the water goal, 0..1. */
  p: number;
  today: boolean;
  future: boolean;
  label: string;
  /** Blue ring until the goal is met (then the kit ring is green). */
  water: boolean;
}

/** Monday to Sunday of this week, a water goal ring per day (p2 `drawWeek`). */
export function weekDays(data: AllData, now: Date, goal: number): HomeWeekDay[] {
  const key = getTodayKey(now);
  const d0 = new Date(key + 'T12:00:00');
  const mon = shiftDateKey(key, -((d0.getDay() + 6) % 7));
  const out: HomeWeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const k = shiftDateKey(mon, i);
    const dt = new Date(k + 'T12:00:00');
    const ml = k > key ? 0 : getWaterTotal(dayEntries(data, k));
    const p = Math.min(1, ml / goal);
    out.push({
      key: k,
      name: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
      date: dt.getDate(),
      p,
      today: k === key,
      future: k > key,
      label: dt.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + ', ' + ml + ' ml',
      water: p < 1,
    });
  }
  return out;
}

// ---------- check-in card ----------

export const CHECKIN_CARD: Record<Slot, [string, 'sun' | 'bowl' | 'moon']> = {
  wake: ['Morning check-in', 'sun'],
  breakfast: ['Before breakfast', 'bowl'],
  lunch: ['Before lunch', 'bowl'],
  dinner: ['Before dinner', 'bowl'],
  sleep: ['Before sleep', 'moon'],
};

export interface CheckinCardP2 {
  slot: Slot;
  title: string;
  icon: 'sun' | 'bowl' | 'moon' | 'check-circle';
  sub: string;
}

/**
 * The check-in that is open now, as a card on Home (p2 `drawCheckin`). Only with check-ins on, after onboarding,
 * with the dynamic water plan on and not skipped for today (`dl_wp2_ci_skip`).
 */
export function checkinCard(
  settings: Settings,
  data: AllData,
  now: Date,
  o: { wp2On: boolean; ciSkip: string | null },
): CheckinCardP2 | null {
  let slot: Slot | null = null;
  try {
    if (ckEnabled(settings) && settings.onboarded && o.wp2On && o.ciSkip !== getTodayKey(now))
      slot = slotNow(settings, now);
  } catch {
    slot = null;
  }
  if (!slot) return null;
  let n = 0;
  try {
    n = (checkinCards(slot, settings, data, now) || []).length;
  } catch {
    n = 0;
  }
  const T = CHECKIN_CARD[slot] || ['Check-in', 'check-circle'];
  return {
    slot,
    title: T[0],
    icon: T[1],
    sub: n
      ? n + (n === 1 ? ' quick question' : ' quick questions') + '. Swipe a card to skip it.'
      : 'A few quick questions',
  };
}
