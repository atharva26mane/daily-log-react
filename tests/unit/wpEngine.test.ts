// Ported from old tests/plan-tests.js (window.__wp2 engine) plus extra edge cases.
// Setup used by most cases: goal 2500, wake 06:30, bed 23:00, meals 08:30 / 13:00 / 20:30.
//   stop = bed - 120 min = 21:00. 14 slots of 60 min from 06:30; the last ends 20:30.
//   Meal slots: 08:30-09:30 (i=2) and 12:30-13:30 (i=6), cap 150.
import { describe, expect, it } from 'vitest';
import {
  C,
  SIGNAL,
  checkinPct,
  dayKeyOf,
  dayMin,
  fill,
  freshSignals,
  hm,
  plan,
  toMin,
  type PlanInput,
  type Signal,
  type Wp2Plan,
  type Wp2PlanOn,
} from '../../src/lib/waterPlan/v2/engine';

const BASE = { wake: 390, bed: 1380, goal: 2500, meals: [510, 780, 1230] };
const dm = (t: string): number => {
  const [h, m] = t.split(':').map(Number);
  const x = h * 60 + m;
  return x < 240 ? x + 1440 : x;
};
const L = (t: string, ml: number) => ({ at: dm(t), ml });
const zeros = (n: number): number[] => Array(n).fill(0);
function on(r: Wp2Plan): Wp2PlanOn {
  if (!r.on) throw new Error('plan is off: ' + r.why);
  return r;
}
const run = (i: PlanInput): Wp2PlanOn => on(plan(i));
const planned = (r: Wp2PlanOn): number[] => r.slots.map((s) => s.planned);

describe('wp2 plan: old plan-tests cases', () => {
  it('1 06:00 nothing drunk: 2500 spread over 14 slots, meal slots 150', () => {
    const r = run({ ...BASE, now: dm('06:00') });
    expect(planned(r)).toEqual([190, 190, 150, 190, 190, 180, 150, 180, 180, 180, 180, 180, 180, 180]);
    expect(r.status).toBe('before');
    expect(r.next).toMatchObject({ ml: 190, at: 390 });
    expect(r.slots).toHaveLength(14);
    expect(r.message).toBe('First sip at 06:30.');
  });
  it('2 10:00 on plan, 700 drunk: rest spread evenly, meal slot 150', () => {
    const r = run({ ...BASE, now: dm('10:00'), logs: [L('06:45', 250), L('08:00', 200), L('09:00', 250)] });
    expect(planned(r)).toEqual([0, 0, 0, 170, 170, 170, 150, 170, 170, 160, 160, 160, 160, 160]);
    expect(r.status).toBe('ok');
    expect(r.next).toMatchObject({ now: true, ml: 170 });
    expect(r.message).toBe('');
  });
  it('3 14:00 behind (400 drunk): 300 per slot', () => {
    const r = run({ ...BASE, now: dm('14:00'), logs: [L('07:00', 200), L('11:00', 200)] });
    expect(planned(r)).toEqual([...zeros(7), ...Array(7).fill(300)]);
    expect(r.status).toBe('ok');
  });
  it('4 19:00 very behind: 500 + 500, "no need to catch up"', () => {
    const r = run({ ...BASE, now: dm('19:00'), logs: [L('07:00', 500)] });
    expect(planned(r)).toEqual([...zeros(12), 500, 500]);
    expect(r.noCatchUp).toBe(true);
    expect(r.status).toBe('cannotCatchUp');
    expect(r.message).toBe('No need to catch up. Drink at your usual pace; more is not better.');
    expect(r.unmet).toBe(1000);
  });
  it('5a 20:45: no slot left, not inside the stop window yet', () => {
    const r = run({ ...BASE, now: dm('20:45'), logs: [L('07:00', 1800)] });
    expect(r.status).toBe('closed');
    expect(r.next).toBeNull();
    expect(r.inStop).toBe(false);
    expect(r.stop).toBe(1260);
    expect(r.lastEnd).toBe(1230);
    expect(planned(r)).toEqual(zeros(14));
    expect(r.message).toBe('No more planned sips today. No need to catch up.');
  });
  it('5b 21:10: inside the stop window', () => {
    const r = run({ ...BASE, now: dm('21:10'), logs: [L('07:00', 1800)] });
    expect(r.status).toBe('closed');
    expect(r.inStop).toBe(true);
    expect(r.next).toBeNull();
  });
  it('5c 20:25: last slot (19:30) still open', () => {
    const r = run({ ...BASE, now: dm('20:25'), logs: [L('07:00', 1800)] });
    expect(r.next).toMatchObject({ i: 13, ml: 500 });
    expect(r.status).toBe('cannotCatchUp');
  });
  it('6 11:10 drank 600 at once: slow down, next sip 12:30', () => {
    const r = run({ ...BASE, now: dm('11:10'), logs: [L('07:00', 200), L('11:10', 600)] });
    expect(planned(r)).toEqual([0, 0, 0, 0, 0, 0, 150, 230, 220, 220, 220, 220, 220, 220]);
    expect(r.status).toBe('slowdown');
    expect(r.message).toBe('Slow down. You drank 600 ml in the last hour. Next sip at 12:30.');
    expect(r.next).toMatchObject({ at: 750, ml: 150 });
    expect(r.slow).toEqual({ until: dm('12:10'), ml: 600 });
  });
  it('7 12:00 behind: lunch slot stays 150, others share it', () => {
    const r = run({ ...BASE, now: dm('12:00'), logs: [L('07:00', 300)] });
    expect(planned(r)).toEqual([0, 0, 0, 0, 0, 260, 150, 260, 260, 260, 260, 250, 250, 250]);
    expect(r.planned).toBe(2200);
  });
  it('8 15:00 dark-yellow urine + dry lips: +100 ml on the next sip', () => {
    const r = run({
      ...BASE,
      now: dm('15:00'),
      logs: [L('07:00', 400), L('10:00', 400), L('13:00', 400)],
      signals: [
        { kind: 'urine', v: 3, at: dm('14:55') },
        { kind: 'lips', v: 1, at: dm('14:55') },
      ],
    });
    expect(planned(r).slice(8)).toEqual([320, 220, 220, 220, 210, 210]);
    expect(r.reason).toBe('Urine is dark yellow and lips are dry, so +100 ml for the next sip.');
    expect(r.slots.every((s) => s.planned <= 500)).toBe(true);
    expect(r.slots[8].signal).toBe(100);
  });
  it('9a-d wake/bed missing, the same or too close -> off', () => {
    expect(plan({ ...BASE, wake: null, now: dm('10:00') })).toEqual({ on: false, why: 'missing' });
    expect(plan({ ...BASE, bed: undefined, now: dm('10:00') })).toEqual({ on: false, why: 'missing' });
    expect(plan({ ...BASE, wake: 390, bed: 390, now: dm('10:00') })).toEqual({ on: false, why: 'same' });
    expect(plan({ ...BASE, wake: 390, bed: 540, now: dm('10:00') })).toEqual({ on: false, why: 'short' });
    expect(plan(null)).toEqual({ on: false, why: 'missing' });
  });
  it('9e bed after midnight (00:30) is fine: 16 slots (the old comment says 18, the check says 16)', () => {
    const r = run({ ...BASE, bed: 1470, now: dm('06:00') });
    expect(r.slots).toHaveLength(16);
    expect(r.stop).toBe(1350);
  });
  it('9f bed before wake on the clock gets +1440', () => {
    const r = run({ ...BASE, bed: 30, now: dm('06:00') });
    expect(r.bed).toBe(1470);
  });
  it('10a 02:00 still belongs to the day before: closed, evening water counted', () => {
    const r = run({ ...BASE, now: dm('02:00'), logs: [L('21:30', 300), L('01:30', 200)] });
    expect(r.status).toBe('closed');
    expect(r.drunk).toBe(500);
  });
  it('10b 04:05 is the new day: before wake', () => {
    const r = run({ ...BASE, now: dm('04:05'), logs: [] });
    expect(r.status).toBe('before');
    expect(r.drunk).toBe(0);
    expect(r.next?.at).toBe(390);
  });
  it('11 goal reached: done, nothing planned', () => {
    const r = run({ ...BASE, now: dm('15:00'), logs: [L('07:00', 2500)] });
    expect(r.status).toBe('done');
    expect(r.planned).toBe(0);
    expect(r.next).toBeNull();
    expect(r.message).toBe('Goal reached. Nothing more planned.');
  });
  it('12a check-in all at maximum is clamped to +20% (3000)', () => {
    const r = run({ ...BASE, now: dm('06:00'), checkin: { sleep: 2, urine: 3, thirst: 2, activity: 2 } });
    expect(r.goalPct).toBe(20);
    expect(r.goal).toBe(3000);
    expect(r.reason).toBe('Morning check-in: goal +20% (3000 ml).');
  });
  it('12b poor sleep + a little thirsty = +10% (2750)', () => {
    const r = run({ ...BASE, now: dm('06:00'), checkin: { sleep: 2, thirst: 1 } });
    expect(r.goalPct).toBe(10);
    expect(r.goal).toBe(2750);
  });
  it('12c whitish urine only = -5% (2380)', () => {
    const r = run({ ...BASE, now: dm('06:00'), checkin: { urine: 0 } });
    expect(r.goalPct).toBe(-5);
    expect(r.goal).toBe(2380);
    expect(r.reason).toBe('Morning check-in: goal -5% (2380 ml).');
  });
  it('12d all neutral = 0%', () => {
    const r = run({ ...BASE, now: dm('06:00'), checkin: { sleep: 1, urine: 1, thirst: 0, activity: 0 } });
    expect(r.goalPct).toBe(0);
    expect(r.goal).toBe(2500);
    expect(r.reason).toBe('');
  });
  it('12e check-in goal is spread within the limit', () => {
    const r = run({ ...BASE, now: dm('06:00'), checkin: { sleep: 2, urine: 3, thirst: 2, activity: 2 } });
    expect(r.planned).toBe(3000);
    expect(r.slots.every((s) => s.planned <= s.cap)).toBe(true);
  });
  it('13a signal older than 3 hours is ignored', () => {
    const r = run({
      ...BASE,
      now: dm('15:00'),
      logs: [L('07:00', 1200)],
      signals: [{ kind: 'urine', v: 3, at: dm('11:50') }],
    });
    expect(r.reason).toBe('');
    expect(r.slots[8].planned).toBe(220);
  });
  it('13b newest answer per signal wins', () => {
    const r = run({
      ...BASE,
      now: dm('15:00'),
      logs: [L('07:00', 1200)],
      signals: [
        { kind: 'urine', v: 3, at: dm('14:00') },
        { kind: 'urine', v: 0, at: dm('14:50') },
      ],
    });
    expect(r.reason).toBe('Urine is whitish, so -50 ml for the next sip.');
    expect(r.slots[8].planned).toBe(170);
  });
  it('13c signal cannot push a meal slot over 150', () => {
    const r = run({
      ...BASE,
      now: dm('12:35'),
      logs: [L('07:00', 1000)],
      signals: [
        { kind: 'urine', v: 3, at: dm('12:30') },
        { kind: 'thirst', v: 2, at: dm('12:30') },
        { kind: 'headache', v: 1, at: dm('12:30') },
      ],
    });
    expect(r.slots[6].planned).toBeLessThanOrEqual(150);
    expect(r.reason).toMatch(/hourly limit/);
  });
  it('13d heavy sweat: +100 next sip, +50 the one after', () => {
    const r = run({
      ...BASE,
      now: dm('15:00'),
      logs: [L('07:00', 1200)],
      signals: [{ kind: 'sweat', v: 2, at: dm('14:50') }],
    });
    expect(r.slots[8].planned).toBe(320);
    expect(r.slots[9].planned).toBe(270);
    expect(r.reason).toBe('Heavy sweat, so +100 ml for the next sip.');
  });
  it('13e signals cannot take the sip below 0', () => {
    const r = run({
      ...BASE,
      now: dm('15:00'),
      logs: [L('07:00', 2350)],
      signals: [
        { kind: 'urine', v: 0, at: dm('14:50') },
        { kind: 'thirst', v: 0, at: dm('14:50') },
      ],
    });
    expect(r.slots.every((s) => s.planned >= 0)).toBe(true);
  });
  it('14 no limit on logging: 25 logs in one minute never blocks', () => {
    const r = run({ ...BASE, now: dm('11:10'), logs: Array.from({ length: 25 }, () => L('11:10', 100)) });
    expect(r.message + r.reason).not.toMatch(/already/i);
    expect(r.drunk).toBe(2500);
    expect(r.status).toBe('done');
  });
});

describe('wp2 helpers', () => {
  it('15 day key: 03:59 -> previous day, 04:00 -> new day', () => {
    expect(dayKeyOf(new Date(2026, 2, 10, 3, 59).getTime())).toBe('2026-03-09');
    expect(dayKeyOf(new Date(2026, 2, 10, 4, 0).getTime())).toBe('2026-03-10');
    expect(dayKeyOf(new Date(2026, 2, 10, 23, 59).getTime())).toBe('2026-03-10');
  });
  it('16 fill(): limits respected, leftover 10 ml steps go to the earliest slots', () => {
    expect(fill(2500, [500, 500, 150, 500])).toEqual([500, 500, 150, 500]);
    expect(fill(100, [500, 500, 500])).toEqual([40, 30, 30]);
    expect(fill(5000, [500, 150])).toEqual([500, 150]);
    expect(fill(0, [500])).toEqual([0]);
    expect(fill(-30, [500, 500])).toEqual([0, 0]);
    expect(fill(100, [0, 0])).toEqual([0, 0]);
  });
  it('hm, toMin and dayMin', () => {
    expect(hm(1530)).toBe('01:30');
    expect(hm(390)).toBe('06:30');
    expect(hm(-30)).toBe('0-1:0-30'); // OLD-BUG: no wrap below 0
    expect(toMin('24:00')).toBeNull();
    expect(toMin('7')).toBe(420);
    expect(toMin(null)).toBeNull();
    expect(dayMin('01:30')).toBe(1530);
    expect(dayMin(300)).toBe(300);
    expect(dayMin(100)).toBe(1540);
    expect(dayMin('x')).toBeNull();
  });
  it('checkinPct ignores unknown answers and clamps', () => {
    expect(checkinPct(null)).toBe(0);
    expect(checkinPct({ sleep: 9 })).toBe(0);
    expect(checkinPct({ sleep: 2, urine: 3, thirst: 2, activity: 2 })).toBe(C.CHECKIN_CLAMP_PCT);
  });
  it('freshSignals drops future, stale and unknown answers', () => {
    const s: Signal[] = [
      { kind: 'urine', v: 2, at: 600 },
      { kind: 'urine', v: 1, at: 602 },
      { kind: 'lips', v: 1, at: 700 }, // future
      { kind: 'tired', v: 1, at: 400 }, // stale
      { kind: 'nope', v: 0, at: 600 },
      { kind: 'thirst', v: 9, at: 600 },
    ];
    const f = freshSignals(s, 610);
    expect(Object.keys(f)).toEqual(['urine']);
    expect(f.urine?.v).toBe(1);
  });
});

describe('wp2 property test (17): random days keep every limit', () => {
  it('1500 random days with seed 12345', () => {
    let seed = 12345;
    const rnd = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    let fails = 0;
    let n = 0;
    let first = '';
    for (let k = 0; k < 1500; k++) {
      const wake = 300 + Math.floor(rnd() * 240);
      const bed = 1260 + Math.floor(rnd() * 240);
      const goal = 1500 + Math.floor(rnd() * 3000);
      const logs: { at: number; ml: number }[] = [];
      const c = Math.floor(rnd() * 12);
      for (let j = 0; j < c; j++)
        logs.push({ at: wake + Math.floor(rnd() * (bed - wake)), ml: 50 + Math.floor(rnd() * 700) });
      const now = wake - 60 + Math.floor(rnd() * (bed - wake + 120));
      const sig: Signal[] = [];
      (['urine', 'lips', 'thirst', 'headache', 'tired', 'sweat'] as const).forEach((kd) => {
        if (rnd() < 0.4)
          sig.push({ kind: kd, v: Math.floor(rnd() * SIGNAL[kd].length), at: now - Math.floor(rnd() * 150) });
      });
      const r = plan({
        wake,
        bed,
        goal,
        now,
        logs,
        meals: [510, 780, 1230],
        signals: sig,
        checkin:
          rnd() < 0.5
            ? {
                sleep: Math.floor(rnd() * 3),
                urine: Math.floor(rnd() * 4),
                thirst: Math.floor(rnd() * 3),
                activity: Math.floor(rnd() * 3),
              }
            : null,
      });
      if (!r.on) continue;
      n++;
      let bad = false;
      r.slots.forEach((s) => {
        if (s.planned < 0 || s.planned % 10) bad = true;
        if (s.state === 'past' && s.planned !== 0) bad = true;
        if (s.planned > 0 && s.drunk + s.planned > s.cap) bad = true;
        if (s.start >= r.lastEnd) bad = true;
      });
      if (r.lastEnd > r.stop) bad = true;
      if (r.goalPct > 20 || r.goalPct < -20) bad = true;
      if (
        r.status !== 'done' &&
        r.status !== 'closed' &&
        r.status !== 'before' &&
        !r.noCatchUp &&
        !r.slow &&
        r.planned < r.goal - r.drunk - 20 - 150
      )
        bad = true;
      if (bad) {
        fails++;
        if (!first) first = JSON.stringify({ wake, bed, goal, now, logs, sig });
      }
    }
    expect(n).toBeGreaterThan(1000);
    expect(first).toBe('');
    expect(fails).toBe(0);
  });
});
