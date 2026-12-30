import { describe, expect, it } from 'vitest';
import { boardTrouble, liveRows } from '../../src/features/friends/live';
import { placeLines, type LinesIn } from '../../src/features/more/lines';
import type { LbRow } from '../../src/lib/social/rpc';

const row = (rank: number, name: string, points: number, is_me = false): LbRow => ({
  rank, name, points, is_me, anon: false, daily: [], perfect: 0,
});

describe('my live row on the board', () => {
  const rows = [row(1, 'A', 300), row(2, 'B', 200), row(3, 'Me', 100, true), row(4, 'C', 50)];
  it('moves up past friends and back down', () => {
    expect(liveRows(rows, { points: 250, daily: [9] }).map((r) => r.rank + r.name)).toEqual(['1A', '2Me', '3B', '4C']);
    expect(liveRows(rows, { points: 10, daily: [] }).map((r) => r.name)).toEqual(['A', 'B', 'C', 'Me']);
  });
  it('same points or not on the board: order stays; the server rows are not changed', () => {
    expect(liveRows(rows, { points: 100, daily: [1] }).map((r) => r.name)).toEqual(['A', 'B', 'Me', 'C']);
    expect(liveRows([rows[0]], { points: 9, daily: [] })).toEqual([rows[0]]);
    expect(rows[2].points).toBe(100);
  });
  it('a cut-off board keeps my far rank until I pass someone', () => {
    const cut = [row(1, 'A', 300), row(2, 'B', 200), row(80, 'Me', 5, true)];
    expect(liveRows(cut, { points: 40, daily: [] })[2]).toMatchObject({ rank: 80, points: 40 });
    expect(liveRows(cut, { points: 240, daily: [] })[1]).toMatchObject({ name: 'Me', rank: 2 });
  });
  it('says offline in plain words', () => {
    expect(boardTrouble('Could not load the board. TypeError: Failed to fetch', true).offline).toBe(true);
    expect(boardTrouble('Could not load the board. Slow down', true).text).toBe('Slow down');
  });
});

describe('the live lines on More', () => {
  const now = new Date('2026-12-24T14:30:00');
  const base: LinesIn = {
    data: {}, settings: {} as LinesIn['settings'], goal: 2000, now, member: false,
    snippets: { ready: true, groups: 0, loaded: true, unseen: 0 },
  };
  it('empty', () => {
    expect(placeLines(base)).toEqual({
      insights: 'Goal met 0 of 4 days', plans: 'Pick a big goal', snippets: 'Start a group', forest: 'Grow your first tree',
      friends: 'Join the leaderboard', reminders: 'None set yet', meds: 'None added yet', habits: 'None added yet',
      weight: 'Not logged this week', counts: 'None added yet',
    });
  });
  it('follows the water, the plan steps, the snippets and the reminders', () => {
    const l = placeLines({
      ...base,
      member: true,
      snippets: { ready: true, groups: 1, loaded: true, unseen: 2 },
      data: { '2026-12-24': [{ id: 'w', time: '10:00', cat: 'water', text: '2000 ml', createdAt: 1 }] } as LinesIn['data'],
      settings: {
        plans: [{ id: 'p', title: 'x', steps: [{ id: 'a', text: 'a', done: true }, { id: 'b', text: 'b', done: false }] }],
        reminders: { custom: [{ id: 'r', label: 'x', time: '19:00', days: [], on: true }] },
      } as unknown as LinesIn['settings'],
    });
    expect(l.insights).toBe('Goal met 1 of 4 days');
    expect(l.plans).toBe('1 of 2 steps done');
    expect(l.snippets).toBe('2 new to open');
    expect(l.forest).toBe('1 tree so far');
    expect(l.friends).toMatch(/^[1-9]\d* points this week$/);
    expect(l.reminders).toBe('Next at 7:00 pm');
  });
});
