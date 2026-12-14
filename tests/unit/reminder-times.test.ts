// Ask E items 6 and 7: an hour with no am/pm picks the nearest sensible time ("8 dinner" is 20:00), the card shows
// am/pm, and a card for today whose time has passed asks "Today has passed: set for tomorrow?".
import { describe, expect, it } from 'vitest';
import { PASSED_ASK, propLabel, timePassed, toTomorrow } from '../../src/lib/ai/context';
import type { Proposal } from '../../src/lib/ai/types';
import { findTimes } from '../../src/lib/nlp/times';
import { nearestSensible, nlpFix } from '../../src/lib/nlp/when';
import { getTodayKey, shiftDateKey } from '../../src/lib/time/day';

const at = (h: number, m = 0) => new Date(2026, 11, 14, h, m);
const P = (x: Partial<Proposal>): Proposal =>
  ({ cat: 'reminder', text: 'x', time: '', day: 'today', status: 'pending', ...x }) as Proposal;

describe('which half of the day', () => {
  it('a meal or bed word decides', () => {
    expect(findTimes('8 dinner')[0]).toMatchObject({ time: '20:00', ambiguous: false });
    expect(findTimes('remind me at 8 for dinner')[0]).toMatchObject({ time: '20:00', ambiguous: false });
    expect(findTimes('pill at 8 after breakfast')[0]).toMatchObject({ time: '08:00', ambiguous: false });
    expect(findTimes('10 bed')[0].time).toBe('22:00');
    expect(findTimes('8 breakfast and dinner at 8').map((f) => f.time)).toEqual(['08:00', '20:00']);
  });
  it('with no hint the hour stays unclear', () => {
    expect(findTimes('call mom at 8')[0]).toMatchObject({ time: '08:00', ambiguous: true });
    expect(findTimes('i usually wake at 6')[0].ambiguous).toBe(true);
  });
  it('nearest sensible: the next of am and pm, never 1-5 at night', () => {
    expect(nearestSensible('08:00', at(7))).toBe('08:00');
    expect(nearestSensible('08:00', at(9))).toBe('20:00');
    expect(nearestSensible('08:00', at(21))).toBe('08:00');
    expect(nearestSensible('15:00', at(2))).toBe('15:00');
    expect(nearestSensible('12:00', at(9))).toBe('12:00');
  });
  it('a card for today takes the nearest time; the AI guess with the same hour is corrected', () => {
    const p = nlpFix(P({ text: 'call mom', time: '08:00', repeat: 'today' }), 'remind me to call mom at 8', 1, at(15));
    expect(p.time).toBe('20:00');
    const q = nlpFix(P({ text: 'dinner pill', time: '08:00' }), 'dinner pill 8 dinner', 1, at(7));
    expect(q.time).toBe('20:00');
  });
  it('the card shows am or pm', () => {
    expect(propLabel(P({ text: 'call mom', time: '20:00', repeat: 'today' }), at(15))).toBe(
      'Reminder · 8:00 pm · today only',
    );
  });
});

describe('time already passed', () => {
  it('a today-only reminder or to-do whose time is gone asks', () => {
    expect(PASSED_ASK).toBe('Today has passed: set for tomorrow?');
    expect(timePassed(P({ time: '09:00', repeat: 'today' }), at(10))).toBe(true);
    expect(timePassed(P({ time: '11:00', repeat: 'today' }), at(10))).toBe(false);
    expect(timePassed(P({ cat: 'todo', time: '09:00', when: 'today' }), at(10))).toBe(true);
  });
  it('a repeating one, tomorrow, a meal one or an added card does not ask', () => {
    expect(timePassed(P({ time: '09:00', repeat: 'daily' }), at(10))).toBe(false);
    expect(timePassed(P({ time: '09:00', repeat: 'tomorrow' }), at(10))).toBe(false);
    expect(timePassed(P({ time: '09:00', repeat: 'today', status: 'added' }), at(10))).toBe(false);
    expect(
      timePassed(
        P({ time: '09:00', repeat: 'today', meal: { meal: 'lunch', rel: 'after', gap: 20 } as never }),
        at(10),
      ),
    ).toBe(false);
  });
  it('1 AM tonight is still ahead (4 AM day)', () => {
    expect(timePassed(P({ time: '01:00', repeat: 'today' }), at(22))).toBe(false);
  });
  it('Set for tomorrow moves it', () => {
    const tm = shiftDateKey(getTodayKey(at(10)), 1);
    expect(toTomorrow(P({ time: '09:00', repeat: 'today' }), at(10))).toMatchObject({ repeat: 'tomorrow' });
    expect(toTomorrow(P({ cat: 'todo', time: '09:00', when: 'today' }), at(10))).toMatchObject({
      when: 'tomorrow',
      due: tm,
    });
    expect(timePassed(toTomorrow(P({ time: '09:00', repeat: 'today' }), at(10)), at(10))).toBe(false);
  });
});
