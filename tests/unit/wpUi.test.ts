// Ported from old tests/wp2-ui-tests.js (the logic parts; DOM, screenshots and the git-show
// comparison are Phase 4) plus tests for the wp2 settings helpers and the native bridge helpers.
import { describe, expect, it } from 'vitest';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { plan as enginePlan } from '../../src/lib/waterPlan/v2/engine';
import {
  Q,
  addSignals,
  checkinStepText,
  checkinSummary,
  clearSignalIfSame,
  covered,
  freshSig,
  input,
  logsMs,
  mealList,
  midnight,
  nativeSummary,
  planCardModel,
  planToday,
  reminders,
  saveCheckin,
  setSignal,
  settingsNote,
  shouldAutoCheckin,
  sigCardModel,
  tapSignal,
  timelineModel,
  upcomingRows,
  wakeBedOk,
  wp2On,
} from '../../src/lib/waterPlan/v2/ui';
import {
  nativeReady,
  nativeReminderId,
  nativeRemindersJson,
  parseTakenSignals,
  splitSchedule,
} from '../../src/lib/waterPlan/v2/native';

const DAY = '2026-03-10';
const at = (h: number, m: number): Date => new Date(2026, 2, 10, h, m, 0);
const w = (id: string, ml: number, time: string): Entry => ({
  id,
  text: 'water ' + ml + 'ml',
  cat: 'water',
  time,
  createdAt: 1,
});
const BASE: Settings = {
  onboarded: 'done',
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  waterTarget: 2500,
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
};
const data = (logs: Entry[]): AllData => ({ [DAY]: logs });
const ctx = (now: Date, settings: Settings, logs: Entry[]) => ({ data: data(logs), settings, now });
const MORNING = [w('1', 250, '06:45'), w('2', 200, '08:00'), w('3', 250, '09:00')];

describe('wp2 ui: Home plan card (old test 1)', () => {
  const c = ctx(at(10, 0), BASE, MORNING);
  const P = planToday(c);
  it('1b says Due now, 170 ml, and offers Log 170', () => {
    expect(P).not.toBeNull();
    const m = planCardModel(P!);
    expect(m.hero).toMatchObject({
      kind: 'next',
      when: 'Due now',
      ml: 170,
      logLabel: 'Log 170 ml',
      logAria: 'Log 170 millilitres',
      cup: 'A small glass',
    });
    expect(m.total).toBe('700 / 2,500 ml');
    expect(m.rule).toBe(
      'A little every hour, only sips around meals, and no planned drinks in the last 2 hours before sleep.',
    );
  });
  it('1c timeline has 14 hour segments, 3 meals and the next 3 sips', () => {
    const t = timelineModel(P!, BASE);
    expect(t.segs).toHaveLength(14);
    expect(t.meals.map((m) => m.name)).toEqual(['Breakfast', 'Lunch', 'Dinner']);
    expect(t.segs.slice(0, 4).map((s) => s.cls)).toEqual(['done', 'done', 'done', 'next']);
    expect(t.segs[2].meal).toBe(true);
    expect(t.wakeText).toBe('Wake 06:30');
    expect(t.sleepText).toBe('Sleep 23:00');
    expect(t.nowAt).not.toBeNull();
    const up = upcomingRows(P!, BASE);
    expect(up).toHaveLength(3);
    expect(up[0]).toMatchObject({ time: '10:00', ml: 170, tag: 'Now', first: true });
    expect(up[2]).toMatchObject({ time: '11:30', ml: 170, note: 'a small glass', tag: '' });
    const noon = upcomingRows(planToday(ctx(at(12, 0), BASE, MORNING))!, BASE);
    expect(noon[1]).toMatchObject({ time: '12:30', ml: 150, note: 'a small glass · around lunch', tag: '' });
  });
  it('plan card with no next sip shows the state text', () => {
    const done = planToday(ctx(at(15, 0), BASE, [w('1', 2500, '07:00')]));
    expect(planCardModel(done!).hero).toEqual({ kind: 'state', text: 'Goal reached' });
  });
});

describe('wp2 ui: body signals (old test 2)', () => {
  it('2a/2c signals are saved in settings and the plan says +100 ml', () => {
    const now = at(10, 0);
    let s = setSignal(BASE, 'lips', 1, now.getTime());
    s = setSignal(s, 'urine', 3, now.getTime());
    expect((s.wp2?.sig || []).map((x) => x.kind + ':' + x.v).sort()).toEqual(['lips:1', 'urine:3']);
    const P = planToday(ctx(now, s, MORNING));
    expect(P!.reason).toMatch(/\+100 ml/);
    expect(BASE.wp2).toBeUndefined(); // setSignal does not change its input
  });
  it('setSignal replaces the same kind, drops answers 36 h old and ignores unknown kinds', () => {
    const t = at(10, 0).getTime();
    const s: Settings = {
      ...BASE,
      wp2: {
        sig: [
          { kind: 'lips', v: 0, at: t - 1000 },
          { kind: 'thirst', v: 1, at: t - 37 * 3600000 },
        ],
      },
    };
    expect(setSignal(s, 'lips', 1, t).wp2?.sig).toEqual([{ kind: 'lips', v: 1, at: t }]);
    expect(setSignal(s, 'nope', 1, t)).toBe(s);
    expect(setSignal(s, 'lips', null, t).wp2?.sig).toEqual([]);
  });
  it('tapping the chip that is on clears it', () => {
    const t = at(10, 0).getTime();
    const s = setSignal(BASE, 'thirst', 2, t);
    expect(clearSignalIfSame(s, 'thirst', 1, t + 1000)).toBeNull();
    expect(tapSignal(s, 'thirst', 2, t + 1000).wp2?.sig).toEqual([]);
    expect(tapSignal(s, 'thirst', 1, t + 1000).wp2?.sig).toEqual([{ kind: 'thirst', v: 1, at: t + 1000 }]);
  });
  it('freshSig: today only, 180 min, newest wins', () => {
    const t = at(10, 0).getTime();
    const s: Settings = {
      ...BASE,
      wp2: {
        sig: [
          { kind: 'urine', v: 1, at: t - 60000 },
          { kind: 'urine', v: 2, at: t - 30000 },
          { kind: 'lips', v: 1, at: t - 181 * 60000 },
          { kind: 'tired', v: 1, at: at(3, 0).getTime() }, // yesterday by the 4 AM rule
        ],
      },
    };
    const f = freshSig(s, t);
    expect(Object.keys(f)).toEqual(['urine']);
    expect(f.urine?.v).toBe(2);
  });
  it('addSignals from the widget: newer app answers win, future answers are refused', () => {
    const t = at(10, 0).getTime();
    const s = setSignal(BASE, 'lips', 0, t);
    const r = addSignals(
      s,
      [
        [t - 5000, 'lips', 1], // older than the app's answer
        [t - 5000, 'thirst', 2],
        [t + 120000, 'urine', 1], // future
        [t - 1000, 'urine', 9], // bad value
        [0, 'tired', 1],
      ],
      t,
    );
    expect(r.n).toBe(1);
    expect(r.settings.wp2?.sig?.map((x) => x.kind + ':' + x.v)).toEqual(['lips:0', 'thirst:2']);
    expect(addSignals(s, null, t)).toEqual({ settings: s, n: 0 });
  });
  it('signals card model: urine slider unset, chips, why text', () => {
    const t = at(10, 0).getTime();
    const off = sigCardModel(BASE, t, null);
    expect(off.why).toBe('Turn on Dynamic water plan in Settings so signals change your plan.');
    expect(off.rows.find((r) => r.kind === 'urine')?.slider).toEqual({
      value: 1,
      unset: true,
      valueText: 'not answered',
    });
    const s = setSignal(BASE, 'urine', 3, t);
    const P = planToday(ctx(at(10, 0), s, MORNING));
    const m = sigCardModel(s, t, P);
    expect(m.why).toBe(P!.reason);
    expect(m.rows.find((r) => r.kind === 'urine')?.slider).toEqual({
      value: 3,
      unset: false,
      valueText: 'dark yellow',
    });
    expect(sigCardModel(BASE, t, P).why).toBe('Tap a signal. The plan adjusts and tells you why.');
  });
  it('input() keeps only signals of that day, as day minutes', () => {
    const t = at(1, 30).getTime(); // 01:30 on the 10th belongs to the 9th
    const s = setSignal(BASE, 'lips', 1, t);
    expect(input({}, s, '2026-03-09', 1531).signals).toEqual([{ kind: 'lips', v: 1, at: 1530 }]);
    expect(input({}, s, DAY, 600).signals).toEqual([]);
    expect(input({}, s, '2026-03-09', 1531, true).signals).toEqual([]);
  });
});

describe('wp2 ui: reminders follow the plan (old test 3)', () => {
  const c = ctx(at(10, 0), BASE, MORNING);
  const horizon = at(10, 0).getTime() + 48 * 3600000;
  const rem = reminders(c, horizon);
  it('3a "Water: N ml", one per slot, unique times', () => {
    expect(rem.length).toBeGreaterThan(5);
    expect(rem.every((r) => /^Water: \d+ ml$/.test(r.title))).toBe(true);
    expect(new Set(rem.map((r) => r.at)).size).toBe(rem.length);
    expect(rem.every((r) => r.tag === 'water' && r.wp2 && r.w2.ml === r.ml)).toBe(true);
  });
  it('3b every reminder is on a plan slot time (06:30 + n hours)', () => {
    rem.forEach((r) => {
      const d = new Date(r.at);
      expect((d.getHours() * 60 + d.getMinutes() - 390) % 60).toBe(0);
    });
  });
  it('the current slot (10:00, started at 09:30) is not reminded; the first is 10:30; tomorrow follows', () => {
    expect(new Date(rem[0].at).getHours()).toBe(10);
    expect(new Date(rem[0].at).getMinutes()).toBe(30);
    expect(rem[0].body).toBe('A small glass.');
    const lunch = rem.find((r) => new Date(r.at).getHours() === 12)!;
    expect(lunch.body).toBe('A small glass. Meal hour: sips only.');
    expect(rem.some((r) => new Date(r.at).getDate() === 11)).toBe(true);
  });
  it('the first reminder carries the reason', () => {
    const s = setSignal(BASE, 'urine', 3, at(10, 0).getTime());
    const r2 = reminders(ctx(at(10, 0), s, MORNING), horizon);
    expect(r2[0].body).toMatch(/^A small glass\. Urine is dark yellow/);
  });
  it('a slot already covered by water logged 15 min before is skipped', () => {
    const d = data([...MORNING, w('4', 200, '10:20')]);
    const slot = midnight(DAY) + 630 * 60000;
    expect(covered(d, slot, 170, DAY, at(10, 25).getTime())).toBe(true);
    expect(covered(d, slot, 500, DAY, at(10, 25).getTime())).toBe(false);
    expect(covered(d, slot, 0, DAY, at(10, 25).getTime())).toBe(false);
  });
  it('logsMs gives [ms, ml] for water entries only', () => {
    const d = data([w('1', 250, '06:45'), { id: 'x', text: 'tea', cat: 'food', time: '07:00', createdAt: 1 }]);
    expect(logsMs(d, DAY)).toEqual([[midnight(DAY) + 405 * 60000, 250]]);
  });
  it('plan off -> no reminders', () => {
    expect(reminders(ctx(at(10, 0), { ...BASE, wp2: { on: false } }, MORNING), horizon)).toEqual([]);
  });
});

describe('wp2 ui: morning check-in (old test 4)', () => {
  it('4b four screens with 3,4,3,3 answers', () => {
    expect(Q.map((q) => q.o.length)).toEqual([3, 4, 3, 3]);
    expect(Q.every((q) => q.q && q.why)).toBe(true);
    expect(checkinStepText(0)).toEqual({ step: '1 of 4', skip: 'Skip', pct: 0, back: false });
    expect(checkinStepText(4)).toEqual({ step: '', skip: 'Close', pct: 100, back: false });
  });
  it('4c answers saved and goal set to +20% (3,000 ml); 4d reason on the card', () => {
    const now = at(7, 0);
    const s = saveCheckin(BASE, { sleep: 1, urine: 3, thirst: 1, activity: 2 }, DAY, now.getTime());
    expect(s.wp2?.ci?.[DAY]).toMatchObject({ sleep: 1, urine: 3, thirst: 1, activity: 2, at: now.getTime() });
    const P = enginePlan(input({}, s, DAY, 420));
    const sum = checkinSummary(P);
    expect(sum.goal).toBe('3,000 ml today (+20% from your usual 2,500).');
    expect(sum.first).toBe('First sip: now, 230 ml.');
    expect(planToday(ctx(now, s, []))!.reason).toMatch(/^Morning check-in: goal \+20%/);
  });
  it('keeps only the newest 14 days of answers', () => {
    let s: Settings = BASE;
    for (let d = 1; d <= 20; d++) s = saveCheckin(s, { sleep: 0 }, '2026-03-' + String(d).padStart(2, '0'), d);
    expect(Object.keys(s.wp2?.ci || {}).sort()[0]).toBe('2026-03-07');
    expect(Object.keys(s.wp2?.ci || {})).toHaveLength(14);
  });
  it('opens by itself once a day while the plan runs', () => {
    const P = planToday(ctx(at(10, 0), BASE, MORNING));
    const o = { P, newCheckin: false, past: false, settings: BASE, todayKey: DAY, skipKey: null, overlayOpen: false };
    expect(shouldAutoCheckin(o)).toBe(true);
    expect(shouldAutoCheckin({ ...o, skipKey: DAY })).toBe(false);
    expect(shouldAutoCheckin({ ...o, newCheckin: true })).toBe(false);
    expect(shouldAutoCheckin({ ...o, past: true })).toBe(false);
    expect(shouldAutoCheckin({ ...o, overlayOpen: true })).toBe(false);
    expect(shouldAutoCheckin({ ...o, settings: saveCheckin(BASE, {}, DAY, 1) })).toBe(false);
    expect(shouldAutoCheckin({ ...o, P: planToday(ctx(at(5, 0), BASE, [])) })).toBe(false); // before wake
  });
});

describe('wp2 ui: slow down and catch-up (old tests 5, 6)', () => {
  it('5 slow-down message and next sip at 12:30', () => {
    const P = planToday(ctx(at(11, 10), BASE, [w('1', 200, '07:00'), w('2', 600, '11:10')]))!;
    const m = planCardModel(P);
    expect(m.message).toBe('Slow down. You drank 600 ml in the last hour. Next sip at 12:30.');
    expect(m.slow).toBe(true);
    expect(m.hero).toMatchObject({ when: 'Next sip at 12:30', ml: 150 });
  });
  it('6 "No need to catch up" and 500 ml', () => {
    const P = planToday(ctx(at(19, 0), BASE, [w('1', 500, '07:00')]))!;
    const m = planCardModel(P);
    expect(m.message).toMatch(/No need to catch up/);
    expect(m.hero).toMatchObject({ ml: 500 });
  });
});

describe('wp2 ui: on/off and Settings (old tests 7, 8)', () => {
  it('7b off when the switch is off', () => {
    expect(wp2On({ ...BASE, wp2: { on: false } })).toBe(false);
    expect(planToday(ctx(at(10, 0), { ...BASE, wp2: { on: false } }, []))).toBeNull();
  });
  it('8a on by default when wake and bed are set', () => {
    expect(wp2On(BASE)).toBe(true);
    expect(settingsNote(true)).toBe(
      'Hourly sips that adjust after every drink, up to 500 ml an hour, none in the last 2 hours before bed. Off brings back the old plan.',
    );
  });
  it('8c no wake/bed: off, and the note asks for the times', () => {
    const s: Settings = { onboarded: 'done', waterTarget: 2500 };
    expect(wakeBedOk(s)).toBe(false);
    expect(wp2On(s)).toBe(false);
    expect(settingsNote(false)).toBe('Set your wake and sleep times below to turn this on.');
    expect(wakeBedOk({ profile: { wake: '07:00', bed: '07:00' } })).toBe(false);
  });
  it('meal list falls back to the default times', () => {
    expect(mealList({})).toEqual([
      { name: 'Breakfast', at: 510 },
      { name: 'Lunch', at: 780 },
      { name: 'Dinner', at: 1230 },
    ]);
  });
});

describe('wp2 native summary and bridge', () => {
  it('nativeSummary has today and tomorrow slots, logs and fresh signals', () => {
    const t = at(10, 0);
    const s = setSignal(BASE, 'lips', 1, t.getTime() - 60000);
    const n = nativeSummary(ctx(t, s, MORNING));
    expect('slots' in n).toBe(true);
    if (!('slots' in n)) return;
    expect(n.key).toBe(DAY);
    expect(n.drunk).toBe(700);
    expect(n.slots[0]).toEqual([midnight(DAY) + 570 * 60000, midnight(DAY) + 630 * 60000, 220, 0]);
    expect(n.slots.length).toBe(11 + 14);
    expect(n.logs).toHaveLength(3);
    expect(n.sig).toEqual({ lips: [1, t.getTime() - 60000] });
    expect(nativeSummary(ctx(t, { ...BASE, wp2: { on: false } }, []))).toEqual({});
  });
  it('reminder ids, the JSON and the split', () => {
    const atMs = 1773100800000;
    expect(nativeReminderId(atMs)).toBe(Math.floor(atMs / 60000) % 2000000000);
    const items = [
      {
        at: atMs,
        title: 'Water: 200 ml',
        body: 'A small glass.',
        tag: 'water',
        wp2: true,
        w2: { ml: 200, end: atMs + 3600000 },
      },
      { at: atMs, title: 'Lunch', body: '', tag: 'meal' },
    ];
    expect(nativeReady(4, true)).toBe(true);
    expect(nativeReady(3, true)).toBe(false);
    expect(nativeReady(5, false)).toBe(false);
    const sp = splitSchedule(items, true);
    expect(sp.mine).toHaveLength(1);
    expect(sp.rest).toEqual([items[1]]);
    expect(splitSchedule(items, false)).toEqual({ mine: [], rest: items });
    expect(JSON.parse(nativeRemindersJson(sp.mine))).toEqual([
      {
        id: nativeReminderId(atMs),
        at: atMs,
        end: atMs + 3600000,
        ml: 200,
        title: 'Water: 200 ml',
        body: 'A small glass.',
      },
    ]);
  });
  it('parseTakenSignals', () => {
    expect(parseTakenSignals({ list: '[[1,"lips",1]]' })).toEqual([[1, 'lips', 1]]);
    expect(parseTakenSignals({ list: 'oops' })).toEqual([]);
    expect(parseTakenSignals(null)).toEqual([]);
  });
});
