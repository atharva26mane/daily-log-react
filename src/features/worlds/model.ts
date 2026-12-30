// The live numbers and actions of a world, all from the one store (docs/LIVE-UPDATES.md).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { haptic, pop } from '../../components/kit';
import { categoryState } from '../../lib/categories/categories';
import { FALLBACK_CAT_COLOR } from '../../lib/categories/base';
import { homeGreeting } from '../../lib/home/greeting';
import { heroPart } from '../../lib/home/hero';
import { todayWater } from '../../lib/home/inputs';
import { homeLayout } from '../../lib/home/layout';
import { clock12 } from '../../lib/home/next';
import { todoRows, weekDays, type NextButton, type NextCardP2, type TodoRow } from '../../lib/home/p2';
import { proverbFor } from '../../lib/home/proverb';
import { HOME_REDRAW_MS } from '../../lib/home/tabs';
import { worldOf } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Entry, Settings } from '../../lib/storage/types';
import { getTodayKey, sortEntries } from '../../lib/time/day';
import { dayEntries, extractWaterMl } from '../../lib/water/amount';
import { showHistoryDay } from '../history/showDay';
// the inner file: the to-dos' index brings the sheets, which would make the chunks circular
import { doubleTap, openTodos, swipeEdit, tickTodo } from '../todos/model';
import { addQuickWater, deleteById, openEdit, sparkleWatch } from '../today/actions';
import { useHomeBus, useNow } from '../today/homeBus';
import { computeNext } from '../today/HomeNext';
import { tooSoon } from '../today/tapOnce';
import { bottleStepDrank, bottleUndo } from '../water/actions';
import { MAX_ENTRIES, type WorldActions, type WorldModel, type WorldNext, type WorldWeather } from './types';

const fmt = (n: number) => Math.round(n).toLocaleString('en-IN');

/** Weather sky kinds (body[data-wx]) as the worlds draw them. */
export function worldWeather(kind: string | undefined): WorldWeather {
  if (!kind) return null;
  if (/storm|thunder/.test(kind)) return 'storm';
  if (/rain|drizzle/.test(kind)) return 'rain';
  if (/snow/.test(kind)) return 'snow';
  if (/fog|mist/.test(kind)) return 'fog';
  if (/cloud|overcast/.test(kind)) return 'cloud';
  return null;
}

/**
 * When an entry was added (ms). Its id starts with that time ("1766567400000-x1y2z"); a finished bottle's parts carry
 * their drinking time in createdAt, which is earlier. Entries with neither: 0.
 */
function addedAt(e: Entry): number {
  const id = /^(\d{13})\b/.exec(String(e.id));
  return (id && Number(id[1])) || Number(e.createdAt) || 0;
}

/** The water entry added last that holds an amount (what "undo" takes back), whatever time was typed on it. */
export function lastWater(list: readonly Entry[]): Entry | null {
  let best: Entry | null = null;
  let at = -1;
  for (const e of list) {
    if (!e || e.cat !== 'water') continue;
    const t = addedAt(e);
    if (t < at || !(extractWaterMl(e.text, store.settings) > 0)) continue;
    best = e;
    at = t;
  }
  return best;
}

/** Was this entry logged by "Finish bottle"? Its parts were one tap, so undo takes them back together. */
export function isBottlePart(e: Entry, last: Settings['bottleLast'], key: string): boolean {
  const id = String(e.id);
  // a sip ("-bs") is never a bottle part, even if its id were listed
  return !!last && last.key === key && /^\d+-b\d/.test(id) && !/-bs/.test(id) && (last.ids || []).includes(e.id);
}

/** "8:15 am" from the entry's time; from when it was saved when that is no clock time; else ''. */
export function entryTime(e: Pick<Entry, 'time' | 'createdAt'>): string {
  const p = /^(\d{1,2}):(\d{2})$/.exec(String(e.time ?? ''));
  if (p && +p[1] < 24 && +p[2] < 60) return clock12(+p[1] * 60 + +p[2]);
  const ms = Number(e.createdAt);
  if (!(ms > 1e12)) return '';
  const d = new Date(ms);
  return isNaN(d.getTime()) ? '' : clock12(d.getHours() * 60 + d.getMinutes());
}

/** A tick belongs to the 4 AM day: done at 11 pm still shows as done at 1 am, and is gone after 4 am. */
const doneDay = (ms: number) => getTodayKey(new Date(ms));

/**
 * The to-do rows while a tick is still settling: the same rows in the same places, each as it is now. A row deleted
 * or moved to another day goes at once, a new to-do shows at once. `known` = every to-do there was at the tick.
 */
export function heldRows(
  ids: readonly string[],
  known: ReadonlySet<string>,
  live: readonly TodoRow[],
  todos: Settings['todos'],
  now: Date,
): TodoRow[] {
  const out: TodoRow[] = [];
  ids.forEach((id) => {
    const t = (Array.isArray(todos) ? todos : []).find((x) => x && String(x.id) === id);
    const row = t && todoRows([t], now, doneDay)?.rows[0];
    if (row) out.push(row);
  });
  return out.concat(live.filter((r) => !known.has(r.id)));
}

const subscribeWx = (f: () => void) => {
  const mo = new MutationObserver(f);
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-wx'] });
  return () => mo.disconnect();
};
/** The weather sky is a mark on the page, not in the store: follow the mark itself. */
const useWeather = () => useSyncExternalStore(subscribeWx, () => document.body.dataset.wx || '');

function safeNext(now: Date): NextCardP2 | null {
  try {
    return computeNext(now);
  } catch {
    return null;
  }
}

/** Share of the goal, safe for any goal. */
export function share(ml: number, goal: number): number {
  const f = ml / Math.max(1, goal);
  return isFinite(f) ? Math.max(0, Math.min(1, f)) : 0;
}

/** How long a ticked to-do stays in its place. */
export const HOLD_MS = 700;

export function useWorld(): { m: WorldModel; a: WorldActions } {
  const { data, settings } = useStore();
  const bus = useHomeBus();
  useNow(HOME_REDRAW_MS);
  const wx = useWeather();
  const [, force] = useState(0);
  // a finished to-do stays where it is, ticked, for a moment before the lists move on (as on the previous Home)
  const heldTodos = useRef<{ ids: string[]; known: Set<string> } | null>(null);
  // and the Next card with it, until anything else changes
  const heldNext = useRef<{ card: NextCardP2 | null; v: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const hold = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      heldTodos.current = null;
      heldNext.current = null;
      force((n) => n + 1);
    }, HOLD_MS);
  };

  const now = new Date();
  const key = getTodayKey(now);
  const goal = Math.max(1, Math.round(store.waterTarget) || 1);
  const ml = todayWater(data, now);
  const left = Math.max(0, goal - ml);
  const entries = dayEntries(data, key);
  const cats = categoryState(settings);
  const sorted = sortEntries(entries);
  const todos = todoRows(settings.todos, now, doneDay);
  const held = heldTodos.current;
  const rows = held ? heldRows(held.ids, held.known, todos?.rows || [], settings.todos, now) : todos?.rows || [];
  const layout = homeLayout(settings);

  const a: WorldActions = {
    addWater: (n) => {
      haptic('success');
      addQuickWater(n);
    },
    undoWater: () => {
      // a second tap at once must not take back a second entry
      if (doubleTap('undo:water')) return;
      const k = getTodayKey();
      const e = lastWater(dayEntries(store.data, k));
      if (!e) return;
      haptic('tap');
      if (isBottlePart(e, store.settings.bottleLast, k)) bottleUndo();
      else deleteById(e.id, k);
    },
    tickTodo: (id, el) => {
      if (doubleTap('tick:' + id)) return;
      // a tap on a .td-check already sparkles (onTdCheckCapture on the today page)
      if (!el?.closest('.td-check')) {
        const r = el?.getBoundingClientRect();
        sparkleWatch(id, r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
      }
      haptic('success');
      heldTodos.current = {
        ids: rows.map((t) => t.id),
        known: new Set((store.settings.todos || []).map((t) => String(t?.id))),
      };
      tickTodo(id);
      hold();
      force((n) => n + 1);
    },
    editTodo: (id) => swipeEdit(id),
    openTodos: () => openTodos(),
    editEntry: (id) => openEdit(id),
    openToday: () => showHistoryDay(getTodayKey()),
    openDay: (k) => showHistoryDay(k),
    openWater: () => ui.setTab('water'),
    say: (text) => {
      const t = text.trim();
      if (t) ui.open('ai', { send: t });
      else ui.open('ai');
    },
    speak: () => ui.open('ai', { mic: true }),
    openUpdates: () => ui.open('snippets', 'updates'),
  };

  const card = heldNext.current?.v === store.getVersion() ? heldNext.current.card : safeNext(now);
  const act = (b: NextButton) => (el: HTMLElement) => {
    // the same double-tap guard as the Home Next card (HomeNext.tsx)
    if ((b.act === 'log' || b.act === 'done' || b.act === 'bstep') && tooSoon(el)) return;
    if (b.act === 'log' || b.act === 'done' || b.act === 'bstep') pop(el);
    if (b.act === 'log') {
      if (b.ml && b.ml > 0) a.addWater(b.ml);
    } else if (b.act === 'bstep') {
      haptic('success');
      bottleStepDrank();
    } else if (b.act === 'done' && b.id) {
      // a second tap on the same card must not open the to-do again
      const t = (store.settings.todos || []).find((x) => x && String(x.id) === String(b.id));
      if (!t || t.done) return;
      a.tickTodo(String(b.id), el);
      heldNext.current = { card, v: store.getVersion() };
    } else if (b.act === 'todos') openTodos();
    else if (b.act === 'rems') ui.open('reminders');
    else ui.setTab('water');
  };
  const next: WorldNext | null = card
    ? {
        when: card.when,
        what: card.what,
        sub: card.sub,
        kind:
          card.primary?.act === 'log'
            ? 'water'
            : card.primary?.act === 'bstep'
              ? 'bottle'
              : card.primary?.act === 'done'
                ? 'todo'
                : 'other',
        primary: card.primary ? { label: card.primary.label, run: act(card.primary) } : null,
        secondary: { label: card.ghost.label, run: act(card.ghost) },
      }
    : null;

  const m: WorldModel = {
    world: worldOf(lsGet(KEYS.theme)),
    now,
    part: heroPart(now),
    weather: worldWeather(wx),
    greeting: homeGreeting(now),
    name: String(settings.name || '').trim(),
    date: now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''),
    proverb: proverbFor(now.getTime()),
    bell: bus.bell,
    water: {
      ml,
      goal,
      left,
      f: share(ml, goal),
      reached: ml >= goal,
      text: fmt(ml),
      goalText: fmt(goal),
      leftText: ml >= goal ? 'Goal reached' : fmt(left) + ' ml to go',
      canUndo: !!lastWater(entries),
    },
    next,
    todos: { rows, seeAll: todos?.seeAll || 'See all' },
    day: {
      rows: sorted.slice(-MAX_ENTRIES).map((e) => ({
        id: e.id,
        time: entryTime(e),
        text: String(e.text ?? ''),
        cat: e.cat,
        color: (Object.hasOwn(cats.colors, e.cat) && cats.colors[e.cat]) || FALLBACK_CAT_COLOR,
      })),
      earlier: Math.max(0, sorted.length - MAX_ENTRIES),
    },
    week: weekDays(data, now, goal).map((d) => ({
      key: d.key,
      name: d.name,
      date: d.date,
      p: d.p,
      reached: d.p >= 1,
      today: d.today,
      future: d.future,
      label: d.label,
    })),
    show: (id) => !layout.hidden.includes(id),
  };
  return { m, a };
}
