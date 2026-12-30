// Meals and drinks in one line: "2x chai", "chay 2 glass", "1 and a half roti", "ate nothing", decimal
// quantities, and the Hindi meal words (raat ka khaana = Dinner, dopahar ka khaana = Lunch).
import { describe, expect, it } from 'vitest';
import { categoryState } from '../../src/lib/categories/categories';
import { localParse } from '../../src/lib/ai/local';
import { mealParse, mealWord, timesIn } from '../../src/lib/ai/meals';
import type { Settings } from '../../src/lib/storage/types';

const now = new Date(2026, 2, 10, 10, 0);
const settings = {} as Settings;
const st = categoryState(settings);
const ctx = { st, settings, now };

describe('drink counts', () => {
  it('"2x chai" is 2 cups', () => {
    const r = mealParse('2x chai', st, settings, now);
    expect(r?.items).toHaveLength(1);
    expect(r?.items[0]).toMatchObject({ drink: 'chai', cups: 2, caf: 'chai', text: '2 cups chai' });
  });

  it('"chay 2 glass" counts like cups', () => {
    const r = mealParse('chay 2 glass', st, settings, now);
    expect(r?.items[0]).toMatchObject({ drink: 'chay', cups: 2, caf: 'chai', text: '2 cups chay' });
  });

  it('a plain "chai" is still 1 cup', () => {
    expect(mealParse('2 idlis and chai', st, settings, now)?.items[1]).toMatchObject({ cups: 1, text: '1 cup chai' });
  });
});

describe('quantities that are not times or splits', () => {
  it('"1 and a half roti" is one item', () => {
    const r = mealParse('1 and a half roti', st, settings, now);
    expect(r === null || r.items.length === 1).toBe(true);
    const local = localParse('1 and a half roti', ctx);
    expect(local.sure).toBe(true);
    if (local.sure) expect(local.items).toHaveLength(1);
  });

  it('"0.25 kg paneer" keeps its quantity and is no clock time', () => {
    expect(timesIn('0.25 kg paneer')).toEqual([]);
    const local = localParse('0.25 kg paneer', ctx);
    expect(local.sure).toBe(true);
    if (local.sure) expect(local.items[0].text).toBe('0.25 kg paneer');
  });
});

describe('"ate nothing" is not a food card', () => {
  it.each(['ate nothing', 'had none', 'nothing today'])('%s', (text) => {
    expect(mealParse(text, st, settings, now)).toBeNull();
    const local = localParse(text, ctx);
    expect(local.sure).toBe(false);
    if (!local.sure) expect(local.ask).toBe('Okay, I did not log anything.');
  });
});

describe('Hindi meal words', () => {
  it('raat ka khaana is Dinner', () => {
    expect(mealWord('raat ka khaana')).toBe('dinner');
    expect(mealWord('raat ka khana')).toBe('dinner');
    expect(mealParse('2 roti and dal raat ka khaana', st, settings, now)?.items[0]).toMatchObject({ mealTag: 'dinner' });
  });

  it('dopahar ka khaana is Lunch', () => {
    expect(mealWord('dopahar ka khaana')).toBe('lunch');
    expect(mealWord('dopahar ka khana')).toBe('lunch');
  });
});
