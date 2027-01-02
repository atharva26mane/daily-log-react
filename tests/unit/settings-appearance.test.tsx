// Settings > Appearance: one row with a Light / Dark / Phone switch. A tap saves the choice and changes the page at
// once; the row stays one row (three stacked cards made Settings taller than two screens, tests/e2e/settings.spec.ts).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppearanceRow } from '../../src/features/settings/AppearanceRow';
import { KEYS } from '../../src/lib/storage/keys';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let host: HTMLDivElement;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host.remove();
});
const mount = () => act(() => (root = createRoot(host)).render(<AppearanceRow />));
const opt = (id: string) => host.querySelector<HTMLButtonElement>(`[data-mode-opt="${id}"]`)!;

describe('Settings > Appearance', () => {
  it('is one row with a three-part switch, not three stacked cards', () => {
    mount();
    const row = host.querySelector('#set-appearance-row')!;
    expect(row.classList.contains('ds-set-row')).toBe(true);
    expect(row.querySelectorAll('.ds-seg [role="radio"]')).toHaveLength(3);
    expect(row.querySelector('.r4-theme-opt')).toBeNull();
    expect(opt('light').getAttribute('aria-checked')).toBe('true');
  });

  it('a tap saves the mode and sets it on the page straight away', () => {
    mount();
    act(() => opt('dark').click());
    expect(JSON.parse(localStorage.getItem(KEYS.dsPrefs) || '{}').mode).toBe('dark');
    expect(document.documentElement.getAttribute('data-mode')).toBe('dark');
    expect(opt('dark').getAttribute('aria-checked')).toBe('true');
    expect(host.querySelector('#set-appearance-note')!.textContent).toBe('Easy on the eyes at night');
    act(() => opt('device').click());
    expect(document.documentElement.getAttribute('data-mode')).toBe('device');
  });
});
