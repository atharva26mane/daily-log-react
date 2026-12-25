// jsdom render checks of the onboarding questionnaire (old #onb) and its new lib helpers.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ui } from '../../src/app/ui';
import { onToast } from '../../src/components/toast';
import { aiClient } from '../../src/features/ai/world';
import { firstRunCheck, OnboardingLayer } from '../../src/features/onboarding';
import { aiPlanRequest, clearAiPlan, onbDefaults, withAiPlan } from '../../src/lib/settings/onboarding';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let toasts: string[] = [];
let off: () => void;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const $$ = (s: string) => Array.from(document.querySelectorAll(s)) as HTMLElement[];
const click = async (s: string) => act(async () => $(s).click());
const next = () => click('#onb-next');

function setValue(el: HTMLInputElement | HTMLTextAreaElement, v: string, ev = 'input') {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, v);
  el.dispatchEvent(new Event(ev, { bubbles: true }));
}

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<OnboardingLayer />));
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('daily_log_look_v1', 'classic'); // these check the previous design
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = {};
  store.emit();
  toasts = [];
  off = onToast((m) => toasts.push(m));
});
afterEach(async () => {
  off();
  vi.restoreAllMocks();
  if (root) await act(async () => root.unmount());
  if (host) host.remove();
});

describe('onboarding lib additions', () => {
  it('builds the AI request and reads its answer', () => {
    const P = onbDefaults({});
    const req = aiPlanRequest({ ...P, extra: 'I drink "lots" of coffee' }) as {
      contents: { parts: { text: string }[] }[];
      generationConfig: { temperature: number; responseMimeType: string };
    };
    expect(req.contents[0].parts[0].text).toContain('In their own words: "I drink \'lots\' of coffee".');
    expect(req.generationConfig.temperature).toBe(0.3);
    expect(req.generationConfig.responseMimeType).toBe('application/json');
    const a = withAiPlan(
      clearAiPlan({ ...P, show: { food: false } }),
      JSON.stringify({ keep: ['Sleep'], categories: [{ name: 'Coffee', keywords: ['Coffee'] }] }),
    );
    expect(a.aiPlan).toMatchObject({ sleep: true, food: false });
    expect(a.aiCats).toEqual([{ name: 'Coffee', keywords: ['coffee'] }]);
    expect(a.show).toEqual({});
    const b = withAiPlan({ ...P, show: { food: false }, aiCats: [{ name: 'x', keywords: [] }] }, null);
    expect(b.aiPlan).toBeNull();
    expect(b.aiCats).toEqual([]);
    expect(b.show).toEqual({ food: false });
  });
});

describe('onboarding screen', () => {
  it('first run opens only for a new person; with data it marks "existing"', async () => {
    await mount();
    firstRunCheck();
    expect(ui.isOpen('onboarding')).toBe(true);
    await act(async () => ui.close('onboarding'));
    store.data = { '2026-12-12': [{ id: 'a', text: 'water 200ml', cat: 'water', time: '09:00', createdAt: 1 }] };
    firstRunCheck();
    expect(store.settings.onboarded).toBe('existing');
    expect(ui.isOpen('onboarding')).toBe(false);
    firstRunCheck();
    expect(ui.isOpen('onboarding')).toBe(false);
  });

  it('walks every step and saves the plan', async () => {
    await mount();
    expect($('#onb').hidden).toBe(true);
    await act(async () => ui.open('onboarding', true));
    expect($('#onb').hidden).toBe(false);
    expect(document.body.style.overflow).toBe('hidden');
    // welcome
    expect($('.onb-h').textContent).toBe("Welcome. Let's set up your log.");
    expect($$('#onb-dots i').map((i) => i.className)).toEqual(['on', '', '', '', '', '', '']);
    expect($('#onb-back').hidden).toBe(true);
    expect($('#onb-skip').hidden).toBe(true);
    expect($('#onb-next').textContent).toBe("Let's go");
    await act(async () => setValue($('#o-name') as HTMLInputElement, ' Atharva '));
    await next();
    // goals
    expect($('.onb-h').textContent).toBe('What do you want from this app?');
    expect($$('.onb-chip').length).toBe(8);
    await click('[data-g="water"]');
    await click('[data-g="gain"]');
    expect($('[data-g="gain"]').className).toBe('onb-chip on');
    expect($$('#onb-dots i').length).toBe(8);
    await next();
    // rank
    expect($('.onb-h').textContent).toBe('What matters most?');
    expect($$('#o-rank li').map((li) => li.textContent)).toEqual(['1💧 Drink more water⋮⋮', '2📈 Gain weight⋮⋮']);
    await next();
    // body
    expect($('#o-w-v').textContent).toBe('65 kg');
    await act(async () => setValue($('#o-w') as HTMLInputElement, '80'));
    expect($('#o-w-v').textContent).toBe('80 kg');
    await next();
    // activity
    await click('[data-a="active"]');
    expect($$('.onb-chip.on').map((c) => c.dataset.a)).toEqual(['active']);
    await next();
    // rhythm
    expect($$('.onb-time span').map((s) => s.textContent)).toEqual([
      'Wake up',
      'Breakfast',
      'Lunch',
      'Dinner',
      'Bedtime',
    ]);
    await act(async () => setValue($('[data-k="wake"]') as HTMLInputElement, '07:15', 'change'));
    await next();
    // extra (AI off)
    expect($('.onb-p').textContent).toContain('With AI switched on');
    await act(async () => setValue($('#o-extra') as HTMLTextAreaElement, 'coffee'));
    await next();
    // plan
    expect($('.onb-h').textContent).toBe('Your plan, Atharva');
    expect($('#onb-next').textContent).toBe('Start tracking');
    expect($('#onb-skipall').hidden).toBe(true);
    expect($('#p-wv').textContent).toBe('3250');
    expect($('.onb-row span').textContent).toBe('From your weight and activity');
    await click('#p-wp');
    expect($('#p-wv').textContent).toBe('3500');
    const names = $$('.onb-plan .onb-card:nth-child(2) .onb-row > span:first-child').map((s) => s.textContent);
    expect(names).toEqual([
      'Water',
      'Food',
      'Fibre',
      'Stool',
      'Medicines / supplements',
      'Symptoms',
      'Sleep',
      'Weight',
      'Notes',
    ]);
    expect(($('input[data-c="weight"]') as HTMLInputElement).checked).toBe(true);
    expect(($('input[data-c="sleep"]') as HTMLInputElement).checked).toBe(false);
    await click('input[data-c="sleep"]');
    await next();
    expect(ui.isOpen('onboarding')).toBe(false);
    expect(document.body.style.overflow).toBe('');
    expect(toasts).toEqual(['Your plan is ready']);
    const s = store.settings;
    expect(s.onboarded).toBe('done');
    expect(s.name).toBe('Atharva');
    expect(s.waterTarget).toBe(3500);
    expect(s.profile).toMatchObject({
      goals: ['water', 'gain'],
      weight: 80,
      activity: 'active',
      wake: '07:15',
      extra: 'coffee',
    });
    expect(s.catHidden).toEqual(['fibre', 'gudlax', 'stool', 'medicines', 'symptoms']);
  });

  it('Back, Skip and Skip all', async () => {
    await mount();
    await act(async () => ui.open('onboarding', 'redo'));
    await next();
    await click('#onb-skip');
    expect($('.onb-h').textContent).toBe('A little about you');
    await click('#onb-back');
    expect($('.onb-h').textContent).toBe('What do you want from this app?');
    await click('#onb-skipall');
    expect(ui.isOpen('onboarding')).toBe(false);
    expect(store.settings.onboarded).toBe('skipped');
  });

  it('with AI on, the extra step asks the AI and the plan shows its picks', async () => {
    vi.spyOn(aiClient, 'hasAi').mockReturnValue(true);
    let answer: (v: string | null) => void = () => {};
    const gen = vi.spyOn(aiClient, 'generate').mockImplementation(() => new Promise((r) => (answer = r)));
    await mount();
    await act(async () => ui.open('onboarding', true));
    for (let i = 0; i < 5; i++) await next();
    expect($('.onb-h').textContent).toBe('Anything else?');
    expect($('.onb-p').textContent).toContain('The AI builds your categories');
    await next();
    expect($('.onb-spin').textContent).toBe('Building your plan from your answers…');
    expect(($('#onb-next') as HTMLButtonElement).disabled).toBe(true);
    expect(gen).toHaveBeenCalledWith(expect.anything(), 20000);
    await act(async () => {
      answer(JSON.stringify({ keep: ['sleep'], categories: [{ name: 'Coffee', keywords: ['coffee', 'latte'] }] }));
    });
    expect($('.onb-h').textContent).toBe('Your plan');
    expect($$('.onb-card h4').map((h) => h.textContent)).toEqual([
      'DAILY WATER GOAL',
      'PICKED FOR YOU',
      'SUGGESTED FOR YOU',
      'MEALS',
    ]);
    expect($('.onb-row span').textContent).toBe('From your weight and activity');
    expect($$('input[data-c]').map((i) => i.dataset.c)).toEqual(['sleep', 'notes']);
    await next();
    const cc = store.settings.catCustom || [];
    expect(cc.length).toBe(1);
    expect(cc[0].name).toBe('Coffee');
    expect(cc[0].keywords).toEqual(['coffee', 'latte']);
  });
});
