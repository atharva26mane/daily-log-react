// The History header forest: pines (exactly the old buildForest markup), leaves and fireflies, scroll parallax,
// tap sway, the shared .sky-fx, reduced motion.
import { createHash } from 'node:crypto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { HistoryPage } from '../../src/features/history';
import * as pn from '../../src/lib/forest/pines';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = (() => {}) as typeof window.scrollTo;

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

describe('pines (old buildForest)', () => {
  it('gives the exact old markup (checked once against the old function)', () => {
    const h = pn.buildForest(1);
    expect(h.length).toBe(53953);
    expect(sha(h)).toBe('a5bbb2dfc453d26d');
    expect(sha(pn.buildForest(0))).toBe('333c5e7b1d3e5d74');
  });

  it('has four layers, back to front, with speeds, fog and the ground strip', () => {
    const L = pn.forestLayers(1);
    expect(L.map((l) => l.speed)).toEqual([0.42, 0.3, 0.18, 0.08]);
    expect(L[0].svg).toContain('<pattern id="pf1_0"');
    expect(L[0].svg).toContain('<linearGradient id="g1_0"');
    expect(L[3].svg).not.toContain('linearGradient');
    expect(L[3].svg).toContain('<rect x="0" y="158" width="360" height="14" fill="var(--f4)"/>');
    // each tree is drawn 3 times (wrap-around) with a body and a lit edge
    expect(L.map((l) => (l.svg.match(/fill="var\(--hl\)"/g) || []).length)).toEqual([33, 24, 18, 12]);
    expect(L[2].svg).toContain('fill="var(--f3)"');
  });

  it('LCG and one pine are stable', () => {
    const r = pn.forestRng(24);
    expect(r()).toBeCloseTo(1053852823 / 4294967296, 12);
    const p = pn.pinePaths(100, 150, 80, 40, pn.forestRng(5));
    expect(p.d.startsWith('M100.0,70.0Q')).toBe(true);
    expect(p.d.endsWith('Z')).toBe(true);
    expect(p.hl.startsWith('M100.0,70.0')).toBe(true);
  });

  it('parallax: speed times scroll, at most 150 px', () => {
    expect(pn.parallaxTransform(100, 0.42)).toBe('translateY(42.0px)');
    expect(pn.parallaxTransform(1000, 0.42)).toBe('translateY(150.0px)');
    expect(pn.parallaxTransform(0, 0.3)).toBe('translateY(0.0px)');
  });

  it('places 7 leaves and 9 fireflies like the old buildFx', () => {
    const fx = pn.forestFx(() => 0.5);
    expect(fx.leaves.length).toBe(7);
    expect(fx.flies.length).toBe(9);
    expect(fx.leaves[0]).toEqual({ alt: false, left: '11%', dx: '-10px', duration: '18.0s', delay: '-10.0s' });
    expect(fx.leaves[1].alt).toBe(true);
    expect(fx.leaves[6].left).toBe('89%');
    expect(fx.flies[0]).toEqual({ left: '50%', top: '95px', delay: '-3.0s,-5.0s' });
  });
});

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
let rafs: FrameRequestCallback[] = [];

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<HistoryPage />));
}

describe('History header', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:18:00'));
    localStorage.clear();
    store.data = {};
    store.settings = { waterTarget: 2500 };
    store.emit();
    ui.setTab('history');
    ui.setDay(null);
    rafs = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafs.push(cb);
      return rafs.length;
    });
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  });

  it('has the sky-fx first, then the header, then the forest with 4 layers, 7 leaves and 9 fireflies', async () => {
    await mount();
    const sky = $('#history-screen .sky');
    expect(Array.from(sky.children).map((c) => c.className)).toEqual(['sky-fx', 'container', 'forest']);
    expect($$('#history-screen .sky-fx .star').length).toBe(22);
    expect($$('#history-screen .sky-fx .cloud').length).toBe(3);
    expect($$('#history-screen .sky-fx .wx-rain i').length).toBe(46);
    const forest = $('#history-screen .sky > .forest');
    expect(forest.getAttribute('aria-hidden')).toBe('true');
    const layers = $$('#history-screen .forest > .f-layer');
    expect(layers.map((l) => l.dataset.speed)).toEqual(['0.42', '0.3', '0.18', '0.08']);
    expect(layers[0].querySelector('svg.f-svg pattern#pf1_0')).not.toBeNull();
    expect(forest.lastElementChild?.className).toBe('forest-fx');
    expect($$('#history-screen .forest-fx .leaf').length).toBe(7);
    expect($$('#history-screen .forest-fx .leaf.alt').length).toBe(3);
    expect($$('#history-screen .forest-fx .leaf svg path').length).toBe(7);
    expect($$('#history-screen .forest-fx i.fly').length).toBe(9);
    expect($('#history-screen .forest-fx .leaf').style.getPropertyValue('--dx')).toMatch(/^-?\d+px$/);
  });

  it('moves the layers on scroll, once per frame, capped at 150 px', async () => {
    await mount();
    Object.defineProperty(window, 'scrollY', { value: 100, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('scroll'));
    expect(rafs.length).toBe(1);
    rafs.shift()!(0);
    const layers = $$('#history-screen .f-layer');
    expect(layers.map((l) => l.style.transform)).toEqual([
      'translateY(42.0px)',
      'translateY(30.0px)',
      'translateY(18.0px)',
      'translateY(8.0px)',
    ]);
    Object.defineProperty(window, 'scrollY', { value: 1000, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    rafs.shift()!(0);
    expect(layers[0].style.transform).toBe('translateY(150.0px)');
    expect(layers[3].style.transform).toBe('translateY(80.0px)');
  });

  it('stops listening after leaving the tab', async () => {
    await mount();
    await act(async () => root.unmount());
    host.remove();
    window.dispatchEvent(new Event('scroll'));
    expect(rafs.length).toBe(0);
    await mount();
  });

  it('sways the trees on tap (restarts the class)', async () => {
    await mount();
    const forest = $('#history-screen .forest');
    expect(forest.classList.contains('sway')).toBe(false);
    await act(async () => forest.click());
    expect(forest.classList.contains('sway')).toBe(true);
    await act(async () => forest.click());
    expect(forest.className).toBe('forest sway');
  });

  it('skips the parallax with reduced motion', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q }) as MediaQueryList);
    await mount();
    Object.defineProperty(window, 'scrollY', { value: 100, configurable: true });
    window.dispatchEvent(new Event('scroll'));
    expect(rafs.length).toBe(0);
    expect($('#history-screen .f-layer').style.transform).toBe('');
  });

  it('sets the time-of-day mood on the History tab too', async () => {
    delete document.body.dataset.mood;
    await mount();
    expect(document.body.dataset.mood).toBe('day');
  });
});
