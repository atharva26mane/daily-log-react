// Built-in and your own categories, keyword sorting (old applyCategorySettings / detectCategory / localCat).
import { describe, expect, it } from 'vitest';
import { BASE_CATEGORIES, CUSTOM_COLORS, FALLBACK_CAT_COLOR } from '../../src/lib/categories/base';
import {
  categoryColor,
  categoryName,
  categoryState,
  detectCategory,
  keywordMatches,
  localCat,
  matchedCats,
  visibleIds,
} from '../../src/lib/categories/categories';
import type { Settings } from '../../src/lib/storage/types';

const base = categoryState({});

describe('categoryState', () => {
  it('built-in categories in the old order', () => {
    expect(base.categories.map((c) => c.id)).toEqual(BASE_CATEGORIES.map((c) => c.id));
    expect(base.priority).toEqual([
      'gudlax',
      'fibre',
      'stool',
      'medicines',
      'water',
      'symptoms',
      'sleep',
      'weight',
      'food',
    ]);
    expect(CUSTOM_COLORS.length).toBe(8);
  });
  it('rename, hide (never water), add your own', () => {
    const s: Settings = {
      catNames: { food: 'Meals', c_gym: 'Workout' },
      catHidden: ['stool', 'water', 'c_off'],
      catCustom: [
        { id: 'c_gym', name: 'Gym', keywords: ['gym', 'run', ''], color: '#e07a5f' },
        { id: 'c_off', name: 'Off', keywords: ['off'], color: '' },
        { id: 'c_none', name: 'Mood', keywords: [], color: '#81b29a' },
      ],
    };
    const st = categoryState(s);
    expect(categoryName(st, 'food')).toBe('Meals');
    expect(categoryName(st, 'c_gym')).toBe('Workout');
    expect(categoryName(st, 'zzz')).toBe('zzz');
    expect(st.categories.find((c) => c.id === 'c_gym')).toMatchObject({
      copyLabel: 'WORKOUT',
      hint: 'gym, run, ',
      custom: true,
    });
    expect(visibleIds(st)).not.toContain('stool');
    expect(visibleIds(st)).toContain('water');
    expect(st.keywords.c_gym).toEqual(['gym', 'run']);
    expect(st.priority.slice(0, 2)).toEqual(['c_gym', 'gudlax']);
    expect(categoryColor(st, 'c_gym')).toBe('#e07a5f');
    expect(categoryColor(st, 'c_off')).toBe(FALLBACK_CAT_COLOR);
    expect(categoryColor(st, 'nope')).toBe(FALLBACK_CAT_COLOR);
    expect(detectCategory('morning run 5k', st)).toBe('c_gym');
  });
});

describe('keyword matching', () => {
  it('word starts, whole words for tab/vsl/sip, kg after a number', () => {
    expect(keywordMatches('burning feeling', 'burn')).toBe(true);
    expect(keywordMatches('table', 'tab')).toBe(false);
    expect(keywordMatches('1 tab crocin', 'tab')).toBe(true);
    expect(keywordMatches('gossip', 'sip')).toBe(false);
    expect(keywordMatches('65kg', 'kg')).toBe(true);
    expect(keywordMatches('65 kg', 'kg')).toBe(true);
    expect(keywordMatches('kgx', 'kg')).toBe(false);
    expect(keywordMatches('a.b', 'a.b')).toBe(true);
  });
  it('detectCategory', () => {
    expect(detectCategory('', base)).toBe('food');
    expect(detectCategory(null, base)).toBe('food');
    expect(detectCategory('water 250ml', base)).toBe('water');
    expect(detectCategory('ice cream', base)).toBe('food');
    expect(detectCategory('poha', base)).toBe('food');
    expect(detectCategory('weight 65kg', base)).toBe('weight');
  });
  it('localCat only when exactly one visible category matches and no feeling words', () => {
    expect(localCat('water 250ml', base)).toBe('water');
    expect(localCat('felt tired after water', base)).toBeNull();
    expect(localCat('x'.repeat(161), base)).toBeNull();
    expect(localCat('', base)).toBeNull();
    const hid = categoryState({ catHidden: ['weight'] });
    expect(matchedCats('weight 65kg', hid)).toContain('weight');
    expect(localCat('weight 65kg', hid)).toBeNull();
  });
});
