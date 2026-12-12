import { afterEach, describe, expect, it } from 'vitest';
import { ui } from '../../src/app/ui';
import { loadGsap, withGsap } from '../../src/lib/lazyGsap';

// Code splitting: sheets asked to open while their code is loading wait for it (src/app/Screens.tsx).
describe('ui.holdOpens / releaseOpens', () => {
  afterEach(() => {
    ui.releaseOpens();
    ui.openNames().forEach((n) => ui.close(n));
  });

  it('opens normally when nothing is held', () => {
    ui.open('todos');
    expect(ui.isOpen('todos')).toBe(true);
  });

  it('keeps opens until release, then opens them in order with their argument', () => {
    ui.holdOpens();
    ui.open('todos');
    ui.open('snippets', 'tray');
    expect(ui.openNames()).toEqual([]);
    ui.releaseOpens();
    expect(ui.openNames()).toEqual(['todos', 'snippets']);
    expect(ui.arg('snippets')).toBe('tray');
  });

  it('a close while held drops that waiting open', () => {
    ui.holdOpens();
    ui.open('add');
    ui.open('ai');
    ui.close('add');
    ui.releaseOpens();
    expect(ui.openNames()).toEqual(['ai']);
  });

  it('release with nothing held changes nothing, and opens go straight through after it', () => {
    ui.releaseOpens();
    expect(ui.openNames()).toEqual([]);
    ui.holdOpens();
    ui.releaseOpens();
    ui.open('plans');
    expect(ui.isOpen('plans')).toBe(true);
  });
});

describe('withGsap', () => {
  it('runs after GSAP has loaded, then right away', async () => {
    const seen: string[] = [];
    const g = await loadGsap();
    expect(typeof g.to).toBe('function');
    withGsap((x) => seen.push(typeof x.fromTo));
    expect(seen).toEqual(['function']);
  });
});

describe('ui.sheetsIn', () => {
  it('resolves right away when nothing is held, else on release', async () => {
    await ui.sheetsIn();
    ui.holdOpens();
    let done = false;
    const p = ui.sheetsIn().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    ui.releaseOpens();
    await p;
    expect(done).toBe(true);
  });
});
