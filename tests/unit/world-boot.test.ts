// @vitest-environment jsdom
// The script at the top of index.html: same world, look and part of day as the app itself, and only the chosen world's
// files are asked for. The service worker's part (storing the chosen world) is in tests/e2e/worlds/speed.spec.ts.
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootScript, type WorldStarts } from '../../src/features/worlds/bootScript';
import { FIRST_ART } from '../../src/features/worlds/firstArt';
import { skyCss } from '../../src/features/worlds/sky';
import { gust } from '../../src/features/worlds/stage';
import { heroPart } from '../../src/lib/home/hero';
import { lookOf, WORLD_IDS, worldOf } from '../../src/lib/settings/look';

const starts: WorldStarts = Object.fromEntries(
  WORLD_IDS.map((w) => [w, { code: [`/assets/${w}.js`], art: [`/assets/${w}.webp`], later: [`/assets/${w}-water.js`] }]),
);
const h = document.documentElement;
const run = (s = starts) => new Function(bootScript(s))();
const links = () => Array.from(document.head.querySelectorAll('link'), (l) => l.getAttribute('href'));

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="theme-color" content="old">';
  h.removeAttribute('data-look');
  h.removeAttribute('data-world');
  h.removeAttribute('style');
  h.className = '';
});
afterEach(() => vi.useRealTimers());

describe('the start script in index.html', () => {
  it.each([null, 'forest', 'ocean', 'monsoon', 'toString', 'x'])('theme %s: the world the app itself picks', (t) => {
    if (t) localStorage.setItem('daily_log_theme_v1', t);
    run();
    const w = worldOf(t);
    expect(h.dataset.look).toBe(lookOf(null));
    expect(h.dataset.world).toBe(w);
    expect(links()).toEqual([`/assets/${w}.js`, `/assets/${w}.webp`, `/assets/${w}-water.js`]);
    expect(h.classList.contains('wd-boot')).toBe(true);
  });
  it('previous design: does nothing', () => {
    localStorage.setItem('daily_log_look_v1', 'classic');
    localStorage.setItem('daily_log_theme_v1', 'ocean');
    run();
    expect(h.dataset.look).toBeUndefined();
    expect(h.className).toBe('');
    expect(links()).toEqual([]);
    expect(document.querySelector('meta')!.content).toBe('old');
  });
  it('the sky follows the same part of day as the app, every half hour', () => {
    vi.useFakeTimers();
    for (let i = 0; i < 48; i++) {
      vi.setSystemTime(new Date(2026, 11, 24, Math.floor(i / 2), (i % 2) * 30));
      run();
      // jsdom keeps custom properties as written
      expect(h.style.getPropertyValue('--wd-sky')).toBe(skyCss('forest', heroPart(new Date())));
    }
  });
  it('names pictures that exist', () => {
    for (const w of WORLD_IDS)
      for (const n of FIRST_ART[w]) expect(existsSync(`src/assets/worlds/${w}/${n}.webp`), w + '/' + n).toBe(true);
  });
});

describe('gust', () => {
  it('holds the own sway of what it moves, once, and leaves off-screen zones alone', () => {
    vi.useFakeTimers();
    window.matchMedia ??= (() => ({ matches: false })) as never;
    document.body.innerHTML =
      '<div id="r"><img id="a" data-t="390"><section class="wd-off"><img id="b" data-t="390"></section></div>';
    const calls: string[] = [];
    let last: { onfinish?: () => void } = {};
    HTMLElement.prototype.animate = function (this: HTMLElement) {
      calls.push(this.id);
      return (last = {}) as Animation;
    };
    const r = document.getElementById('r');
    const a = document.getElementById('a')!;
    gust(r);
    gust(r);
    vi.runAllTimers();
    expect(calls).toEqual(['a']);
    expect(a.style.animationPlayState).toBe('paused');
    last.onfinish!();
    expect(a.style.animationPlayState).toBe('');
    gust(r);
    vi.runAllTimers();
    expect(calls).toEqual(['a', 'a']);
  });
});
