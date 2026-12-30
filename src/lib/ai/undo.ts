// Every applied change can be undone for 60 seconds. Ported from the old index.html `aiUndoPush`,
// `aiUndoNow`, `aiUndoClose` (~4250-4273). The bar itself (DOM, the timer) is Phase 4;
// this keeps the batch, its label and the pure "undo all" step.
import type { AiWorld, Proposal } from './types';

export const AI_UNDO_MS = 60000;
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

export interface UndoAllResult {
  world: AiWorld;
  /** 'Undone' only when every change was put back; otherwise names what was not. */
  toast: string | null;
  /**
   * The changes that were NOT undone. The caller keeps these as the batch (and nothing else),
   * so a second undo cannot run the closures of the changes already put back.
   */
  left: UndoItem[];
}

/**
 * Undo the whole batch, newest first. A card is set to 'undone' only when its undo really ran.
 * An undo that throws, or that hands back the same world (its target is gone), counts as failed:
 * that card keeps its status and is listed in the toast.
 */
export function undoAll(batch: readonly UndoItem[], w: AiWorld): UndoAllResult {
  const items = batch.slice().reverse();
  let world = w;
  const left: UndoItem[] = [];
  items.forEach((x) => {
    try {
      const next = x.undo(world);
      if (next === world) throw new Error('nothing to put back');
      world = next;
      x.p.status = 'undone';
    } catch {
      left.push(x);
    }
  });
  if (!items.length) return { world, toast: null, left };
  if (!left.length) return { world, toast: UNDONE_TOAST, left };
  const names = left.map((x) => '"' + (x.p.title || x.p.text || 'a change') + '"').join(', ');
  const rest = left.length < items.length ? ' The rest is undone.' : '';
  return { world, toast: 'Could not undo ' + names + '.' + rest, left };
}
