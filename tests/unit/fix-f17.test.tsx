import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { SettingsPage } from '../../src/features/settings';
import { importBackupText } from '../../src/features/settings/sheets';
import { setWx } from '../../src/features/settings/effects';
import { renameCat } from '../../src/lib/settings/categoriesEdit';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = (el: HTMLElement) =>
  act(async () => {
    el.click();
  });

beforeEach(() => {
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { onboarded: 'done' };
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

async function mount() {
  const host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<SettingsPage />));
}

describe('sign out with unsent entries', () => {
  it.each([
    [false, 1],
    [true, 2],
  ])('warns, and forces only after a yes (%s)', async (yes, calls) => {
    const out = vi
      .spyOn(cloud, 'signOut')
      .mockImplementation((async (o?: { force?: boolean }) => (o?.force ? undefined : 'unsent')) as never);
    const ask = vi.fn(() => yes);
    vi.stubGlobal('confirm', ask);
    await mount();
    await click($('#set-signout-row'));
    await click($('#set-signout-row'));
    expect(ask).toHaveBeenCalledTimes(1);
    expect(out).toHaveBeenCalledTimes(calls);
    if (!yes) expect($('#so-val').textContent).toBe('This device');
    vi.unstubAllGlobals();
  });

  it('ignores taps while signing out', async () => {
    const out = vi.spyOn(cloud, 'signOut').mockImplementation((() => new Promise(() => {})) as never);
    await mount();
    for (let i = 0; i < 4; i++) await click($('#set-signout-row'));
    expect(out).toHaveBeenCalledTimes(1);
  });
});

describe('rename a category', () => {
  it('never takes the name of another one', () => {
    const s = renameCat({}, 'food', 'Meals');
    expect(renameCat(s, 'water', ' meals ')).toBe(s);
    expect(renameCat(s, 'food', 'MEALS').catNames?.food).toBe('MEALS');
  });
});

describe('weather sky', () => {
  it.each([
    [3, true],
    [1, false],
  ])('GPS error code %s leaves it on: %s', (code, on) => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_: unknown, fail: (e: { code: number }) => void) => fail({ code }) },
    });
    setWx(true);
    expect(store.settings.weather?.on).toBe(on);
  });
});

describe('restore a backup', () => {
  it('brings back custom categories and keeps their entries in them', () => {
    vi.stubGlobal('confirm', () => true);
    importBackupText(
      JSON.stringify({
        data: { '2026-12-01': [{ id: 1, cat: 'c_tea1', text: 'masala tea', time: '10:00' }] },
        catCustom: [{ id: 'c_tea1', name: 'Tea', color: '#888888', keywords: ['tea'] }],
      }),
    );
    expect(store.settings.catCustom?.map((c) => c.id)).toEqual(['c_tea1']);
    expect(store.data['2026-12-01'][0].cat).toBe('c_tea1');
    vi.unstubAllGlobals();
  });
});
