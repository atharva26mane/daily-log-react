import { describe, expect, it } from 'vitest';
import { categoryState } from '../../src/lib/categories/categories';
import { TIMEPAIR, localCommand } from '../../src/lib/ai/command';
import { understandFix } from '../../src/lib/ai/fix';
import { localParse, stripWhenBits } from '../../src/lib/ai/local';
import { todoAdd } from '../../src/lib/ai/todoAdd';
import { extractWaterMl as aiExtract, parseWaterAmount as aiParse } from '../../src/lib/ai/water';
import { findTimes } from '../../src/lib/nlp/times';
import { parseWhen } from '../../src/lib/nlp/when';
import { extractWaterMl, parseWaterAmount, waterUnits } from '../../src/lib/water/amount';
import type { AiWorld, ChatMsg, Proposal } from '../../src/lib/ai/types';

const now = new Date(2026, 2, 10, 10, 0);
const settings = {};
const ctx = { st: categoryState(settings), settings, now };

describe('local parser', () => {
  it('does not log what was not done or is still to come', () => {
    for (const t of [
      "haven't drunk water 1 glass",
      'couldn’t go to gym',
      "can't do gym",
      "won't gym",
      'I will go to gym',
      'going to gym',
      'I’ll drink 1 glass water',
    ])
      expect(localParse(t, ctx).sure, t).toBe(false);
  });
  it('labels and repeats', () => {
    expect(stripWhenBits('pay rent by 1500 at 5pm')).toBe('pay rent by 1500');
    expect(stripWhenBits('buy daily wear')).toBe('buy daily wear');
    for (const t of ['remind me to pay rent every monday at 5pm', 'remind me to pay rent on 5th at 5pm'])
      expect(localParse(t, ctx).sure, t).toBe(false);
    const r = localParse('remind me to take meds daily at 9pm', ctx);
    expect(r.sure && r.items[0]).toMatchObject({ text: 'take meds', repeat: 'daily' });
  });
  it('daily to-do only from the start or end', () => {
    const env = { now };
    expect(todoAdd({}, 'buy daily wear shirts', 'today', '', '', env).todo?.text).toBe('buy daily wear shirts');
    expect(todoAdd({}, 'daily walk', 'today', '', '', env).settings.todoDaily?.[0].text).toBe('walk');
    expect(todoAdd({}, 'walk every day', 'today', '', '', env).settings.todoDaily?.[0].text).toBe('walk');
  });
});

describe('dates and times', () => {
  it('words that only start like a day or month', () => {
    expect(parseWhen('pay it next month', now).due).toBe('2026-04-01');
    expect(parseWhen('pay it this month', now).due).toBe('2026-03-31');
    for (const t of ['put on sunscreen', 'buy 2 decaf', '3 mayonnaise', 'pay on 31 feb'])
      expect(parseWhen(t, now).due, t).toBeNull();
    expect(parseWhen('on monday', now).due).toBe('2026-03-16');
    expect(parseWhen('5 march', now).due).toBe('2027-03-05');
  });
  it('counts are not times, baje is', () => {
    expect(findTimes('2 to 3 rotis')).toEqual([]);
    expect(findTimes('8 to 10 pushups')).toEqual([]);
    expect(findTimes('call at 20 to 4')[0].time).toBe('15:40');
    expect(findTimes('10 to 5')[0].time).toBe('16:50');
    expect(findTimes('subah 6 baje')[0].time).toBe('06:00');
    expect(findTimes('raat 11 baje')[0].time).toBe('23:00');
    expect(findTimes('raat 1 baje')[0].time).toBe('01:00');
  });
});

describe('water amounts', () => {
  const U = waterUnits(settings);
  const cases: [string, number][] = [
    ['half glass', 100],
    ['half a glass', 100],
    ['1/2 glass', 100],
    ['1 and half litre', 1500],
    ['1 1/2 litre', 1500],
    ['1,000 ml', 1000],
    ['1,5 l', 1500],
    ['dedh litre', 1500],
    ['300ml glass', 300],
    ['a glass of 300 ml', 300],
    ['2 glasses of 300ml', 600],
    ['500ml bottle', 500],
    ['2 glass', 400],
  ];
  it.each(cases)('%s', (t, ml) => {
    expect(parseWaterAmount(t, U).ml).toBe(ml);
    expect(aiParse(t, settings).ml).toBe(ml);
    expect(extractWaterMl(t)).toBe(ml);
    expect(aiExtract(t)).toBe(ml);
  });
  it('two amounts still add up', () => {
    expect(parseWaterAmount('1 glass and 300ml', U).ml).toBe(500);
  });
});

describe('commands', () => {
  const w = { settings, data: {}, ui: {} } as unknown as AiWorld;
  it('other goals and food counts', () => {
    expect(localCommand('set my steps goal to 8000', w, { now })).toBeNull();
    expect(localCommand('set my protein goal to 120', w, { now })).toBeNull();
    expect(localCommand('change lunch to 2 rotis', w, { now })).toBeNull();
    expect(new RegExp(TIMEPAIR.source, 'i').test('set lunch to 2 pm')).toBe(true);
  });
});

describe('corrections', () => {
  const card = (): Proposal => ({
    cat: 'water',
    text: 'water 200ml',
    time: '10:00',
    day: 'today',
    status: 'added',
    entryId: 'a',
    entryKey: '2026-03-10',
  });
  const world = () =>
    ({
      settings,
      data: { '2026-03-10': [{ id: 'a', cat: 'water', text: 'water 900ml', time: '10:00', createdAt: 1 }] },
      ui: {},
    }) as unknown as AiWorld;
  const hist = (t: string): ChatMsg[] => [
    { role: 'model', text: 'ok', proposals: [card()] },
    { role: 'user', text: t },
  ];
  it('another thing does not retime the last card', () => {
    for (const t of ['actually I had lunch at 2pm', 'actually slept at 11pm'])
      expect(understandFix(t, hist(t), world()), t).toBeNull();
  });
  it('only changed fields are written', () => {
    const r = understandFix('sorry 11 am', hist('sorry 11 am'), world());
    expect(r?.world.data['2026-03-10']).toMatchObject([{ text: 'water 900ml', time: '11:00' }]);
  });
});
