// The live numbers and actions of a world, all from the one store (docs/LIVE-UPDATES.md).
import { useRef, useState } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { haptic, pop } from '../../components/kit';
import { categoryState } from '../../lib/categories/categories';
import { FALLBACK_CAT_COLOR } from '../../lib/categories/base';
import { homeGreeting } from '../../lib/home/greeting';
import { heroPart } from '../../lib/home/hero';
import { todayWater } from '../../lib/home/inputs';
import { homeLayout } from '../../lib/home/layout';
import { clock12, homeToMin } from '../../lib/home/next';
import { todoRows, weekDays, type NextButton, type NextCardP2, type TodoRows } from '../../lib/home/p2';
import { proverbFor } from '../../lib/home/proverb';
import { HOME_REDRAW_MS } from '../../lib/home/tabs';
import { worldOf } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { store } from '../../lib/storage/store';
import type { Entry } from '../../lib/storage/types';
import { getTodayKey, sortEntries } from '../../lib/time/day';
import { dayEntries, extractWaterMl } from '../../lib/water/amount';
import { showHistoryDay } from '../history/showDay';
import { openTodos, swipeEdit, tickTodo } from '../todos';
import { addQuickWater, deleteById, openEdit, sparkleWatch } from '../today/actions';
import { useHomeBus, useNow } from '../today/homeBus';
import { computeNext } from '../today/HomeNext';
import { bottleStepDrank } from '../water/actions';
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

/** The last water entry of today that holds an amount (what "undo" takes back). */
export function lastWater(list: readonly Entry[]): Entry | null {
  let best: Entry | null = null;
  for (const e of list)
    if (e.cat === 'water' && extractWaterMl(e.text) > 0 && (!best || (e.createdAt || 0) >= (best.createdAt || 0)))
      best = e;
  return best;
}

/** Share of the goal, safe for any goal. */
export function share(ml: number, goal: number): number {
  const f = ml / Math.max(1, goal);
  return isFinite(f) ? Math.max(0, Math.min(1, f)) : 0;
}

export function useWorld(): { m: WorldModel; a: WorldActions } {
  const { data, settings } = useStore();
  const bus = useHomeBus();
  useNow(HOME_REDRAW_MS);
  const [, force] = useState(0);
  // a finished to-do stays where it is, ticked, for a moment before the lists move on (as on the previous Home)
  const heldTodos = useRef<TodoRows | null | undefined>(undefined);
  const heldNext = useRef<NextCardP2 | null | undefined>(undefined);
  const release = () => {
    heldTodos.current = undefined;
    heldNext.current = undefined;
    force((n) => n + 1);
  };
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hold = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(release, 700);
  };

  const now = new Date();
  const key = getTodayKey(now);
  const goal = Math.max(1, Math.round(store.waterTarget) || 1);
  const ml = todayWater(data, now);
  const left = Math.max(0, goal - ml);
  const entries = dayEntries(data, key);
  const cats = categoryState(settings);
  const sorted = sortEntries(entries);
  const liveTodos = todoRows(settings.todos, now);
  const todos = heldTodos.current !== undefined ? heldTodos.current : liveTodos;
  const layout = homeLayout(settings);

  const a: WorldActions = {
    addWater: (n) => {
      haptic('success');
      addQuickWater(n);
    },
    undoWater: () => {
      const e = lastWater(dayEntries(store.data, getTodayKey()));
      if (!e) return;
      haptic('tap');
      deleteById(e.id);
    },
    tickTodo: (id, el) => {
      const r = el?.getBoundingClientRect();
      sparkleWatch(id, r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
      haptic('success');
      heldTodos.current = todos
        ? { ...todos, rows: todos.rows.map((t) => (t.id === id ? { ...t, done: !t.done, late: false } : t)) }
        : todos;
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

  const card = heldNext.current !== undefined ? heldNext.current : computeNext(now);
  const act = (b: NextButton) => (el: HTMLElement) => {
    if (b.act === 'log' || b.act === 'done' || b.act === 'bstep') pop(el);
    if (b.act === 'log') {
      if (b.ml && b.ml > 0) a.addWater(b.ml);
    } else if (b.act === 'bstep') {
      haptic('success');
      bottleStepDrank();
    } else if (b.act === 'done' && b.id) {
      heldNext.current = card;
      a.tickTodo(String(b.id), el);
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
    weather: worldWeather(document.body.dataset.wx),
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
    todos: { rows: todos?.rows || [], seeAll: todos?.seeAll || 'See all' },
    day: {
      rows: sorted.slice(-MAX_ENTRIES).map((e) => ({
        id: e.id,
        time: clock12(homeToMin(e.time)),
        text: e.text,
        cat: e.cat,
        color: cats.colors[e.cat] || FALLBACK_CAT_COLOR,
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
