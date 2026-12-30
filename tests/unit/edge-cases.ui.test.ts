// Edge cases from the review: toast Undo lifetime, one Escape / Back closes one sheet, bottle undo ids,
// the dark-theme grey text contrast, and the large-number CSS. jsdom draws no CSS, so the CSS checks read the files.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { BottomSheet, clearToasts, showToast, ToastHost } from '../../src/components/kit';
import { goBack } from '../../src/lib/native/screen';
import { isBottlePart } from '../../src/features/worlds/model';
import type { Entry } from '../../src/lib/storage/types';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');

let host: HTMLDivElement;
let r: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  r = createRoot(host);
});
afterEach(() => {
  act(() => r.unmount());
  host.remove();
  clearToasts();
  for (const n of ui.openNames()) ui.close(n);
  vi.useRealTimers();
});

describe('toast Undo', () => {
  it('a new plain toast does not cancel an active Undo', () => {
    act(() => {
      r.render(createElement(ToastHost));
    });
    act(() => {
      showToast('Step removed', { action: 'Undo', onAction: () => {} });
      showToast('Saved');
    });
    const texts = [...host.querySelectorAll('.ds-toast-msg')].map((n) => n.textContent);
    expect(texts).toEqual(['Step removed', 'Saved']);
    expect(host.querySelectorAll('.ds-toast-act').length).toBe(1);
  });

  it('a stale Undo does not come back when its host is left and shown again', () => {
    vi.useFakeTimers();
    act(() => {
      r.render(createElement(ToastHost, { host: 'plans', inline: true }));
    });
    act(() => {
      showToast('Plan deleted', { host: 'plans', action: 'Undo', onAction: () => {} });
    });
    expect(host.querySelector('.ds-toast-act')).not.toBeNull();
    act(() => r.unmount());
    r = createRoot(host);
    act(() => {
      r.render(createElement(ToastHost, { host: 'plans', inline: true }));
    });
    expect(host.querySelector('.ds-toast-act')).toBeNull();
  });
});

describe('one Back press closes one sheet', () => {
  it('goBack closes only the top open sheet', () => {
    ui.open('first-sheet-test');
    ui.open('second-sheet-test');
    const exit = vi.fn();
    goBack(exit);
    expect(ui.isOpen('second-sheet-test')).toBe(false);
    expect(ui.isOpen('first-sheet-test')).toBe(true);
    expect(exit).not.toHaveBeenCalled();
    ui.close('first-sheet-test');
  });

  it('Escape closes only the top bottom sheet', () => {
    const a = vi.fn();
    const b = vi.fn();
    const mk = (onClose: () => void) =>
      createElement(BottomSheet, { open: true, onClose, title: 'T' }, createElement('p', null, 'x'));
    const other = document.createElement('div');
    document.body.appendChild(other);
    const rootB = createRoot(other);
    act(() => {
      r.render(mk(a));
    });
    act(() => {
      rootB.render(mk(b));
    });
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
    act(() => rootB.unmount());
    other.remove();
  });
});

describe('dark grey text contrast', () => {
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const cr = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  it('every dark --d-text-3 is at least 4.5:1 on the dark surfaces', () => {
    for (const f of ['src/design/worlds/skin.css', 'src/design/tokens.css']) {
      const s = read(f);
      const blocks = [...s.matchAll(/\{[^{}]*--d-text-3:[^{}]*\}/g)].map((m) => m[0]);
      expect(blocks.length).toBeGreaterThan(0);
      for (const b of blocks) {
        const v = (n: string) => new RegExp(n + ':\\s*(#[0-9a-fA-F]{6})').exec(b)?.[1];
        const text3 = v('--d-text-3')!;
        for (const n of ['--d-bg', '--d-surface', '--d-surface-2', '--d-surface-press']) {
          const surf = v(n);
          if (!surf) continue;
          expect(cr(text3, surf), `${f} ${text3} on ${n} ${surf}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});

describe('large numbers and sheets CSS', () => {
  it('Himalaya number shrinks when long, and the Water hero text wraps', () => {
    expect(read('src/features/worlds/himalaya/himalaya.css')).toMatch(/\.him-num h2\.is-long\s*\{\s*font-size:\s*\d+px/);
    expect(read('src/features/worlds/water/water.css')).toMatch(/\.ww-main p \{ white-space: normal;/);
  });
  it('sheet head is sticky on a phone on its side, and sheets use dvh with a vh fallback and side insets', () => {
    expect(read('src/components/kit/kit.css')).toMatch(/@media \(max-height: 480px\) \{\s*\.ds-sheet-head \{ position: sticky; top: 0;/);
    const sheet = read('src/components/kit/sheet.css');
    expect(sheet).toMatch(/max-height: 92vh;\s*max-height: 92dvh;/);
    expect(sheet).toMatch(/env\(safe-area-inset-left/);
    expect(sheet).toMatch(/@media \(max-height: 480px\) \{\s*\.sheet\.r5-sheet \.r5-head \{\s*position: sticky;/);
  });
});

describe('bottle undo ids', () => {
  const e = (id: string): Entry => ({ id, text: 'water 250ml', cat: 'water', time: '08:00', createdAt: 1 }) as Entry;
  const last = { key: '2026-12-30', ids: ['1767000000000-b0abc', '1767000000100-b1def'], ml: 500, n: 2, at: 1 } as never;
  it('a finished bottle part matches, a sip ("-bs") does not', () => {
    expect(isBottlePart(e('1767000000000-b0abc'), last, '2026-12-30')).toBe(true);
    expect(isBottlePart(e('1767000000200-bsxyz'), last, '2026-12-30')).toBe(false);
    expect(isBottlePart(e('1767000000000-b0abc'), last, '2026-12-29')).toBe(false);
  });
});
