// Service worker, manifest and registration (FEATURES sections 35, 36, 37).
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { initPWA, shouldRegisterSW, type PwaEnv } from '../../src/app/pwa';
import { SW_CACHE, targetFor, type PushPayload } from '../../src/lib/pwa/swTarget';

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const swText = read('public/sw.js');

/** The targetFor function inside public/sw.js, turned into a real function. */
function swTargetFor(): (d: PushPayload) => string {
  const m = /function targetFor\(d\) \{[\s\S]*?\n\}\n/.exec(swText);
  if (!m) throw new Error('targetFor not found in public/sw.js');
  return new Function(m[0] + '\nreturn targetFor;')() as (d: PushPayload) => string;
}

const CASES: [PushPayload, string][] = [
  [{ tag: 'water' }, 'water'],
  [{ tag: 'bottle' }, 'water'],
  [{ tag: 'todo-am' }, 'todo'],
  [{ tag: 'todo' }, 'todo'],
  [{ tag: 't123' }, 'todo'],
  [{ tag: 'tmj3k' }, ''],
  [{ tag: 'c5' }, 'reminders'],
  [{ tag: 'cmj3k' }, ''],
  [{ tag: 'lb' }, 'leaderboard'],
  [{ tag: 'lb-weekly' }, 'leaderboard'],
  [{ tag: 'test' }, ''],
  [{ tag: 'water', go: 'snippets' }, 'snippets'],
  [{ go: 'chat' }, 'chat'],
  [{}, ''],
  [{ tag: null }, ''],
  [{ tag: 42 }, ''],
  [{ tag: 5, go: '' }, ''],
];

describe('targetFor (where a push alert opens)', () => {
  it.each(CASES)('%j -> %j', (d, want) => {
    expect(targetFor(d)).toBe(want);
  });
  it('public/sw.js has the same targetFor as src/lib/pwa/swTarget.ts', () => {
    const sw = swTargetFor();
    for (const [d] of CASES) expect(sw(d)).toBe(targetFor(d));
  });
});

describe('public/sw.js', () => {
  it('uses the new cache name and default title', () => {
    expect(swText).toContain(`const CACHE = '${SW_CACHE}';`);
    expect(SW_CACHE).toBe('daily-log-next-v1');
    expect(swText).toContain("d.title || 'Daily Log Next'");
    expect(swText).not.toContain('daily-log-v63');
  });
  it('precaches files that exist in public/ (and no gsap files)', () => {
    const m = /const FILES = (\[[^\]]*\]);/.exec(swText);
    expect(m).not.toBeNull();
    const files = JSON.parse(m![1].replace(/'/g, '"')) as string[];
    expect(files.slice(0, 2)).toEqual(['./', './index.html']);
    for (const f of [
      './manifest.webmanifest',
      './icon-192.png',
      './icon-512.png',
      './badge-96.png',
      './tree-cherry.webp',
    ])
      expect(files).toContain(f);
    expect(files.join(' ')).not.toMatch(/gsap|ScrollTrigger/);
    for (const f of files.slice(1)) {
      if (f === './index.html') continue; // made by the build from ./index.html at the root
      expect(existsSync(join(root, 'public', f))).toBe(true);
    }
  });
  it('on install also precaches the built /assets/ files that index.html names', async () => {
    const m = /function builtFiles\(c\) \{[\s\S]*?\n\}\n/.exec(swText);
    expect(m).not.toBeNull();
    const builtFiles = new Function(m![0] + '\nreturn builtFiles;')() as (c: unknown) => Promise<string[]>;
    const html =
      '<script type="module" crossorigin src="/assets/index-AB12.js"></script>' +
      '<link rel="stylesheet" crossorigin href="/assets/index-CD34.css">' +
      '<link rel="icon" href="/favicon-32.png" />';
    const cache = (body: string | null) => ({
      match: async () => (body === null ? undefined : { text: async () => body }),
    });
    expect(await builtFiles(cache(html))).toEqual(['/assets/index-AB12.js', '/assets/index-CD34.css']);
    expect(await builtFiles(cache(null))).toEqual([]);
    expect(await builtFiles({ match: async () => Promise.reject(new Error('x')) })).toEqual([]);
  });
  it('only handles same-site GET and Google Fonts, and updates at once', () => {
    expect(swText).toContain("if (req.method !== 'GET') return;");
    expect(swText).toContain("url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'");
    expect(swText).toContain('if (!sameSite && !fonts) return;');
    expect(swText).toContain("caches.match('./index.html')");
    expect(swText).toContain('self.skipWaiting()');
    expect(swText).toContain('self.clients.claim()');
    expect(swText).toContain("c.postMessage({ type: 'go', go })");
    expect(swText).toContain("self.clients.openWindow(go ? './?go=' + encodeURIComponent(go) : './')");
    expect(swText).toContain("icon: 'icon-192.png', badge: 'badge-96.png'");
  });
});

describe('public/manifest.webmanifest', () => {
  const m = JSON.parse(read('public/manifest.webmanifest'));
  it('has the new name and the old settings', () => {
    expect(m.name).toBe('Daily Log Next');
    expect(m.short_name).toBe('Daily Log Next');
    expect(m.start_url).toBe('./');
    expect(m.scope).toBe('./');
    expect(m.id).toBe('./');
    expect(m.display).toBe('standalone');
    expect(m.background_color).toBe('#C6F5DA');
    expect(m.theme_color).toBe('#C6F5DA');
    expect(m.launch_handler).toEqual({ client_mode: ['navigate-existing', 'auto'] });
  });
  it('has the 192/512 icons in any and maskable, and they exist', () => {
    const icons = m.icons as { src: string; sizes: string; purpose: string }[];
    expect(icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '192x192 maskable',
      '512x512 maskable',
    ]);
    for (const i of icons) expect(existsSync(join(root, 'public', i.src))).toBe(true);
  });
  it('has the 4 home-screen shortcuts', () => {
    const s = m.shortcuts as { name: string; url: string }[];
    expect(s.map((x) => [x.name, x.url])).toEqual([
      ['To-do', './?go=todo'],
      ['Snippets', './?go=snippets'],
      ['Leaderboard', './?go=leaderboard'],
      ['Talk to AI', './?go=chat'],
    ]);
  });
  it('is linked from index.html with the icons', () => {
    const html = read('index.html');
    expect(html).toContain('<link id="pwa-manifest" rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('href="/favicon-32.png"');
  });
});

describe('shouldRegisterSW', () => {
  const base = { native: false, dev: false, protocol: 'https:', hasSW: true };
  it('registers on the website (http and https)', () => {
    expect(shouldRegisterSW(base)).toBe(true);
    expect(shouldRegisterSW({ ...base, protocol: 'http:' })).toBe(true);
  });
  it('does not register in the Android app, in dev, from a file, or without service workers', () => {
    expect(shouldRegisterSW({ ...base, native: true })).toBe(false);
    expect(shouldRegisterSW({ ...base, dev: true })).toBe(false);
    expect(shouldRegisterSW({ ...base, protocol: 'file:' })).toBe(false);
    expect(shouldRegisterSW({ ...base, hasSW: false })).toBe(false);
  });
});

describe('initPWA', () => {
  function setup(opts: { controller: boolean; overlayOpen?: boolean }) {
    const swTarget = new EventTarget();
    const update = vi.fn(() => Promise.resolve());
    const register = vi.fn(() => Promise.resolve({ update }));
    const sw = Object.assign(swTarget, {
      controller: opts.controller ? {} : null,
      register,
    }) as unknown as ServiceWorkerContainer;
    let hidden = false;
    const docTarget = new EventTarget();
    // a getter (not Object.assign, which would copy today's value only)
    Object.defineProperty(docTarget, 'hidden', { get: () => hidden });
    const doc = Object.assign(docTarget, {
      querySelector: (sel: string) => (sel === '.overlay.open' && opts.overlayOpen ? {} : null),
    }) as unknown as Document;
    const reload = vi.fn();
    const env: PwaEnv = { sw, doc, reload };
    initPWA(env);
    const setHidden = (h: boolean) => {
      hidden = h;
      doc.dispatchEvent(new Event('visibilitychange'));
    };
    return { sw, register, update, reload, setHidden };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('registers ./sw.js and checks for updates on start and when shown again', async () => {
    const t = setup({ controller: true });
    expect(t.register).toHaveBeenCalledWith('./sw.js');
    await flush();
    expect(t.update).toHaveBeenCalledTimes(1);
    t.setHidden(true);
    expect(t.update).toHaveBeenCalledTimes(1);
    t.setHidden(false);
    expect(t.update).toHaveBeenCalledTimes(2);
  });
  it('reloads once when a new worker takes over and there was one before', () => {
    const t = setup({ controller: true });
    t.sw.dispatchEvent(new Event('controllerchange'));
    t.sw.dispatchEvent(new Event('controllerchange'));
    expect(t.reload).toHaveBeenCalledTimes(1);
  });
  it('does not reload on the first install', () => {
    const t = setup({ controller: false });
    t.sw.dispatchEvent(new Event('controllerchange'));
    expect(t.reload).not.toHaveBeenCalled();
  });
  it('waits until the app is hidden when a sheet is open', () => {
    const t = setup({ controller: true, overlayOpen: true });
    t.sw.dispatchEvent(new Event('controllerchange'));
    expect(t.reload).not.toHaveBeenCalled();
    t.setHidden(false);
    expect(t.reload).not.toHaveBeenCalled();
    t.setHidden(true);
    expect(t.reload).toHaveBeenCalledTimes(1);
  });
  it('a failed register is ignored', async () => {
    const swTarget = new EventTarget();
    const sw = Object.assign(swTarget, {
      controller: null,
      register: vi.fn(() => Promise.reject(new Error('no'))),
    }) as unknown as ServiceWorkerContainer;
    expect(() => initPWA({ sw, doc: document, reload: vi.fn() })).not.toThrow();
    await flush();
  });
});
