// Water amounts: litres in words, negative amounts refused, the 3000 ml cap in every path, and the totals of
// cups and glasses (with the glass / cup size from Settings when set).
import { describe, expect, it } from 'vitest';
import type { Settings } from '../../src/lib/storage/types';
import { extractWaterMl as aiExtract, parseWaterAmount as aiParse, waterAsk } from '../../src/lib/ai/water';
import { extractWaterMl, getWaterTotal, parseWaterAmount, waterUnits } from '../../src/lib/water/amount';
import type { Entry } from '../../src/lib/storage/types';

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

  it('uses the glass and cup sizes from Settings when they are set', () => {
    expect(extractWaterMl('two glasses', SET)).toBe(600);
    expect(extractWaterMl('a glass', SET)).toBe(300);
    expect(extractWaterMl('1 cup', SET)).toBe(180);
    expect(aiExtract('a glass', SET)).toBe(300);
  });

  it('a glass with an amount written in ml is the ml', () => {
    expect(extractWaterMl('2 glasses of 300 ml', SET)).toBe(600);
    expect(extractWaterMl('water 250ml and a glass', SET)).toBe(250 + 300);
  });

  it('the day total counts them with the settings', () => {
    const list: Entry[] = [
      { id: '1', text: 'two glasses', cat: 'water', time: '09:00', createdAt: 1 },
      { id: '2', text: '1 cup', cat: 'water', time: '11:00', createdAt: 2 },
      { id: '3', text: 'tea and toast', cat: 'food', time: '08:00', createdAt: 3 },
    ];
    expect(getWaterTotal(list)).toBe(400 + 250);
    expect(getWaterTotal(list, SET)).toBe(600 + 180);
  });
});
