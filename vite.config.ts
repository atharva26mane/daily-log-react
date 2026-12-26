/// <reference types="vitest/config" />
import { defineConfig, type HtmlTagDescriptor, type Plugin, type Rollup } from 'vite';
import react from '@vitejs/plugin-react';
import { BOOT_CSS, bootScript, type WorldStarts } from './src/features/worlds/bootScript';
import { FIRST_ART } from './src/features/worlds/firstArt';
import { WORLD_IDS, type WorldId } from './src/lib/settings/look';

/**
 * Code splitting, in index.html:
 * - supabase-js (needed for sign-in on every start) gets a modulepreload, so it downloads alongside the
 *   app's first file instead of after it;
 * - every other split file gets a low-priority prefetch, so the browser fetches it when idle and the service
 *   worker (public/sw.js), which stores the files that index.html names, keeps all of them for offline starts,
 *   the same as when everything was one file;
 * - except the living worlds' own files: a small script (features/worlds/bootScript.ts) asks for the chosen world's
 *   code and first pictures only, and worlds.json lists every world's files so that the service worker can store
 *   the chosen one whole. With the previous design nothing of the worlds is fetched.
 */
const WORLD_CODE = /src\/features\/worlds\/(?:(index|water\/index)\.tsx|(?:bands\/|water\/scenes\/)?(\w+)(?:\/index)?\.tsx)$/;
const isWorld = (w: string | undefined): w is WorldId => (WORLD_IDS as readonly string[]).includes(w ?? '');

function splitFilesInHtml(): Plugin {
  let base = '/';
  type Bundle = Rollup.OutputBundle;
  /** What each world is made of, read from the finished build. */
  function worldFiles(bundle: Bundle) {
    const chunk = (f: string) => {
      const c = bundle[f];
      return c && c.type === 'chunk' ? c : null;
    };
    const chunks = Object.values(bundle).flatMap((c) => (c.type === 'chunk' ? [c] : []));
    /** a file and everything it needs before it can run */
    const closure = (files: string[], out = new Set<string>()): Set<string> => {
      for (const f of files) {
        if (out.has(f)) continue;
        out.add(f);
        closure(chunk(f)?.imports ?? [], out);
      }
      return out;
    };
    // where the worlds' lazy files start: 'home' = first screen, 'water' = its Water page; world '' = all worlds
    const roots = chunks.flatMap((c) => {
      const id = (c.facadeModuleId ?? '').replace(/\\/g, '/');
      const m = WORLD_CODE.exec(id);
      if (!m || (m[2] && !isWorld(m[2]))) return [];
      return [{ file: c.fileName, world: m[2] ?? '', water: id.includes('/worlds/water/') }];
    });
    const rootFiles = new Set(roots.map((r) => r.file));
    // what the rest of the app also needs is not the worlds' own
    const app = closure(chunks.filter((c) => (c.isEntry || c.isDynamicEntry) && !rootFiles.has(c.fileName)).map((c) => c.fileName));
    const own = (files: string[]) => [...closure(files)].filter((f) => !app.has(f));
    const pick = (w: string, water: boolean) =>
      own(roots.filter((r) => r.water === water && (!r.world || r.world === w)).map((r) => r.file));
    // pictures by the folder they come from (one picture used by two worlds is one file, listed for both)
    const art = Object.fromEntries(WORLD_IDS.map((w) => [w, new Map<string, string>()]));
    for (const f of Object.values(bundle)) {
      if (f.type !== 'asset') continue;
      for (const o of f.originalFileNames) {
        const m = /assets\/worlds\/(\w+)\/(\w+)\.\w+$/.exec(o.replace(/\\/g, '/'));
        if (m && isWorld(m[1])) art[m[1]].set(m[2], f.fileName);
      }
    }
    return { code: own([...rootFiles]), pick, art };
  }
  const url = (f: string) => base + f;
  return {
    name: 'daily-log-split-files',
    configResolved(c) {
      base = c.base;
    },
    generateBundle: {
      order: 'post',
      handler(_o, bundle) {
        const { code, art } = worldFiles(bundle);
        const source = JSON.stringify({
          code: code.map(url),
          art: Object.fromEntries(WORLD_IDS.map((w) => [w, [...art[w].values()].map(url)])),
        });
        this.emitFile({ type: 'asset', fileName: 'worlds.json', source });
      },
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        const boot = (starts?: WorldStarts): HtmlTagDescriptor[] => [
          { tag: 'style', children: BOOT_CSS, injectTo: 'head-prepend' },
          { tag: 'script', children: bootScript(starts), injectTo: 'head' },
        ];
        if (!bundle) return { html, tags: boot() };
        const chunks = Object.values(bundle).flatMap((c) => (c.type === 'chunk' ? [c] : []));
        const early = new Set<string>();
        const addEarly = (file: string) => {
          if (early.has(file)) return;
          early.add(file);
          const c = bundle[file];
          if (c && c.type === 'chunk') c.imports.forEach(addEarly);
        };
        chunks
          .filter((c) => !!c.facadeModuleId && /src\/lib\/supabase\/client\.ts$/.test(c.facadeModuleId))
          .forEach((c) => addEarly(c.fileName));
        const w = worldFiles(bundle);
        const held = new Set(w.code);
        const starts: WorldStarts = {};
        for (const id of WORLD_IDS) {
          const code = w.pick(id, false);
          starts[id] = {
            code: code.map(url),
            art: FIRST_ART[id].flatMap((n) => w.art[id].get(n) ?? []).map(url),
            later: w
              .pick(id, true)
              .filter((f) => !code.includes(f))
              .map(url),
          };
        }
        const tags: HtmlTagDescriptor[] = [];
        for (const c of chunks) {
          if (c.isEntry || held.has(c.fileName) || html.includes(c.fileName)) continue;
          tags.push({
            tag: 'link',
            attrs: {
              rel: early.has(c.fileName) ? 'modulepreload' : 'prefetch',
              crossorigin: true,
              href: base + c.fileName,
            },
            injectTo: 'head',
          });
        }
        // the modulepreload first, so it starts before the prefetches
        tags.sort((a, b) => Number(b.attrs?.rel === 'modulepreload') - Number(a.attrs?.rel === 'modulepreload'));
        // The app's CSS after the empty page: the browser paints the world's sky while the CSS is still on its way.
        // The app itself still waits for the CSS (a module script does), so nothing is ever seen without its styles.
        let css = '';
        html = html.replace(/\s*<link rel="stylesheet"[^>]*href="[^"]*assets\/[^>]*>/, (m) => ((css = m.trim()), ''));
        if (css) html = html.replace('<div id="root"></div>', '<div id="root"></div>\n    ' + css);
        // The app's first file starts right after the first painted frame (with the previous design: at once, as
        // before). Running it is the longest job of the start, and without this the sky would only show after it.
        html = html.replace(
          /<script type="module" crossorigin src="([^"]+)"><\/script>/,
          (_m, src: string) =>
            `<link rel="modulepreload" crossorigin href="${src}">\n    <script type="module">` +
            `const go=()=>import(${JSON.stringify(src)});` +
            `if(document.documentElement.classList.contains('wd-boot')&&!document.hidden)` +
            `await new Promise(r=>{requestAnimationFrame(()=>setTimeout(r));setTimeout(r,120)});` +
            `await go()</script>`,
        );
        return { html, tags: [...boot(starts), ...tags] };
      },
    },
  };
}

// Plain static build: Render serves dist/, the Android shell loads the same site.
export default defineConfig({
  plugins: [react(), splitFilesInHtml()],
  base: '/',
  // which build this is (the Android app compares it with update.json to see if a newer one exists)
  define: { __BUILD_ID__: JSON.stringify(process.env.DL_TEST_BUILD ? 'dev' : (process.env.GITHUB_SHA ?? 'dev').slice(0, 7)) },
  build: {
    target: 'es2020',
    sourcemap: true,
    // One CSS file, in the same order as before code splitting: a feature's CSS loaded later would come
    // after the rest and could win where it did not before (and Home's theme scoping reads it at start).
    cssCodeSplit: false,
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts', 'tests/unit/**/*.test.tsx'],
    globals: false,
  },
});
