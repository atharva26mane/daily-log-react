// What taps on the today page do. Each calls src/lib and saves through the store, like the old handlers.
import { ui } from '../../app/ui';
import { showToast } from '../../components/kit';
import { toast } from '../../components/toast';
import {
  canEdit,
  removeEntry,
  restoreEntry,
  retickDose,
  untickDose,
  VIEW_ONLY_MSG,
  type DeletedEntry,
} from '../../lib/entries/entries';
import { CHEER_BUZZ, CHEER_TEXT, SPARKLE_BIG, SPARKLE_SMALL } from '../../lib/home/hero';
import { store } from '../../lib/storage/store';
import type { Settings } from '../../lib/storage/types';
import { getTodayKey } from '../../lib/time/day';
import { tickEffects, type TodoItem } from '../../lib/todos';
import { tickTodo as todosTick } from '../todos/model';
import { cheer, glimmer } from './effects';
import { buzz } from './homeBus';

/** The day the today page shows (old activeDateKey). */
export function activeKey(now: Date = new Date()): string {
  const d = ui.day;
  return d && d !== getTodayKey(now) ? d : getTodayKey(now);
}
export function viewingPastDay(now: Date = new Date()): boolean {
  const d = ui.day;
  return !!d && d !== getTodayKey(now);
}

export { addQuickWater } from '../../app/quickWater';

/** Old openAddModal(cat): view-only days refuse. */
export function openAdd(cat: string | null): void {
  if (!canEdit(activeKey())) return toast(VIEW_ONLY_MSG);
  ui.open('entry', { day: activeKey(), cat: cat || undefined });
}
export function openEdit(id: string): void {
  if (!canEdit(activeKey())) return toast(VIEW_ONLY_MSG);
  ui.open('entry', { day: activeKey(), id });
}

// ---- delete with a 5 s undo (old `deleteById`, `window.__delUndo`) ----
type UndoL = (show: boolean) => void;
const undoSubs = new Set<UndoL>();
/** Deleted entries still undoable, newest last: each Undo tap brings one back. */
let undoStack: (DeletedEntry & { tickedAt?: number })[] = [];
let undoTimer: ReturnType<typeof setTimeout> | undefined;
export function onUndo(f: UndoL): () => void {
  undoSubs.add(f);
  return () => undoSubs.delete(f);
}
const showUndo = (on: boolean) => undoSubs.forEach((f) => f(on));

export function deleteById(id: string, key: string = activeKey()): void {
  if (!canEdit(key)) return;
  const r = removeEntry(store.data, key, id);
  if (!r) return;
  // a medicine entry: its dose is unticked and the stock comes back
  const d = untickDose(store.settings, key, r.undo.entry);
  undoStack.push({ ...r.undo, tickedAt: d?.at });
  store.commit({ data: r.data, ...(d ? { settings: d.settings } : {}) });
  startUndoWindow();
}
/** The bar shows for 5 s from the last delete or Undo. */
function startUndoWindow(): void {
  showUndo(true);
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => {
    showUndo(false);
    undoStack = [];
  }, 5000);
}
export function undoDelete(): void {
  const d = undoStack.pop();
  if (!d) return;
  if (undoStack.length) startUndoWindow();
  else {
    clearTimeout(undoTimer);
    showUndo(false);
  }
  store.commit({
    data: restoreEntry(store.data, d),
    ...(d.tickedAt ? { settings: retickDose(store.settings, d.key, d.entry, d.tickedAt) } : {}),
  });
  showToast('Entry is back', { icon: 'check-circle' });
}

// ---- the to-do sparkle: a capture click listener on every .td-check (old home-hero ~13255-13267) ----
function todosNow(): TodoItem[] {
  return (((store.settings as Settings & { todos?: TodoItem[] }).todos || []) as TodoItem[]).map((t) => ({ ...t }));
}

/** Call just before a to-do is ticked; after 90 ms it sparkles at (x, y) and cheers when the day's last one closed. */
export function sparkleWatch(id: string, at: { x: number; y: number } | null): void {
  const before = todosNow();
  const t0 = before.filter((t) => t && String(t.id) === String(id))[0];
  if (!t0 || t0.done) return;
  const x = at ? at.x : innerWidth / 2;
  const y = at ? at.y : innerHeight / 2;
  setTimeout(() => {
    const fx = tickEffects(id, before, todosNow(), new Date());
    if (!fx.sparkle) return;
    glimmer(x, y, SPARKLE_SMALL);
    if (fx.cheer) {
      setTimeout(() => glimmer(innerWidth / 2, innerHeight * 0.35, SPARKLE_BIG), 180);
      cheer(CHEER_TEXT);
      buzz([...CHEER_BUZZ]);
    }
  }, 90);
}

/** Document-level capture handler, like the old one: any .td-check inside a [data-id] host. */
export function onTdCheckCapture(e: MouseEvent): void {
  const t = e.target as Element | null;
  const ck = t && t.closest ? t.closest('.td-check') : null;
  if (!ck) return;
  const host = ck.closest('[data-id]');
  const id = host && host.getAttribute('data-id');
  if (!id) return;
  const r = ck.getBoundingClientRect();
  sparkleWatch(id, r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
}

/** The home "Mark done" pill / later-row check: tick it the way the to-do list does. */
export function tickFromHome(id: string, at: { x: number; y: number } | null): void {
  sparkleWatch(id, at);
  todosTick(id);
}
