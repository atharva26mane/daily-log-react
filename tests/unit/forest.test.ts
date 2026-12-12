import { describe, expect, it } from 'vitest';
import * as fr from '../../src/lib/forest/forest';
import { bestDay, bestDaySig, ghostView } from '../../src/lib/forest/ghost';
import { crabMood, crabLine, happyAfterSip, crabClass, planNext } from '../../src/lib/forest/crab';
import type { CrabInput } from '../../src/lib/forest/crab';
import * as tr from '../../src/lib/forest/tree';
import type { AllData, Entry } from '../../src/lib/storage/types';

const w = (ml: number, time: string): Entry => ({
  id: ml + time,
  text: 'water ' + ml + 'ml',
  cat: 'water',
  time,
  createdAt: 1,
});
const mlOf = (e: Entry) => +(e.text.match(/(\d+)\s*ml/) || [0, 0])[1] || 0;
const totalOf = (data: AllData) => (k: string) =>
  (data[k] || []).filter((e) => e.cat === 'water').reduce((s, e) => s + mlOf(e), 0);

describe('forest', () => {
  it('hash and day names', () => {
    expect(fr.forestHash('')).toBeCloseTo(2166136261 / 4294967295);
    expect(fr.forestHash('2026-12-12')).toBe(fr.forestHash('2026-12-12'));
    expect(fr.forestHash('a')).not.toBe(fr.forestHash('b'));
    expect(fr.niceDay('2026-12-12')).toBe('Sat 12 Dec');
  });

  const data: AllData = {
    '2026-12-05': [w(2500, '09:00')],
    '2026-12-06': [w(1600, '09:00')],
    '2026-12-07': [w(500, '09:00')],
    '2026-12-08': [w(2500, '09:00')],
    '2026-12-09': [w(2600, '09:00')],
    '2026-12-10': [],
    '2026-12-11': [w(3000, '09:00')],
    '2026-12-12': [w(1000, '09:00')],
  };
  const T = '2026-12-12';
  const wo = totalOf(data);

  it('day kinds', () => {
    const first = fr.firstDay(data, T);
    expect(first).toBe('2026-12-05');
    expect(fr.firstDay({}, T)).toBe(T);
    expect(fr.dayKind('2026-12-13', first, T, wo, 2500).k).toBe('future');
    expect(fr.dayKind(T, first, T, wo, 2500)).toEqual({ k: 'grow', ml: 1000, p: 0.4, today: true });
    expect(fr.dayKind('2026-12-04', first, T, wo, 2500).k).toBe('none');
    expect(fr.dayKind('2026-12-05', first, T, wo, 2500).k).toBe('tree');
    expect(fr.dayKind('2026-12-06', first, T, wo, 2500).k).toBe('young'); // 64%
    expect(fr.dayKind('2026-12-07', first, T, wo, 2500).k).toBe('dry');
  });

  it('stats: trees, best streak, current streak from yesterday', () => {
    const st = fr.forestStats('2026-12-05', T, wo, 2500);
    expect(st).toEqual({ trees: 4, best: 2, cur: 1 });
    const done = { ...data, [T]: [w(2500, '09:00')] };
    expect(fr.forestStats('2026-12-05', T, totalOf(done), 2500)).toEqual({ trees: 5, best: 2, cur: 2 });
    expect(fr.forestStripSub(st)).toBe('4 trees');
    expect(fr.forestStripSub({ trees: 5, best: 2, cur: 2 })).toBe('5 trees, 2-day streak');
    expect(fr.forestStripSub({ trees: 1, best: 1, cur: 1 })).toBe('1 tree');
    expect(fr.forestStripSub({ trees: 0, best: 0, cur: 0 })).toBe('Reach your goal to grow your first tree');
    expect(fr.forestStatLabels({ trees: 1, best: 3, cur: 0 })).toEqual([
      ['1', 'tree'],
      ['0', 'day streak'],
      ['3', 'best streak'],
    ]);
  });

  it('grid of 8 weeks, front row is this week from Monday', () => {
    const cells = fr.forestCells('2026-12-05', T, wo, 2500);
    expect(cells.length).toBe(56);
    expect(cells[49].key).toBe('2026-12-07');
    expect(cells[55].key).toBe('2026-12-13');
    expect(cells[0].key).toBe('2026-10-19');
    expect(cells[0].scale).toBeCloseTo(0.52);
    expect(cells[55].scale).toBeCloseTo(1);
    expect(cells[54].label).toBe('Sat 12 Dec: 1,000 ml, growing now');
    expect(cells[55].label).toBe('Sun 13 Dec: coming up');
    expect(cells[0].label).toBe('Mon 19 Oct: before you started');
  });

  it('captions', () => {
    const first = '2026-12-05';
    const K = (k: string) => fr.dayKind(k, first, T, wo, 2500);
    expect(fr.forestCaption('', null)).toBe('Tap a tree to see that day.');
    expect(fr.forestCaption('2026-12-05', K('2026-12-05'))).toBe('Sat 5 Dec: 2,500 ml. Goal reached, a tree grew.');
    expect(fr.forestCaption('2026-12-06', K('2026-12-06'))).toBe('Sun 6 Dec: 1,600 ml. Close, a young tree.');
    expect(fr.forestCaption('2026-12-07', K('2026-12-07'))).toBe('Mon 7 Dec: 500 ml. A dry day.');
    expect(fr.forestCaption(T, K(T))).toBe('Sat 12 Dec: 1,000 ml. Today. Your tree grows as you drink.');
    expect(fr.forestCaption('2026-12-13', K('2026-12-13'))).toBe('Sun 13 Dec: not here yet.');
    expect(fr.forestCaption('2026-12-01', K('2026-12-01'))).toBe('Tue 1 Dec: before you started.');
  });

  it('plants', () => {
    expect(fr.treeVariant(0.2)).toBe('pine');
    expect(fr.treeVariant(0.5)).toBe('round');
    expect(fr.treeVariant(0.9)).toBe('tall');
    expect(fr.plantSvg('tree', 0.2, 1)).toContain('scale(0.940)');
    expect(fr.plantSvg('young', 0.5, 1)).toContain('scale(0.500)');
    expect(fr.plantSvg('grow', 0.9, 0.5)).toContain('scale(0.520)');
    expect(fr.plantSvg('grow', 0.9, 0)).not.toContain('scale(');
    expect(fr.plantSvg('none', 0.1, 0)).toContain('circle');
    expect(fr.stripDays('2026-12-05', T, wo, 2500).map((d) => d.kind.k)).toEqual([
      'young',
      'dry',
      'tree',
      'tree',
      'dry',
      'tree',
      'grow',
    ]);
    expect(fr.shouldPlant(false, true, false)).toBe(true);
    expect(fr.shouldPlant(null, true, false)).toBe(false);
    expect(fr.shouldPlant(false, true, true)).toBe(false);
  });
});

describe('ghost race', () => {
  const T = '2026-12-12';
  const data: AllData = {
    '2026-12-10': [w(1500, '08:00'), w(1000, '11:00')], // reaches 2500 at 11:00
    '2026-12-11': [w(2500, '10:00')], // reaches at 10:00 -> best
    '2026-12-09': [w(3000, '01:00')], // 01:00 counts as 25:00 (late) -> later than 10:00
    '2026-12-08': [w(500, '09:00')], // under 40%
  };
  it('best day: earliest to reach the goal', () => {
    const b = bestDay(data, T, 2500, mlOf)!;
    expect(b.k).toBe('2026-12-11');
    expect(b.reach).toBe(600);
    expect(b.score).toBe(100000 - 600);
    expect(bestDay({ '2026-12-08': [w(500, '09:00')] }, T, 2500, mlOf)).toBeNull();
    // no day reached: the biggest day
    const nb = bestDay({ '2026-12-10': [w(1200, '08:00')], '2026-12-11': [w(1100, '08:00')] }, T, 2500, mlOf)!;
    expect(nb.k).toBe('2026-12-10');
    expect(nb.reach).toBeNull();
    // today is never a candidate
    expect(bestDay({ [T]: [w(3000, '05:00')] }, T, 2500, mlOf)).toBeNull();
    expect(bestDaySig(data, T, 2500, mlOf)).toContain('|1:10:00=2500');
  });
  it('ghost texts', () => {
    const b = bestDay(data, T, 2500, mlOf)!;
    expect(ghostView(b, 500, 0, 2500, false)).toEqual({
      text: 'Best you started at 10:00',
      who: 'Best you (Fri 11 Dec)',
      showLine: false,
    });
    expect(ghostView(b, 700, 2500, 2500, false)!.text).toBe('Goal done. Best you got there at 10:00');
    expect(ghostView(b, 700, 2600, 2500, false)!.text).toBe('Goal done. Best you got there at 10:00');
    expect(ghostView(b, 700, 1000, 2500, false)!.text).toBe('Best you had 2,500 ml by now');
    const b2 = bestDay({ '2026-12-10': [w(1000, '08:00'), w(200, '09:00')] }, T, 2500, mlOf)!;
    expect(ghostView(b2, 540, 1500, 2500, false)!.text).toBe('Ahead of best you by 300 ml');
    expect(ghostView(b2, 540, 1230, 2500, false)!.text).toBe('Neck and neck with best you');
    expect(ghostView(b2, 540, 2500, 2500, false)!.text).toBe('Goal done. Best you had 1,200 ml');
    expect(ghostView(b, 700, 0, 2500, true)).toBeNull();
    expect(ghostView(null, 700, 0, 2500, false)).toBeNull();
  });
});

describe('crab pal', () => {
  const base = (o: Partial<CrabInput> = {}): CrabInput => ({
    nowMs: 1000,
    nowMin: 600,
    total: 1000,
    goal: 2500,
    wake: '06:30',
    bed: '23:00',
    waters: [{ time: '09:30' }],
    plan: null,
    celebUntil: 0,
    happyUntil: 0,
    ...o,
  });
  it('moods', () => {
    expect(crabMood(base())).toBe('ok');
    expect(crabMood(base({ celebUntil: 2000, nowMin: 100 }))).toBe('happy');
    expect(crabMood(base({ nowMin: 374 }))).toBe('asleep'); // before wake - 15
    expect(crabMood(base({ nowMin: 375, waters: [] }))).toBe('ok');
    expect(crabMood(base({ nowMin: 1381 }))).toBe('asleep');
    expect(crabMood(base({ total: 2500 }))).toBe('party');
    expect(crabMood(base({ happyUntil: 2000 }))).toBe('happy');
    expect(crabMood(base({ waters: [] }))).toBe('sleepy'); // none yet, 3.5 h after waking
    expect(crabMood(base({ waters: [{ time: '07:00' }] }))).toBe('sleepy'); // 3 h since the last
    expect(crabMood(base({ nowMin: 1200, total: 1000 }))).toBe('sleepy'); // far below the pace
    expect(crabMood(base({ plan: { on: true, status: 'behind' } }))).toBe('sleepy');
    expect(crabMood(base({ plan: { on: true, status: 'ok' }, waters: [] }))).toBe('ok');
    // bed after midnight
    expect(crabMood(base({ bed: '01:00', nowMin: 1470, total: 2000, waters: [{ time: '00:00' }] }))).toBe('ok');
    // OLD-BUG: wake before 04:00 reads as asleep in the early morning (now is shifted, wake is not)
    expect(crabMood(base({ wake: '03:00', nowMin: 1650 }))).toBe('asleep');
  });
  it('lines', () => {
    expect(crabLine('asleep', 0, 2500, null)).toBe('Shh. Sleeping. See you in the morning.');
    expect(crabLine('party', 2600, 2500, null)).toBe('We did it! 2,600 ml today.');
    expect(crabLine('happy', 0, 2500, null)).toBe('Ahh, that felt good.');
    expect(crabLine('sleepy', 0, 2500, null)).toBe('I am drying out... a glass with me?');
    expect(crabLine('sleepy', 0, 2500, { on: true, due: { amt: 250, at: 600 } })).toBe(
      'I am drying out... 250 ml now?',
    );
    expect(crabLine('ok', 1000, 2500, null)).toBe('1,000 ml so far. 1,500 ml to go.');
    expect(crabLine('ok', 1000, 2500, { on: true, next: { amt: 200, at: 840 } })).toBe(
      '1,000 ml so far. Next: 200 ml at 14:00.',
    );
    expect(planNext({ on: false, due: { amt: 1, at: 1 } })).toBe('');
  });
  it('happy after a sip, classes', () => {
    expect(happyAfterSip(1000, 1250, 10000, 0, 0)).toBe(15000);
    expect(happyAfterSip(1000, 1250, 3000, 0, 0)).toBe(0); // first 4 s after start
    expect(happyAfterSip(null, 1250, 10000, 0, 7)).toBe(7);
    expect(happyAfterSip(1250, 1250, 10000, 0, 7)).toBe(7);
    expect(crabClass('party')).toEqual({ cls: 'pal m-party bounce', slow: false });
    expect(crabClass('asleep')).toEqual({ cls: 'pal m-asleep', slow: true });
  });
});

describe('tree scene', () => {
  it('day index and scene pick', () => {
    expect(tr.sceneDay(new Date(2026, 10, 28, 4, 0).getTime())).toBe(0);
    expect(tr.sceneDay(new Date(2026, 10, 28, 3, 59).getTime())).toBe(-1);
    expect(tr.pickScene(new Date(2026, 10, 20, 12).getTime(), 3)).toBe(1); // -8 mod 3
    expect(tr.pickScene(Date.now())).toBe(0);
  });
  it('size', () => {
    expect(tr.sceneSize(360, 3)).toEqual({ W: 900, H: 1204, dpr: 2.5 });
    expect(tr.sceneSize(0, 0)).toEqual({ W: 360, H: 482, dpr: 1 });
  });
  it('gust and bend', () => {
    expect(tr.gustAt(1, 3.2)).toBe(0);
    expect(tr.gustAt(1, 0)).toBe(0);
    expect(tr.gustAt(1, 0.15)).toBeCloseTo(0.5 * Math.exp(-0.1725) * Math.sin(1.525));
    expect(tr.bendAt(100, 100, 5, 0, 1, false)).toBeCloseTo(0); // base does not move
    expect(tr.bendAt(0, 100, 0, 1, 1, true)).toBeCloseTo(11 * 0.3);
    expect(tr.windAt(0, 0)).toBeCloseTo(0.14);
  });
  it('petals', () => {
    const r = () => 0.5;
    const p = tr.spawnPetals([], 80, 100, 100, 1, ['#a', '#b'], r);
    expect(p.length).toBe(70);
    expect(p[0]).toMatchObject({ x: 62.5, y: 37.5, c: '#b' });
    expect(tr.stepPetal({ ...p[0], y: 97 }, 0, 0, 100, 100, 1)).toBeNull();
    expect(tr.stepPetal(p[0], 0, 0, 100, 100, 1)).not.toBeNull();
    expect(tr.petalAlpha(10, 100)).toBe(0);
    expect(tr.petalAlpha(50, 100)).toBeCloseTo(0.9);
    expect(tr.petalAlpha(93.5, 100)).toBeCloseTo(0.45);
    expect(tr.strayPetal(3, false, 0.01)).toBe(true);
    expect(tr.strayPetal(7, false, 0.01)).toBe(false);
  });
  it('gust on every 3rd open, random gust', () => {
    expect(tr.nextOpens(null)).toBe(1);
    expect(tr.nextOpens('2')).toBe(3);
    expect(tr.openGust(3)).toEqual({ amp: 0.8, afterMs: 1800 });
    expect(tr.openGust(4)).toBeNull();
    expect(tr.randomGust(0.3, 0.5)).toBeCloseTo(0.75);
    expect(tr.randomGust(0.35, 0.5)).toBeNull();
  });
});

describe('plantSvg colours (old markup: quoted fill / stroke values)', () => {
  it('writes every colour as a quoted attribute', () => {
    const all = (['tree', 'young', 'grow', 'dry', 'future', 'none'] as const)
      .map((k) => fr.plantSvg(k, 0.5, 0.5) + fr.plantSvg(k, 0.1, 0) + fr.plantSvg(k, 0.9, 1))
      .join('');
    expect(all).not.toMatch(/(fill|stroke)=[^"]/);
    expect(fr.plantSvg('tree', 0.2, 1)).toContain('fill="#8a6a4a"');
    expect(fr.plantSvg('tree', 0.6, 1)).toContain('fill="#609966"');
    expect(fr.plantSvg('dry', 0.2, 1)).toContain('fill="#c9a77c"');
    expect(fr.plantSvg('future', 0.2, 1)).toContain('stroke="#40513b"');
    const doc = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg">' + all + '</svg>',
      'image/svg+xml',
    );
    expect(doc.getElementsByTagName('parsererror').length).toBe(0);
  });
});
