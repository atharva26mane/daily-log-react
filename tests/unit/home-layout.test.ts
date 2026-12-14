import { describe, expect, it } from 'vitest';
import { HOME_CARDS, homeLayout, isDefaultLayout, moveCard, shownCards, showCard } from '../../src/lib/home/layout';
import { sleptLastNight, todayStrip } from '../../src/lib/home/todayStrip';

describe('Customise Home layout', () => {
  it('defaults: every card, Today strip first, none hidden', () => {
    const l = homeLayout({});
    expect(l.order).toEqual([...HOME_CARDS]);
    expect(l.order[0]).toBe('today');
    expect(l.hidden).toEqual([]);
    expect(isDefaultLayout(l)).toBe(true);
  });
  it('cleans a saved layout: unknown and repeated cards dropped, missing ones put back in place', () => {
    const l = homeLayout({
      homeLayout: { order: ['friends', 'x', 'next', 'friends'], hidden: ['week', 'week', 'nope'] },
    });
    expect(new Set(l.order).size).toBe(HOME_CARDS.length);
    expect(l.order.slice(0, 1)).toEqual(['today']);
    expect(l.order.indexOf('friends')).toBeLessThan(l.order.indexOf('next'));
    expect(l.hidden).toEqual(['week']);
    expect(shownCards(l)).not.toContain('week');
  });
  it('moves a card one place and stops at the ends', () => {
    const l = homeLayout({});
    expect(moveCard(l, 'week', -1).order.slice(0, 2)).toEqual(['week', 'today']);
    expect(moveCard(l, 'today', -1)).toBe(l);
    expect(moveCard(l, 'friends', 1)).toBe(l);
  });
  it('hides and shows a card', () => {
    const h = showCard(homeLayout({}), 'friends', false);
    expect(h.hidden).toEqual(['friends']);
    expect(showCard(h, 'friends', true).hidden).toEqual([]);
    expect(isDefaultLayout(h)).toBe(false);
  });
});

describe('Today strip', () => {
  const now = new Date(2026, 11, 12, 15, 0);
  it('water % of goal, to-dos done of total, sleep not logged', () => {
    const t = todayStrip({
      key: '2026-12-12',
      now,
      data: {},
      settings: {
        todos: [
          { id: 'a', text: 'A', when: 'today', due: '2026-12-12', done: false },
          { id: 'b', text: 'B', when: 'today', due: '2026-12-12', done: true, doneAt: now.getTime() - 1000 },
        ],
      } as never,
      waterMl: 1250,
      goalMl: 2500,
    });
    expect(t.water).toBe('50%');
    expect(t.waterPct).toBe(0.5);
    expect(t.todos).toMatch(/^\d+\/2$/);
    expect(t.sleep).toBe('Log');
    expect(t.sleepLogged).toBe(false);
  });
  it('over the goal shows the real % but the bar stops full', () => {
    const t = todayStrip({ key: '2026-12-12', now, data: {}, settings: {}, waterMl: 3000, goalMl: 2500 });
    expect(t.water).toBe('120%');
    expect(t.waterPct).toBe(1);
    expect(t.todos).toBe('0');
  });
  it('no sleep logged: null', () => {
    expect(sleptLastNight({}, {}, '2026-12-12')).toBeNull();
  });
});
