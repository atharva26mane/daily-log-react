// A correction that names a count keeps it: "no, 2 cups coffee" sets the drink card to 2 cups.
import { describe, expect, it } from 'vitest';
import { understandFix } from '../../src/lib/ai/fix';
import type { AiWorld, ChatMsg, Proposal } from '../../src/lib/ai/types';
import type { Settings } from '../../src/lib/storage/types';

const world = { data: {}, settings: {} as Settings, ui: {} } as unknown as AiWorld;

function coffeeHistory(text: string): { history: ChatMsg[]; card: Proposal } {
  const card = {
    cat: 'food',
    text: '1 cup coffee',
    time: '10:00',
    day: 'today',
    status: 'pending',
    drink: 'coffee',
    caf: 'coffee',
    cups: 1,
  } as Proposal;
  const history = [
    { role: 'user', text: 'had coffee' },
    { role: 'model', text: 'I will add 1 cup coffee. Okay?', proposals: [card] },
    { role: 'user', text },
  ] as unknown as ChatMsg[];
  return { history, card };
}

describe('corrections with a count', () => {
  it('"no, 2 cups coffee" sets the card to 2 cups', () => {
    const { history, card } = coffeeHistory('no, 2 cups coffee');
    const r = understandFix('no, 2 cups coffee', history, world);
    expect(r).not.toBeNull();
    expect(card).toMatchObject({ cups: 2, text: '2 cups coffee', drink: 'coffee' });
    expect(r?.reply).toBe('Changed to 2 cups.');
  });

  it('"make it 2" still sets the cups', () => {
    const { history, card } = coffeeHistory('make it 2');
    expect(understandFix('make it 2', history, world)).not.toBeNull();
    expect(card.cups).toBe(2);
  });
});
