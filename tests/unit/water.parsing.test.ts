// Water amounts: litres in words, negative amounts refused, the 3000 ml cap in every path, and the totals of
// cups and glasses (with the glass / cup size from Settings when set).
import { describe, expect, it } from 'vitest';
import type { Settings } from '../../src/lib/storage/types';
import { extractWaterMl as aiExtract, parseWaterAmount as aiParse, waterAsk } from '../../src/lib/ai/water';
import { extractWaterMl, parseWaterAmount, waterUnits } from '../../src/lib/water/amount';

const DEF = waterUnits({} as Settings);
const SET = { waterSizes: { glass: 300, cup: 180, katori: 120 } } as unknown as Settings;

describe('litres in words', () => {
  it.each([
    ['a litre', 1000],
    ['an litre water', 1000],
    ['one litre', 1000],
    ['two litres', 2000],
    ['ek litre paani', 1000],
    ['half a litre', 500],
    ['one and a half litre', 1500],
  ])('%s -> %d ml, ok', (text, ml) => {
    expect(parseWaterAmount(text, DEF)).toEqual({ ml, ok: true, why: '' });
    expect(aiParse(text, {} as Settings)).toEqual({ ml, ok: true, why: '' });
    expect(extractWaterMl(text)).toBe(ml);
  });

  it('word numbers are still not taken for ml', () => {
    expect(parseWaterAmount('one ml', DEF)).toEqual({ ml: 0, ok: false, why: 'none' });
  });
});

describe('the 3000 ml cap applies to litres too', () => {
  it.each([
    ['three litres', 3000, true, ''],
    ['3 l', 3000, true, ''],
    ['four litres', 4000, false, 'range'],
    ['3.5 litres', 3500, false, 'range'],
    ['water 3001 ml', 3001, false, 'range'],
  ])('%s', (text, ml, ok, why) => {
    expect(parseWaterAmount(text, DEF)).toEqual({ ml, ok, why });
    expect(aiParse(text, {} as Settings).ok).toBe(ok);
  });

  it('the AI wording of the range question names the litre amount', () => {
    expect(waterAsk('range', 4000)).toContain('4000 ml');
  });
});

describe('negative amounts are refused, not saved positive', () => {
  it.each(['-250 ml', 'water -1 glass', 'minus 2 glasses', 'water -1 litre', 'negative 300 ml'])('%s', (text) => {
    const r = parseWaterAmount(text, DEF);
    expect(r.ok).toBe(false);
    expect(r.why).toBe('negative');
    expect(aiParse(text, {} as Settings).ok).toBe(false);
    expect(waterAsk(r.why).length).toBeGreaterThan(0);
  });

  it('a range like 1-2 glasses is not a negative', () => {
    expect(parseWaterAmount('1-2 glasses', DEF).why).not.toBe('negative');
  });
});

describe('cups and glasses count in the totals', () => {
  it('default sizes: a glass is 200 ml, a cup is 250 ml', () => {
    expect(extractWaterMl('1 cup')).toBe(250);
    expect(extractWaterMl('two glasses')).toBe(400);
    expect(extractWaterMl('a glass')).toBe(200);
    expect(extractWaterMl('2 glass')).toBe(400);
    expect(aiExtract('1 cup water')).toBe(250);
  });

  it('an explicit amount wins: a glass next to it is not counted twice', () => {
    expect(extractWaterMl('250 ml glass')).toBe(250);
    expect(extractWaterMl('2 glasses of 300 ml')).toBe(600);
    expect(extractWaterMl('glass 300')).toBe(300);
  });
  it('a dash before the amount is not a minus', () => {
    expect(parseWaterAmount('water - 500 ml', DEF)).toEqual({ ml: 500, ok: true, why: '' });
  });
  it('a new line is read with the glass size from Settings', () => {
    expect(aiParse('two glasses', SET).ml).toBe(600);
  });
});
