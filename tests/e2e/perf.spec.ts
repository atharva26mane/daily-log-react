import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { openSignedIn } from './helpers';
import { hasOld, NEW_URL, OLD_URL } from './parity';
import { seed } from './seed-todos-history';

// First load of the old app vs the new app, at 390 x 844, same seed, both signed in through the offline path.
// For each app, 3 runs; each run = a new browser context (cold: empty cache) and then a reload (warm).
// Measured in the page:
//   - navigation timing: domContentLoadedEventEnd and loadEventEnd (ms from navigation start)
//   - main screen visible: first animation frame where #tabbar has a size and is not display:none /
//     visibility:hidden (the same id on old and new), ms from navigation start. The old page has its tab bar in
//     its HTML from the start, under the full-screen "Opening your log" cover, so this is early for the old app.
//   - app open: first frame where that is true AND the sign-in cover (#auth-gate) is gone or display:none,
//     i.e. when a person can really see the main screen, on both apps
//   - transferred bytes: navigation transferSize + the sum of every resource's transferSize
// The medians go to test-results/parity/perf.json and perf.txt (copied to the parity-shots branch by CI).
// Only checks that the numbers exist: CI machines are noisy, and other spec files run in parallel workers.

const RUNS = 3;
const VIEWPORT = { width: 390, height: 844 };
const NOTE =
  'CDN (cdn.jsdelivr.net, unpkg.com, googletagmanager) and Supabase requests are blocked for BOTH apps, ' +
  'like shoot() does: the old app runs its offline path without the Supabase library, so its numbers leave out that download. ' +
  'The old app is served by python http.server (no compression), the new one by vite preview. ' +
  'Measured in GitHub Actions while other spec files run in parallel workers: compare old vs new, not absolute values.';

type Which = 'old' | 'new';
interface Sample {
  dcl: number;
  load: number;
  mainVisible: number;
  appOpen: number;
  bytes: number;
}

// The e2e tsconfig has no DOM types: the few browser APIs used inside page.evaluate.
interface Web {
  document: { getElementById(id: string): unknown };
  getComputedStyle(el: unknown): { display: string; visibility: string };
  requestAnimationFrame(f: () => void): void;
  performance: {
    now(): number;
    getEntriesByType(t: string): {
      domContentLoadedEventEnd?: number;
      loadEventEnd?: number;
      transferSize?: number;
    }[];
  };
  __mainVisibleAt?: number;
  __appOpenAt?: number;
}

/** Runs before any page script: records when #tabbar first shows, and when it shows with the sign-in cover gone. */
function watchMainScreen() {
  const w = globalThis as unknown as Web;
  const tick = () => {
    const el = w.document.getElementById('tabbar') as {
      getBoundingClientRect(): { width: number; height: number };
    } | null;
    if (el) {
      const r = el.getBoundingClientRect();
      const cs = w.getComputedStyle(el);
      if (r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden') {
        if (w.__mainVisibleAt === undefined) w.__mainVisibleAt = w.performance.now();
        const gate = w.document.getElementById('auth-gate');
        if (!gate || w.getComputedStyle(gate).display === 'none') {
          w.__appOpenAt = w.performance.now();
          return;
        }
      }
    }
    w.requestAnimationFrame(tick);
  };
  w.requestAnimationFrame(tick);
  try {
    const W = globalThis as unknown as { __lt: number[][]; PerformanceObserver: new (f: (l: { getEntries(): { startTime: number; duration: number }[] }) => void) => { observe(o: unknown): void } };
    W.__lt = [];
    new W.PerformanceObserver((l) => l.getEntries().forEach((e) => W.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
  } catch {
    /* ignore */
  }
}

async function measure(page: Page): Promise<Sample> {
  await expect(page.locator('#tabbar')).toBeVisible({ timeout: 20000 });
  await page.waitForFunction(() => {
    const w = globalThis as unknown as Web;
    const nav = w.performance.getEntriesByType('navigation')[0];
    return !!nav && (nav.loadEventEnd || 0) > 0 && typeof w.__appOpenAt === 'number';
  });
  // let late resources finish so transferSize is counted
  await page.waitForTimeout(500);
  const dbg = await page.evaluate(() => {
    const g = globalThis as unknown as { __lt?: number[][]; performance: { getEntriesByType(t: string): { name: string; startTime: number; duration: number }[] } };
    const marks = g.performance.getEntriesByType('mark').map((m) => m.name + '@' + Math.round(m.startTime));
    const res = g.performance.getEntriesByType('resource').map((r) => r.name.split('/').pop() + '@' + Math.round(r.startTime) + '+' + Math.round(r.duration));
    return 'marks ' + marks.join(' ') + ' | longtasks ' + JSON.stringify(g.__lt || []) + ' | res ' + res.join(' ');
  });
  console.log('PERF-DEBUG ' + page.url() + ' ' + dbg);
  return page.evaluate(() => {
    const w = globalThis as unknown as Web;
    const nav = w.performance.getEntriesByType('navigation')[0];
    const res = w.performance.getEntriesByType('resource');
    const bytes = (nav.transferSize || 0) + res.reduce((s, r) => s + (r.transferSize || 0), 0);
    return {
      dcl: Math.round(nav.domContentLoadedEventEnd || 0),
      load: Math.round(nav.loadEventEnd || 0),
      mainVisible: Math.round(w.__mainVisibleAt || 0),
      appOpen: Math.round(w.__appOpenAt || 0),
      bytes,
    };
  });
}

async function run(browser: Browser, which: Which): Promise<{ cold: Sample; warm: Sample }> {
  const ctx = await browser.newContext({ viewport: VIEWPORT, serviceWorkers: 'block' });
  try {
    const page = await ctx.newPage();
    await page.route(/cdn\.jsdelivr\.net|unpkg\.com|googletagmanager/, (r) => r.abort());
    await page.addInitScript(watchMainScreen);
    await openSignedIn(page, seed(), which === 'old' ? OLD_URL : NEW_URL);
    const cold = await measure(page);
    await page.reload();
    const warm = await measure(page);
    return { cold, warm };
  } finally {
    await ctx.close();
  }
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}
function medians(samples: Sample[]): Sample {
  return {
    dcl: median(samples.map((s) => s.dcl)),
    load: median(samples.map((s) => s.load)),
    mainVisible: median(samples.map((s) => s.mainVisible)),
    appOpen: median(samples.map((s) => s.appOpen)),
    bytes: median(samples.map((s) => s.bytes)),
  };
}

test('perf: first load, old vs new (cold and warm, medians of 3)', async ({ browser }) => {
  test.skip(!hasOld, 'old app not fetched');
  test.setTimeout(240_000);

  const all: Record<Which, { cold: Sample[]; warm: Sample[] }> = {
    old: { cold: [], warm: [] },
    new: { cold: [], warm: [] },
  };
  // alternate old and new so a slow moment of the CI machine hits both
  for (let i = 0; i < RUNS; i++) {
    for (const which of ['old', 'new'] as const) {
      const r = await run(browser, which);
      all[which].cold.push(r.cold);
      all[which].warm.push(r.warm);
    }
  }

  const result = {
    viewport: VIEWPORT,
    runs: RUNS,
    units: { dcl: 'ms', load: 'ms', mainVisible: 'ms', appOpen: 'ms', bytes: 'bytes' },
    note: NOTE,
    median: {
      old: { cold: medians(all.old.cold), warm: medians(all.old.warm) },
      new: { cold: medians(all.new.cold), warm: medians(all.new.warm) },
    },
    samples: all,
  };

  const lines = [
    'First load, old vs new (medians of ' + RUNS + ' runs, 390x844)',
    'app  kind  domContentLoaded  load  mainVisible  appOpen  bytes',
  ];
  for (const which of ['old', 'new'] as const) {
    for (const kind of ['cold', 'warm'] as const) {
      const m = result.median[which][kind];
      lines.push(`${which}  ${kind}  ${m.dcl} ms  ${m.load} ms  ${m.mainVisible} ms  ${m.appOpen} ms  ${m.bytes} B`);
    }
  }
  lines.push('', 'Note: ' + NOTE);
  const text = lines.join('\n');

  mkdirSync('test-results/parity', { recursive: true });
  writeFileSync('test-results/parity/perf.json', JSON.stringify(result, null, 2) + '\n');
  writeFileSync('test-results/parity/perf.txt', text + '\n');
  console.log(text);

  for (const which of ['old', 'new'] as const) {
    for (const kind of ['cold', 'warm'] as const) {
      const m = result.median[which][kind];
      for (const v of [m.dcl, m.load, m.mainVisible, m.appOpen, m.bytes]) {
        expect(Number.isFinite(v), `${which} ${kind} number`).toBe(true);
      }
      expect(m.load, `${which} ${kind} load`).toBeGreaterThan(0);
      expect(m.mainVisible, `${which} ${kind} main screen`).toBeGreaterThan(0);
      expect(m.appOpen, `${which} ${kind} app open`).toBeGreaterThan(0);
    }
  }
});
