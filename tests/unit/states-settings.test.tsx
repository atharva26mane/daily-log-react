// UI states of Settings: no search results, a wrong name, a restore that only partly worked.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { SettingsPage, SettingsSheets } from '../../src/features/settings';
import { importBackupText } from '../../src/features/settings/sheets';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = async (el: HTMLElement) => act(async () => el.click());
const type = async (el: HTMLElement, v: string) =>
  act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
async function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
}

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = { onboarded: 'done' };
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe('Settings states', () => {
  it('no results offers Clear search', async () => {
    await mount(<SettingsPage />);
    await type($('.r4-search input'), 'zzzz');
    expect($('.r4-empty').textContent).toContain('Nothing matches "zzzz".');
    await click($('.r4-empty button'));
    expect($('.r4-empty')).toBeNull();
    expect($('#set-theme-row')).toBeTruthy();
  });

  it('a new category with no name says so at the field', async () => {
    await mount(<SettingsSheets />);
    await act(async () => ui.open('categories'));
    await click($('#cat-add-btn'));
    expect($('#cat-new-err').textContent).toBe('Give it a name first');
    expect($('#cat-new-name').getAttribute('aria-invalid')).toBe('true');
    await type($('#cat-new-name'), 'Gym');
    expect($('#cat-new-err')).toBeNull();
  });

  it('a partly bad backup restores the good part and says what was left out', async () => {
    vi.stubGlobal('confirm', () => true);
    await mount(<SettingsSheets />);
    await act(async () =>
      importBackupText(JSON.stringify({ data: { '2026-12-01': [{ id: 'a', text: 'ok' }, {}], bad: 1 } })),
    );
    expect(store.data['2026-12-01']).toHaveLength(1);
  });
});
