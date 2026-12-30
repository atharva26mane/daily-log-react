// Follow-up: aiUndoNow keeps the changes it could not put back, so the undo bar still offers them.
import { describe, expect, it } from 'vitest';
import { aiUndoNow, aiUndoPush, chat } from '../../src/features/ai/chatStore';
import type { AiWorld, Proposal } from '../../src/lib/ai/types';

const card = (title: string): Proposal => ({ cat: 'water', text: title, title, time: '', day: 'today', status: 'added' });

describe('3. aiUndoNow keeps the batch', () => {
  it('after a partial undo the failed change stays in the bar', () => {
    aiUndoPush(card('stays'), () => {
      throw new Error('gone');
    });
    aiUndoPush(card('other'), (w: AiWorld) => ({ ...w, settings: { ...w.settings, touched: 1 } }));
    aiUndoNow();
    expect(chat.undo.show).toBe(true);
    expect(chat.undo.label).toBe('Done: stays');
    aiUndoNow();
    expect(chat.undo.show).toBe(true);
  });
});
