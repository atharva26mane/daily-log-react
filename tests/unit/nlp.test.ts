// Ports tests/time-tests.js (all cases) and adds edge cases for clock / timeNear / parseWhen / nlpFix.
import { describe, expect, it } from 'vitest';
import { clock, hmMin, isHHMM, padT, timeNear } from '../../src/lib/nlp/clock';
import { findTimes, replyTimes, timesMatch } from '../../src/lib/nlp/times';
import { bucket, dayDiff, friendlyDue, nlpFix, parseWhen, todoDueFor } from '../../src/lib/nlp/when';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';

const NOWS = [new Date(2026, 2, 10, 10, 0), new Date(2026, 2, 10, 2, 30), new Date(2026, 11, 31, 22, 15)];

const CASES: [string, string, '' | 'tomorrow'][] = [
  ['call my mom at 3.45 pm, add it to the to-do list and add a reminder', '15:45', ''],
  ['call mom at 3.45 pm', '15:45', ''],
  ['call mom at 3:45 pm', '15:45', ''],
  ['call mom at 3:45', '15:45', ''],
  ['call mom at 15:45', '15:45', ''],
  ['call mom at 3 pm', '15:00', ''],
  ['call mom at quarter to 4', '15:45', ''],
  ['call mom at quarter past 4', '16:15', ''],
  ['call mom at half past 3', '15:30', ''],
  ['call mom at 20 to 4', '15:40', ''],
  ['call mom tomorrow 9 am', '09:00', 'tomorrow'],
  ['call mom tomorrow at 9:30 am', '09:30', 'tomorrow'],
  ['call mom at 12 am', '00:00', ''],
  ['call mom at 12 pm', '12:00', ''],
  ['call mom at noon', '12:00', ''],
  ['call mom tonight at 9', '21:00', ''],
  ['call mom at 7 in the morning', '07:00', ''],
  ["call mom at 5 o'clock", '17:00', ''],
  ['take tablet at 08:30', '08:30', ''],
  ['buy 2.50 kg rice', '', ''],
];

describe('parseWhen (old time-tests.js)', () => {
  for (const now of NOWS) {
    for (const [text, time, due] of CASES) {
      it(`${text} @ ${now.toISOString()}`, () => {
        const r = parseWhen(text, now);
        expect(r.time).toBe(time);
        if (due === 'tomorrow') expect(r.due).toBe(shiftDateKey(getTodayKey(now), 1));
      });
    }
  }
});

describe('timesMatch (old time-tests.js)', () => {
  const M: [string, string[], boolean][] = [
    ['I will add call mom at 3:45 PM to your to-do and set a reminder.', ['15:45', '15:45'], true],
    ['I will remind you at 15:45.', ['15:45'], true],
    ['I will remind you at 3:45.', ['15:45'], true],
    ['I will remind you at 3:45 PM.', ['21:00'], false],
    ['Okay, added.', ['21:00'], true],
  ];
  for (const [reply, times, want] of M) {
    it(reply + ' vs ' + times.join(','), () => {
      expect(
        timesMatch(
          reply,
          times.map((t) => ({ time: t })),
        ),
      ).toBe(want);
    });
  }
});

describe('clock', () => {
  it('reads plain and am/pm times', () => {
    expect(clock('6:45 am')).toBe('06:45');
    expect(clock('6:45 pm')).toBe('18:45');
    expect(clock('18:45')).toBe('18:45');
    expect(clock('12 am')).toBe('00:00');
    expect(clock('12 pm')).toBe('12:00');
  });
  it('rejects nonsense', () => {
    expect(clock('25:00')).toBeNull();
    expect(clock('')).toBeNull();
    expect(clock(null)).toBeNull();
    expect(clock('soon')).toBeNull();
  });
  it('small helpers', () => {
    expect(isHHMM('7:05')).toBe(true);
    expect(isHHMM('24:00')).toBe(false);
    expect(padT('7:05')).toBe('07:05');
    expect(hmMin('07:30')).toBe(450);
  });
});

describe('timeNear', () => {
  it('picks the same half of the day as the old time when am/pm is missing', () => {
    expect(timeNear('8:15', '08:00')).toBe('08:15');
    expect(timeNear('8:15 pm', '08:00')).toBe('20:15');
    expect(timeNear('nope', '08:00')).toBeNull();
  });
});

describe('findTimes / replyTimes', () => {
  it('finds times in a sentence', () => {
    expect(findTimes('call mom at 3 pm').map((t) => t.time)).toEqual(['15:00']);
    // the same time is listed twice (found once as a time, once by the HH:MM pass), as in the old code
    expect(replyTimes('I will remind you at 15:45.')).toEqual(['15:45', '15:45']);
    expect(replyTimes('Okay, added.')).toEqual([]);
  });
});

describe('dates', () => {
  const now = new Date(2026, 2, 10, 10, 0); // Tue 10 Mar 2026
  it('todoDueFor', () => {
    expect(todoDueFor('today', now)).toBe('2026-03-10');
    expect(todoDueFor('daily', now)).toBe('2026-03-10');
    expect(todoDueFor('tomorrow', now)).toBe('2026-03-11');
    expect(todoDueFor('week', now)).toBe('2026-03-15');
    expect(todoDueFor('2weeks', now)).toBe('2026-03-24');
    expect(todoDueFor('month', now)).toBe('2026-03-31');
    // fewer than 3 days to the month end: next month end
    expect(todoDueFor('month', new Date(2026, 2, 30, 10))).toBe('2026-04-30');
    // Saturday: "this week" is next Sunday (at least 2 days away)
    expect(todoDueFor('week', new Date(2026, 2, 14, 10))).toBe('2026-03-22');
  });
  it('the day starts at 4 AM', () => {
    expect(todoDueFor('today', new Date(2026, 2, 10, 3, 0))).toBe('2026-03-09');
  });
  it('dayDiff, bucket, friendlyDue', () => {
    expect(dayDiff('2026-03-10', '2026-03-12')).toBe(2);
    expect(bucket('2026-03-10', now)).toBe('today');
    expect(bucket('2026-03-11', now)).toBe('tomorrow');
    expect(friendlyDue('2026-03-11', now)).toBe('tomorrow');
    expect(friendlyDue('2026-03-13', now)).toBe('Friday');
    expect(friendlyDue('2026-04-02', now)).toBe('2 Apr');
  });
  it('parseWhen reads tomorrow and weekdays', () => {
    expect(parseWhen('buy milk tomorrow', now).due).toBe('2026-03-11');
    expect(parseWhen('nothing here', now).due).toBeNull();
  });
});

describe('nlpFix', () => {
  const now = new Date(2026, 2, 10, 10, 0);
  it('puts the time the user said on the card and does not change the input card', () => {
    const card = { cat: 'todo', text: 'call mom', time: '03:45', when: 'today' };
    const out = nlpFix(card, 'call mom at 3:45 pm', 1, now);
    expect(out.time).toBe('15:45');
    expect(card.time).toBe('03:45');
  });
  it('tomorrow in the sentence moves the card', () => {
    const out = nlpFix(
      { cat: 'todo', text: 'call mom', time: '', when: 'today', due: '' },
      'call mom tomorrow 9 am',
      1,
      now,
    );
    expect(out.time).toBe('09:00');
    expect(out.due).toBe('2026-03-11');
  });
});
