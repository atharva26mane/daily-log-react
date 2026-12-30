// Follow-up: the 60 s undo batch survives a partial undo, and "all" never applies a delete card.
import { describe, expect, it } from 'vitest';
import { isDeletion } from '../../src/lib/ai/actions';
import { undoAll, type UndoItem } from '../../src/lib/ai/undo';
import type { AiWorld, Proposal } from '../../src/lib/ai/types';
import { DEFAULT_UI } from '../../src/lib/ai/types';

const world = (): AiWorld => ({ data: {}, settings: {}, ui: { ...DEFAULT_UI } });
const card = (title: string): Proposal => ({ cat: 'water', text: title, title, time: '', day: 'today', status: 'added' });

describe('3. undo batch keeps what could not be put back', () => {
  it('a failed undo stays in the batch so the 60 s window can still undo it', () => {
    const ok: UndoItem = { p: card('ok'), undo: (w) => ({ ...w, settings: { ...w.settings, a: 1 } }) as AiWorld };
    const bad: UndoItem = {
      p: card('bad'),
      undo: () => {
        throw new Error('gone');
      },
    };
    const r = undoAll([ok, bad], world());
    expect(r.left.map((x) => x.p.title)).toEqual(['bad']);
    expect(r.toast).toContain('Could not undo "bad"');
    expect(r.left.length).toBe(1);
  });
});

describe('1. "all" skips delete cards', () => {
  it('delete actions are recognised so "all" leaves them pending', () => {
    const del: Proposal = { cat: 'action', action: 'todo_delete', text: 'x', time: '', day: 'today', status: 'pending' };
    const rem: Proposal = { cat: 'action', action: 'reminder_delete', text: 'x', time: '', day: 'today', status: 'pending' };
    const log: Proposal = { cat: 'action', action: 'log_delete', text: 'x', time: '', day: 'today', status: 'pending' };
    const set: Proposal = { cat: 'action', action: 'set_water_goal', text: 'x', time: '', day: 'today', status: 'pending' };
    expect([del, rem, log, set].map(isDeletion)).toEqual([true, true, true, false]);
  });
});
