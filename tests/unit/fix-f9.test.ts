import { describe, expect, it } from 'vitest';
import { bottleLog, bottleSheetTimes, undoBottle } from '../../src/lib/water/bottle';
import { bedMsOf, bottleDrunk } from '../../src/lib/water/bottleSteps';
import { widgetWaterEntries } from '../../src/lib/water/quick';
import { bottleNothing, bottleStepDone } from '../../src/lib/home/inputs';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const water = (id: string, ml: number, t: number, bottle?: true) => ({
  id,
  text: `water ${ml}ml`,
  cat: 'water' as const,
  time: '00:00',
  createdAt: t,
  ...(bottle ? { bottle } : {}),
});

describe('f9 bottle fixes', () => {
  it('finish sheet: start before midnight is yesterday', () => {
    const t = bottleSheetTimes('23:30', '00:15', new Date(at(12, 0, 20)));
    expect(t).toEqual({ start: at(11, 23, 30), end: at(12, 0, 15) });
    expect(bottleSheetTimes('10:00', '15:00', new Date(at(12, 14))).end).toBe(at(12, 15));
  });

  it('a bottle across 04:00 is split between the days, and undo takes both back', () => {
    const log = bottleLog(600, at(12, 3), at(12, 5), new Date(at(12, 5)));
    expect(log.days.map((d) => d.key)).toEqual(['2026-12-11', '2026-12-12']);
    const data = Object.fromEntries(log.days.map((d) => [d.key, d.entries]));
    const u = undoBottle(data, log.last)!;
    expect(u.list).toEqual([]);
    expect(u.more).toEqual({ key: '2026-12-11', list: [] });
  });

  it('night shift bed time is tomorrow', () => {
    expect(bedMsOf({ profile: { bed: '08:00', wake: '16:00' } } as never, at(12, 20))).toBe(at(13, 8));
  });

  it('water backfilled to yesterday does not drain the bottle', () => {
    const data = { '2026-12-11': [water('a', 300, at(12, 10))] };
    expect(bottleDrunk(data, { start: at(12, 9), size: 750 }, at(12, 11))).toBe(0);
  });

  it('close to bed says bed, not done', () => {
    const s = { profile: { bed: '23:00' }, bottleOpen: { start: at(12, 21, 30), size: 750, by: at(12, 23) } };
    expect(bottleNothing({}, s as never, 2500, new Date(at(12, 22)))).toBe('bed');
  });

  it('finishing by steps records only the water Undo removes', () => {
    const data = { '2026-12-12': [water('s', 250, at(12, 10), true), water('q', 250, at(12, 10, 5))] };
    const s = { bottleOpen: { start: at(12, 9), size: 750, by: at(12, 12) } };
    const r = bottleStepDone(data, s as never, 2500, new Date(at(12, 11)), () => 0.5, 250)!;
    expect(r.finished).toBe(true);
    expect(r.settings.bottleLast).toMatchObject({ ml: 500, n: 2 });
  });

  it('widget water is kept apart when the bottle says so', () => {
    const r = widgetWaterEntries(0, [[at(12, 10), 200]], at(12, 11), () => 0.5, { start: at(12, 9), mix: 'apart' });
    expect(r.adds[0].entry.apart).toBe(true);
  });
});
