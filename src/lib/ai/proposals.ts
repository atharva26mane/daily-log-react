// Apply one chat card. Ported from the old index.html `addProposal` (~4412-4430), which calls
// `aiRunAction` for change cards and `__todoAdd` / `__remAdd` / `__planAdd` for the others.
// Pure about data: returns the new world, a toast and (for change cards) an undo step.
// The card's status is chat state and is set on the card itself, as in the old code.
import { categoryState, visibleIds } from '../categories/categories';
import { canEdit, newEntryId, VIEW_ONLY_MSG } from '../entries/entries';
import { getCurrentHHMM, shiftDateKey, type DayKey } from '../time/day';
import { isDeletion, runAction } from './actions';
import { planAdd } from './plans';
import { remAdd } from './reminders';
import { todoAdd } from './todoAdd';
import type { AiEnv, AiWorld, Proposal } from './types';
import type { Entry } from '../storage/types';

export interface ProposalEnv extends AiEnv {
  /** The day open in the app (old activeDateKey). */
  dayKey: DayKey;
  /** Phone alerts allowed (for the reminder toast). */
  alertsOn: boolean;
}

export interface ApplyResult {
  world: AiWorld;
  toast?: string;
  undo?: (w: AiWorld) => AiWorld;
}

export function addProposal(p: Proposal, w: AiWorld, env: ProposalEnv): ApplyResult {
  // a card that is already added, skipped or replaced is never applied again (no duplicate saves)
  if (p.status !== 'pending') return { world: w };
  if (p.cat === 'action') {
    const r = runAction(p, w, env);
    if (!r.ok) {
      p.status = 'refused';
      return { world: w, toast: r.toast };
    }
    p.status = 'added';
    return { world: r.world, undo: r.undo };
  }
  if (p.cat === 'todo') {
    const r = todoAdd(w.settings, p.text, p.when, p.time, p.due, env);
    p.status = 'added';
    return { world: { ...w, settings: r.settings } };
  }
  if (p.cat === 'reminder') {
    const r = remAdd(w.settings, p, env);
    // a refusal (which one? no such name) changes nothing: the card must not say "Added"
    const had = w.settings.reminders?.custom?.length || 0;
    const noneGone = !!p.remove && (r.settings.reminders?.custom?.length || 0) === had;
    if (noneGone || r.settings === w.settings || JSON.stringify(r.settings) === JSON.stringify(w.settings)) {
      p.status = 'refused';
      return { world: w, toast: r.toast || undefined };
    }
    p.status = 'added';
    return { world: { ...w, settings: r.settings }, toast: r.toast };
  }
  if (p.cat === 'plan') {
    const r = planAdd(w.settings, { ...(p.plan || {}), title: p.text }, env);
    if (!r.plan || r.settings === w.settings) {
      p.status = 'refused';
      return { world: w, toast: r.toast || undefined };
    }
    p.status = 'added';
    return { world: { ...w, settings: r.settings }, toast: r.toast || undefined };
  }
  const ids = visibleIds(categoryState(w.settings));
  const cat = ids.includes(p.cat) ? p.cat : 'notes';
  const time = /^\d{1,2}:\d{2}$/.test(p.time || '') ? p.time.padStart(5, '0') : getCurrentHHMM(env.now);
  const base = p.dayKey || env.dayKey;
  const dateKey = p.day === 'yesterday' ? shiftDateKey(base, -1) : base;
  if (!(env.canEdit ? env.canEdit(dateKey) : canEdit(dateKey, env.now))) {
    p.status = 'refused';
    return { world: w, toast: VIEW_ONLY_MSG };
  }
  const nowMs = env.now.getTime();
  const list = Array.isArray(w.data[dateKey]) ? w.data[dateKey] : [];
  const entry: Entry = { id: newEntryId(nowMs, env.rand), text: p.text, cat, time, createdAt: nowMs };
  // Ask G: a caffeine drink keeps its drink id, a food card its meal (Snack included)
  if (p.caf) entry.caf = p.caf;
  if (p.mealTag && cat === 'food') entry.meal = p.mealTag;
  p.status = 'added';
  p.entryId = entry.id;
  p.entryKey = dateKey;
  return { world: { ...w, data: { ...w.data, [dateKey]: list.concat([entry]) } } };
}

/** Shown when "yes" leaves removals waiting for their own Apply tap. */
export const DELETE_HOLD_TOAST = 'Deletes need their own Apply tap. "Yes" does not delete.';

/**
 * Apply every pending card in the chat ("yes", "Add all"). Returns the count, toasts and undo steps.
 * Removals are never applied here: they are counted in `held` and wait for their own Apply.
 */
export function addAllPending(
  history: readonly { proposals?: Proposal[] }[],
  w: AiWorld,
  env: ProposalEnv,
  only: (p: Proposal) => boolean = () => true,
): {
  world: AiWorld;
  n: number;
  held: number;
  toasts: string[];
  undos: { p: Proposal; undo: (w: AiWorld) => AiWorld }[];
} {
  let world = w;
  let n = 0;
  let held = 0;
  const toasts: string[] = [];
  const undos: { p: Proposal; undo: (w: AiWorld) => AiWorld }[] = [];
  history.forEach((m) =>
    (m.proposals || []).forEach((p) => {
      if (p.status !== 'pending' || !only(p)) return;
      if (isDeletion(p)) {
        held++;
        return;
      }
      const r = addProposal(p, world, env);
      world = r.world;
      if (r.toast) toasts.push(r.toast);
      if (r.undo) undos.push({ p, undo: r.undo });
      if ((p.status as Proposal['status']) === 'added') n++;
    }),
  );
  if (held) toasts.push(DELETE_HOLD_TOAST);
  return { world, n, held, toasts, undos };
}

/** Cards still waiting from another day can no longer be added. Returns how many expired. */
export function expireCards(history: readonly { proposals?: Proposal[] }[], dayKey: DayKey): number {
  let n = 0;
  history.forEach((m) =>
    (m.proposals || []).forEach((p) => {
      if (p.status !== 'pending' || !p.dayKey || p.dayKey === dayKey) return;
      p.status = 'replaced';
      n++;
    }),
  );
  return n;
}

/** Old pending -> 'replaced' when new cards arrive. */
export function replacePending(history: readonly { proposals?: Proposal[] }[]): void {
  history.forEach((m) =>
    (m.proposals || []).forEach((p) => {
      if (p.status === 'pending') p.status = 'replaced';
    }),
  );
}

export const addedToast = (n: number): string => 'Added ' + n + (n === 1 ? ' item' : ' items');
