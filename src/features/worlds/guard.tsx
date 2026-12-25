// What keeps the living worlds from ever costing anyone their app (docs/worlds/BRIEF.md). This file comes with the
// app's first file, so it works even when no world could be loaded.
//   WorldGuard  around a world: anything that breaks in it (drawing, effects, files that did not load) shows the
//               previous design at once, with a short note and "Try again".
//   LookGuard   around the other screens and sheets: when one breaks in the new look, the app goes to the previous
//               design and draws that screen once more; if it still breaks, the new look was not the reason.
//   lazyWorld   React.lazy that loads a second time before giving up, and starts fresh after "Try again".
// Nothing here touches saved data or the alerts: only which design is drawn (body.ts `setLookCrashed`).
import { Component, lazy, type ComponentType, type ReactNode } from 'react';
import { redraw } from '../../app/actions';
import { lookCrashed, lookTries, readLook, setLookCrashed } from '../../app/body';
import { showToast } from '../../components/kit';

/** The second try comes after this. */
export const LOAD_RETRY_MS = 700;
/** A file that has not come after this counts as not loaded (a dead connection never answers). */
export const LOAD_LIMIT_MS = 8000;

/** The code of a screen could not be loaded: nothing is wrong with the screen itself. */
export class LoadError extends Error {
  name = 'LoadError';
}
export function isLoadError(e: unknown): boolean {
  const x = e as Error | null | undefined;
  return (
    x?.name === 'LoadError' ||
    /dynamically imported module|importing a module script failed|error loading dynamically/i.test(
      String(x?.message ?? ''),
    )
  );
}

/** Loads a file; if that fails, once more, then gives up. */
export async function loadTwice<T>(load: () => Promise<T>): Promise<T> {
  const once = () => {
    let t: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
      load(),
      new Promise<never>((_, no) => {
        t = setTimeout(() => no(new Error('took too long')), LOAD_LIMIT_MS);
      }),
    ]).finally(() => clearTimeout(t));
  };
  try {
    return await once();
  } catch {
    await new Promise((r) => setTimeout(r, LOAD_RETRY_MS));
    try {
      return await once();
    } catch (e) {
      throw new LoadError(String((e as Error)?.message ?? e));
    }
  }
}

/** React.lazy keeps a failed load for ever. This one loads again once the new look is turned back on. */
export function lazyWorld<P extends object>(load: () => Promise<{ default: ComponentType<P> }>): ComponentType<P> {
  let failedAt = -1;
  const make = () =>
    lazy(() =>
      loadTwice(load).catch((e) => {
        failedAt = lookTries();
        throw e;
      }),
    ) as unknown as ComponentType<P>;
  let L = make();
  return function LazyWorld(props: P) {
    if (failedAt >= 0 && failedAt !== lookTries()) {
      failedAt = -1;
      L = make();
    }
    return <L {...props} />;
  };
}

/** The previous design, now, until the app is opened again or the person taps Try again (also in Settings). */
function showPrevious(): void {
  if (lookCrashed()) return;
  setLookCrashed(true);
  try {
    redraw('look');
  } catch (e) {
    console.error(e);
  }
  // after this drawing round; not when the new look turned out to be fine after all (LookGuard)
  setTimeout(() => {
    if (!lookCrashed()) return;
    showToast('Something went wrong here. Showing the previous design', {
      action: 'Try again',
      duration: 8000,
      onAction: tryNewLook,
    });
  }, 0);
}
/** Back to the new look after a crash. */
export function tryNewLook(): void {
  setLookCrashed(false);
  redraw('look');
}

export class WorldGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error('world failed, showing the previous design', e);
    showPrevious();
  }
  render() {
    // the page above draws the previous design in the same moment, so this is never seen
    return this.state.failed ? <div className="wd-wait" /> : this.props.children;
  }
}

interface LookState {
  error: unknown;
  failed: boolean;
  giveUp: boolean;
}
export class LookGuard extends Component<{ children: ReactNode }, LookState> {
  state: LookState = { error: null, failed: false, giveUp: false };
  /** this guard switched the look */
  private switched = false;
  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true };
  }
  componentDidCatch(e: unknown) {
    if (readLook() === 'worlds' && !isLoadError(e)) {
      this.switched = true;
      this.setState({ error: null, failed: false });
      showPrevious();
      return;
    }
    // broken in the previous design as well: the look was not the reason, so the new one comes back
    if (this.switched && !isLoadError(e)) tryNewLook();
    this.setState({ giveUp: true });
  }
  render() {
    // for the guard above (LoadBoundary, CrashGuard), as before the new look
    if (this.state.giveUp) throw this.state.error;
    return this.state.failed ? null : this.props.children;
  }
}
