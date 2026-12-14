import { describe, expect, it } from 'vitest';
import { dayCards, freshIds, swipeAction, swipeClamp, waterOpenAfter, EMPTY_PAST } from '../../src/lib/home/dayCards';
import {
  bottleHomeItems,
  bottleStepDone,
  crabPlan,
  homeItemsInput,
  planFirstMl,
  todayWater,
} from '../../src/lib/home/inputs';
import { categoryState } from '../../src/lib/categories/categories';
import type { AllData, Entry } from '../../src/lib/storage/types';

const e = (id: string, cat: string, text: string, time: string): Entry => ({ id, cat, text, time, createdAt: 1 });
const st = categoryState({});

describe('dayCards (renderMain cards)', () => {
  it('empty today and past', () => {
    expect(dayCards({}, '2026-12-12', st, false, null).empty).toBe('today');
    expect(dayCards({}, '2026-12-01', st, true, null).empty).toBe('past');
    expect(EMPTY_PAST).toBe('Nothing was logged on this day.');
  });
  it('one card per category in category order, chips for the rest (not water)', () => {
    const data: AllData = {
      '2026-12-12': [e('2', 'food', 'idli 3', '09:00'), e('1', 'water', 'water 250ml', '08:00')],
    };
    const v = dayCards(data, '2026-12-12', st, false, null);
    expect(v.cards.map((c) => c.id)).toEqual(['water', 'food']);
    expect(v.cards[0].total).toBe('250 ml');
    expect(v.cards[1].total).toBeNull();
    expect(v.chips.some((c) => c.id === 'water')).toBe(false);
    expect(v.chips.some((c) => c.id === 'food')).toBe(false);
    expect(v.waterTotal).toBe(250);
  });
  it('gudlax card shows last night from yesterday even with no entries today', () => {
    const data: AllData = { '2026-12-11': [e('g', 'gudlax', 'gudlax 1', '22:30')] };
    const v = dayCards(data, '2026-12-12', st, false, null);
    const g = v.cards.find((c) => c.id === 'gudlax');
    expect(g?.note).toBe('Last night: gudlax 1 at 22:30');
    expect(g?.rows).toEqual([]);
    expect(v.empty).toBe('today');
  });
  it('more than 4 water entries fold to the last 3', () => {
    const list = [1, 2, 3, 4, 5, 6].map((i) => e('w' + i, 'water', 'water 100ml', '0' + (i + 3) + ':00'));
    const data: AllData = { '2026-12-12': list };
    const shut = dayCards(data, '2026-12-12', st, false, null).cards[0];
    expect(shut.rows.map((r) => r.id)).toEqual(['w4', 'w5', 'w6']);
    expect(shut.more).toEqual({ label: 'Show 3 earlier', more: 'water' });
    const open = dayCards(data, '2026-12-12', st, false, '2026-12-12').cards[0];
    expect(open.rows).toHaveLength(6);
    expect(open.more).toEqual({ label: 'Show less', more: 'water-hide' });
    expect(waterOpenAfter('water', 'k')).toBe('k');
    expect(waterOpenAfter('water-hide', 'k')).toBeNull();
  });
  it('hidden categories make no chip', () => {
    const v = dayCards({}, '2026-12-12', categoryState({ catHidden: ['food'] }), false, null);
    expect(v.chips.some((c) => c.id === 'food')).toBe(false);
  });
});

describe('swipe and fresh rows', () => {
  it('clamps and arms like the old swipe', () => {
    expect(swipeClamp(300)).toBe(150);
    expect(swipeClamp(-300)).toBe(-150);
    expect(swipeAction(-89)).toBe('del');
    expect(swipeAction(89)).toBe('edit');
    expect(swipeAction(88)).toBeNull();
  });
  it('fresh ids: none on first draw, at most 3', () => {
    expect(freshIds(null, ['a'])).toBeNull();
    expect(freshIds(['a'], ['a', 'b'])).toEqual(['b']);
    expect(freshIds([], ['a', 'b', 'c', 'd'])).toBeNull();
    expect(freshIds(['a'], ['a'])).toBeNull();
  });
});

describe('home inputs', () => {
  const now = new Date('2026-12-12T10:18:00');
  it('no plan, no bottle', () => {
    const i = homeItemsInput({}, {}, 2500, now);
    expect(i.plan).toBeNull();
    expect(i.bottle).toBeNull();
    expect(i.todayKey).toBe('2026-12-12');
  });
  it('an open bottle gives bottle steps', () => {
    const items = bottleHomeItems({}, { bottleOpen: { start: now.getTime() - 60000, size: 500 } }, 2500, now);
    expect(items && items.length).toBeGreaterThan(1);
    expect(items?.[0].kind).toBe('bottle');
    expect(items?.[0].size).toBe(500);
  });
  it('bottle Drank it logs the step water and keeps a finish-by time', () => {
    const r = bottleStepDone({}, { bottleOpen: { start: now.getTime() - 60000, size: 500 } }, 2500, now);
    expect(r).not.toBeNull();
    const o = r?.settings.bottleOpen as { by?: number } | undefined;
    expect(o?.by).toBeGreaterThan(now.getTime());
    expect(r?.entry).toMatchObject({ cat: 'water', bottle: true });
    expect(r?.toast).toMatch(/^Logged \d+ ml from your bottle$/);
    expect(bottleStepDone({}, {}, 2500, now)).toBeNull();
  });
  it('a bottle older than 8 h is ignored', () => {
    expect(
      bottleHomeItems({}, { bottleOpen: { start: now.getTime() - 9 * 3600000, size: 500 } }, 2500, now),
    ).toBeNull();
  });
  it('v1 plan off -> crab plan off, first glass default', () => {
    const p = crabPlan({}, {}, now);
    expect(p).toEqual({ on: false });
    expect(planFirstMl(p)).toBeNull();
    expect(planFirstMl({ on: true, due: { amt: 180, at: 600 } })).toBe(180);
  });
  it('today water', () => {
    expect(todayWater({ '2026-12-12': [e('1', 'water', 'water 300ml', '09:00')] }, now)).toBe(300);
  });
});
