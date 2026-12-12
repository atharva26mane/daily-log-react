// GSAP (the animation library) comes in its own file, loaded right after the first screen
// (src/app/Screens.tsx), so the app's first file is smaller. Its animations all start from a tap or a change
// after that, so by then it is in; if not yet, the animation starts the moment it is.
import type { gsap as GsapType } from 'gsap';

export type Gsap = typeof GsapType;

let g: Gsap | null = null;
let file: Promise<Gsap> | null = null;

/** Start loading GSAP (once); resolves with it. */
export function loadGsap(): Promise<Gsap> {
  if (!file)
    file = import('gsap').then(
      (m) => (g = m.gsap),
      (e: unknown) => {
        file = null;
        throw e;
      },
    );
  return file;
}

/**
 * Run `fn` with GSAP: right away when it is loaded (the normal case), else as soon as it loads.
 * `orElse` runs instead if it cannot load (for example offline before it was ever stored).
 */
export function withGsap(fn: (gsap: Gsap) => void, orElse?: () => void): void {
  if (g) {
    fn(g);
    return;
  }
  loadGsap().then(fn, () => orElse?.());
}
