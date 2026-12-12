// Whole-bottle tracking and bottle pace. The pace cases are ported from old
// tests/bottle-pace-tests.js (the logic parts; the card layout, 44 px and 320 px checks are Phase 4).
import { describe, expect, it } from 'vitest';
import type { Entry, Settings } from '../../src/lib/storage/types';
import {
  bottleChat,
  bottleCtx,
  bottleDur,
  bottleLog,
  bottlePlan,
  bottlePreview,
  bottleScheduleItems,
  bottleSettingsValue,
  bottleStrip,
  bottleTimesOk,
  finishBottle,
  finishToast,
  startBottle,
  undoBottle,
  validateBottleSize,
  type BottleOpen,
} from '../../src/lib/water/bottle';
import {
  autoMinutes,
  clock12,
  ensureBy,
  paceAlerts,
  paceCard,
  paceHomeItems,
  paceLabel,
  paceOpen,
  paceSetBy,
  paceSips,
  paceState,
  paceTick,
  planRate,
} from '../../src/lib/water/bottlePace';
import { planToday } from '../../src/lib/waterPlan/v2/ui';

const DAY = '2026-12-11';
const T0 = new Date(2026, 11, 11, 10, 0);
const SET: Settings = {
  onboarded: 'done',
  waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  wp2: { on: true },
  bottle: { size: 750 },
};
const MIN = 60000;

describe('bottle', () => {
  it('start, strip, chat and AI line', () => {
    const s = startBottle(SET, T0.getTime());
    expect(s).toEqual({ open: { start: T0.getTime(), size: 750 }, toast: 'Bottle started at 10:00' });
    const open: Settings = { ...SET, bottleOpen: s.open };
    expect(bottleStrip(open, T0.getTime() + 95 * MIN, DAY, false)).toMatchObject({
      kind: 'open',
      title: '750 ml bottle',
      sub: 'Since 10:00 · 1h 35m',
      button: 'Finish',
    });
    expect(bottleStrip(SET, T0.getTime(), DAY, false)).toMatchObject({
      kind: 'start',
      title: '750 ml bottle',
      button: 'Start',
    });
    expect(bottleStrip({}, T0.getTime(), DAY, false)).toMatchObject({ kind: 'setup', button: 'Set up' });
    expect(bottleStrip(SET, T0.getTime(), DAY, true)).toEqual({ kind: 'hidden' });
    expect(bottleChat('started a new bottle', SET)).toEqual({
      reply: 'Started your 750 ml bottle. Tell me when you finish it.',
      act: { type: 'start' },
    });
    expect(bottleChat('started a new bottle', open)?.act).toBeNull();
    expect(bottleChat('finished half the bottle', open)).toEqual({
      reply: 'Logged 375 ml, spread from 10:00 to now.',
      act: { type: 'finish', ml: 375 },
    });
    expect(bottleChat('drank the bottle', {})?.reply).toMatch(/^Tell me your bottle size first/);
    expect(bottleChat('water 200', SET)).toBeNull();
    expect(bottleChat('my bottle is blue', SET)).toBeNull();
    expect(bottleCtx(open)).toBe("BOTTLE: the user's bottle holds 750 ml; one is open since 10:00.");
    expect(bottleCtx({})).toBe('BOTTLE: no bottle size set.');
  });
  it('a finished bottle is logged once, spread over the time it took, and can be undone', () => {
    const now = new Date(T0.getTime() + 90 * MIN);
    const f = finishBottle({ ...SET, bottleOpen: { start: T0.getTime(), size: 750 } }, now.getTime());
    expect(f).toEqual({ total: 750, from: T0.getTime() });
    const log = bottleLog(750, f!.from, null, now, () => 0.5);
    expect(log.n).toBe(8);
    expect(log.entries.reduce((a, e) => a + parseInt(e.text.slice(6), 10), 0)).toBe(750);
    expect(log.entries.every((e) => e.bottle && e.cat === 'water')).toBe(true);
    expect(log.entries[log.n - 1].time).toBe('11:30');
    expect(finishToast(750, log.n)).toBe('Logged 750 ml in 8 parts');
    const data = {
      [DAY]: [...log.entries, { id: 'x', text: 'tea', cat: 'food', time: '09:00', createdAt: 1 } as Entry],
    };
    expect(undoBottle(data, log.last)).toEqual({ key: DAY, list: [data[DAY][8]] });
    expect(undoBottle(data, null)).toBeNull();
    expect(finishBottle({}, now.getTime())).toBeNull();
    expect(finishBottle(SET, now.getTime())).toEqual({ total: 750, from: now.getTime() - 90 * MIN });
  });
  it('bottle plan rules', () => {
    const s = T0.getTime();
    expect(bottlePlan(500, s, s + 10 * MIN, DAY)).toEqual([{ ml: 500, at: s + 10 * MIN }]);
    expect(bottlePlan(100, s, s + 60 * MIN, DAY)).toHaveLength(1);
    const p = bottlePlan(333, s, s + 60 * MIN, DAY);
    expect(p.reduce((a, x) => a + x.ml, 0)).toBe(333);
    expect(p).toHaveLength(3);
    const early = bottlePlan(500, new Date(2026, 11, 11, 2, 0).getTime(), s, DAY);
    expect(early[0].at).toBeGreaterThan(new Date(2026, 11, 11, 4, 0).getTime());
  });
  it('preview, time checks, sizes and the 3 h nudge', () => {
    const s = T0.getTime();
    expect(bottlePreview(750, s, s + 90 * MIN, s + 90 * MIN, DAY)).toEqual({
      text: '8 sips of about 90 ml, from 10:11 to 11:30.',
      disabled: false,
      button: 'Log 750 ml',
    });
    expect(bottlePreview(750, s, s + 5 * MIN, s + 90 * MIN, DAY).text).toBe('750 ml logged at 10:05.');
    expect(bottlePreview(750, s, s + 200 * MIN, s, DAY)).toEqual({
      text: 'The finish time is in the future.',
      disabled: true,
      button: null,
    });
    expect(bottlePreview(750, s + MIN, s, s + MIN, DAY).text).toBe('The bottle must start before it finishes.');
    expect(bottlePreview(750, NaN, s, s, DAY).text).toBe('Pick the start and finish time.');
    expect(bottleTimesOk(s, s + MIN, s + MIN)).toBe(true);
    expect(bottleTimesOk(s, s, s)).toBe(false);
    expect(validateBottleSize('750')).toEqual({ ok: true, size: 750 });
    expect(validateBottleSize(50)).toEqual({ ok: false, toast: 'Enter a size from 100 to 5000 ml' });
    expect(bottleSettingsValue({})).toBe('Not set');
    expect(bottleDur(30 * 1000)).toBe('1 min');
    expect(bottleDur(120 * MIN)).toBe('2h');
    const open: Settings = { ...SET, bottleOpen: { start: s, size: 750 } };
    expect(bottleScheduleItems(open, s, s + 24 * 60 * MIN)).toEqual([
      { at: s + 180 * MIN, title: 'Your water bottle', body: 'Finished it? Tap to log it.', tag: 'bottle' },
    ]);
    expect(bottleScheduleItems(open, s + 7 * 60 * MIN, s + 24 * 60 * MIN)).toEqual([]);
  });
});

describe('bottle pace (old bottle-pace-tests)', () => {
  const nowMs = T0.getTime();
  const P = planToday({ data: {}, settings: SET, now: T0 });
  const rate = planRate({ wp2: P, target: 2500, todayEntries: [], now: T0 });
  const started = ensureBy(startBottle(SET, nowMs).open, rate);
  const o0 = started.o;

  it('no bottle plan before a bottle is started', () => {
    expect(paceOpen(null, nowMs)).toBeNull();
    expect(paceOpen({ start: nowMs - 9 * 60 * MIN, size: 750 }, nowMs)).toBeNull();
  });
  it('starting a bottle makes a plan that adds up to the bottle (750 ml)', () => {
    expect(started.changed).toBe(true);
    const s = paceState(o0, nowMs);
    expect(s.st.reduce((a, x) => a + x.ml, 0)).toBe(750);
    expect(s.st.length).toBeGreaterThanOrEqual(2);
  });
  it('the first step is at the start and the last at the finish-by time', () => {
    const s = paceState(o0, nowMs);
    expect(s.st[0].at).toBe(Math.round(o0.start / MIN) * MIN);
    expect(s.st[s.st.length - 1].at).toBe(Math.round((o0.by as number) / MIN) * MIN);
  });
  it('finish-by comes from the water plan, between 45 min and 4 h, in 15 min steps', () => {
    const mins = ((o0.by as number) - o0.start) / MIN;
    expect(o0.byAuto).toBe(true);
    expect(mins).toBeGreaterThanOrEqual(45);
    expect(mins).toBeLessThanOrEqual(240);
    expect(mins % 15).toBe(0);
    expect(mins).toBe(autoMinutes(750, rate));
  });
  it('the card shows "sips / ml", one dot per step, label "now"', () => {
    const s = paceState(o0, nowMs);
    const c = paceCard(s, nowMs);
    expect(c.now).toMatch(/^\d+ to \d+ sips \/ \d+ ml$/);
    expect(c.lab).toBe('now');
    expect(c.dots).toHaveLength(s.st.length);
    expect(c.pick).toBe('auto');
  });
  it('Home shows the bottle step', () => {
    const items = paceHomeItems(paceState(o0, nowMs), nowMs)!;
    expect(items[0]).toMatchObject({ kind: 'bottle', due: true, at: 600, size: 750 });
    expect(paceHomeItems(null, nowMs)).toBeNull();
  });
  it('each step still to come gets its own alert', () => {
    const s = paceState(o0, nowMs);
    const a = paceAlerts(s, nowMs, nowMs + 24 * 60 * MIN);
    expect(a).toHaveLength(s.st.length - 1);
    expect(a[0].tag).toBe('bp1');
    expect(a[0].body).toMatch(/^\d+ to \d+ sips \/ \d+ ml now\. Finish by \d{1,2}:\d\d (am|pm)\.$/);
  });
  it('Done ticks one step; after 50 minutes several are due and one Done covers them', () => {
    const t1 = paceTick(o0, nowMs)!;
    expect(t1.o.done).toBe(1);
    const later = nowMs + 50 * MIN;
    expect(paceState(t1.o, later).dueN).toBeGreaterThanOrEqual(2);
    const t2 = paceTick(t1.o, later)!;
    expect(paceState(t2.o, later).dueN).toBe(0);
  });
  it('Finish in 3 h moves the finish-by time and still adds up to 750 ml', () => {
    const o = paceSetBy(paceTick(o0, nowMs)!.o, 180, rate, nowMs);
    expect(((o.by as number) - o.start) / MIN).toBe(180);
    expect(o.byAuto).toBe(false);
    expect(paceCard(paceState(o, nowMs), nowMs).pick).toBe('180');
    expect(paceState(o, nowMs).st.reduce((a, x) => a + x.ml, 0)).toBe(750);
  });
  it('finish-in is never sooner than 15 min from now; Plan goes back to automatic', () => {
    const o = paceSetBy(o0, 60, rate, nowMs + 55 * MIN);
    expect(o.by).toBe(nowMs + 70 * MIN);
    expect(paceSetBy(o, 'auto', rate, nowMs).byAuto).toBe(true);
  });
  it('all steps done: finished toast and the "all done" card', () => {
    let o: BottleOpen = o0;
    let r = paceTick(o, (o0.by as number) + MIN);
    expect(r?.finished).toBe(true);
    expect(r?.toast).toBe('Bottle finished. Tap Finish to log it.');
    o = r!.o;
    r = paceTick(o, nowMs);
    expect(r).toBeNull();
    expect(paceCard(paceState(o, nowMs), nowMs)).toMatchObject({
      all: true,
      now: 'All sips done',
      sub: 'Tap Finish above to log your 750 ml.',
      lab: 'bottle plan',
    });
  });
});

describe('bottle pace helpers', () => {
  it('sips words and clock', () => {
    expect(paceSips(20)).toBe('1 to 2 sips');
    expect(paceSips(60)).toBe('2 to 3 sips');
    expect(paceLabel(60)).toBe('2 to 3 sips / 60 ml');
    expect(clock12(new Date(2026, 0, 1, 0, 5).getTime())).toBe('12:05 am');
    expect(clock12(new Date(2026, 0, 1, 13, 0).getTime())).toBe('1:00 pm');
  });
  it('auto minutes: 120 with no rate, kept 45-240', () => {
    expect(autoMinutes(750, 0)).toBe(120);
    expect(autoMinutes(750, 100)).toBe(45);
    expect(autoMinutes(750, 1)).toBe(240);
  });
  it('plan rate without wp2 uses a fixed 22:00 bed (OLD-BUG kept)', () => {
    const now = new Date(2026, 11, 11, 20, 0);
    const es: Entry[] = [{ id: '1', text: 'water 1300ml', cat: 'water', time: '09:00', createdAt: 1 }];
    expect(planRate({ wp2: null, target: 2500, todayEntries: es, now })).toBe(1200 / 120);
    expect(planRate({ wp2: null, target: 2500, todayEntries: es, now: new Date(2026, 11, 11, 22, 30) })).toBe(0);
    expect(
      planRate({ wp2: { goal: 2500, drunk: 2600, stop: 1260, now: 600 }, target: 2500, todayEntries: [], now }),
    ).toBe(0);
  });
  it('ensureBy keeps an existing finish-by', () => {
    const o = { start: 1000, size: 500, by: 5000 };
    expect(ensureBy(o, 3)).toEqual({ o, changed: false });
  });
});
