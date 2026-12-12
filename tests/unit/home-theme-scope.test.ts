// Theme colour rules switched off on Home / Water (old scopeThemes ~2934-2956) and the Settings-page view rules.
import { describe, expect, it } from 'vitest';
import { SETTINGS_ROWS_CLOSE_FIRST, viewUnderSettings } from '../../src/lib/home/tabs';
import { scopeThemes, scopeThemeSelector } from '../../src/lib/home/themeScope';

const S = ':not(.hx-home):not(.hx-water)';

describe('scopeThemeSelector', () => {
  it('scopes each body.theme-volcano / body.theme-himalaya part of a list', () => {
    expect(scopeThemeSelector('body.theme-volcano .card, body.theme-himalaya .tank')).toEqual({
      text: `body.theme-volcano${S} .card, body.theme-himalaya${S} .tank`,
      n: 2,
    });
  });
  it('keeps sheets, History, AI, tab bar, settings and the other KEEP parts as they are', () => {
    for (const sel of [
      'body.theme-volcano .wp2-ci .sheet',
      'body.theme-volcano #history-screen .card',
      'body.theme-volcano .p5-title',
      'body.theme-volcano .tabbar-in',
      'body.theme-volcano .tab',
      'body.theme-himalaya .set-row',
      'body.theme-volcano .lb-list',
      'body.theme-volcano .ai-chip',
      'body.theme-volcano #chat-modal',
    ])
      expect(scopeThemeSelector(sel)).toEqual({ text: sel, n: 0 });
  });
  it('a list with a KEEP part scopes only the other parts', () => {
    expect(scopeThemeSelector('body.theme-volcano .overlay .x, body.theme-volcano .nudge').text).toBe(
      `body.theme-volcano .overlay .x, body.theme-volcano${S} .nudge`,
    );
  });
  it('leaves other classes, body.theme-forest and longer names alone, and never scopes twice', () => {
    expect(scopeThemeSelector('body.theme-forest .card').n).toBe(0);
    expect(scopeThemeSelector('body.theme-volcano-x .card').n).toBe(0);
    const once = scopeThemeSelector('body.theme-volcano .card').text;
    expect(scopeThemeSelector(once)).toEqual({ text: once, n: 0 });
  });
  it('a chained class after the theme keeps working', () => {
    expect(scopeThemeSelector('body.theme-volcano.hx-home #hx .hx-hero').text).toBe(
      `body.theme-volcano${S}.hx-home #hx .hx-hero`,
    );
  });
});

describe('scopeThemes', () => {
  it('walks sheets and nested rules, rewrites selectors and counts the scoped parts', () => {
    const top = { selectorText: 'body.theme-volcano .card, body.theme-volcano .more' };
    const inner = { selectorText: 'body.theme-himalaya .tank' };
    const keep = { selectorText: 'body.theme-volcano .sheet' };
    const plain = { selectorText: '.card' };
    const media = { cssRules: [inner] };
    const sheets = [{ cssRules: [top, media, keep, plain] }];
    expect(scopeThemes(sheets)).toBe(3);
    expect(top.selectorText).toBe(`body.theme-volcano${S} .card, body.theme-volcano${S} .more`);
    expect(inner.selectorText).toBe(`body.theme-himalaya${S} .tank`);
    expect(keep.selectorText).toBe('body.theme-volcano .sheet');
    expect(plain.selectorText).toBe('.card');
    expect(scopeThemes(sheets)).toBe(0);
  });
  it('skips a sheet it cannot read', () => {
    const bad = {
      get cssRules(): ArrayLike<unknown> {
        throw new Error('cross origin');
      },
    };
    const ok = { selectorText: 'body.theme-volcano .nudge' };
    expect(scopeThemes([bad, { cssRules: [ok] }])).toBe(1);
  });
});

describe('Settings page view rules', () => {
  it('Home / Water stay under Settings; History and past days do not', () => {
    expect(viewUnderSettings('home', false)).toBe('home');
    expect(viewUnderSettings('water', false)).toBe('water');
    expect(viewUnderSettings('history', false)).toBeNull();
    expect(viewUnderSettings('home', true)).toBeNull();
  });
  it('rows that closed the old page first, with their waits', () => {
    expect(SETTINGS_ROWS_CLOSE_FIRST).toEqual({
      'set-wsz-row': 140,
      'set-cats-row': 120,
      'set-admin-row': 0,
      'set-rem-row': 0,
      'set-fb-row': 0,
      'set-plan-row': 150,
      'set-lb-row': 140,
      'set-bottle-row': 140,
      'set-mem-row': 140,
      'set-lock-row': 0,
    });
    expect('set-theme-row' in SETTINGS_ROWS_CLOSE_FIRST).toBe(false);
    expect('set-backup-row' in SETTINGS_ROWS_CLOSE_FIRST).toBe(false);
  });
});
