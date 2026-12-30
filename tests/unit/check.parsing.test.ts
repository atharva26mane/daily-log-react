// The checks on an AI answer: a typed amount out of range still triggers the mismatch question, and the
// mismatch check covers one or several water cards.
import { describe, expect, it } from 'vitest';
import { categoryState } from '../../src/lib/categories/categories';
import { checkChatOut } from '../../src/lib/ai/check';
import type { Settings } from '../../src/lib/storage/types';

const settings = {} as Settings;
const st = categoryState(settings);
const water = (...texts: string[]) => ({
  reply: 'Okay, I will add it.',
  action: 'propose',
  entries: texts.map((t) => ({ text: t, category: 'water' })),
});

describe('typed amount against the water cards', () => {
  it('an out-of-range typed amount still asks when the card differs', () => {
    const r = checkChatOut(water('water 250 ml'), 'I drank 3500 ml water', st, settings);
    expect(r).toMatchObject({ ask: expect.stringContaining('3500 ml') });
  });

  it('an out-of-range typed amount with a card that matches is refused by the range check', () => {
    const r = checkChatOut(water('water 3500 ml'), 'I drank 3500 ml water', st, settings);
    expect('ask' in r).toBe(true);
  });

  it('one card that differs from the typed amount asks', () => {
    const r = checkChatOut(water('water 300 ml'), 'water 250 ml', st, settings);
    expect(r).toMatchObject({ ask: 'How much water was it? For example "250 ml" or "1 glass".' });
  });

  it('several water cards are checked against the typed total', () => {
    const ok = checkChatOut(water('water 250 ml', 'water 300 ml'), 'water 250 ml and 300 ml', st, settings);
    expect('ok' in ok && ok.ok).toBe(true);
    const bad = checkChatOut(water('water 250 ml', 'water 250 ml'), 'water 250 ml', st, settings);
    expect(bad).toMatchObject({ ask: expect.any(String) });
  });

  it('several water cards and the typed amount is missing: asks', () => {
    const r = checkChatOut(water('water 250 ml', 'water 250 ml'), 'I had some water', st, settings);
    expect(r).toMatchObject({ ask: 'How much water was it? For example "250 ml" or "1 glass".' });
  });

  it('a negative card is refused with the question, not saved', () => {
    const r = checkChatOut(water('water -250 ml'), 'water -250 ml', st, settings);
    expect(r).toMatchObject({ ask: expect.stringContaining('below zero') });
  });
});

