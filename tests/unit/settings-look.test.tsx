// The way back to the previous design, the world names Settings and the AI know, and the one-time "New look" notice.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLook, lookCrashed, readLook, setLookCrashed } from '../../src/app/body';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { clearToasts, ToastHost } from '../../src/components/kit';
import { applyWorld, getWorld } from '../../src/features/ai/world';
import { SettingsPage, SettingsSheets } from '../../src/features/settings';
import { NOTICE_FIRST_MS, startNewLookNotice } from '../../src/features/settings/newLook';
import WorldPicker from '../../src/features/worlds/picker';
import { uiValue } from '../../src/lib/ai/actions';
import { designCommand, localCommand } from '../../src/lib/ai/command';
import { normalizeAction } from '../../src/lib/ai/normalize';
import { DEFAULT_UI, type AiWorld } from '../../src/lib/ai/types';
import {
  designFromWords,
  NEW_LOOK_NOTICE,
  newLookNotice,
  WORLD_IDS,
  worldFromWords,
} from '../../src/lib/settings/look';
import { keptWorld, themeLabel } from '../../src/lib/settings/theme';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const LOOK = 'daily_log_look_v1';
const THEME = 'daily_log_theme_v1';
const SEEN = 'daily_log_look_seen_v1';
const $ = (s: string) => document.querySelector(s) as HTMLElement;
let root: Root;
let host: HTMLDivElement;
let offLook: () => void;
async function mount(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(node));
}
const click = (s: string) => act(async () => $(s).click());
async function search(v: string) {
  const el = $('.r4-search input');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  localStorage.clear();
  setLookCrashed(false);
  document.body.className = '';
  ui.openNames().forEach((n) => ui.close(n));
  store.data = { '2026-12-12': [{ id: 'a', text: 'dal rice', cat: 'food', time: '13:00', createdAt: 1 }] };
  store.settings = { onboarded: 'done' };
  offLook = store.subscribe(applyLook);
});
afterEach(async () => {
  offLook();
  if (root) await act(async () => root.unmount());
  host?.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('design switch', () => {
  it('switches both ways at once and touches nothing but its own choice', async () => {
    await mount(<SettingsPage />);
    const data = store.data;
    const settings = store.settings;
    const saved = vi.fn();
    store.onSaved = saved;
    expect($('.wband')).toBeTruthy();
    await click('[data-design="classic"]');
    expect(localStorage.getItem(LOOK)).toBe('classic');
    expect(document.documentElement.dataset.look).toBe('classic');
    expect($('.wband')).toBeNull();
    expect($('[data-design="classic"]').getAttribute('aria-checked')).toBe('true');
    await click('[data-design="worlds"]');
    expect(document.documentElement.dataset.look).toBe('worlds');
    expect($('.wband')).toBeTruthy();
    expect(store.data).toBe(data);
    expect(store.settings).toBe(settings);
    expect(saved).not.toHaveBeenCalled(); // the cloud hears nothing
    store.onSaved = null;
  });

  it('after a crash: New worlds tries again, Previous design keeps the old one', async () => {
    await mount(<SettingsPage />);
    await act(async () => {
      setLookCrashed(true);
      store.touch(['look']);
    });
    expect($('#set-design-note').textContent).toContain('had a problem');
    await click('[data-design="worlds"]');
    expect(lookCrashed()).toBe(false);
    expect(readLook()).toBe('worlds');
    expect($('#set-design-note').textContent).toContain('Your diary');
    await act(async () => {
      setLookCrashed(true);
      store.touch(['look']);
    });
    await click('[data-design="classic"]');
    expect(localStorage.getItem(LOOK)).toBe('classic');
  });

  it('the search finds it, in both looks', async () => {
    await mount(<SettingsPage />);
    for (const look of ['worlds', 'classic']) {
      await search('');
      await click(`[data-design="${look}"]`);
      for (const q of ['old', 'previous', 'classic', 'design', 'look', 'Old design']) {
        await search(q);
        expect($('#set-design-row'), look + ' ' + q).toBeTruthy();
      }
    }
  });
});

describe('themes', () => {
  it('Ocean shows as Forest in the previous design and is kept', async () => {
    localStorage.setItem(THEME, 'ocean');
    localStorage.setItem(LOOK, 'classic');
    await mount(
      <>
        <SettingsPage />
        <SettingsSheets />
      </>,
    );
    expect($('#set-theme-val').textContent).toBe('Forest');
    await click('#set-theme-row');
    expect($('#theme-kept').textContent).toContain('Ocean Depth');
    expect($('#theme-modal .r4-theme-opt[data-theme="forest"]').getAttribute('aria-pressed')).toBe('true');
    await click('#theme-modal .r4-theme-opt[data-theme="forest"]');
    expect(localStorage.getItem(THEME)).toBe('ocean');
    await click('[data-design="worlds"]');
    expect($('#set-theme-val').textContent).toBe('Ocean Depth');
  });

  it('labels', () => {
    expect(themeLabel('monsoon')).toBe('Forest');
    expect(themeLabel('monsoon', 'worlds')).toBe('Monsoon Ghats');
    expect([keptWorld('monsoon'), keptWorld('volcano'), keptWorld('x')]).toEqual(['Monsoon Ghats', '', '']);
  });

  it('the picker has the five worlds and marks the current one', async () => {
    const pick = vi.fn();
    await mount(<WorldPicker cur="monsoon" onPick={pick} onClose={() => {}} />);
    const bands = Array.from(document.querySelectorAll<HTMLElement>('.wpk-b'));
    expect(bands.map((b) => b.dataset.theme).sort()).toEqual([...WORLD_IDS].sort());
    expect(bands.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.dataset.theme)).toEqual([
      'monsoon',
    ]);
    await click('.wpk-b[data-theme="ocean"]');
    expect(pick).toHaveBeenCalledWith('ocean');
  });
});

describe('AI', () => {
  const w = (u: Partial<AiWorld['ui']> = {}): AiWorld => ({ data: {}, settings: {}, ui: { ...DEFAULT_UI, ...u } });
  const env = { now: new Date('2026-12-12T10:18:00') };
  const args = (t: string, u: Partial<AiWorld['ui']> = {}) => {
    const r = localCommand(t, w(u), env);
    return r && 'cards' in r ? [r.cards[0].args!.key, r.cards[0].args!.value] : r;
  };
  it('knows every world and the design switch', () => {
    for (const id of WORLD_IDS.filter((x) => x !== 'forest'))
      expect(args('change theme to ' + id)).toEqual(['theme', id]);
    expect(args('use the ocean theme')).toEqual(['theme', 'ocean']);
    for (const t of [
      'use the old design',
      'go back to the previous look',
      'please switch back to the old design',
      'change the design to classic',
      'turn off the new look',
      'I want the old design back',
    ])
      expect(args(t), t).toEqual(['design', 'previous']);
    for (const t of ['use the new worlds', 'turn on the new design', 'change the look to new'])
      expect(args(t, { design: 'previous' }), t).toEqual(['design', 'new']);
  });
  it('other lines are left alone', () => {
    for (const t of [
      'how do I get the old design back?',
      'finished the new design for my client',
      'I want to finish the new design of the poster',
      'show me the previous entry',
      'use new shoes',
    ])
      expect(designCommand(t), t).toBeNull();
    expect(localCommand('add task ocean theme party', w(), env)).toBeNull();
    expect(localCommand('set a reminder for the ocean theme party', w(), env)).toBeNull();
  });
  it('names and values', () => {
    expect(worldFromWords('Stars to Rooftop')).toBe('himalaya');
    expect(worldFromWords('neon')).toBeNull();
    expect(designFromWords('Previous design')).toBe('previous');
    expect(designFromWords('new worlds')).toBe('new');
    expect(uiValue('theme', 'Ocean Depth')).toBe('ocean');
    expect(uiValue('design', 'purple')).toBeNull();
    const n = (key: string, value: string) =>
      normalizeAction({ name: 'setting_set', args: { key, value } }) as unknown as {
        args: { key: string; value: string };
      };
    expect(n('theme', 'classic').args).toMatchObject({ key: 'design', value: 'classic' });
    expect(n('look', 'ocean').args).toMatchObject({ key: 'theme', value: 'ocean' });
    expect(n('world', 'ocean').args.key).toBe('theme');
  });
  it('Apply and Undo reach the page', () => {
    const before = getWorld();
    applyWorld({ ...before, ui: { ...before.ui, theme: 'ocean' } });
    expect(document.documentElement.dataset.world).toBe('ocean');
    expect(document.body.className).not.toContain('theme-');
    applyWorld({ ...getWorld(), ui: { ...getWorld().ui, design: 'previous' } });
    expect(readLook()).toBe('classic');
    expect(getWorld().ui).toMatchObject({ theme: 'ocean', design: 'previous' });
    applyWorld({ ...getWorld(), ui: before.ui });
    expect(readLook()).toBe('worlds');
  });
});

describe('"New look" notice', () => {
  it('who sees it', () => {
    expect(newLookNotice({ seen: null, look: null, usedBefore: true })).toBe('show');
    expect(newLookNotice({ seen: '1', look: null, usedBefore: true })).toBeNull();
    expect(newLookNotice({ seen: null, look: null, usedBefore: false })).toBe('skip');
    expect(newLookNotice({ seen: null, look: 'classic', usedBefore: true })).toBe('skip');
  });
  it('waits for the open app, shows once', async () => {
    vi.useFakeTimers();
    clearToasts();
    await mount(<ToastHost />);
    const gate = vi.spyOn(cloud, 'gate', 'get').mockReturnValue('loading' as never);
    startNewLookNotice();
    await act(async () => vi.advanceTimersByTime(NOTICE_FIRST_MS + 100));
    expect(host.textContent).toBe('');
    gate.mockReturnValue('open' as never);
    await act(async () => vi.advanceTimersByTime(3000));
    expect(host.textContent).toContain(NEW_LOOK_NOTICE);
    expect(localStorage.getItem(SEEN)).toBe('1');
    clearToasts();
    startNewLookNotice();
    await act(async () => vi.advanceTimersByTime(20000));
    expect(host.textContent).toBe('');
  });
});
