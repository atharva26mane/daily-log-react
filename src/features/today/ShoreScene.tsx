// The 3D shore on Home (Forest theme only), a short strip under the week strip. The sea rises with today's water,
// seven shells stand for the last seven days (tap one: History opens that day), a crab digs up and dances.
// three.js is loaded only when this strip is on screen, so the app starts as fast as before.
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { ui } from '../../app/ui';
import { useStore } from '../../app/useStore';
import { store } from '../../lib/storage/store';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import { getTodayKey } from '../../lib/time/day';
import { shells, tide } from '../../lib/water/tank';
import { reducedMotion } from './homeBus';
import type { ShoreHandle } from './shore3d/scene';

const HEIGHT = 250;
const GONE = Symbol('gone');

/** Resolves when the browser has nothing more urgent to do (at the latest 2.5 s from now). */
function whenQuiet(): Promise<void> {
  return new Promise((r) => {
    const idle = () =>
      typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(() => r(), { timeout: 1500 }) : r();
    setTimeout(idle, 1000);
  });
}

/** Something lies over Home, so the shore cannot be seen. */
function covered(): boolean {
  const c = document.body.classList;
  return ui.openNames().length > 0 || c.contains('ck-open') || c.contains('mw-open') || c.contains('auth-open');
}

/** The shore must never take Home down: any error inside it shows a short message in its place. */
class ShoreGuard extends Component<{ children: ReactNode }, { msg: string }> {
  state = { msg: '' };
  static getDerivedStateFromError(e: unknown) {
    return { msg: String((e as Error)?.message ?? e).slice(0, 120) || 'unknown error' };
  }
  render() {
    if (this.state.msg)
      return (
        <section className="hx-shore hx-shore-off" aria-label="Your week on the shore">
          The shore stopped: {this.state.msg}
        </section>
      );
    return this.props.children;
  }
}

export function ShoreScene(props: { onPick: (dayKey: string) => void }) {
  return (
    <ShoreGuard>
      <ShoreInner {...props} />
    </ShoreGuard>
  );
}

function ShoreInner({ onPick }: { onPick: (dayKey: string) => void }) {
  useStore();
  const host = useRef<HTMLDivElement>(null);
  const handle = useRef<ShoreHandle | null>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [failed, setFailed] = useState('');
  const [forcePlay, setForcePlay] = useState(false);
  const [ready, setReady] = useState(false);
  // goes up when the phone took the 3D away (often after a long time in the background): the scene is built again
  const [round, setRound] = useState(0);

  const todayKey = getTodayKey();
  const list = shells(store.data, todayKey, todayKey, store.waterTarget);
  const water = list[list.length - 1]?.water ?? 0;
  const frac = tide(water, store.waterTarget) / 100;
  const calm = reducedMotion();
  const animated = lsGet(KEYS.shoreAnim) !== 'off' && (!calm || forcePlay);

  // keep the latest values where the scene loop can reach them
  const live = useRef({ list, frac, animated });
  live.current = { list, frac, animated };

  // build the scene once (and again when the day rolls over, because the shells are named by day)
  const names = list.map((s) => s.day).join(',');
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let dead = false;
    setReady(false);
    // after the first screen has settled: starting 3D is heavy work and would hold up the first taps
    void whenQuiet()
      .then(() => (dead ? Promise.reject(GONE) : import('./shore3d/scene')))
      .then(({ mountShore }) => {
        if (dead) return;
        const h = mountShore(el, {
          height: HEIGHT,
          days: names.split(',').map((label) => ({ label })),
          animated: live.current.animated,
          onPick: (i) => {
            const s = live.current.list[i];
            if (s) pick.current(s.key);
          },
          onFail: () => setFailed('This phone could not start 3D graphics (WebGL).'),
          onError: (m) => setFailed('The shore stopped: ' + m),
          covered,
        });
        handle.current = h;
        if (h) {
          setReady(true);
          const cv = el.querySelector('canvas');
          cv?.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            if (dead) return;
            if (round < 3) setRound(round + 1);
            else setFailed('The phone stopped the 3D graphics (context lost).');
          });
          if (cv && (cv.width === 0 || cv.height === 0)) setFailed('The shore has no size on this screen.');
          h.setTide(live.current.frac);
          h.setMet(live.current.list.map((s) => s.met));
        }
      })
      .catch((e: unknown) => {
        if (e === GONE || dead) return;
        setFailed('The shore could not load: ' + String((e as Error)?.message ?? e).slice(0, 120));
      });
    return () => {
      dead = true;
      handle.current?.dispose();
      handle.current = null;
    };
  }, [names, round]);

  useEffect(() => {
    handle.current?.setTide(frac);
    handle.current?.setMet(list.map((s) => s.met));
    handle.current?.setAnimated(animated);
  });

  if (failed)
    return (
      <section className="hx-shore hx-shore-off" aria-label="Your week on the shore">
        {failed}
      </section>
    );
  return (
    <section className="hx-shore" aria-label="Your week on the shore">
      <div ref={host} className="hx-shore-view" style={{ height: HEIGHT }} />
      {!ready && <div className="hx-shore-wait">Loading the shore...</div>}
      {calm && !forcePlay && lsGet(KEYS.shoreAnim) !== 'off' && (
        <button type="button" className="hx-shore-play" onClick={() => setForcePlay(true)}>
          Play the shore animation
        </button>
      )}
    </section>
  );
}
