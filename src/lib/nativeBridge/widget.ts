// Home-screen widget bridge (WidgetBridge plugin), the page side. Ports `summary`, `push` (only when changed),
// `takeWater` and the timers of the old widget block (old index.html ~13600-13666) as pure functions:
// they build the payload strings and the entries; the plugin calls are made by the caller.
import type { Entry, Todo } from '../storage/types';
import { dateToKey, pad2 } from '../time/day';

export interface WidgetSummary {
  day: string;
  waterMl: number;
  goal: number;
  done: number;
  total: number;
  /** Up to 3 open to-dos due today or earlier: "HH:MM  text" (two spaces) or just the text (max 40). */
  todos: string[];
  /** Unseen snippets from friends. */
  snippets: number;
  /** Water plan for the widgets (`__wp.widgetPlan()`), from the waterPlan area. */
  plan: unknown;
  /** Last night's sleep in minutes (0 = not logged), for the Today widget. */
  sleepMin: number;
  /** The sleep ring's full mark, minutes. */
  sleepGoal: number;
  /** The living world in use, so the phone's call-like alert wears it too. Not sent with the previous look. */
  world?: string;
}

/** The Today widget's sleep ring is full at 8 hours. */
export const SLEEP_GOAL_MIN = 480;

/** The 3 to-dos on the widget. */
export function widgetTodos(todos: readonly Todo[] | undefined, todayKey: string): string[] {
  return (todos || [])
    .filter((x) => x && !x.done && x.due <= todayKey)
    .slice()
    .sort(
      (a, b) =>
        (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || String(a.time || '99').localeCompare(String(b.time || '99')),
    )
    .slice(0, 3)
    .map((x) => (x.time ? x.time + '  ' : '') + String(x.text || '').slice(0, 40));
}

export function widgetSummary(i: {
  todayKey: string;
  waterMl: number;
  goal: number;
  todoStat: { done: number; total: number } | null;
  todos: readonly Todo[] | undefined;
  unseenSnippets: number;
  plan: unknown;
  /** last night's sleep, hours (NaN = not logged) */
  sleepHours?: number;
}): WidgetSummary {
  const st = i.todoStat || { done: 0, total: 0 };
  return {
    day: i.todayKey,
    waterMl: Math.round(i.waterMl),
    goal: Math.round(i.goal),
    done: st.done,
    total: st.total,
    todos: widgetTodos(i.todos, i.todayKey),
    snippets: i.unseenSnippets,
    plan: i.plan,
    sleepMin: i.sleepHours && i.sleepHours > 0 && isFinite(i.sleepHours) ? Math.round(i.sleepHours * 60) : 0,
    sleepGoal: SLEEP_GOAL_MIN,
  };
}

/** `WidgetBridge.update({json})` payload, or null when it equals the last one sent. */
export function widgetPayload(s: WidgetSummary, last: string): { json: string } | null {
  const sg = JSON.stringify(s);
  return sg === last ? null : { json: sg };
}

export const WIDGET_PUSH_DEBOUNCE_MS = 800;
export const WIDGET_PUSH_EVERY_MS = 60000;
export const WIDGET_FIRST_TAKE_MS = 1500;
export const ASK_PERMS_AFTER_MS = 2500;
export const SECURE_CHECK_MS = 400;
export const GEO_PERM_OPTIONS = { timeout: 8000, maximumAge: 3600000 } as const;

/** Result of `WidgetBridge.takePending()`. */
export interface PendingWater {
  ml?: number;
  list?: string;
}

/** A water tap from a widget that becomes an entry, with the day it belongs to. */
export interface WidgetWater {
  key: string;
  entry: Entry;
  ml: number;
}

/**
 * Turn widget taps into water entries. Each `[ms, ml]` goes into the 4 AM day of `ms`, text "water <ml>ml",
 * time HH:MM of `ms`. A legacy single `ml` total (older app, time unknown) is added at `nowMs`.
 * `rand3` gives the 3 random id characters (old `Math.random().toString(36).slice(2, 5)`).
 */
export function takePending(
  r: PendingWater | null | undefined,
  nowMs: number,
  rand3: () => string,
  /** The open bottle: with mix 'apart', water drunk since its start stays out of it. */
  bottle?: { start: number; mix?: 'in' | 'apart' } | null,
): WidgetWater[] {
  const ml = Math.round(+((r && r.ml) || 0) || 0);
  let list: unknown[] = [];
  try {
    const v: unknown = JSON.parse((r && r.list) || '[]');
    list = Array.isArray(v) ? v : [];
  } catch {
    list = [];
  }
  if (ml > 0) list.push([nowMs, ml]);
  const out: WidgetWater[] = [];
  list.forEach((it, i) => {
    const a = Array.isArray(it) ? it : [];
    const at = +a[0];
    const v = Math.round(+a[1] || 0);
    if (!(at > 0) || !(v > 0)) return;
    const d = new Date(at);
    const key = dateToKey(new Date(at - 4 * 3600000));
    out.push({
      key,
      ml: v,
      entry: {
        id: at + '-w' + i + rand3(),
        text: 'water ' + v + 'ml',
        cat: 'water',
        time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()),
        createdAt: at,
        ...(bottle && bottle.mix === 'apart' && at >= bottle.start ? { apart: true as const } : {}),
      },
    });
  });
  return out;
}

/** Toast after adding widget water (null when nothing was added). */
export function widgetWaterToast(items: readonly WidgetWater[]): string | null {
  const total = items.reduce((s, x) => s + x.ml, 0);
  return total > 0 ? 'Added ' + total + ' ml from your widget' : null;
}

/** Screenshot block follows whether the snippet viewer is open; call the plugin only on a change. */
export function secureChange(current: boolean, viewerOpen: boolean): { on: boolean } | null {
  return viewerOpen === current ? null : { on: viewerOpen };
}
