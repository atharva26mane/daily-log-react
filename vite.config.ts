/// <reference types="vitest/config" />
import { defineConfig, type HtmlTagDescriptor, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Code splitting, in index.html:
 * - supabase-js (needed for sign-in on every start) gets a modulepreload, so it downloads alongside the
 *   app's first file instead of after it;
 * - every other split file gets a low-priority prefetch, so the browser fetches it when idle and the service
 *   worker (public/sw.js), which stores the files that index.html names, keeps all of them for offline starts,
 *   the same as when everything was one file.
 */
function splitFilesInHtml(): Plugin {
  let base = '/';
  return {
    name: 'daily-log-split-files',
    apply: 'build',
    configResolved(c) {
      base = c.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return html;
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
        const tags: HtmlTagDescriptor[] = [];
        for (const c of chunks) {
          if (c.isEntry || html.includes(c.fileName)) continue;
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
        return { html, tags };
      },
    },
  };
}

// Plain static build: Render serves dist/, the Android shell loads the same site.
export default defineConfig({
  plugins: [react(), splitFilesInHtml()],
  base: '/',
  // which build this is (the Android app compares it with update.json to see if a newer one exists)
  define: { __BUILD_ID__: JSON.stringify((process.env.GITHUB_SHA ?? 'dev').slice(0, 7)) },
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
