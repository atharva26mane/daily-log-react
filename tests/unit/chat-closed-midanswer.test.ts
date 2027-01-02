// Loop pass 9: the app closed while Talk to AI was answering. The line that got no answer and any line waiting
// behind it come back kept (to send again or save as a note); nothing is sent by itself.
import { beforeEach, describe, expect, it } from 'vitest';
import { CLOSED_MSG, HISTORY_KEY, QUEUE_KEY, _resetChat, chat, expireOldCards } from '../../src/features/ai/chatStore';
import { store } from '../../src/lib/storage/store';

beforeEach(() => {
  localStorage.clear();
  store.data = {};
  store.settings = { onboarded: 'done' } as typeof store.settings;
  _resetChat();
});

describe('Talk to AI after the app was closed mid-answer', () => {
  it('keeps the unanswered line and the waiting one, and sends nothing', () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify([{ role: 'user', text: 'first line', at: Date.now() }]));
    localStorage.setItem(QUEUE_KEY, JSON.stringify(['second line']));
    expireOldCards(); // the first read of the chat restores it
    const h = chat.history;
    expect(h.map((m) => [m.role, m.text])).toEqual([
      ['user', 'first line'],
      ['model', CLOSED_MSG],
      ['user', 'second line'],
      ['model', CLOSED_MSG],
    ]);
    expect(chat.keptOf(h[1])?.text).toBe('first line');
    expect(chat.keptOf(h[3])?.text).toBe('second line');
    expect(chat.busy).toBe(false);
    expect(localStorage.getItem(QUEUE_KEY)).toBeNull();
  });

  it('leaves a finished chat as it was', () => {
    const saved = [
      { role: 'user', text: 'hi', at: 1 },
      { role: 'model', text: 'hello', at: 2 },
    ];
    localStorage.setItem(HISTORY_KEY, JSON.stringify(saved));
    expireOldCards();
    expect(chat.history.map((m) => m.text)).toEqual(['hi', 'hello']);
  });
});
