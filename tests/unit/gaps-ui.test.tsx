// Parity gaps from the audit: storage care at boot (FEATURES L19, L20), the tab bar on a past day and the second
// Settings tap (L39, L42, L43), the weather layers in .sky-fx (L301), the ground fireflies (L128 b) and the
// morning card's pour splash (L78).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TabBar } from '../../src/components/TabBar';
import { ui, useUi } from '../../src/app/ui';
import { TodayPage } from '../../src/features/today';
import { bootStorage, protectStorage, RESTORED_MSG } from '../../src/lib/storage/persist';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = (() => {}) as typeof window.scrollTo;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const NOW = new Date('2026-12-12T10:18:00');
let root: Root | null = null;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

async function render(node: React.ReactNode) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(node);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((x) => ui.close(x));
  ui.setTab('home');
  ui.setDay(null);
  document.body.className = 'hx-home has-tabs';
});
afterEach(async () => {
  if (root) {
    const r = root;
    await act(async () => r.unmount());
    host.remove();
    root = null;
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('storage care at boot (old restoreFromMirror + protectStorage ~3396-3425)', () => {
  function fakeStorage(persisted: boolean, persist: boolean) {
    const s = { persisted: vi.fn(async () => persisted), persist: vi.fn(async () => persist) };
    Object.defineProperty(navigator, 'storage', { value: s, configurable: true });
    return s;
  }

  it('asks the browser to keep the data only when it is not kept yet', async () => {
    let s = fakeStorage(true, false);
    expect(await protectStorage()).toBe(true);
    expect(s.persist).not.toHaveBeenCalled();
    s = fakeStorage(false, true);
    expect(await protectStorage()).toBe(true);
    expect(s.persist).toHaveBeenCalledTimes(1);
    s = fakeStorage(false, false);
    expect(await protectStorage()).toBe(false);
  });

  it('is false when the browser has no storage manager or it throws', async () => {
    Object.defineProperty(navigator, 'storage', { value: undefined, configurable: true });
    expect(await protectStorage()).toBe(false);
    Object.defineProperty(navigator, 'storage', {
      value: {
        persisted: () => Promise.reject(new Error('no')),
        persist: () => Promise.resolve(true),
      },
      configurable: true,
    });
    expect(await protectStorage()).toBe(false);
  });

  it('shows "Your saved data was restored" only when the safety copy was used, and asks to persist', async () => {
    const s = fakeStorage(false, true);
    const tell = vi.fn();
    await bootStorage({ restoreFromMirror: async () => true }, tell);
    expect(tell).toHaveBeenCalledWith('Your saved data was restored');
    expect(RESTORED_MSG).toBe('Your saved data was restored');
    expect(s.persisted).toHaveBeenCalled();
    tell.mockClear();
    await bootStorage({ restoreFromMirror: async () => false }, tell);
    expect(tell).not.toHaveBeenCalled();
  });
});

describe('tab bar (old home-tabs ~2348-2400)', () => {
  function Bar() {
    useUi();
    return <TabBar current={ui.litTab()} onPick={(t) => ui.pickTab(t)} />;
  }
  const lit = () => $$('#tabbar .tab.on').map((t) => t.dataset.tab);
  const tap = async (name: string) => {
    await act(async () => {
      $(`#tabbar .tab[data-tab="${name}"]`).click();
    });
  };

  it('on a past day Home is lit, even on the Water view', async () => {
    await render(<Bar />);
    await tap('water');
    expect(lit()).toEqual(['water']);
    await act(async () => ui.setDay('2026-12-09'));
    expect(lit()).toEqual(['home']);
    expect($('#tabbar .tab[data-tab="home"]').getAttribute('aria-current')).toBe('page');
  });

  it('Home and Water go back to today', async () => {
    await render(<Bar />);
    await act(async () => ui.setDay('2026-12-09'));
    await tap('water');
    expect(ui.day).toBeNull();
    expect(ui.tab).toBe('water');
    expect(lit()).toEqual(['water']);
    await act(async () => ui.setDay('2026-12-09'));
    await tap('home');
    expect(ui.day).toBeNull();
    expect(lit()).toEqual(['home']);
  });

  it('History keeps the viewed day; + opens the quick sheet', async () => {
    await render(<Bar />);
    await act(async () => ui.setDay('2026-12-09'));
    await tap('history');
    expect(ui.tab).toBe('history');
    expect(ui.day).toBe('2026-12-09');
    expect(lit()).toEqual(['history']);
    await tap('add');
    expect(ui.isOpen('add')).toBe(true);
    expect(ui.tab).toBe('history');
  });

  it('the tab bar is Home, Water, +, History, More; Settings opens from More and keeps More lit', async () => {
    await render(<Bar />);
    expect($$('#tabbar [data-tab]').map((t) => t.dataset.tab)).toEqual(['home', 'water', 'add', 'history', 'more']);
    await tap('water');
    await tap('more');
    expect(ui.tab).toBe('more');
    expect(lit()).toEqual(['more']);
    // a link or a button elsewhere that opens Settings: More stays lit, and leaving Settings shows More
    await act(async () => ui.setTab('settings'));
    expect(lit()).toEqual(['more']);
    await act(async () => ui.leaveSettings());
    expect(ui.tab).toBe('more');
    // from Home too
    await tap('home');
    await act(async () => ui.setTab('settings'));
    await act(async () => ui.leaveSettings());
    expect(ui.tab).toBe('more');
    // More while Settings shows goes back to the More page
    await act(async () => ui.setTab('settings'));
    await tap('more');
    expect(ui.tab).toBe('more');
  });

  it('any other tab closes Settings first; + then opens over More', async () => {
    await render(<Bar />);
    await tap('history');
    await act(async () => ui.setTab('settings'));
    await tap('history');
    expect(ui.tab).toBe('history');
    await act(async () => ui.setTab('settings'));
    await tap('add');
    expect(ui.tab).toBe('more');
    expect(ui.isOpen('add')).toBe(true);
  });
});

describe('today page scene layers and the morning card', () => {
  async function mountToday(d: AllData = {}) {
    store.data = d;
    store.settings = { waterTarget: 2500, name: 'Asha' } as Settings;
    store.emit();
    await render(<TodayPage view="home" />);
  }

  it('.sky-fx ends with the weather layers: 46 rain drops, 30 flakes, fog, flash', async () => {
    await mountToday();
    const fx = $('#main-screen .sky .sky-fx');
    const kids = Array.from(fx.children).slice(-4);
    expect(kids.map((k) => k.className)).toEqual(['wx-rain', 'wx-snow', 'wx-fog', 'wx-flash']);
    expect(fx.querySelectorAll('.wx-rain > i').length).toBe(46);
    expect(fx.querySelectorAll('.wx-snow > i').length).toBe(30);
    const drop = fx.querySelector('.wx-rain > i') as HTMLElement;
    expect(drop.style.left).toMatch(/^\d+(\.\d)?%$/);
    expect(drop.style.animationDelay).toMatch(/^-\d\.\d\ds$/);
    expect(drop.style.animationDuration).toMatch(/^0\.\d\ds$/);
    const flake = fx.querySelector('.wx-snow > i') as HTMLElement;
    expect(flake.style.animationDelay).toMatch(/^-\d\.\ds$/);
    expect(flake.style.animationDuration).toMatch(/^\d+\.\ds$/);
    // the stars are still there
    expect(fx.querySelectorAll('.star').length).toBe(22);
  });

  it('the ground has 12 fireflies as its first child', async () => {
    await mountToday();
    const g = $('#main-screen .ground');
    const fx = g.firstElementChild as HTMLElement;
    expect(fx.className).toBe('ground-fx');
    expect(fx.getAttribute('aria-hidden')).toBe('true');
    const flies = fx.querySelectorAll<HTMLElement>('i.gfly');
    expect(flies.length).toBe(12);
    expect(flies[0].style.left).toMatch(/^\d+%$/);
    expect(flies[0].style.top).toMatch(/^\d+%$/);
  });

  it('"Drank it" pours (12 ms buzz) and logs the first glass', async () => {
    const vib = vi.fn();
    Object.defineProperty(navigator, 'vibrate', { value: vib, configurable: true });
    await mountToday();
    const b = $('#morning [data-mc="drink"]');
    expect(b.textContent).toBe('Drank it');
    await act(async () => b.click());
    expect(vib).toHaveBeenCalledWith(12);
    const today = store.data['2026-12-12'] || [];
    expect(today.length).toBe(1);
    expect(today[0].cat).toBe('water');
  });
});
