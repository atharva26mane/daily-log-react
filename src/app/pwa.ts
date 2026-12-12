// Registers the service worker (public/sw.js) so the site opens offline and can show web-push alerts.
// Ports the old initPWA (old index.html ~5812-5832).
// Differences on purpose (see MIGRATION_NOTES.md): never in the Android app (the APK bundles the site),
// never in `npm run dev` (cached files would hide your edits). `vite preview` and the real site register it.
import { isNative } from '../lib/native/platform';

/** Register only on the website, outside dev, over http(s), in a browser that has service workers. */
export function shouldRegisterSW(o: { native: boolean; dev: boolean; protocol: string; hasSW: boolean }): boolean {
  return !o.native && !o.dev && o.hasSW && o.protocol.startsWith('http');
}

/** What initPWA touches; the real page by default, a fake in tests. */
export interface PwaEnv {
  sw: ServiceWorkerContainer;
  doc: Document;
  reload: () => void;
}

/**
 * Old initPWA body: register ./sw.js, check for a new version on start and each time the app shows again.
 * When a new worker takes over (and one was in charge before), reload the page; if a sheet is open,
 * wait until the app is hidden so nothing the user is typing is lost.
 */
export function initPWA(env: PwaEnv): void {
  const { sw, doc } = env;
  const hadCtl = !!sw.controller;
  let reloaded = false;
  let pending = false;
  const doReload = () => {
    if (reloaded) return;
    reloaded = true;
    env.reload();
  };
  sw.addEventListener('controllerchange', () => {
    if (!hadCtl) return; // first install: nothing old on screen
    if (doc.querySelector('.overlay.open')) {
      pending = true;
      return;
    }
    doReload();
  });
  doc.addEventListener('visibilitychange', () => {
    if (pending && doc.hidden) doReload();
  });
  sw.register('./sw.js')
    .then((reg) => {
      reg.update().catch(() => {});
      doc.addEventListener('visibilitychange', () => {
        if (!doc.hidden) reg.update().catch(() => {});
      });
    })
    .catch(() => {});
}

/** Called once from main.tsx. */
export function startPWA(): void {
  try {
    const ok = shouldRegisterSW({
      native: isNative(),
      dev: import.meta.env.DEV,
      protocol: location.protocol,
      hasSW: 'serviceWorker' in navigator,
    });
    if (ok) initPWA({ sw: navigator.serviceWorker, doc: document, reload: () => location.reload() });
  } catch {
    /* ignore, like the old `try { initPWA(); } catch (e) {}` */
  }
}
