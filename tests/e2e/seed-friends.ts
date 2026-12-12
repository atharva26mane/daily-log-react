// Seed for the Friends / Invite / Snippets specs (old and new app read the same keys). Clock: Sat 12 Dec 2026, 10:18.
import { seed as base } from './seed-settings';

const row = (rank: number, name: string, points: number, me = false) => ({
  rank,
  name,
  anon: false,
  points,
  daily: [80, 90, 70, 85, 60, 40],
  perfect: 1,
  is_me: me,
});

/** A reminder 32 minutes from now, so the bell has one item and the Updates panel a "Reminders today" row. */
export function seed() {
  return base({
    reminders: {
      water: { on: true, mode: 'smart' },
      custom: [{ id: 'r9', label: 'Stretch', time: '10:50', days: [], on: true }],
    },
  });
}

/** Already on the leaderboard, with this week's board cached (shown offline). */
export const MEMBER: Record<string, string> = {
  daily_log_lb_me_v1: JSON.stringify({ member: true, nickname: 'Hacker', anonymous: false, in_global: true }),
  daily_log_lb_cache_v1: JSON.stringify({
    global: {
      week: '2026-12-07',
      rows: [
        row(1, 'Vedant', 420),
        row(2, 'Rutu', 390),
        row(3, 'Hacker', 350, true),
        row(4, 'DJ', 300),
        row(5, 'Moizt', 210),
      ],
    },
  }),
};
