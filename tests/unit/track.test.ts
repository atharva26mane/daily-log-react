import { describe, expect, it } from 'vitest';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { freezeStreak, freezeLine } from '../../src/lib/track/freeze';
import { dayWeight, num, parseWaist, weightCheck, weightStats, weightText } from '../../src/lib/track/weight';
import { favAdd, favRemove, favSorted, favUsed, FAV_MAX, isFav } from '../../src/lib/track/favs';
import { cleanTime, dosesOn, lowLines, medCheck, medDue, toggleDose, type Med } from '../../src/lib/track/meds';
import { habitCheck, habitRemove, habitsOn, habitStreak, habitToggle, type Habit } from '../../src/lib/track/habits';
import { cafCutoff, cafDay, cafEntry, cafLine, cafNudge, cafOf, CAF_DRINKS } from '../../src/lib/track/caffeine';
import { bedMin, minsText, sleepInsights, SLEEP_MIN_NIGHTS } from '../../src/lib/track/sleepInsights';
import {
  fallbackReview,
  parseReview,
  reviewOf,
  reviewPrompt,
  reviewSave,
  reviewTime,
  weekNumbers,
} from '../../src/lib/track/weekReview';
import { shiftDateKey } from '../../src/lib/time/day';

let seq = 0;
const E = (text: string, cat: string, time = '12:00', extra: Partial<Entry> = {}): Entry => ({
  id: 'e' + ++seq,
  text,
  cat,
  time,
  createdAt: seq,
  ...extra,
});

describe('gentle streaks', () => {
  const all = () => true;
  it('a run of done days counts; today not done yet does not break it', () => {
    const done = new Set(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(freezeStreak(all, (k) => done.has(k), '2026-12-13', '2026-12-01')).toEqual({ n: 3, frozen: [] });
  });
  it('one missed day a week is frozen; the streak goes on and the day does not add to it', () => {
    // Thu 10 Dec missed, Mon 7 Dec to Sun 13 Dec is one week
    const done = new Set(['2026-12-08', '2026-12-09', '2026-12-11', '2026-12-12', '2026-12-13']);
    const s = freezeStreak(all, (k) => done.has(k), '2026-12-13', '2026-12-08');
    expect(s).toEqual({ n: 5, frozen: ['2026-12-10'] });
    expect(freezeLine(s, '2026-12-13')).toBe('Freeze used this week');
  });
  it('a second miss in the same week ends the streak', () => {
    const done = new Set(['2026-12-08', '2026-12-11', '2026-12-12', '2026-12-13']);
    expect(freezeStreak(all, (k) => done.has(k), '2026-12-13', '2026-12-01')).toEqual({
      n: 3,
      frozen: [],
    });
  });
  it('a freeze in another week works again', () => {
    // missed Sat 5 Dec (week of 30 Nov) and Thu 10 Dec (week of 7 Dec)
    const done = new Set([
      '2026-12-03',
      '2026-12-04',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-11',
    ]);
    const s = freezeStreak(all, (k) => done.has(k), '2026-12-11', '2026-12-03');
    expect(s.n).toBe(7);
    expect(s.frozen).toEqual(['2026-12-10', '2026-12-05']);
  });
  it('days that are not due are skipped, and a freeze at the start of a run is not kept', () => {
    const due = (k: string) => new Date(k + 'T12:00').getDay() !== 0; // not on Sundays
    const done = new Set(['2026-12-12', '2026-12-14']);
    expect(freezeStreak(due, (k) => done.has(k), '2026-12-14', '2026-12-10')).toEqual({ n: 2, frozen: [] });
  });
  it('nothing done: no streak and no freezes', () => {
    expect(freezeStreak(all, () => false, '2026-12-13', '2026-12-01')).toEqual({ n: 0, frozen: [] });
  });
});

describe('weight', () => {
  it('checks the boxes in plain words', () => {
    expect(weightCheck('', '')).toBe('Type your weight in kg.');
    expect(weightCheck('abc', '')).toBe('Weight should be a number, like 72.5.');
    expect(weightCheck('12', '')).toMatch(/between 20 and 300/);
    expect(weightCheck('72,5', '')).toBe('');
    expect(weightCheck('72.5', '9')).toMatch(/Waist should be between/);
    expect(weightCheck('72.5', 'x')).toBe('Waist should be a number, like 82.');
    expect(weightCheck('72.5', '82')).toBe('');
    expect(num('72,5')).toBe(72.5);
  });
  it('the entry text keeps the old weight format, waist optional', () => {
    expect(weightText(72.46)).toBe('Weight 72.5 kg');
    expect(weightText(72, 82)).toBe('Weight 72 kg, waist 82 cm');
    expect(parseWaist('Weight 72 kg, waist 82 cm')).toBe(82);
    expect(parseWaist('Weight 72 kg')).toBeNaN();
  });
  it('the waist number is never read as a weight', () => {
    const data: AllData = { '2026-12-13': [E('waist 90 cm', 'weight')] };
    expect(dayWeight(data, '2026-12-13')).toBeNaN();
    data['2026-12-13'].push(E('Weight 70 kg, waist 82 cm', 'weight', '13:00'));
    expect(dayWeight(data, '2026-12-13')).toBe(70);
  });
  it('weekly average and change against last month', () => {
    const data: AllData = {};
    const now = new Date('2026-12-13T10:00');
    for (let i = 0; i < 60; i++) data[shiftDateKey('2026-12-13', -i)] = [E(weightText(i < 30 ? 70 : 71), 'weight')];
    data['2026-12-13'] = [E(weightText(69.3, 80), 'weight')];
    const st = weightStats(data, now);
    expect(st.weekLine).toBe('69.9 kg average this week');
    expect(st.monthLine).toBe('1 kg less than last month');
    expect(st.waist).toBe(80);
    expect(weightStats({}, now).weekLine).toBe('');
  });
  it('about the same when the change is tiny', () => {
    const data: AllData = {};
    for (let i = 0; i < 60; i++) data[shiftDateKey('2026-12-13', -i)] = [E('weight 70 kg', 'weight')];
    expect(weightStats(data, new Date('2026-12-13T10:00')).monthLine).toBe('About the same as last month');
  });
});

describe('favourite meals', () => {
  it('saves once, most used first, then the latest', () => {
    let s: Settings = {};
    s = favAdd(s, ' Poha  with peanuts ', 1);
    s = favAdd(s, 'poha with peanuts', 2);
    s = favAdd(s, 'Dal rice', 3);
    expect(favSorted(s).map((f) => f.text)).toEqual(['Dal rice', 'Poha with peanuts']);
    const poha = favSorted(s)[1];
    s = favUsed(s, poha.id, 10);
    expect(favSorted(s)[0].text).toBe('Poha with peanuts');
    expect(isFav(s, 'DAL RICE')).toBe(true);
    s = favRemove(s, poha.id);
    expect(favSorted(s).map((f) => f.text)).toEqual(['Dal rice']);
  });
  it('a full list drops the least used one', () => {
    let s: Settings = {};
    for (let i = 0; i < FAV_MAX; i++) s = favAdd(s, 'Meal ' + i, i + 1);
    s = favUsed(s, favSorted(s).find((f) => f.text === 'Meal 0')!.id, 100);
    s = favAdd(s, 'New one', 200);
    const names = favSorted(s).map((f) => f.text);
    expect(names).toHaveLength(FAV_MAX);
    expect(names).toContain('Meal 0');
    expect(names).toContain('New one');
    expect(names).not.toContain('Meal 1');
  });
});

describe('medicines', () => {
  const vit: Med = {
    id: 'm1',
    name: 'Vitamin D',
    dose: '1 tablet',
    times: ['09:00', '21:00'],
    days: [],
    stock: 3,
    low: 2,
    on: true,
  };
  it('checks the form', () => {
    expect(medCheck({ name: '', times: ['09:00'], stock: '', low: '' })).toBe('Give it a name.');
    expect(medCheck({ name: 'D', times: [], stock: '', low: '' })).toBe('Pick at least one time.');
    expect(medCheck({ name: 'D', times: ['9:00', '09:00'], stock: '', low: '' })).toBe('Two doses have the same time.');
    expect(medCheck({ name: 'D', times: ['9:00'], stock: '3.5', low: '' })).toMatch(/whole number/);
    expect(medCheck({ name: 'D', times: ['9:00'], stock: '', low: '5' })).toMatch(/how many you have/);
    expect(medCheck({ name: 'D', times: ['9:00'], stock: '30', low: '5' })).toBe('');
    expect(cleanTime('9:05')).toBe('09:05');
    expect(cleanTime('25:00')).toBe('');
  });
  it('doses of a day in time order, only on its days', () => {
    const s: Settings = { meds: [vit, { ...vit, id: 'm2', name: 'Iron', times: ['08:00'], days: [1] }] };
    expect(dosesOn(s, '2026-12-13').map((d) => d.key)).toEqual(['m1@09:00', 'm1@21:00']); // Sunday
    expect(dosesOn(s, '2026-12-14').map((d) => d.key)).toEqual(['m2@08:00', 'm1@09:00', 'm1@21:00']); // Monday
    expect(medDue({ ...vit, on: false }, '2026-12-13')).toBe(false);
  });
  it('a tick takes one from the stock and logs it; untick puts it back', () => {
    const s: Settings = { meds: [vit] };
    const now = new Date('2026-12-13T09:05');
    const a = toggleDose(s, {}, '2026-12-13', 'm1', '09:00', now, '09:05');
    expect(a.taken).toBe(true);
    expect((a.settings.meds as Med[])[0].stock).toBe(2);
    expect(a.data['2026-12-13']).toHaveLength(1);
    expect(a.data['2026-12-13'][0]).toMatchObject({ text: 'Vitamin D, 1 tablet', cat: 'medicines', dose: 'm1@09:00' });
    expect(dosesOn(a.settings, '2026-12-13')[0].at).toBe(now.getTime());
    expect(lowLines(a.settings)).toEqual(['Vitamin D: 2 left']);
    const b = toggleDose(a.settings, a.data, '2026-12-13', 'm1', '09:00', now, '09:06');
    expect(b.taken).toBe(false);
    expect((b.settings.meds as Med[])[0].stock).toBe(3);
    expect(b.data['2026-12-13']).toEqual([]);
    expect(lowLines(b.settings)).toEqual([]);
  });
  it('stock never goes below 0, and an uncounted medicine stays uncounted', () => {
    const s: Settings = {
      meds: [
        { ...vit, stock: 0 },
        { ...vit, id: 'm3', stock: null },
      ],
    };
    const now = new Date('2026-12-13T09:05');
    const a = toggleDose(s, {}, '2026-12-13', 'm1', '09:00', now, '09:05');
    expect((a.settings.meds as Med[])[0].stock).toBe(0);
    const b = toggleDose(a.settings, a.data, '2026-12-13', 'm3', '09:00', now, '09:05');
    expect((b.settings.meds as Med[])[1].stock).toBeNull();
  });
});

describe('habits', () => {
  const h: Habit = { id: 'h1', name: 'Read', icon: 'book', days: [], created: '2026-12-01' };
  it('checks the name', () => {
    expect(habitCheck('', [])).toBe('Give it a name.');
    expect(habitCheck('read', [h])).toBe('You have this one already.');
    expect(habitCheck('read', [h], 'h1')).toBe('');
  });
  it('a tick per day, streak with a freeze, removed with its ticks', () => {
    let s: Settings = { habits: [h] };
    ['2026-12-08', '2026-12-09', '2026-12-11', '2026-12-12'].forEach((k) => (s = habitToggle(s, 'h1', k)));
    expect(habitsOn(s, '2026-12-12')).toEqual([{ h, done: true }]);
    expect(habitStreak(s, h, '2026-12-13')).toEqual({ n: 4, frozen: ['2026-12-10'] });
    s = habitToggle(s, 'h1', '2026-12-12');
    expect(habitsOn(s, '2026-12-12')[0].done).toBe(false);
    s = habitRemove(s, 'h1');
    expect(s.habits).toEqual([]);
    expect(s.habitLog).toEqual({});
  });
  it('a habit only on some days, and not before it was made', () => {
    const s: Settings = { habits: [{ ...h, days: [1, 3, 5], created: '2026-12-10' }] };
    expect(habitsOn(s, '2026-12-13')).toEqual([]); // Sunday
    expect(habitsOn(s, '2026-12-09')).toEqual([]); // before it was made
    expect(habitsOn(s, '2026-12-11')).toHaveLength(1); // Friday
  });
});

describe('caffeine', () => {
  it('tiles and typed drinks count; herbal and decaf do not', () => {
    expect(cafOf(cafEntry(CAF_DRINKS[0], '10:00', 1))!.id).toBe('chai');
    expect(cafOf(E('Coffee with milk', 'food'))!.id).toBe('coffee');
    expect(cafOf(E('masala chai', 'food'))!.id).toBe('chai');
    expect(cafOf(E('herbal tea', 'food'))).toBeNull();
    expect(cafOf(E('decaf coffee', 'food'))).toBeNull();
    expect(cafOf(E('tea tree oil', 'symptoms'))).toBeNull();
  });
  it('a day: cups, last time and cups after the cutoff (4 pm unless changed)', () => {
    const data: AllData = {
      '2026-12-13': [
        E('Chai', 'food', '08:00', { caf: 'chai' }),
        E('coffee', 'food', '17:30'),
        E('Dal rice', 'food', '13:00'),
      ],
    };
    expect(cafCutoff({})).toBe('16:00');
    expect(cafCutoff({ caffeine: { cutoff: '14:00' } })).toBe('14:00');
    const d = cafDay(data, '2026-12-13', '16:00');
    expect(d).toEqual({ cups: 2, mg: 130, last: '17:30', late: 1 });
    expect(cafLine(d)).toBe('2 cups of caffeine, last at 5:30 pm');
  });
  it('a gentle nudge after the cutoff only; after midnight is late too', () => {
    expect(cafNudge('15:59', '16:00')).toBe('');
    expect(cafNudge('16:30', '16:00')).toMatch(/after 4 pm/);
    expect(cafNudge('00:30', '16:00')).toMatch(/after 4 pm/);
  });
});

describe('sleep insights', () => {
  const night = (data: AllData, k: string, bed: string, wake: string) =>
    (data[k] = [...(data[k] || []), E('slept ' + bed + ', woke ' + wake, 'sleep', wake)]);
  it('waits for 7 nights', () => {
    const data: AllData = {};
    night(data, '2026-12-13', '23:00', '07:00');
    const r = sleepInsights(data, {}, new Date('2026-12-13T10:00'));
    expect(r.lines).toEqual([]);
    expect(r.wait).toBe('Log 6 more nights of sleep to see what goes with your better nights.');
    expect(SLEEP_MIN_NIGHTS).toBe(7);
  });
  it('says what goes with longer nights, from the day before', () => {
    const data: AllData = {};
    for (let i = 0; i < 8; i++) {
      const k = shiftDateKey('2026-12-13', -i);
      const prev = shiftDateKey(k, -1);
      const lateCoffee = i % 2 === 0;
      data[prev] = [...(data[prev] || []), E(lateCoffee ? 'coffee' : 'chai', 'food', lateCoffee ? '19:00' : '09:00')];
      night(data, k, lateCoffee ? '00:30' : '23:00', '07:00');
    }
    const r = sleepInsights(data, {}, new Date('2026-12-13T10:00'));
    expect(r.wait).toBe('');
    expect(r.lines).toContain('On nights after caffeine past your cutoff, you slept 1 h 30 min less on average.');
    expect(r.lines).toContain('When you went to bed by 11:30 pm, you slept 1 h 30 min longer on average.');
    expect(r.lines.join(' ')).not.toMatch(/cause|disease|insomnia/i);
  });
  it('bedtime from the welcome record or the text', () => {
    const data: AllData = {
      a: [E('slept 23:15, woke 07:00', 'sleep')],
      b: [E('x', 'sleep', '07:00', { sleep: { bed: '00:40' } })],
    };
    expect(bedMin(data, 'a')).toBe(23 * 60 + 15);
    expect(bedMin(data, 'b')).toBe(1440 + 40);
    expect(minsText(92)).toBe('1 h 30 min');
    expect(minsText(20)).toBe('20 min');
  });
});

describe('weekly review', () => {
  it('only on Sunday from 6 pm (and the night after, until 4 AM)', () => {
    expect(reviewTime(new Date('2026-12-13T17:59'))).toBe(false);
    expect(reviewTime(new Date('2026-12-13T18:00'))).toBe(true);
    expect(reviewTime(new Date('2026-12-14T02:00'))).toBe(true);
    expect(reviewTime(new Date('2026-12-14T05:00'))).toBe(false);
  });
  it('the week numbers, the prompt and the fixed-text fallback', () => {
    const data: AllData = {};
    for (let i = 0; i < 7; i++) data[shiftDateKey('2026-12-07', i)] = [E('water 2500 ml', 'water', '10:00')];
    data['2026-12-07'] = [E('water 500 ml', 'water', '10:00')];
    const s: Settings = { waterTarget: 2500 };
    const n = weekNumbers(data, s, new Date('2026-12-13T19:00'));
    expect(n.monday).toBe('2026-12-07');
    expect(n.days).toBe(7);
    expect(n.goalDays).toBe(6);
    expect(reviewPrompt(n, 2500)).toMatch(/met on 6 days/);
    const f = fallbackReview(n, 2500, 1);
    expect(f).toMatchObject({ ai: false, well: 'You reached your water goal on 6 days this week.' });
    expect(f.slipped).toBe('Nothing big slipped this week.');
    expect(f.next).toBeTruthy();
  });
  it('reads the AI answer, drops emojis, refuses a broken one', () => {
    expect(parseReview('{"well":"Good water \u{1F4A7}","slipped":"Sleep","next":"Bed earlier"}', 5)).toEqual({
      well: 'Good water',
      slipped: 'Sleep',
      next: 'Bed earlier',
      ai: true,
      at: 5,
    });
    expect(parseReview('{"well":"x"}', 5)).toBeNull();
    expect(parseReview('nope', 5)).toBeNull();
    expect(parseReview(null, 5)).toBeNull();
  });
  it('kept by week, the last 8 weeks', () => {
    let s: Settings = {};
    for (let i = 0; i < 10; i++)
      s = reviewSave(s, shiftDateKey('2026-10-05', i * 7), { well: 'a', slipped: 'b', next: 'c', ai: false, at: i });
    expect(Object.keys(s.weekReview as object)).toHaveLength(8);
    expect(reviewOf(s, '2026-12-07')!.at).toBe(9);
    expect(reviewOf(s, '2026-10-05')).toBeNull();
  });
});
