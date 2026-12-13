import { describe, expect, it } from 'vitest';
import {
  findMeal,
  fitGap,
  guessMeal,
  mealFire,
  mealLinkOf,
  mealPlannedHHMM,
  mealReason,
  mealShowTime,
  mealToday,
  stripMeal,
  syncMealTimes,
  type MealLink,
} from '../../src/lib/reminders/meal';
import { buildSchedule, rowSub } from '../../src/lib/reminders';
import { homeReminders } from '../../src/lib/home/inputs';
import { homeItems } from '../../src/lib/home/next';
import { nextCardP2 } from '../../src/lib/home/p2';
import type { AllData, CustomReminder, Entry, Settings } from '../../src/lib/storage/types';

const at = (h: number, m = 0, d = 13) => new Date(2026, 11, d, h, m, 0, 0);
const ms = (h: number, m = 0, d = 13) => at(h, m, d).getTime();
const KEY = '2026-12-13';
const S: Settings = { mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' } } as Settings;
const food = (id: string, time: string, created: number): Entry => ({
  id,
  text: 'dal rice',
  cat: 'food',
  time,
  createdAt: created,
});
const AFTER_LUNCH: MealLink = { meal: 'lunch', rel: 'after', gap: 20 };
const BEFORE_DINNER: MealLink = { meal: 'dinner', rel: 'before', gap: 30 };

describe('finding the meal in words', () => {
  it.each([
    ['take vitamin D after lunch', 'lunch', 'after'],
    ['before dinner take the iron tablet', 'dinner', 'before'],
    ['post breakfast walk', 'breakfast', 'after'],
    ['pre-lunch stretch', 'lunch', 'before'],
    ['after my dinner brush teeth', 'dinner', 'after'],
    ['nashta ke baad dawai', 'breakfast', 'after'],
    ['lunch se pehle paani', 'lunch', 'before'],
  ])('%s', (t, meal, rel) => {
    expect(findMeal(t)).toMatchObject({ meal, rel });
  });
  it('"khane ke baad" is after food: the meal comes from the time, the part of the day, or the next meal', () => {
    expect(findMeal('khane ke baad dawai')).toMatchObject({ meal: null, rel: 'after' });
    expect(guessMeal('khane ke baad dawai', S, at(10), '21:00')).toBe('dinner');
    expect(guessMeal('raat ko khane ke baad dawai', S, at(10))).toBe('dinner');
    expect(guessMeal('subah khane ke baad', S, at(15))).toBe('breakfast');
    expect(guessMeal('khane ke baad dawai', S, at(10))).toBe('lunch');
    expect(guessMeal('khane ke baad dawai', S, at(22))).toBe('breakfast');
  });
  it('no meal words: no link', () => {
    expect(findMeal('take vitamin D at 9')).toBeNull();
    expect(mealLinkOf('call mom', S, at(10))).toBeNull();
  });
  it('gap: default 20 after and 30 before; a named gap snaps to 15/20/30 or 15/30/45', () => {
    expect(mealLinkOf('vitamin after lunch', S, at(10))).toEqual({ meal: 'lunch', rel: 'after', gap: 20 });
    expect(mealLinkOf('iron before dinner', S, at(10))).toEqual({ meal: 'dinner', rel: 'before', gap: 30 });
    expect(mealLinkOf('vitamin 30 min after lunch', S, at(10))?.gap).toBe(30);
    expect(mealLinkOf('iron 45 minutes before dinner', S, at(10))?.gap).toBe(45);
    expect(fitGap('after', 25)).toBe(20);
    expect(fitGap('before', 40)).toBe(45);
  });
  it('the label loses the meal words and "remind me to"', () => {
    expect(stripMeal('remind me to take vitamin D after lunch')).toBe('take vitamin D');
    expect(stripMeal('Take iron 30 min before dinner every day')).toBe('Take iron');
    expect(stripMeal('khane ke baad dawai')).toBe('dawai');
  });
});

describe('when a meal-linked reminder fires', () => {
  it('usual times from Settings; the plain time follows them', () => {
    expect(mealPlannedHHMM(AFTER_LUNCH, S)).toBe('13:20');
    expect(mealPlannedHHMM(BEFORE_DINNER, S)).toBe('20:00');
    expect(mealPlannedHHMM(AFTER_LUNCH, {} as Settings)).toBe('13:20');
  });
  it('after, no meal logged: usual time + gap', () => {
    const f = mealFire(AFTER_LUNCH, {}, S, at(10));
    expect(f.at).toBe(ms(13, 20));
    expect(f.state).toBe('planned');
    expect(mealReason(AFTER_LUNCH, f)).toBe('20 min after lunch');
  });
  it('after, lunch logged late: it moves to meal + gap', () => {
    const data: AllData = { [KEY]: [food('l', '13:32', ms(13, 32))] };
    const f = mealFire(AFTER_LUNCH, data, S, at(13, 33));
    expect(f.at).toBe(ms(13, 52));
    expect(f.state).toBe('moved');
    expect(mealReason(AFTER_LUNCH, f)).toBe('After lunch · moved to 13:52');
  });
  it('after, lunch logged early: it moves earlier', () => {
    const data: AllData = { [KEY]: [food('l', '12:15', ms(12, 15))] };
    expect(mealFire(AFTER_LUNCH, data, S, at(12, 16)).at).toBe(ms(12, 35));
  });
  it('a food entry for another meal does not move it', () => {
    const data: AllData = { [KEY]: [food('b', '09:10', ms(9, 10)), food('s', '17:00', ms(17))] };
    expect(mealToday(data, S, 'lunch', at(18)).src).toBe('usual');
  });
  it('the check-in card for lunch counts as the meal time (it saves the time picked)', () => {
    const s2 = {
      ...S,
      mealTimes: { ...S.mealTimes, lunch: '13:30' },
      checkins: { [KEY]: { lunch: { at: ms(12, 30), time_lunch: 2 } } },
    } as Settings;
    const M = mealToday({}, s2, 'lunch', at(12, 31));
    expect(M).toEqual({ min: 13 * 60 + 30, src: 'checkin' });
    expect(mealFire(AFTER_LUNCH, {}, s2, at(12, 31)).at).toBe(ms(13, 50));
    const skip = { ...S, checkins: { [KEY]: { lunch: { at: ms(12, 30), time_lunch: 5 } } } } as Settings;
    expect(mealToday({}, skip, 'lunch', at(12, 31)).src).toBe('usual');
  });
  it('before: usual time - gap', () => {
    const f = mealFire(BEFORE_DINNER, {}, S, at(10));
    expect(f.at).toBe(ms(20));
    expect(mealReason(BEFORE_DINNER, f)).toBe('30 min before dinner');
  });
  it('before, dinner logged earlier just now: fires at once', () => {
    const data: AllData = { [KEY]: [food('d', '19:10', ms(19, 10))] };
    const f = mealFire(BEFORE_DINNER, data, S, at(19, 11));
    expect(f.state).toBe('now');
    expect(f.at).toBe(ms(19, 12));
    expect(mealReason(BEFORE_DINNER, f)).toBe('Before dinner · now, dinner was early');
  });
  it('before, dinner already over: skipped today', () => {
    const data: AllData = { [KEY]: [food('d', '18:40', ms(19, 30))] };
    const f = mealFire(BEFORE_DINNER, data, S, at(19, 31));
    expect(f.state).toBe('skip');
    expect(f.at).toBeNull();
    expect(mealShowTime(f)).toBe('20:00');
  });
  it('daily repeat: tomorrow uses the usual time, today its own', () => {
    const data: AllData = { [KEY]: [food('l', '14:00', ms(14))] };
    expect(mealFire(AFTER_LUNCH, data, S, at(14), 0).at).toBe(ms(14, 20));
    expect(mealFire(AFTER_LUNCH, data, S, at(14), 1).at).toBe(ms(13, 20, 14));
  });
  it('the plain time is kept in step when the usual meal time changes', () => {
    const list: CustomReminder[] = [
      { id: 'a', label: 'vitamin', time: '13:20', days: [], on: true, meal: AFTER_LUNCH },
      { id: 'b', label: 'call', time: '09:00', days: [], on: true },
    ];
    expect(syncMealTimes(list, S)).toBeNull();
    const moved = syncMealTimes(list, { mealTimes: { lunch: '14:00' } } as Settings)!;
    expect(moved[0].time).toBe('14:20');
    expect(moved[1]).toBe(list[1]);
  });
});

describe('meal-linked reminders on the phone, the list and Home', () => {
  const R: CustomReminder = { id: 'v', label: 'Vitamin D', time: '13:20', days: [], on: true, meal: AFTER_LUNCH };
  const set = { ...S, reminders: { custom: [R] } } as Settings;
  const sched = (data: AllData, now: Date) =>
    buildSchedule({ now, settings: set, data, ctx: { wake: 390 } as never }).filter((x) => x.tag === 'cv');
  it('the phone alert moves when lunch is logged late (set again on the rebuild)', () => {
    const before = sched({}, at(12));
    expect(before[0]).toMatchObject({ at: ms(13, 20), title: 'Vitamin D', body: '20 min after lunch' });
    const after = sched({ [KEY]: [food('l', '13:32', ms(13, 32))] }, at(13, 33));
    expect(after[0]).toMatchObject({ at: ms(13, 52), body: 'After lunch · moved to 13:52' });
    // tomorrow's copy from the usual time
    expect(after[1].at).toBe(ms(13, 20, 14));
  });
  it('a skipped before-reminder is not set today', () => {
    const s2 = { ...S, reminders: { custom: [{ ...R, id: 'i', label: 'Iron', meal: BEFORE_DINNER }] } } as Settings;
    const list = buildSchedule({
      now: at(19, 31),
      settings: s2,
      data: { [KEY]: [food('d', '18:40', ms(19, 30))] },
      ctx: { wake: 390 } as never,
    }).filter((x) => x.tag === 'ci');
    // nothing today; tomorrow's 20:00 is more than 24 hours away, so the next rebuild (or the phone's daily repeat) sets it
    expect(list.map((x) => x.at)).toEqual([]);
    const later = buildSchedule({
      now: at(20, 30),
      settings: s2,
      data: { [KEY]: [food('d', '18:40', ms(19, 30))] },
      ctx: { wake: 390 } as never,
    }).filter((x) => x.tag === 'ci');
    expect(later.map((x) => x.at)).toEqual([ms(20, 0, 14)]);
  });
  it('the list row says the meal and gap', () => {
    expect(rowSub(R, at(10))).toBe('20 min after lunch · Every day · next in 3h 20m');
  });
  it('Home Next up shows the moved time and the reason line', () => {
    const data = { [KEY]: [food('l', '13:32', ms(13, 32))] };
    const rems = homeReminders(data, set, at(13, 33))!;
    expect(rems[0]).toMatchObject({ time: '13:52', why: 'After lunch · moved to 13:52' });
    const I = homeItems({ now: at(13, 33), todayKey: KEY, todos: [], reminders: rems, plan: null, bottle: null });
    const x = I.timed.find((t) => t.kind === 'rem')!;
    const c = nextCardP2(x, at(13, 33));
    expect(c.what).toBe('Vitamin D');
    expect(c.sub).toBe('After lunch · moved to 13:52');
  });
});
