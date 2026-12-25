// Files of the living worlds outside a tap:
//   - offline: once the app is open, tells the service worker which world is chosen, so that world is stored whole
//     (public/sw.js). Again when another world is chosen. Nothing with the previous design, nothing in the Android app
//     (all files are in the app there).
//   - a picture that does not load leaves the coloured scene behind it, never a broken-picture sign, and is tried
//     again when the internet is back.
//   - the colours around the page (browser bar, the sky while a scene loads) follow the chosen world.
import { SKY, skyCss } from '../features/worlds/sky';
import { heroPart } from '../lib/home/hero';
import { isNative } from '../lib/native/platform';
import { worldOf, type WorldId } from '../lib/settings/look';
import { KEYS } from '../lib/storage/keys';
import { lsGet } from '../lib/storage/local';
import { store } from '../lib/storage/store';
import { readLook } from './body';

/** After the first screen, so storing never slows the start. */
export const STORE_AFTER_MS = 2500;

const chosen = (): WorldId | null => (readLook() === 'worlds' ? worldOf(lsGet(KEYS.theme)) : null);

let barBefore: string | null = null;
function paintAround(w: WorldId | null): void {
  const h = document.documentElement;
  const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!w) {
    h.style.removeProperty('--wd-sky');
    if (bar && barBefore) bar.content = barBefore;
    return;
  }
  const part = heroPart(new Date());
  h.style.setProperty('--wd-sky', skyCss(w, part));
  if (bar) {
    barBefore ??= bar.dataset.was || bar.content;
    bar.content = SKY[w][part].stops[0];
  }
}

/** A picture of the scenery that failed: out of sight, and once more when the internet is back. */
function onPictureError(e: Event): void {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.src.includes('/assets/')) return;
  if (!img.closest('.wd, .wband, [data-look="worlds"] .wd-water')) return;
  img.style.visibility = 'hidden';
  window.addEventListener(
    'online',
    () => {
      if (!img.isConnected) return;
      img.addEventListener('load', () => (img.style.visibility = ''), { once: true });
      const src = img.src;
      img.src = '';
      img.src = src;
    },
    { once: true },
  );
}

/** Once, when the first screen is up. Returns the stop function. */
export function startWorldFiles(): () => void {
  let told: WorldId | null = null;
  let t: ReturnType<typeof setTimeout> | undefined;
  const tell = () => {
    const w = chosen();
    if (!w || w === told || isNative() || !navigator.serviceWorker) return;
    told = w;
    navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: 'world', id: w })).catch(() => {});
  };
  const check = () => {
    const w = chosen();
    paintAround(w);
    if (!w || w === told) return;
    clearTimeout(t);
    t = setTimeout(tell, STORE_AFTER_MS);
  };
  check();
  document.documentElement.classList.remove('wd-boot');
  document.addEventListener('error', onPictureError, true);
  const off = store.subscribe(check);
  return () => {
    off();
    clearTimeout(t);
    document.removeEventListener('error', onPictureError, true);
  };
}
