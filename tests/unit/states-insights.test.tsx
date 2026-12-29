// Empty and accessible-name states of the Insights and weekly summary sheets.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { InsightsLayer } from '../../src/features/insights';
import { store } from '../../src/lib/storage/store';
import type { AllData } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;

async function mount(data: AllData, sheet: 'insights' | 'weekly') {
  store.data = data;
  store.settings = { waterTarget: 2500 };
  store.emit();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<InsightsLayer />));
  await act(async () => ui.open(sheet));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-12T10:00:00'));
  localStorage.clear();
  ui.openNames().forEach((x) => ui.close(x));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

const water: AllData = {
  '2026-12-12': [
    { id: 'a', text: 'water 500ml', cat: 'water', time: '08:00', createdAt: 1 },
    { id: 'b', text: 'weight 60 kg', cat: 'weight', time: '07:00', createdAt: 2 },
  ],
};

describe('insights states', () => {
  it('says what to log when there is no data', async () => {
    await mount({}, 'insights');
    expect($('#insights-modal .ds-empty').textContent).toContain('water 250ml');
    expect($('#ins-chart-note').textContent).toContain('No water in 7 days');
    await act(async () => $('#tr-seg [value="stool"]').click());
    expect($('#tr-note').textContent).toBe('Log "stool" after you go.');
    await act(async () => $('#tr-seg [value="weight"]').click());
  });

  it('names the charts and shows no empty block with data', async () => {
    await mount(water, 'insights');
    expect($('#insights-modal .ds-empty')).toBeNull();
    expect($('#ins-chart').getAttribute('aria-label')).toBe('Water, last 7 days');
    expect($('#ins-heat').getAttribute('role')).toBe('group');
    expect($('#tr-box svg').getAttribute('role')).toBe('img');
    expect($('#tr-box svg').getAttribute('aria-label')).toContain('60 kg');
  });

  it('shows an empty week instead of zeros', async () => {
    await mount({}, 'weekly');
    expect($('#wk-modal .ds-empty')).not.toBeNull();
    expect($('#wk-modal .wks-grid')).toBeNull();
  });
});
