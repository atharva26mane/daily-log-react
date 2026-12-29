// UI state of the to-do block that is shared between the Home card, the strip, the sheet and the undo bar.
// Ports the side effects of the old to-do block (index.html ~7555-7776): `persist`, `toggle` (with its 620 ms
// redraw delay), `render` (ensureDaily), the Home swipe delete + 5 s undo and `edit`.
// All list rules come from src/lib/todos; this file only applies their results to the store.
import { useSyncExternalStore } from 'react';
import { schedSoon } from '../../app/native';
import { ui } from '../../app/ui';
import { showToast } from '../../components/kit';
import { toast } from '../../components/toast';
import { settlePlans, type PlanItem } from '../../lib/plans/plans';
import type { Plan, Todo } from '../../lib/storage/types';
import { store } from '../../lib/storage/store';
import { getTodayKey } from '../../lib/time/day';
import {
  addTodo,
  cloneState,
  deleteTodo,
  ensureDaily,
  moveTodo,
  swipeDeleteTodo,
  toggleTodo,
  undoTodoDelete,
  type TodoItem,
  type TodoState,
  type TodoUndo,
} from '../../lib/todos';

type Listener = () => void;
const listeners = new Set<Listener>();
let version = 0;
const emit = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: Listener) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Re-render on to-do view changes (hold after a tick, undo bar, show done). */
export function useTodoView() {
  return useSyncExternalStore(subscribe, () => version);
}

export function vibrate(p: number | number[]) {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {
    /* ignore */
  }
}

/** SETTINGS.todos + SETTINGS.todoDaily from the store. */
export function readTodos(): TodoState {
  return cloneState({
    todos: store.settings.todos as TodoItem[] | undefined,
    todoDaily: store.settings.todoDaily as TodoState['todoDaily'] | undefined,
  });
}

/** Old `persist` / `saveSettings` (the lib functions already did the 14-day clean up). */
export function writeTodos(s: TodoState) {
  const plans = settledPlans(s.todos);
  store.patchSettings({ todos: s.todos as Todo[], todoDaily: s.todoDaily, ...(plans && { plans }) });
  schedSoon();
}

/** Plans brought in line with `todos` (null: no change). */
function settledPlans(todos: TodoItem[]): Plan[] | null {
  const plans = store.settings.plans;
  if (!Array.isArray(plans)) return null;
  const before = (store.settings.todos || []) as TodoItem[];
  return settlePlans(plans as PlanItem[], todos, before, new Date()) as Plan[] | null;
}

/** Viewing an older day on the today page (old `#past-actions` shown). */
export function isPastDay(): boolean {
  return ui.day != null && ui.day !== getTodayKey();
}

// ---- a tick shows "done" at once but the lists are redrawn 620 ms later (old `toggle`) ----
let hold: { todos: TodoItem[]; flips: Set<string> } | null = null;
let allDoneTimer: ReturnType<typeof setTimeout> | undefined;

/** The list the card / sheet draw from: the store's, or the one from before a tick for 620 ms. */
export function shownTodos(): TodoItem[] {
  return hold ? hold.todos : ((store.settings.todos || []) as TodoItem[]);
}
/** Is the row drawn as done (`is-done`). */
export function drawnDone(t: TodoItem): boolean {
  return !!t.done !== !!(hold && hold.flips.has(t.id));
}

// a double tap must not tick and un-tick at once
const lastTap = new Map<string, number>();
export function doubleTap(key: string): boolean {
  const now = Date.now();
  const d = now - (lastTap.get(key) ?? -Infinity);
  if (d >= 0 && d < 350) return true;
  lastTap.set(key, now);
  return false;
}

export function tickTodo(id: string) {
  const before = ((store.settings.todos || []) as TodoItem[]).map((t) => ({ ...t }));
  const r = toggleTodo(readTodos(), id, new Date());
  if (!r.todo) return;
  if (!hold) hold = { todos: before, flips: new Set() };
  if (hold.flips.has(id)) hold.flips.delete(id);
  else hold.flips.add(id);
  vibrate(r.todo.done ? 12 : 6);
  writeTodos(r.state);
  emit();
  setTimeout(() => {
    hold = null;
    emit();
  }, 620);
  // "All done": only if it is still true once the taps have settled
  if (r.toast) {
    const msg = r.toast;
    clearTimeout(allDoneTimer);
    allDoneTimer = setTimeout(() => {
      const today = getTodayKey();
      const list = (store.settings.todos || []) as TodoItem[];
      if (list.some((x) => x.id === id && x.done) && !list.some((x) => !x.done && x.due <= today)) toast(msg);
    }, 620);
  }
}

// ---- the sheet ----
/** Kept between openings, as the old module variable. */
let showDone = false;
export const getShowDone = () => showDone;
export function setShowDone(v: boolean) {
  showDone = v;
  emit();
}

/** Old `openSheet` (from the card, "+N more", the strip, other screens). */
export function openTodos() {
  ui.open('todos', {});
}

/** Old `window.__todoAdd(text, when, time, due)` with its `persist`: for the AI, check-ins, plans and quick add. */
export function todoAdd(text: string, when: string, time?: string, due?: string): TodoItem | null {
  const r = addTodo(readTodos(), text, when, time, due, { now: new Date() });
  if (r.changed) writeTodos(r.state);
  return r.todo;
}

export function addFromSheet(text: string, when: string, time: string): TodoItem | null {
  return todoAdd(text, when, time);
}

export function moveFromSheet(id: string, to: string) {
  const r = moveTodo(readTodos(), id, to, { now: new Date() });
  writeTodos(r.state);
  if (r.toast) toast(r.toast);
}

export function deleteFromSheet(id: string) {
  const before = readTodos();
  const i = before.todos.findIndex((x) => x.id === id);
  if (i < 0) return;
  const item = before.todos[i];
  const pattern = before.todoDaily.find((d) => d.id === item.daily);
  const r = deleteTodo(before, id, new Date());
  writeTodos(r.state);
  showToast(r.toast, {
    action: 'Undo',
    onAction: () => {
      const s = readTodos();
      if (s.todos.some((x) => x.id === id)) return;
      if (pattern && !s.todoDaily.some((d) => d.id === pattern.id)) s.todoDaily.push(pattern);
      writeTodos(undoTodoDelete(s, { idx: i, item }, new Date()));
      emit();
    },
  });
}

// ---- Home swipe: left = delete (5 s undo), right = edit ----
let undo: TodoUndo | null = null;
let undoShow = false;
let undoTimer: ReturnType<typeof setTimeout> | undefined;
export const undoShown = () => undoShow;

export function swipeDelete(id: string) {
  const r = swipeDeleteTodo(readTodos(), id, new Date());
  if (!r.undo) return;
  undo = r.undo;
  writeTodos(r.state);
  undoShow = true;
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    undoShow = false;
    undo = null;
    emit();
  }, 5000);
  emit();
}

export function undoDelete() {
  if (!undo) return;
  const u = undo;
  undo = null;
  clearTimeout(undoTimer);
  undoShow = false;
  writeTodos(undoTodoDelete(readTodos(), u, new Date()));
  emit();
}

/** Swipe right: open the sheet with this row open (done rows show "done" first). */
export function swipeEdit(id: string) {
  const t = ((store.settings.todos || []) as TodoItem[]).filter((x) => x.id === id)[0];
  if (!t) return;
  showDone = !!t.done;
  ui.open('todos', { edit: id });
  emit();
}

/** Old `render` start: every-day to-dos get today's copy; saved only when something changed. */
export function runEnsureDaily() {
  const r = ensureDaily(readTodos(), { now: new Date() });
  if (r.changed) writeTodos(r.state);
  else {
    // a to-do ticked elsewhere (sync, an older version) still has to reach its plan
    const plans = settledPlans(r.state.todos);
    if (plans) store.patchSettings({ plans });
  }
}

// ---- Home's kit swipe rows (old `window.__todoSwipe`, index.html at 87fa6e1): the same edit, delete and undo ----
export type HomeUndo = TodoUndo;

/** Swipe left on a Home row: remove it and keep what Undo needs (the kit row shows its own Undo). */
export function homeRemove(id: string): HomeUndo | null {
  const r = swipeDeleteTodo(readTodos(), id, new Date());
  if (!r.undo) return null;
  writeTodos(r.state);
  emit();
  return r.undo;
}

/** Undo on a Home row: put it back where it was, unless it is already there. */
export function homeRestore(u: HomeUndo | null) {
  if (!u) return;
  if (((store.settings.todos || []) as TodoItem[]).some((x) => x.id === u.item.id)) return;
  writeTodos(undoTodoDelete(readTodos(), u, new Date()));
  emit();
}
