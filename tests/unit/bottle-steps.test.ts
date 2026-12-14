import { describe, expect, it } from 'vitest';
import {
  BOTTLE_STEP_MAX_ML,
  bedMsOf,
  bottleDrives,
  bottleDrunk,
  bottleNow,
  bottleStepAlerts,
  bottleStepLabel,
  bottleStepSub,
  bottleStepText,
  bottleWidget,
} from '../../src/lib/water/bottleSteps';
import { bottleHomeItems, bottleLive, bottleStepDone } from '../../src/lib/home/inputs';
import type { AllData, Entry } from '../../src/lib/storage/types';

const at = (h: number, m = 0) => new Date(2026, 11, 13, h, m, 0, 0);
const ms = (h: number, m = 0) => at(h, m).getTime();
const MIN = 60000;
const KEY = '2026-12-13';
const w = (id: string, ml: number, t: number): Entry => ({
  id,
  text: 'water ' + ml + 'ml',
  cat: 'water',
  time: '',
  createdAt: t,
});
// 750 ml bottle from 10:00, finish by 12:00: marks every 20 min (7 marks)
const O = { start: ms(10), size: 750, by: ms(12) };
const BED = ms(23);

describe('bottle steps (on plan)', () => {
  it('a fresh bottle: the next step is the first mark, read as a mark', () => {
    const b = bottleNow(O, 0, ms(10, 1), BED);
    expect(b.catchUp).toBe(false);
    expect(b.next?.mark).toBe(1);
    expect(b.marks.length).toBe(7);
    expect(b.marks[b.marks.length - 1].level).toBe(750);
    expect(bottleStepText(b.next!, ms(10, 1))).toBe('Drink to mark 1 by 10:00 am');
    expect(bottleStepSub(b, b.next!)).toBe(b.next!.ml + ' ml from your 750 ml bottle');
    expect(bottleDrives(b)).toBe(true);
  });
  it('water drunk counts toward the bottle: the next mark is the first above it', () => {
    const b = bottleNow(O, 250, ms(10, 30), BED);
    const nx = b.next!;
    expect(nx.level).toBeGreaterThan(250);
    expect(nx.ml).toBe(nx.level - 250);
    expect(b.marks.filter((m) => m.reached).every((m) => m.level <= 250)).toBe(true);
    // steps are cumulative and end at the bottle size
    expect(b.steps[b.steps.length - 1].level).toBe(750);
    expect(b.steps.reduce((a, s) => a + s.ml, 0)).toBe(500);
  });
  it('one step late is not yet behind (a step of grace)', () => {
    const b = bottleNow(O, 0, ms(10, 15), BED);
    expect(b.catchUp).toBe(false);
    expect(b.due).toBe(true);
  });
  it('drunk to the end: finished, no next step, the bottle stops driving', () => {
    const b = bottleNow(O, 760, ms(11), BED);
    expect(b.finished).toBe(true);
    expect(b.next).toBeNull();
    expect(bottleDrives(b)).toBe(false);
  });
});

describe('bottle catch-up', () => {
  it('behind with time left: spread out to the finish-by time, at most 250 ml, steps at least 20 min apart', () => {
    const b = bottleNow(O, 100, ms(11), BED);
    expect(b.catchUp).toBe(true);
    expect(b.left).toBe(650);
    expect(b.gapMin).toBe(20);
    expect(b.steps.reduce((a, s) => a + s.ml, 0)).toBe(650);
    expect(b.steps[0].at).toBe(ms(11));
    expect(b.steps[b.steps.length - 1].at).toBe(ms(12));
    expect(b.steps.every((s) => s.ml <= 250)).toBe(true);
    for (let i = 1; i < b.steps.length; i++) expect(b.steps[i].at - b.steps[i - 1].at).toBeGreaterThanOrEqual(20 * MIN);
    const mls = b.steps.map((s) => s.ml);
    expect(Math.max(...mls) - Math.min(...mls)).toBeLessThanOrEqual(10);
    expect(b.steps.every((s) => s.mark === null)).toBe(true);
    expect(b.newBy).toBeNull();
    expect(bottleStepText(b.steps[0], ms(11))).toBe('Drink ' + b.steps[0].ml + ' ml now');
    expect(bottleStepSub(b, b.steps[0])).toBe(
      'Catching up: 650 ml left, at most 250 ml every 20 min. Done by 12:00 pm.',
    );
    expect(bottleStepLabel(b)).toBe('Catch up');
  });
  it('max 250 ml in one step, never more (the 600 ml bug)', () => {
    expect(BOTTLE_STEP_MAX_ML).toBe(250);
    const big = { start: ms(8), size: 2000, by: ms(12) };
    const b = bottleNow(big, 0, ms(11, 30), BED);
    expect(b.steps.every((s) => s.ml <= 250)).toBe(true);
    expect(b.steps.length).toBe(8);
    expect(b.steps.reduce((a, s) => a + s.ml, 0)).toBe(2000);
    const odd = bottleNow(big, 3, ms(11, 30), BED);
    expect(odd.steps.every((s) => s.ml <= 250)).toBe(true);
    expect(odd.steps.reduce((a, s) => a + s.ml, 0)).toBe(1997);
  });
  it('not enough time: the finish moves later, steps stay small and one gap apart', () => {
    // 1000 ml left at 11:30, finish-by 12:00: 4 steps x 20 min -> last step 12:30
    const b = bottleNow({ start: ms(10), size: 1000, by: ms(12) }, 0, ms(11, 30), BED);
    expect(b.steps.map((s) => s.ml)).toEqual([250, 250, 250, 250]);
    expect(b.steps.map((s) => s.at)).toEqual([ms(11, 30), ms(11, 50), ms(12, 10), ms(12, 30)]);
    expect(b.newBy).toBe(ms(12, 30));
    expect(b.end).toBe(ms(12, 30));
    expect(bottleStepSub(b, b.steps[0])).toBe(
      'Catching up: 1000 ml left, at most 250 ml every 20 min. New finish 12:30 pm.',
    );
  });
  it('past the finish-by time: the rest from now, one gap apart, new finish', () => {
    const b = bottleNow({ start: ms(8), size: 1200, by: ms(10) }, 0, ms(11), BED, 15);
    expect(b.catchUp).toBe(true);
    expect(b.steps.length).toBe(5);
    expect(b.steps.every((s) => s.ml <= 250)).toBe(true);
    expect(b.steps[1].at - b.steps[0].at).toBe(15 * MIN);
    expect(b.newBy).toBe(ms(12));
    expect(b.due).toBe(true);
  });
  it('the urine gap: 15 or 20 min, never closer than 15', () => {
    const late = { start: ms(8), size: 1000, by: ms(10) };
    expect(bottleNow(late, 0, ms(11), BED, 15).steps[1].at - ms(11)).toBe(15 * MIN);
    expect(bottleNow(late, 0, ms(11), BED, 20).steps[1].at - ms(11)).toBe(20 * MIN);
    expect(bottleNow(late, 0, ms(11), BED, 5).gapMin).toBe(15);
  });
  it('no steps in the last 2 hours before bed: stops there and says so kindly', () => {
    // bed 23:00 -> last step 21:00; 1000 ml left at 20:30 needs 4 steps (20:30, 20:50, 21:10, 21:30)
    const b = bottleNow({ start: ms(18), size: 1000, by: ms(20) }, 0, ms(20, 30), BED);
    expect(b.cutoff).toBe(ms(21));
    expect(b.steps.map((s) => s.at)).toEqual([ms(20, 30), ms(20, 50)]);
    expect(b.short).toBe(500);
    expect(b.steps.every((s) => s.at <= ms(21))).toBe(true);
    expect(bottleStepSub(b, b.steps[0])).toBe(
      'Catching up: 1000 ml left, at most 250 ml every 20 min. No sips in the last 2 hours before bed, so the last one is at 8:50 pm and 500 ml can stay in the bottle.',
    );
  });
  it('within 2 hours of bed: no steps at all', () => {
    const b = bottleNow({ start: ms(20), size: 750, by: ms(22) }, 0, ms(21, 30), BED);
    expect(b.steps).toEqual([]);
    expect(b.short).toBe(750);
    expect(bottleDrives(b)).toBe(false);
  });
  it('on plan: marks are never more than 250 ml apart either', () => {
    const b = bottleNow({ start: ms(10), size: 1000, by: ms(10, 30) }, 0, ms(10, 1), BED);
    expect(b.catchUp).toBe(false);
    expect(b.steps.every((s) => s.ml <= 250)).toBe(true);
    expect(bottleStepLabel(b)).toBe('Now');
  });
});

describe('bottle water and helpers', () => {
  it('water logged since the bottle opened counts (yesterday too); older water does not', () => {
    const data: AllData = {
      [KEY]: [w('a', 300, ms(9, 50)), w('b', 200, ms(10, 10)), w('c', 150, ms(10, 40))],
    };
    expect(bottleDrunk(data, O, ms(11))).toBe(350);
  });
  it('bedtime from the profile; after midnight is the next night', () => {
    expect(bedMsOf({ profile: { bed: '22:30' } } as never, ms(12))).toBe(ms(22, 30));
    expect(bedMsOf({ profile: { bed: '00:30' } } as never, ms(12))).toBe(ms(24, 30));
    expect(bedMsOf({}, ms(12))).toBe(ms(23));
  });
  it('alerts: one per step still to come, saying the mark and the finish time', () => {
    const b = bottleNow(O, 0, ms(10, 1), BED);
    const a = bottleStepAlerts(b, ms(10, 1), ms(13));
    expect(a.length).toBe(b.steps.filter((s) => s.at > ms(10, 2)).length);
    expect(a[0].body).toMatch(/^Drink to mark 2 \(\d+ ml\)$/);
    expect(new Set(a.map((x) => x.tag)).size).toBe(a.length);
  });
  it('the widget gets the same steps: [time, level, mark]', () => {
    const b = bottleNow(O, 250, ms(10, 30), BED);
    const wd = bottleWidget(b, O);
    expect(wd).toMatchObject({ size: 750, drunk: 250, start: O.start, catchUp: false });
    expect(wd.steps[0]).toEqual([b.steps[0].at, b.steps[0].level, b.steps[0].mark]);
  });
});

describe('Home follows the bottle', () => {
  const S = { bottleOpen: O };
  it('Home items are the bottle steps, with the step text', () => {
    const items = bottleHomeItems({ [KEY]: [w('b', 250, ms(10, 10))] }, S, 2500, at(10, 30))!;
    expect(items[0].kind).toBe('bottle');
    expect(items[0].what).toMatch(/^Drink to mark \d by /);
    expect(items[0].by).toBe('12:00 pm');
  });
  it('no open bottle: no bottle items', () => {
    expect(bottleHomeItems({}, {}, 2500, at(10))).toBeNull();
    expect(bottleLive({}, {}, 2500, at(10))).toBeNull();
  });
  it('Drank it logs the step water as bottle water, counted in the day total', () => {
    const r = bottleStepDone({}, S, 2500, at(10, 1), () => 0.5)!;
    expect(r.key).toBe(KEY);
    expect(r.entry).toMatchObject({ cat: 'water', bottle: true, createdAt: ms(10, 1) });
    expect(r.finished).toBe(false);
    expect(r.toast).toBe('Logged ' + r.entry.text.replace(/\D/g, '') + ' ml from your bottle');
    expect(r.settings.bottleOpen).toEqual(O);
  });
  it('the last step finishes and closes the bottle, so the regular plan comes back', () => {
    const data: AllData = { [KEY]: [{ ...w('x', 700, ms(11)), bottle: true }] };
    const r = bottleStepDone(data, S, 2500, at(11, 50), () => 0.5)!;
    expect(r.finished).toBe(true);
    expect(r.settings.bottleOpen).toBeNull();
    expect(r.settings.bottleLast).toMatchObject({ ml: 750, n: 2 });
    expect(r.toast).toBe('Bottle finished: 750 ml logged');
  });
});

describe('the Water timeline while a bottle is open', () => {
  it('shows only the bottle steps: reached marks, the next step, the rest planned', async () => {
    const { bottleTimelineModel, bottleUpcomingRows, input } = await import('../../src/lib/waterPlan/v2/ui');
    const { plan } = await import('../../src/lib/waterPlan/v2/engine');
    const S = { profile: { wake: '06:30', bed: '23:00' }, waterTarget: 2500, wp2: { on: true } } as never;
    const P = plan(input({}, S, KEY, 10 * 60 + 30));
    if (!P.on) throw new Error('plan off');
    const b = bottleNow(O, 250, ms(10, 30), BED);
    const t = bottleTimelineModel(P, S, b);
    const reached = b.marks.filter((m) => m.reached).length;
    expect(t.segs.length).toBe(reached + b.steps.length);
    expect(t.segs.filter((s) => s.cls === 'next').length).toBe(1);
    expect(t.segs.filter((s) => s.cls === 'done').length).toBe(reached);
    expect(t.segs.some((s) => s.cls === 'missed' || s.cls === 'none')).toBe(false);
    expect(t.label).toMatch(/^Your bottle steps today/);
    const rows = bottleUpcomingRows(b, ms(10, 30));
    expect(rows[0].first).toBe(true);
    expect(rows[0].note).toMatch(/^to mark \d$/);
    expect(rows.map((r) => r.ml)).toEqual(b.steps.slice(0, 6).map((s) => s.ml));
  });
});
