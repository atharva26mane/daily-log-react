// Ported from old tests/track-signal-tests.js (save mapping, entry words, tips, button text, AI
// message) and the logic part of tests/signal-tests.js (signals and check-ins live in settings,
// never in the diary). Screen-level checks of both files are Phase 4.
import { describe, expect, it } from 'vitest';
import type { AllData, Entry, Settings } from '../../src/lib/storage/types';
import { waterTotalOf } from '../../src/lib/water/amount';
import {
  URINE_TO_PLAN,
  askAiMessage,
  count,
  entryText,
  planLine,
  planSignals,
  resultTitle,
  saveButton,
  saveSignals,
  segClass,
  tips,
  toggleAnswer,
  urineNote,
  words,
  type SignalAnswers,
} from '../../src/lib/waterPlan/signal';
import { planToday, saveCheckin, setSignal } from '../../src/lib/waterPlan/v2/ui';
import type { Wp2PlanOn } from '../../src/lib/waterPlan/v2/engine';

const SET: Settings = {
  onboarded: 'done',
  waterTarget: 2500,
  profile: { wake: '06:30', bed: '23:00', goals: [] },
  mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
  wp2: { on: true },
};
const NOW = new Date(2026, 11, 11, 15, 0);

describe('track signal (old track-signal-tests)', () => {
  let A: SignalAnswers = {};
  A = toggleAnswer(A, 'urine', 5);
  A = toggleAnswer(A, 'headache', 1);
  A = toggleAnswer(A, 'sweet', 2);
  A = toggleAnswer(A, 'mood', 2);
  A = toggleAnswer(A, 'thirst', 2);
  A = toggleAnswer(A, 'thirst', 2);

  it('Save is off until something is tapped', () => {
    expect(saveButton({})).toEqual({ label: 'Tap what you notice', disabled: true });
  });
  it('tapping a level picks it, tapping it again clears it; Save counts what is picked', () => {
    expect(A.thirst).toBeNull();
    expect(count(A)).toBe(4);
    expect(saveButton(A)).toEqual({ label: 'Save 4 signals', disabled: false });
    expect(saveButton({ note: 'x' }).label).toBe('Save 1 signal');
    expect(segClass(A, 'headache', 1)).toBe('on warm');
    expect(segClass({ sweat: 2 }, 'sweat', 2)).toBe('on');
    expect(segClass(A, 'headache', 0)).toBe('');
  });
  it('dark urine and the headache reach the water plan (headache1,urine3)', () => {
    const r = saveSignals(SET, A, NOW, () => 0.5)!;
    const sig = (r.settings.wp2?.sig || []).map((x) => x.kind + x.v).sort();
    expect(sig.join(',')).toBe('headache1,urine3');
    expect(SET.wp2?.sig).toBeUndefined();
  });
  it('one Symptoms entry is saved with everything in words', () => {
    const r = saveSignals(SET, A, NOW, () => 0.5)!;
    expect(r.key).toBe('2026-12-11');
    expect(r.entry).toMatchObject({ cat: 'symptoms', time: '15:00', createdAt: NOW.getTime(), signal: true });
    expect(r.entry.id).toMatch(new RegExp('^' + NOW.getTime() + '-sig[0-9a-z]{1,3}$'));
    expect(r.entry.text).toBe('Signal: urine amber, mild headache, strong sweet craving, mood okay');
  });
  it('tips show at once: urine, headache, sweet craving', () => {
    const t = tips(A);
    expect(t).toHaveLength(3);
    expect(t[0][1]).toBe('Your urine is dark. Drink a glass of water now; the plan adds water for the next few hours.');
    expect(t[1][1]).toMatch(/^A headache often comes/);
    expect(t[1][1]).not.toMatch(/check with a doctor/);
    expect(t[2][1]).toMatch(/^Sweet cravings/);
  });
  it('Ask AI message about the signal', () => {
    expect(askAiMessage(words(A), '')).toBe(
      'Track signal right now: urine amber, mild headache, strong sweet craving, mood okay. What should I do in the next hour? Keep it short.',
    );
    expect(askAiMessage([], 'ate late')).toBe(
      'Track signal right now: nothing marked. Note: ate late. What should I do in the next hour? Keep it short.',
    );
  });
  it('clear urine alone gives the "well hydrated" tip', () => {
    expect(tips({ urine: 0 })[0][1]).toMatch(/well hydrated/);
  });
});

describe('track signal: more rules', () => {
  it('urine colour map and the tired/weak merge', () => {
    expect(URINE_TO_PLAN).toEqual([0, 0, 1, 1, 2, 3, 3, 3]);
    expect(planSignals({ urine: 7, weak: 2, headache: 2, lips: 1, sweat: 0, thirst: 0 })).toEqual([
      ['urine', 3],
      ['thirst', 0],
      ['headache', 1],
      ['tired', 1],
      ['lips', 1],
      ['sweat', 0],
    ]);
    expect(planSignals({ tired: 0 })).toEqual([['tired', 0]]);
    expect(planSignals({ mood: 1, stress: 2 })).toEqual([]);
  });
  it('entry text with only a note, and with words and a note', () => {
    expect(entryText({ note: 'ate late' })).toBe('Signal: ate late');
    expect(entryText({ dizzy: 1, note: 'ate late' })).toBe('Signal: dizzy. ate late');
    expect(resultTitle([])).toBe('Your note');
    expect(resultTitle(['dizzy', 'muscle cramps'])).toBe('Dizzy, muscle cramps');
  });
  it('nothing marked: nothing saved', () => {
    expect(saveSignals(SET, {}, NOW)).toBeNull();
    expect(saveSignals(SET, { urine: null }, NOW)).toBeNull();
  });
  it('tip rules', () => {
    expect(tips({})).toEqual([['#1d6a33', 'All looks fine. Keep going as planned.']]);
    expect(tips({ urine: 7 })[0][1]).toMatch(/very dark/);
    expect(tips({ thirst: 2 })[0][1]).toMatch(/^Have a glass of water now/);
    expect(tips({ urine: 2, thirst: 2 })[0][1]).toMatch(/^Have a glass of water now/);
    expect(tips({ urine: 3, lips: 1 })[0][1]).toMatch(/^Have a glass/);
    expect(tips({ headache: 2 })[0][1]).toMatch(/check with a doctor\.$/);
    expect(tips({ salty: 1, sweat: 2 }).map((t) => t[1])).toEqual([
      'You lost water by sweating. The plan adds some water; a pinch of salt or an electrolyte drink helps you hold it.',
    ]);
    expect(tips({ salty: 1 })[0][1]).toBe('A salty craving can mean you need water. Have a glass first.');
    expect(tips({ mood: 1, stress: 2, hunger: 2, cramps: 1, dizzy: 1, weak: 1 })).toHaveLength(6);
  });
  it('urine note under the drops', () => {
    expect(urineNote({})).toEqual({ text: 'Skip it if you have not been since the last time.' });
    expect(urineNote({ urine: 6 })).toEqual({ bold: 'Honey.' });
  });
  it('plan line: "now" when due, empty when there is no next sip', () => {
    const P = { next: { i: 3, at: 630, ml: 170, now: true } } as unknown as Wp2PlanOn;
    expect(planLine(P, 0)).toEqual({ title: 'Next: 170 ml now', sub: 'The plan now uses what you just tracked.' });
    expect(planLine(null, 0)).toBeNull();
    expect(planLine({ next: null } as unknown as Wp2PlanOn, 0)).toBeNull();
  });
  it('OLD-BUG: a later sip reads its time from day minutes as if they were ms', () => {
    const P = { next: { i: 4, at: 630, ml: 170, now: false } } as unknown as Wp2PlanOn;
    const d = new Date(630);
    const want =
      'Next: 170 ml at ' +
      (d.getHours() % 12 || 12) +
      ':' +
      String(d.getMinutes()).padStart(2, '0') +
      (d.getHours() < 12 ? ' am' : ' pm');
    expect(planLine(P, 0)?.title).toBe(want);
  });
});

describe('signals stay out of the diary (old signal-tests, logic part)', () => {
  const NOWB = new Date(2026, 2, 10, 15, 0, 0);
  const DAY = '2026-03-10';
  const e = (id: string, text: string, cat: string, time: string): Entry => ({ id, text, cat, time, createdAt: 1 });
  const DATA: AllData = {
    [DAY]: [
      e('a1', 'water 400ml', 'water', '07:00'),
      e('a2', 'water 300ml', 'water', '10:00'),
      e('a3', 'idli 3', 'food', '08:40'),
      e('a4', 'headache mild', 'symptoms', '11:00'),
    ],
  };
  const NOSIG: Settings = { onboarded: 'done', profile: { wake: '06:30', bed: '23:00', goals: [] }, waterTarget: 2500 };
  it('9 water total and entry count unchanged; signals and check-ins only in settings', () => {
    const before = JSON.stringify(DATA);
    let s = setSignal(NOSIG, 'urine', 3, NOWB.getTime() - 600000);
    s = setSignal(s, 'lips', 1, NOWB.getTime() - 300000);
    s = saveCheckin(s, { sleep: 2, urine: 3, thirst: 2, activity: 2 }, DAY, NOWB.getTime());
    expect(JSON.stringify(DATA)).toBe(before);
    expect(waterTotalOf(DATA, DAY)).toBe(700);
    expect(DATA[DAY]).toHaveLength(4);
    expect(s.wp2?.sig).toHaveLength(2);
    // the plan reads the water from the diary the same way with or without signals
    expect(planToday({ data: DATA, settings: s, now: NOWB })!.drunk).toBe(
      planToday({ data: DATA, settings: NOSIG, now: NOWB })!.drunk,
    );
    // with the plan switched off the signals are still kept but no plan is made
    expect(planToday({ data: DATA, settings: { ...s, wp2: { ...s.wp2, on: false } }, now: NOWB })).toBeNull();
  });
});
