// UI states of the water screens: field errors, greyed reasons, drafts, double taps.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

const type = async (el: Element, value: string) => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('water states', () => {
  it('a wrong bottle size is explained at the field', async () => {
    await mount();
    await open('bottle', 'size');
    await type($('#bt-ml'), '5');
    await click($('#bt-save'));
    expect($('#bt-body .wa-err').textContent).toBe('Enter a size from 100 to 5000 ml');
    expect($('#bt-ml').getAttribute('aria-invalid')).toBe('true');
    await type($('#bt-ml'), '600');
    expect($('#bt-body .wa-err')).toBeNull();
  });

  it('the greyed Log button says why', async () => {
    await mount();
    await open('bottle', { mode: 'step', ml: 100 });
    await type($('#bs-ml'), '2');
    expect(($('#bs-log') as HTMLButtonElement).disabled).toBe(true);
    expect($('#bs-why').textContent).toBe('Type 5 to 1500 ml to log.');
  });

  it('a double tap on the plan card logs once', async () => {
    await mount({ profile: { wake: '06:30', bed: '22:30' } } as Partial<Settings>);
    const before = water().length;
    await click($('#wp2-plan [data-w2="log"]'));
    await click($('#wp2-plan [data-w2="log"]'));
    expect(water().length).toBe(before + 1);
  });

  it('the typed note stays as a draft', async () => {
    await mount();
    await open('signal');
    await type($('#ts-note'), 'tired legs');
    await act(async () => ui.close('signal'));
    await open('signal');
    expect(($('#ts-note') as HTMLTextAreaElement).value).toBe('tired legs');
    expect($('#ts-note').getAttribute('aria-label')).toBe('Anything else');
  });
});
