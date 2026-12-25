// jsdom render checks of the Forest sheet (old #fr-modal / drawForest) and the badge celebrate hook.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { ForestLayer } from '../../src/features/forest';
import { BADGE_EVENT } from '../../src/features/insights';
import { waterState } from '../../src/features/water/state';
import { store } from '../../src/lib/storage/store';
import type { AllData } from '../../src/lib/storage/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date('2026-12-12T10:18:00');
let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];

const water = (k: string, ml: number) => ({
  id: k + ml,
  text: 'water ' + ml + 'ml',
  cat: 'water',
  time: '09:00',
  createdAt: 1,
});
function seed() {
  const data: AllData = {
    '2026-12-08': [water('2026-12-08', 2500)],
    '2026-12-09': [water('2026-12-09', 1600)],
    '2026-12-10': [water('2026-12-10', 2600)],
    '2026-12-11': [water('2026-12-11', 2500)],
    '2026-12-12': [water('2026-12-12', 1000)],
  };
  store.data = data;
  store.settings = { waterTarget: 2500 };
  store.emit();
}
async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<ForestLayer />));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((n) => ui.close(n));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe('forest sheet', () => {
  it('shows the stats, badges, 8 x 7 scene with today picked, legend and note', async () => {
    seed();
    await mount();
    await act(async () => ui.open('todos'));
    await act(async () => ui.open('forest'));
    expect(ui.isOpen('todos')).toBe(false);
    expect($('#fr-modal').classList.contains('open')).toBe(true);
    expect($('#fr-modal .sheet').className).toBe('sheet settings-sheet r5-sheet');
    expect($('#fr-modal .sheet').getAttribute('aria-label')).toBe('Your forest');
    expect($('#fr-body .sheet-title').textContent).toBe('Your forest');
    expect($$('.fr-stats > div').map((d) => d.textContent)).toEqual(['3trees', '2day streak', '2best streak']);
    expect($('.bd-row .bd-h').textContent).toBe('Badges');
    const cells = $$('.fr-c');
    expect(cells.length).toBe(56);
    const today = $('.fr-c[data-k="2026-12-12"]');
    expect(today.getAttribute('class')).toBe('fr-c sel today');
    expect(today.getAttribute('aria-label')).toBe('Sat 12 Dec: 1,000 ml, growing now');
    expect(today.querySelector('ellipse[stroke="#b4532a"]')).not.toBeNull();
    // the front row is this week, Monday first
    expect(cells.slice(49).map((c) => c.dataset.k)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      '2026-12-12',
      '2026-12-13',
    ]);
    expect($('.fr-cap').textContent).toBe('Sat 12 Dec: 1,000 ml. Today. Your tree grows as you drink.');
    expect($$('.fr-legend span').map((s) => s.textContent)).toEqual(['Goal reached', 'Close (60%+)', 'Dry day']);
    expect($('#fr-body .r5-note').textContent).toContain('Every day you reach your water goal');
  });

  it('tapping a day moves the ring and the caption; Done closes', async () => {
    seed();
    await mount();
    await act(async () => ui.open('forest'));
    await act(async () => {
      $('.fr-c[data-k="2026-12-09"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect($('.fr-cap').textContent).toBe('Wed 9 Dec: 1,600 ml. Close, a young tree.');
    expect($('.fr-c[data-k="2026-12-09"]').getAttribute('class')).toBe('fr-c sel');
    expect($('.fr-c[data-k="2026-12-12"]').getAttribute('class')).toBe('fr-c today');
    await act(async () => {
      $('.fr-c[data-k="2026-12-13"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect($('.fr-cap').textContent).toBe('Sun 13 Dec: not here yet.');
    await act(async () => {
      $('.fr-c[data-k="2026-12-01"]').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect($('.fr-cap').textContent).toBe('Tue 1 Dec: before you started.');
    await act(async () => $('[data-fr="close"]').click());
    expect(ui.isOpen('forest')).toBe(false);
  });

  it('a badge earned makes the crab happy (old __forest.celebrate)', async () => {
    seed();
    await mount();
    waterState.celebUntil = 0;
    await act(async () => {
      window.dispatchEvent(new CustomEvent(BADGE_EVENT, { detail: { ids: ['first'] } }));
    });
    expect(waterState.celebUntil).toBe(NOW.getTime() + 5000);
  });
});
