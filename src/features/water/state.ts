// Small state the water screens share between the always-mounted layer and the view: the crab pal's
// "happy" timers, the count-up start, and a clock tick.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { CRAB_HAPPY_MS } from '../../lib/forest/crab';

type L = () => void;
const subs = new Set<L>();
let v = 0;
function emit(): void {
  v++;
  subs.forEach((f) => f());
}

export const waterState = {
  /** crab pal (old `celebUntil`, `happyUntil`, `lastTotal`, `bootAt`) */
  celebUntil: 0,
  happyUntil: 0,
  palLast: null as number | null,
  bootAt: Date.now(),
  /** the number the tank shows (old `shown` of __fx.tank) */
  shown: null as number | null,
  subscribe(f: L) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
  version: () => v,
  emit,
};

export function useWaterState(): typeof waterState {
  useSyncExternalStore(waterState.subscribe, waterState.version);
  return waterState;
}

/** Old `__forest.celebrate()`: a badge was just earned today, the crab shows the happy face for 5 s. */
export function crabCelebrate(): void {
  waterState.celebUntil = Date.now() + CRAB_HAPPY_MS;
  emit();
  setTimeout(emit, CRAB_HAPPY_MS + 100);
}

/** Re-render every `ms` (the old setInterval redraws). */
export function useTick(ms: number): number {
  const [t, setT] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), ms);
    const vis = () => {
      if (!document.hidden) setT(Date.now());
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ms]);
  return t;
}
