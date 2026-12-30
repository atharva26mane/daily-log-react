// timePassed anchors to the app day's start (NEW_DAY_HOUR), not to a hardcoded 4 AM. Here the new day starts at 6.
import { describe, expect, it, vi } from 'vitest';
import type { Proposal } from '../../src/lib/ai/types';

vi.mock('../../src/lib/time/day', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/lib/time/day')>()),
  NEW_DAY_HOUR: 6,
}));

const { timePassed } = await import('../../src/lib/ai/context');

const reminder = (time: string): Proposal =>
  ({ cat: 'reminder', text: 'Walk', time, day: 'today', status: 'pending', repeat: 'today' }) as Proposal;

describe('timePassed uses the app day start', () => {
  it('05:00 at 07:00 is still ahead when the day starts at 06:00 (it belongs to the night after)', () => {
    expect(timePassed(reminder('05:00'), new Date(2026, 11, 30, 7, 0))).toBe(false);
  });
  it('05:00 at 05:30 has passed (it is still this app day\'s early morning)', () => {
    expect(timePassed(reminder('05:00'), new Date(2026, 11, 30, 5, 30))).toBe(true);
  });
  it('a time of day after the start that has passed is past', () => {
    expect(timePassed(reminder('09:00'), new Date(2026, 11, 30, 10, 0))).toBe(true);
  });
});
