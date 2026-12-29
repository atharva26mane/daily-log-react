// Fixes: My plan redo, Skip's draft, first run on a slow network, welcome over typing, Back during the AI wait,
// one sleep entry per day.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cloud } from '../../src/app/cloud';
import { ui } from '../../src/app/ui';
import { aiClient } from '../../src/features/ai/world';
import { OnboardingLayer } from '../../src/features/onboarding';
import { WelcomeLayer } from '../../src/features/welcome';
import { finishOnboarding, onbDefaults, planView } from '../../src/lib/settings/onboarding';
import { KEYS } from '../../src/lib/storage/keys';
import { store } from '../../src/lib/storage/store';
import type { Settings } from '../../src/lib/storage/types';
import { mergeFrom } from '../../src/lib/sync/merge';
import { welcomeSave } from '../../src/lib/welcome';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = async (s: string) => act(async () => $(s).click());
async function mount(el: React.ReactElement) {
  const host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
  await act(async () => root!.render(el));
}
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic');
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = {};
});
afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  root = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const DONE: Settings = {
  onboarded: 'done',
  waterTarget: 4200,
  profile: { goals: ['water'], weight: 70, activity: 'light', extra: 'coffee' },
  catHidden: ['food', 'gudlax'],
  catCustom: [{ id: 'c_coffee1', name: 'Coffee', color: '#000', keywords: ['coffee'] }],
};

it('a redo with the same answers keeps the water goal, categories and words, with one Coffee', () => {
  const P = { ...onbDefaults(DONE), aiPlan: { food: true }, aiCats: [{ name: 'coffee', keywords: [] }] };
  expect(P.extra).toBe('coffee');
  expect(planView(P, DONE).water).toBe(4200);
  const out = finishOnboarding(DONE, P, {}, () => 0);
  expect(out.waterTarget).toBe(4200);
  expect(out.catHidden).toEqual(['food', 'gudlax']);
  expect(out.catCustom).toHaveLength(1);
  // a changed weight gives a new goal
  expect(finishOnboarding(DONE, { ...P, weight: 80 }, {}, () => 0).waterTarget).toBe(2750);
});

it('Skip for now clears the draft', async () => {
  await mount(<OnboardingLayer />);
  await act(async () => ui.open('onboarding', true));
  await click('#onb-next');
  await click('#onb-skipall');
  await act(async () => ui.open('onboarding', 'redo'));
  expect($('.onb-h').textContent).toContain('Welcome');
});

it('first run waits for a successful sync', async () => {
  vi.useFakeTimers();
  let changed = () => {};
  vi.resetModules();
  const fresh = await import('../../src/features/onboarding');
  const freshUi = (await import('../../src/app/ui')).ui;
  const freshCloud = (await import('../../src/app/cloud')).cloud;
  vi.spyOn(freshCloud, 'whenAuthed').mockImplementation((f) => f());
  vi.spyOn(freshCloud, 'subscribe').mockImplementation((f) => {
    changed = f;
    return () => true;
  });
  const act2 = (await import('react')).act;
  const r = (await import('react-dom/client')).createRoot(document.body.appendChild(document.createElement('div')));
  await act2(async () => r.render(<fresh.OnboardingLayer />));
  changed();
  expect(freshUi.isOpen('onboarding')).toBe(false);
  localStorage.setItem(KEYS.sync, '1');
  await act2(async () => {
    changed();
    vi.runAllTimers();
  });
  expect(freshUi.isOpen('onboarding')).toBe(true);
  await act2(async () => r.unmount());
});

it('Back during the AI wait is not undone by the answer', async () => {
  vi.spyOn(aiClient, 'hasAi').mockReturnValue(true);
  let answer: (v: string | null) => void = () => {};
  vi.spyOn(aiClient, 'generate').mockImplementation(() => new Promise((r) => (answer = r)));
  await mount(<OnboardingLayer />);
  await act(async () => ui.open('onboarding', true));
  for (let i = 0; i < 6; i++) await click('#onb-next');
  await click('#onb-back');
  const before = $('.onb-h').textContent;
  await act(async () => answer(null));
  expect($('.onb-h').textContent).toBe(before);
  expect(($('#onb-next') as HTMLButtonElement).disabled).toBe(false);
});

describe('welcome', () => {
  it('does not pop up over an open sheet', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 12, 7, 0));
    localStorage.setItem(KEYS.welcomeTest, '1');
    const gate = cloud.gate;
    cloud.gate = 'open';
    store.settings = { onboarded: 'done' };
    ui.open('add');
    await mount(<WelcomeLayer />);
    await act(async () => vi.advanceTimersByTime(800));
    expect($('#mw').hidden).toBe(true);
    ui.close('add');
    await act(async () => vi.advanceTimersByTime(60000));
    expect($('#mw').hidden).toBe(false);
    cloud.gate = gate;
  });

  it('two phones saving the same morning merge into one entry', () => {
    const a = welcomeSave({}, {}, { bed: '23:00', wake: '07:00' }, new Date(2026, 11, 12, 7, 0));
    const b = welcomeSave({}, {}, { bed: '23:00', wake: '07:00' }, new Date(2026, 11, 12, 7, 5));
    if (!a.ok || !b.ok) throw new Error('not saved');
    const m = mergeFrom(a, { data: b.data, settings: b.settings, updated_at: '' });
    expect(m.data['2026-12-12']).toHaveLength(1);
  });
});
