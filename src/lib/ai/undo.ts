// Every applied change can be undone for 5 seconds. Ported from the old index.html `aiUndoPush`,
// `aiUndoNow`, `aiUndoClose` (~4250-4273). The bar itself (DOM, the 5 s timer) is Phase 4;
// this keeps the batch, its label and the pure "undo all" step.
import type { AiWorld, Proposal } from './types';

export const AI_UNDO_MS = 5000;
export const UNDONE_TOAST = 'Undone';

export interface UndoItem {
  p: Proposal;
  undo: (w: AiWorld) => AiWorld;
}

/** Add one applied change; returns the new batch and the bar text. */
export function undoPush(
  batch: readonly UndoItem[],
  p: Proposal,
  undo: unknown,
): { batch: UndoItem[]; label: string } | null {
  if (typeof undo !== 'function') return null;
  const next = batch.concat([{ p, undo: undo as UndoItem['undo'] }]);
  return { batch: next, label: next.length > 1 ? next.length + ' changes made' : 'Done: ' + p.title };
}

/** Undo the whole batch, newest first. Sets each card to 'undone' (cards are chat state, like the old code). */
export function undoAll(batch: readonly UndoItem[], w: AiWorld): { world: AiWorld; toast: string | null } {
  const items = batch.slice().reverse();
  let world = w;
  items.forEach((x) => {
    try {
      world = x.undo(world);
      x.p.status = 'undone';
    } catch {
      // the old code ignored a failed undo
    }
  });
  return { world, toast: items.length ? UNDONE_TOAST : null };
}
