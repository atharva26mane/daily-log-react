// Mood shape and picker: the old repo's tests/faces-tests.js ported to vitest + jsdom.
// It draws for every value, uses no raw colours, follows theme and mode, ticks once per step, and
// stays still under reduced motion.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MoodPicker, MoodShape, MOOD_LABELS } from '../../src/components/kit';
import { colorAt, MOOD_N, outline, parseColor, pathFrom } from '../../src/components/kit/mood';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = join(__dirname, '../..');
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

let root: Root | null = null;
let host: HTMLDivElement;
let ticks: (number | number[])[] = [];
let rafs: FrameRequestCallback[] = [];
const $ = (s: string) => document.querySelector(s) as HTMLElement;
async function mount(node: ReactNode, style = '') {
  host = document.createElement('div');
  host.setAttribute('style', style);
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(node));
}
/** Run the queued animation frames n times. */
async function frames(n: number) {
  for (let k = 0; k < n; k++) {
    const q = rafs;
    rafs = [];
    await act(async () => q.forEach((f) => f(performance.now())));
  }
}
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: on && /reduce/.test(q),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
}
// Theme colours as the kit tokens would give them, set inline (jsdom does not read the stylesheet).
const FOREST =
  '--bg:#f3f6f1;--cat-sleep:#5b6fb0;--cat-mood:#8a5bb0;--water:#2f6fb3;--good:#2e7d4f;--warn:#a8650a;--l-text:#17251c';
const VOLCANO =
  '--bg:#1c1412;--cat-sleep:#8fa0e0;--cat-mood:#c49be0;--water:#7fb6ee;--good:#6fcf97;--warn:#f0b35a;--l-text:#f5ece8';

beforeEach(() => {
  ticks = [];
  rafs = [];
  Object.defineProperty(navigator, 'vibrate', {
    configurable: true,
    value: (p: number | number[]) => {
      ticks.push(p);
      return true;
    },
  });
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => {
    rafs.push(f);
    return rafs.length;
  });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  setReduced(false);
  localStorage.clear();
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  host?.remove();
  vi.unstubAllGlobals();
});

describe('mood shape', () => {
  it('no raw hex colours in the mood code or its CSS', () => {
    for (const f of [
      'src/components/kit/mood.ts',
      'src/components/kit/MoodShape.tsx',
      'src/components/kit/MoodPicker.tsx',
    ]) {
      // parseColor's own pattern for reading a hex token is not a colour
      const src = strip(readFileSync(join(ROOT, f), 'utf8')).replace(/\^#\(\[0-9a-f\][^)]*\)/g, '');
      expect(/#[0-9a-f]{3,6}\b/i.test(src), f).toBe(false);
    }
    const css = readFileSync(join(ROOT, 'src/components/kit/kit.css'), 'utf8');
    const mood = css.slice(css.indexOf('/* Mood shape and picker. Tokens only. */'));
    expect(/#[0-9a-f]{3,6}\b/i.test(strip(mood))).toBe(false);
  });

  it('outline is valid for values 1 to 5', () => {
    for (const v of [1, 2, 3, 4, 5]) {
      const p = outline((v - 1) / 4, 0);
      expect(p.length).toBe(MOOD_N);
      expect(p.every((q) => isFinite(q[0]) && isFinite(q[1]))).toBe(true);
      expect(pathFrom(p)).toMatch(/^M.*Z$/);
    }
    expect(parseColor('#abc')).toEqual([170, 187, 204]);
    expect(parseColor('rgb(1, 2, 3)')).toEqual([1, 2, 3]);
    expect(
      colorAt(
        [
          [0, 0, 0],
          [100, 100, 100],
        ],
        0.5,
      ),
    ).toBe('rgb(50,50,50)');
  });

  it('six shapes drawn (picker + 5 samples), as in the gallery', async () => {
    await mount(
      <>
        <MoodPicker id="picker" />
        <div id="row">
          {MOOD_LABELS.map((l, i) => (
            <MoodShape key={l} value={i + 1} label={l} />
          ))}
        </div>
      </>,
      FOREST,
    );
    const paths = Array.from(document.querySelectorAll('.ds-mood-body')).map((e) => e.getAttribute('d') || '');
    expect(paths.length).toBe(6);
    expect(paths.every((p) => /^M.*Z$/.test(p))).toBe(true);
    expect(document.querySelectorAll('.ds-mood-face path, .ds-mood-face ellipse').length).toBe(6 * 7);
    expect($('#row svg').getAttribute('aria-label')).toBe('Very bad');
  });

  it('colours follow theme and mode', async () => {
    await mount(<MoodShape value={4} />, FOREST);
    const fill1 = $('.ds-mood-body').getAttribute('fill');
    expect(fill1).toMatch(/^rgb\(/);
    expect($('.ds-mood-face').getAttribute('stroke')).toBe('#17251c');
    await act(async () => {
      host.setAttribute('style', VOLCANO);
      document.documentElement.setAttribute('data-theme', 'volcano');
      document.documentElement.setAttribute('data-mode', 'dark');
    });
    // MutationObserver callbacks run as microtasks
    await act(async () => {
      await Promise.resolve();
    });
    const fill2 = $('.ds-mood-body').getAttribute('fill');
    expect(fill2).not.toBe(fill1);
    expect($('.ds-mood-face').getAttribute('stroke')).toBe('#f5ece8');
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-mode');
  });

  it('one haptic tick per step and the label follows', async () => {
    let last = 0;
    await mount(<MoodPicker id="picker" onChange={(s) => (last = s)} />, FOREST);
    const i = $('#picker input') as HTMLInputElement;
    for (const v of [3.4, 3.6, 4.2, 4.6, 5]) {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, String(v));
        i.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    expect(ticks).toEqual([4, 4]);
    expect($('.ds-mood-label').textContent).toBe('Great');
    expect(i.getAttribute('aria-valuetext')).toBe('Great');
    expect(last).toBe(5);
    // release snaps with a tap
    await act(async () => {
      i.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(ticks).toEqual([4, 4, 8]);
  });

  it('controlled: the parent echoing the step back does not snap the shape mid-drag', async () => {
    let value = 3;
    const draw = () =>
      root!.render(
        <MoodPicker
          id="picker"
          value={value}
          onChange={(s) => {
            value = s;
            draw();
          }}
        />,
      );
    await mount(null, FOREST);
    await act(async () => draw());
    const i = $('#picker input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, '3.6');
      i.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(value).toBe(4);
    expect(i.value).toBe('3.6');
    expect($('.ds-mood-label').textContent).toBe('Good');
  });

  it('it breathes normally, and stays still under reduced motion', async () => {
    await mount(<MoodShape value={3} />, FOREST);
    const a = $('.ds-mood-body').getAttribute('d');
    await frames(5);
    expect($('.ds-mood-body').getAttribute('d')).not.toBe(a);
    await act(async () => root!.unmount());
    root = null;
    host.remove();

    setReduced(true);
    rafs = [];
    await mount(<MoodShape value={3} />, FOREST);
    const b = $('.ds-mood-body').getAttribute('d');
    await frames(5);
    expect($('.ds-mood-body').getAttribute('d')).toBe(b);
  });
});
