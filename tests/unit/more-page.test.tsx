// More tab (ask "Simpler screens and More tab", part 4): the page lists every place that is not logging, each opens
// the sheet it opened before, Share today and Invite a friend have one home here, and Settings opens from the bottom.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { MorePage } from '../../src/features/more';
import { MORE_PLACES } from '../../src/features/more/places';
import * as shareActions from '../../src/features/settings/shareActions';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
async function click(el: Element | null) {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
}

beforeEach(async () => {
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  ui.openNames().forEach((n) => ui.close(n));
  ui.setTab('more');
  store.data = {};
  store.settings = { onboarded: 'done' };
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<MorePage />));
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  host.remove();
  vi.restoreAllMocks();
});

describe('More page', () => {
  it('shows the places in the owner\'s order, then Share today, Invite a friend and Settings last', () => {
    expect($('#more-page h1').textContent).toBe('More');
    expect($$('#more-page .mo-tile').map((t) => t.textContent)).toEqual([
      'Insights',
      'Plans',
      'Snippets',
      'Your forest',
      'Friends',
      'Reminders',
      'Medicines',
      'Habits',
      'Weight',
      'Counters',
    ]);
    const rows = $$('#more-page .ds-row, #more-page [id^="more-"]:not(.mo-tile)').map((r) => r.id);
    expect(rows.filter((id) => id).slice(-3)).toEqual(['more-share', 'more-invite', 'more-settings']);
  });

  it('each place opens the same sheet as before', async () => {
    for (const [id, , , , sheet] of MORE_PLACES) {
      await click($('#more-' + id));
      expect(ui.isOpen(sheet)).toBe(true);
      await act(async () => ui.close(sheet));
    }
  });

  it('Share today and Invite a friend run the one shared copy of each', async () => {
    const sp = vi.spyOn(shareActions, 'sharePicture').mockResolvedValue(undefined);
    const inv = vi.spyOn(shareActions, 'invite').mockResolvedValue(undefined);
    await click($('#more-share'));
    await click($('#more-invite'));
    expect(sp).toHaveBeenCalledTimes(1);
    expect(inv).toHaveBeenCalledTimes(1);
  });

  it('Settings opens the Settings page, with More still lit; closing it comes back to More', async () => {
    await click($('#more-settings'));
    expect(ui.tab).toBe('settings');
    expect(ui.litTab()).toBe('more');
    await act(async () => ui.leaveSettings());
    expect(ui.tab).toBe('more');
  });
});
