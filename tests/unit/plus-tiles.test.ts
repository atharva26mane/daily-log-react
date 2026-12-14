import { describe, expect, it } from 'vitest';
import {
  isDefaultPlus,
  movePlusTile,
  PLUS_DEFAULT_SHOWN,
  PLUS_TILES,
  plusLayout,
  plusSplit,
  showPlusTile,
} from '../../src/lib/plus/tiles';

describe('+ sheet tiles', () => {
  it('defaults: six logging tiles, Medicines, Habits and Weight under More', () => {
    const l = plusLayout({});
    expect(l.order).toEqual([...PLUS_TILES]);
    expect(plusSplit(l)).toEqual({ grid: [...PLUS_DEFAULT_SHOWN], more: ['meds', 'habits', 'weight'] });
    expect(isDefaultPlus(l)).toBe(true);
    expect(plusLayout(null).shown).toEqual([...PLUS_DEFAULT_SHOWN]);
  });

  it('cleans a saved layout: unknown tiles and repeats dropped, missing ones added at the end', () => {
    const l = plusLayout({ plusTiles: { order: ['weight', 'plans', 'weight', 'water'], shown: ['weight', 'forest'] } });
    expect(l.order.slice(0, 2)).toEqual(['weight', 'water']);
    expect(l.order).toHaveLength(PLUS_TILES.length);
    expect(l.shown).toEqual(['weight']);
    expect(plusLayout({ plusTiles: 'junk' } as never)).toEqual(plusLayout({}));
  });

  it('moves a tile up or down and keeps the shown set', () => {
    const l = plusLayout({});
    const m = movePlusTile(l, 'entry', -1);
    expect(m.order.slice(0, 2)).toEqual(['entry', 'water']);
    expect(plusSplit(m).grid[0]).toBe('entry');
    expect(movePlusTile(l, 'water', -1)).toBe(l);
    expect(movePlusTile(l, 'weight', 1)).toBe(l);
    expect(isDefaultPlus(m)).toBe(false);
  });

  it('shows and hides a tile', () => {
    let l = showPlusTile(plusLayout({}), 'weight', true);
    expect(plusSplit(l).grid.at(-1)).toBe('weight');
    l = showPlusTile(l, 'todo', false);
    expect(plusSplit(l).more).toEqual(['todo', 'meds', 'habits']);
    expect(plusSplit(showPlusTile(l, 'todo', true)).grid).toContain('todo');
  });
});
