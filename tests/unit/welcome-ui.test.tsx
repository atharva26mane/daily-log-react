// jsdom render checks of the morning welcome screen (src/features/welcome, old repo PR #16). The browser port of the
// old tests/welcome-ui-tests.js (25 checks) is tests/e2e/welcome.spec.ts; these cover the same rules without a
// browser, plus the gate (badge toasts wait), the error line, Escape and the automation switch.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { WelcomeLayer, welcomeHeading } from '../../src/features/welcome';
import { store } from '../../src/lib/storage/store';
import type { Settings } from '../../src/lib/storage/types';
import { getTodayKey } from '../../src/lib/time/day';
import { afterWelcome, isWelcomeOpen, resetWelcomeGate, welcome } from '../../src/lib/welcome';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SET = (): Settings =>
  ({
    onboarded: 'done',
    name: 'Badshah',
    waterTarget: 2500,
    profile: { wake: '06:30', bed: '23:00', goals: [] },
    mealTimes: { breakfast: '08:30', lunch: '13:00', dinner: '20:30' },
    wp2: { on: true },
  }) as unknown as Settings;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const shown = () => !!$('#mw') && !$('#mw').hidden;
const stepOn = () => {
  const s = $('#mw .mw-step.on');
  return s ? +(s.dataset.step || 0) : 0;
};
const tick = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
};
const click = async (el: Element) => {
  await act(async () => {
    (el as HTMLElement).click();
  });
};
const type = async (el: HTMLInputElement, v: string) => {
  await act(async () => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

async function mount(when: Date, settings: Settings = SET()) {
  vi.setSystemTime(when);
  store.data = {};
  store.settings = settings;
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<WelcomeLayer />);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  resetWelcomeGate();
  ui.openNames().forEach((x) => ui.close(x));
  ui.setDay(null);
  document.body.className = '';
  cloud.gate = 'open';
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  cloud.gate = 'loading';
});

describe('morning welcome screen', () => {
  it('opens full screen in the morning at step 1, one main button per step, skip closes it for the day', async () => {
    await mount(new Date(2026, 11, 12, 7, 40));
    expect(shown()).toBe(false);
    await tick(700);
    expect(shown()).toBe(true);
    expect(isWelcomeOpen()).toBe(true);
    expect(document.body.classList.contains('mw-open')).toBe(true);
    expect(stepOn()).toBe(1);
    expect($('#mw-msg').textContent!.trim().length).toBeGreaterThan(5);
    expect($('#mw-h1').textContent).toMatch(/^(Good morning, Badshah|Hi, Badshah)$/);
    expect($$('#mw .mw-step').map((s) => s.querySelectorAll('.ds-btn--primary').length)).toEqual([1, 1, 1]);
    expect(/\p{Extended_Pictographic}/u.test($('#mw').textContent || '')).toBe(false);
    expect($$('#mw .mw-dots i.on').length).toBe(1);

    await click($('#mw-skip'));
    expect(shown()).toBe(false);
    expect(isWelcomeOpen()).toBe(false);
    expect(document.body.classList.contains('mw-open')).toBe(false);
    expect((store.settings.welcome as { days: Record<string, { s: string }> }).days[getTodayKey()].s).toBe('skip');
    await tick(61000);
    expect(shown()).toBe(false);
    expect(store.data[getTodayKey()]).toBeUndefined();
  });

  it('saves: quality from the shape, times pre-filled, hours live, Saved with the summary, closes after 1.1 s', async () => {
    await mount(new Date(2026, 11, 12, 7, 40));
    await tick(700);
    await click($('#mw .mw-step.on [data-mw-go="2"]'));
    expect(stepOn()).toBe(2);
    expect($$('#mw-mood .ds-mood-body').length).toBe(1);
    expect($('#mw-mood .ds-mood-label').textContent).toBe('Okay');
    const range = $('#mw-mood input') as HTMLInputElement;
    await type(range, '3.6');
    await type(range, '4.4');
    expect($('#mw-mood .ds-mood-label').textContent).toBe('Good');
    await click($('#mw .mw-step.on [data-mw-go="3"]'));
    expect(stepOn()).toBe(3);
    const bed = $('#mw-bed') as HTMLInputElement;
    const wake = $('#mw-wake') as HTMLInputElement;
    expect(bed.value).toMatch(/^\d\d:\d\d$/);
    expect(wake.value).toMatch(/^\d\d:\d\d$/);
    await type(bed, '23:30');
    await type(wake, '07:00');
    expect($('#mw-hrs').textContent).toBe('7h 30m');
    await type(wake, '');
    expect($('#mw-hrs').textContent).toBe('–');
    await type(wake, '07:00');

    const waited: string[] = [];
    afterWelcome(() => waited.push('badge'));
    expect(waited).toEqual([]);
    await click($('#mw-save'));
    expect($('#mw .mw-done').classList.contains('on')).toBe(true);
    expect(stepOn()).toBe(0);
    expect($('#mw-done-t').textContent).toBe('Saved');
    expect($('#mw-done-s').textContent).toMatch(/Slept well .* up at 7:00/);
    await tick(1000);
    expect(shown()).toBe(true);
    await tick(200);
    expect(shown()).toBe(false);
    expect(waited).toEqual(['badge']);
    const r = welcome.record();
    expect(r).toMatchObject({ bed: '23:30', wake: '07:00', quality: 4, skipped: false });
    expect(welcome.planWake(getTodayKey(), 23 * 60)).toBe(420);
  });

  it('shows the error line on bad times and stays open', async () => {
    await mount(new Date(2026, 11, 12, 7, 40));
    await tick(700);
    await click($('#mw .mw-step.on [data-mw-go="2"]'));
    await click($('#mw .mw-step.on [data-mw-go="3"]'));
    await type($('#mw-bed') as HTMLInputElement, '07:00');
    await type($('#mw-wake') as HTMLInputElement, '07:00');
    await click($('#mw-save'));
    expect($('#mw-err').textContent).toBe('Bedtime and wake time cannot be the same');
    expect(shown()).toBe(true);
    expect(stepOn()).toBe(3);
    await type($('#mw-wake') as HTMLInputElement, '06:00');
    expect($('#mw-err').textContent).toBe('');
  });

  it('after noon: no full screen; opened by the Home card at step 2 with no Back to the message', async () => {
    await mount(new Date(2026, 11, 12, 14, 10));
    await tick(61000);
    expect(shown()).toBe(false);
    expect(welcome.cardShouldShow()).toBe(true);
    await act(async () => ui.open('welcome', 2));
    expect(shown()).toBe(true);
    expect(stepOn()).toBe(2);
    expect($('#mw-back2').hidden).toBe(true);
    expect(ui.isOpen('welcome')).toBe(false);
    await click($('#mw .mw-step.on [data-mw-go="3"]'));
    await click($('#mw-save'));
    await tick(1200);
    expect(shown()).toBe(false);
    expect(welcome.cardShouldShow()).toBe(false);
  });

  it('waits while the check-in cards are open, the sign-in cover shows, or the app is not set up', async () => {
    document.body.classList.add('ck-open');
    await mount(new Date(2026, 11, 12, 7, 40));
    await tick(700);
    expect(shown()).toBe(false);
    cloud.gate = 'loading';
    document.body.classList.remove('ck-open');
    await tick(60000);
    expect(shown()).toBe(false);
    cloud.gate = 'open';
    store.settings = { ...store.settings, onboarded: undefined } as unknown as Settings;
    await tick(60000);
    expect(shown()).toBe(false);
    store.settings = SET();
    await tick(60000);
    expect(shown()).toBe(true);
  });

  it('not on a past day; Escape skips', async () => {
    ui.setDay('2026-12-10');
    await mount(new Date(2026, 11, 12, 7, 40));
    await tick(700);
    expect(shown()).toBe(false);
    ui.setDay(null);
    await tick(60000);
    expect(shown()).toBe(true);
    await act(async () => {
      $('#mw').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(shown()).toBe(false);
    expect((store.settings.welcome as { days: Record<string, { s: string }> }).days[getTodayKey()].s).toBe('skip');
  });

  it('does not pop up by itself under browser automation unless dl_welcome_test is 1', async () => {
    Object.defineProperty(navigator, 'webdriver', { value: true, configurable: true });
    try {
      await mount(new Date(2026, 11, 12, 7, 40));
      await tick(61000);
      expect(shown()).toBe(false);
      localStorage.setItem('dl_welcome_test', '1');
      await tick(60000);
      expect(shown()).toBe(true);
    } finally {
      Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true });
    }
  });

  it('heading: good morning / afternoon / evening with the name, or Hi when the line already says it', () => {
    expect(welcomeHeading('Small steps today.', 'Badshah', new Date(2026, 11, 12, 7))).toBe('Good morning, Badshah');
    expect(welcomeHeading('Small steps today.', '', new Date(2026, 11, 12, 14))).toBe('Good afternoon');
    expect(welcomeHeading('Small steps today.', 'A', new Date(2026, 11, 12, 18))).toBe('Good evening, A');
    expect(welcomeHeading('Good morning. Let the small wins add up.', 'Badshah')).toBe('Hi, Badshah');
    expect(welcomeHeading('good evening, rest well', '')).toBe('Hello');
  });
});
