// The local log: "water 300 ml and chai" never drops the chai silently; it says what was and was not added.
import { describe, expect, it } from 'vitest';
import { categoryState, matchedCats } from '../../src/lib/categories/categories';
import { localParse } from '../../src/lib/ai/local';
import type { Settings } from '../../src/lib/storage/types';

const now = new Date(2026, 2, 10, 10, 0);
const settings = {} as Settings;
const st = categoryState(settings);
const ctx = { st, settings, now };

describe('water with something else in the same line', () => {
  it('"water 300 ml and chai" adds only the water and says the chai was not added', () => {
    const r = localParse('water 300 ml and chai', ctx);
    expect(r.sure).toBe(true);
    if (r.sure) {
      expect(r.items).toHaveLength(1);
      expect(r.items[0]).toMatchObject({ cat: 'water', text: 'water 300ml' });
      expect(r.reply).toContain('I did not add "chai"');
    }
  });

  it('a water line with nothing else is unchanged', () => {
    const r = localParse('water 300 ml', ctx);
    expect(r).toMatchObject({ sure: true, items: [{ cat: 'water', text: 'water 300ml' }] });
  });

  it('a negative water amount asks, and is never saved', () => {
    const r = localParse('water -300 ml', ctx);
    expect(r.sure).toBe(false);
    if (!r.sure) expect(r.ask).toContain('below zero');
  });

  it('litres in words are a card', () => {
    const r = localParse('two litres water', ctx);
    expect(r).toMatchObject({ sure: true, items: [{ cat: 'water', text: 'water 2000ml' }] });
  });

  it('the test setup sees water as the category of the first line', () => {
    expect(matchedCats('water 300 ml', st)).toContain('water');
  });
});
