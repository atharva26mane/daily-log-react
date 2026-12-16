// jsdom render checks of the Water view and the water sheets: tank, quick buttons, bottle strip, the wp2
// plan card and the water walk, the "Change this button", Water sizes, bottle, Track signal and water plan sheets.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOTTLE_PAUSE } from '../../src/features/water/Wp2Plan';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { WaterLayer, WaterView } from '../../src/features/water';
import { store } from '../../src/lib/storage/store';
import type { AllData, Settings } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.scrollTo = (() => {}) as typeof window.scrollTo;
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

const NOW = new Date('2026-12-12T10:18:00');
const TODAY = '2026-12-12';
function data(): AllData {
  return {
    [TODAY]: [
      { id: 'w1', text: 'water 500ml', cat: 'water', time: '07:50', createdAt: 1 },
      { id: 'f1', text: 'poha', cat: 'food', time: '09:00', createdAt: 2 },
    ],
  };
}

let root: Root;
let host: HTMLDivElement;
let toasts: string[] = [];
let offToast: () => void = () => {};
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const click = async (el: Element | null) => {
  expect(el).toBeTruthy();
  await act(async () => {
    (el as HTMLElement).click();
  });
};
const open = async (name: string, arg?: unknown) => {
  await act(async () => {
    ui.open(name, arg);
  });
};
const water = () => (store.data[TODAY] || []).filter((e) => e.cat === 'water');

async function mount(settings: Partial<Settings> = {}, d: AllData = data()) {
  store.data = d;
  store.settings = { waterTarget: 2500, onboarded: 'done', ...settings } as Settings;
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <>
        <div id="main-screen" className="screen active">
          <div className="ground">
            <div className="container">
              <WaterView />
            </div>
          </div>
        </div>
        <WaterLayer />
      </>,
    );
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  ui.openNames().forEach((x) => ui.close(x));
  ui.setTab('water');
  ui.setDay(null);
  document.body.className = 'hx-water has-tabs';
  toasts = [];
  offToast = onToast((m) => toasts.push(m));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  offToast();
  vi.useRealTimers();
});

describe('water view', () => {
  it('draws the tank as the old page: number, goal line, quick buttons, bottle set-up', async () => {
    await mount();
    // one column (.hx-water-only keeps it visible on the Water tab); the "No water yet today" banner is gone
    const kids = Array.from($('.ground .container').children).map((c) => c.id);
    expect(kids).toEqual(['wr']);
    expect($('#wr').classList.contains('hx-water-only')).toBe(true);
    expect(Array.from($('#wr').children).map((c) => c.id)).toEqual([
      'tank',
      'wt-card',
      'wp2-plan',
      'wp-card',
      'tank-bottle',
      'bt-pace',
      'wp-tl',
    ]);
    expect(document.getElementById('nudge')).toBeNull();
    expect($('#tank').classList.contains('tank')).toBe(true);
    expect($('#tank-sub').textContent).toBe('2000 ml to go of 2500');
    expect($$('#tank-quick .quick-btn').map((b) => b.textContent)).toEqual(['+100', '+200', '+250', '+500']);
    expect($('#tank-quick .quick-btn').getAttribute('aria-label')).toBe('Add 100 ml. Press and hold to change');
    expect($('#tank-bottle [data-bt="setup"]')).toBeTruthy();
    expect($('#ff-live').getAttribute('aria-live')).toBe('polite');
  });

  it('a quick button adds water to today and says so', async () => {
    await mount();
    await click($$('#tank-quick .quick-btn')[2]);
    expect(water().length).toBe(2);
    expect(water()[1].text).toMatch(/250/);
    expect(toasts).toContain('Added 250 ml');
    expect($('#tank-sub').textContent).toBe('1750 ml to go of 2500');
  });

  it('with wake and sleep times the dynamic plan card and the water walk show, and body gets wp2-on', async () => {
    await mount({ profile: { wake: '06:30', bed: '22:30' } } as Partial<Settings>);
    expect($('#wp2-plan').hidden).toBe(false);
    expect($('#wp2-plan .wp2-eyebrow, #wp2-plan').textContent).toMatch(/Water plan/);
    expect($('#wt-card').hidden).toBe(false);
    expect($('#wt-open .wt-eyebrow').textContent).toBe('Today’s water walk');
    expect($('#wt-open').getAttribute('aria-label')).toMatch(/^Water walk\. .*Open the full day\.$/);
    expect(document.body.classList.contains('wp2-on')).toBe(true);
    await click($('#wt-open'));
    expect($('#wt-modal').classList.contains('open')).toBe(true);
    expect($('#wt-sh-t').textContent).toBe('Today’s water plan');
    expect($$('#wt-body .wt-r.mark .wt-b').map((b) => b.textContent)).toContain('Wake up');
    await click($('#wt-body .wt-x'));
    expect($('#wt-modal').classList.contains('open')).toBe(false);
  });

  it('on a past day the quick row and the plan cards are hidden', async () => {
    await mount({ profile: { wake: '06:30', bed: '22:30' } } as Partial<Settings>, {
      ...data(),
      '2026-12-10': [{ id: 'p', text: 'water 2600ml', cat: 'water', time: '09:00', createdAt: 3 }],
    });
    await act(async () => ui.setDay('2026-12-10'));
    expect($('#tank-quick').style.display).toBe('none');
    expect($('#wp2-plan').hidden).toBe(true);
    expect($('#wt-card').hidden).toBe(true);
    expect($('#tank-ml').textContent).toBe('2600');
  });
});

describe('an open bottle drives the Water tab', () => {
  const start = NOW.getTime() - 30 * 60000;
  it('the bottle step is the only next: no nudge, no timeline, the plan hero waits', async () => {
    await mount({ profile: { wake: '06:30', bed: '22:30' }, bottleOpen: { start, size: 750 } } as Partial<Settings>);
    expect($('#nudge')).toBeNull();
    expect($('#wp-tl')).toBeNull();
    expect($('#wp2-plan').textContent).toContain(BOTTLE_PAUSE);
    expect($('#wp2-plan').textContent).not.toMatch(/Coming up/);
    expect($('#bt-pace .wr-pace-now').textContent).toMatch(/^Drink (to mark \d+ by|\d+ ml (now|by))/);
    expect($('#bt-pace [data-bp="tick"]').textContent).toBe('Drank it');
  });
  it('Drank it logs the step water: it counts for the bottle and the day', async () => {
    await mount({ bottleOpen: { start, size: 750 } } as Partial<Settings>);
    const before = water().length;
    await click($('#bt-pace [data-bp="tick"]'));
    expect(water().length).toBe(before + 1);
    expect(water().at(-1)?.bottle).toBe(true);
    expect(toasts.at(-1)).toMatch(/^Logged \d+ ml from your bottle$/);
  });
  it('with no bottle the plan, nudge and timeline are as before', async () => {
    await mount({ profile: { wake: '06:30', bed: '22:30' } } as Partial<Settings>);
    expect($('#wp2-plan').textContent).not.toContain(BOTTLE_PAUSE);
    expect($('#wp-tl')).toBeTruthy();
  });
});

describe('water sheets', () => {
  it('Change this button: -/+ steps, presets, Save and Reset', async () => {
    await mount();
    await open('water-quick', 1);
    expect($('#qk-modal').classList.contains('open')).toBe(true);
    expect($('#qk-body .sheet-title').textContent).toBe('Change this button');
    expect($('#qk-body output').textContent).toBe('200 ml');
    await click($('#qk-body [data-qk="+"]'));
    expect($('#qk-body output').textContent).toBe('250 ml');
    await click($('#qk-body [data-v="75"], #qk-body [data-v="750"]'));
    expect($('#qk-body output').textContent).toBe('750 ml');
    expect($('#qk-body [data-v="750"]').classList.contains('on')).toBe(true);
    await click($('#qk-body [data-qk="save"]'));
    expect(store.settings.quickMl).toEqual([100, 750, 250, 500]);
    expect(toasts).toContain('Button set to +750 ml');
    expect($('#qk-modal').classList.contains('open')).toBe(false);
    expect($$('#tank-quick .quick-btn')[1].textContent).toBe('+750');
    await open('water-quick', 0);
    await click($('#qk-body [data-qk="reset"]'));
    expect(store.settings.quickMl).toEqual([100, 200, 250, 500]);
    expect(toasts).toContain('Buttons reset');
  });

  it('Water sizes: a bad value is refused, a good one saved', async () => {
    await mount();
    await open('water-sizes');
    expect($('#ws-modal .sheet').getAttribute('aria-label')).toBe('Water sizes');
    const glass = $('#ws-body input[data-k="glass"]') as HTMLInputElement;
    expect(glass.value).toBe('200');
    glass.value = '5';
    await click($('#ws-body [data-ws="save"]'));
    expect(toasts).toContain('Each size must be between 10 and 2000 ml');
    expect(store.settings.waterSizes).toBeUndefined();
    glass.value = '300';
    await click($('#ws-body [data-ws="save"]'));
    expect(store.settings.waterSizes).toEqual({ glass: 300, cup: 250, katori: 100 });
    expect(toasts).toContain('Water sizes saved');
  });

  it('bottle: set the size and start, then finish it in parts', async () => {
    await mount();
    await click($('#tank-bottle [data-bt="setup"]'));
    expect($('#bt-title').textContent).toBe('My water bottle');
    expect($('#bt-save').textContent).toBe('Save and start the bottle');
    await click($('#bt-body [data-sz="500"]'));
    expect(($('#bt-ml') as HTMLInputElement).value).toBe('500');
    await click($('#bt-save'));
    expect(store.settings.bottle).toEqual({ size: 500 });
    expect(store.settings.bottleOpen?.size).toBe(500);
    expect(toasts.at(-1)).toBe('Bottle started at 10:18');
    await open('bottle', { mode: 'finish' });
    expect($('#bt-title').textContent).toBe('Finish bottle');
    expect(($('#bt-from') as HTMLInputElement).value).toBe('10:18');
    expect($('#bt-prev').textContent).toBe('The bottle must start before it finishes.');
    expect(($('#bt-drank') as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      const from = $('#bt-from') as HTMLInputElement;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(from, '09:00');
      from.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect($('#bt-prev').textContent).toMatch(/^5 sips of about 100 ml, from /);
    expect($('#bt-drank').textContent).toBe('Log 500 ml');
    await click($('#bt-drank'));
    expect(water().filter((e) => e.bottle).length).toBe(5);
    expect(store.settings.bottleOpen).toBeNull();
    expect(toasts.at(-1)).toBe('Logged 500 ml in 5 parts');
  });

  it('Track signal: tap, save, then the tips', async () => {
    await mount();
    await open('signal');
    expect($('#ts-title').textContent).toBe('Track signal');
    const save = () => $('#ts-bar .ts-save') as HTMLButtonElement;
    expect(save().textContent).toBe('Tap what you notice');
    expect(save().disabled).toBe(true);
    await click($('#ts-body [data-ts="urine"][data-v="5"]'));
    expect($('#ts-body .ts-note').textContent).toBe('Amber.');
    await click($('#ts-body [data-ts="headache"][data-v="1"]'));
    expect($('#ts-body [data-ts="headache"][data-v="1"]').className).toBe('on warm');
    expect(save().textContent).toBe('Save 2 signals');
    await click(save());
    const sig = (store.data[TODAY] || []).filter((e) => e.signal);
    expect(sig.length).toBe(1);
    expect(sig[0].text).toBe('Signal: urine amber, mild headache');
    expect(sig[0].cat).toBe('symptoms');
    expect($('#ts-body .ts-done h3').textContent).toBe('Saved');
    expect($('#ts-body .ts-done p').textContent).toBe('Urine amber, mild headache');
    expect($$('#ts-body .ts-tips li').length).toBeGreaterThan(1);
    expect($('#ts-bar [data-tsa="ai"]').textContent).toBe('Ask AI');
    await click($('#ts-bar [data-tsa="close"]'));
    expect($('#ts-modal').classList.contains('open')).toBe(false);
  });

  it('Track signal: the quick urine slider logs a visit when you let go', async () => {
    await mount({ profile: { wake: '06:30', bed: '23:00', goals: [] }, wp2: { on: true } } as Partial<Settings>);
    await open('signal');
    const r = $('#ur-quick input[type="range"]') as HTMLInputElement;
    expect($('#ur-quick output').textContent).toBe('Light');
    await act(async () => {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      set.call(r, '3');
      r.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect($('#ur-quick output').textContent).toBe('Dark');
    // nothing is logged until the finger lets go
    expect((store.data[TODAY] || []).filter((e) => e.signal).length).toBe(0);
    await act(async () => {
      r.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
    });
    const sig = (store.data[TODAY] || []).filter((e) => e.signal);
    expect(sig.length).toBe(1);
    expect(sig[0]).toMatchObject({ cat: 'symptoms', urine: 3, text: 'Signal: dark yellow urine' });
    expect(store.settings.wp2!.sig!.some((x) => x.kind === 'urine' && x.v === 3)).toBe(true);
    expect(toasts.at(-1)).toMatch(/^Logged: dark urine at 10:18 am\./);
    expect($('.ur-quick-note').textContent).toMatch(/^Logged: dark urine/);
  });

  it('water plan: setup, Make my plan, then the plan view', async () => {
    await mount();
    await open('water-plan');
    expect($('#wp-body .sheet-title').textContent).toBe('Your water plan');
    expect($('#wp-body [data-wp="save"]').textContent).toBe('Make my plan');
    expect($('#wp-each').textContent).toMatch(/^About \d+ ml each time/);
    await click($('#wp-body [data-seg="gap"] [data-v="30"]'));
    expect($('#wp-body [data-seg="gap"] [data-v="30"]').classList.contains('on')).toBe(true);
    await click($('#wp-body [data-wp="gp"]'));
    expect($('#wp-body .ds-stepper output').textContent).toBe('2,750');
    await click($('#wp-body [data-wp="save"]'));
    expect((store.settings.waterPlan as { on?: boolean; gap?: number }).on).toBe(true);
    expect((store.settings.waterPlan as { gap?: number }).gap).toBe(30);
    expect(store.settings.waterTarget).toBe(2750);
    expect($('#wp-body .sheet-title').textContent).toBe('Water plan');
    expect($('#wp-body .wq-sum-n').textContent).toBe('500 of 2,750 ml');
    await click($('#wp-body [data-u="pale"]'));
    expect(toasts).toContain('Noted. That is the aim');
    await click($('#wp-body [data-wp="edit"]'));
    expect($('#wp-body [data-wp="off"]').textContent).toBe('Turn off water plan');
    await click($('#wp-body [data-wp="off"]'));
    expect((store.settings.waterPlan as { on?: boolean }).on).toBe(false);
    expect(toasts).toContain('Water plan turned off');
  });
});
