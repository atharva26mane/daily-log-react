// Onboarding and welcome states: step number, answers kept after closing, Skip for now, no sideways scroll.
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ui } from '../../src/app/ui';
import { OnboardingLayer } from '../../src/features/onboarding';
import { store } from '../../src/lib/storage/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const click = async (s: string) => act(async () => $(s).click());

async function mount() {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<OnboardingLayer />));
  await act(async () => ui.open('onboarding', true));
}
async function unmount() {
  await act(async () => root.unmount());
  host.remove();
}

beforeEach(() => {
  localStorage.clear();
  ui.openNames().forEach((n) => ui.close(n));
  store.data = {};
  store.settings = {};
  store.emit();
});
afterEach(unmount);

describe('onboarding states', () => {
  it('shows the step number and keeps the place after closing', async () => {
    await mount();
    expect($('.onb-count').textContent).toMatch(/^Step 1 of \d$/);
    expect($('#onb-skipall').textContent).toBe('Skip for now');
    await click('#onb-next');
    await click('[data-g="sleep"]');
    await unmount();
    ui.close('onboarding');
    await mount();
    expect($('.onb-count').textContent).toMatch(/^Step 2 of/);
    expect($('[data-g="sleep"]').className).toContain('on');
  });
});

describe('welcome', () => {
  it('never scrolls sideways', () => {
    expect(readFileSync('src/features/welcome/welcome.css', 'utf8')).toMatch(/\.mw \{[^}]*overflow-x: hidden;/);
  });
});
