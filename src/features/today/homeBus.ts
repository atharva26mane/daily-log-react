// Small shared state for the today page, and the places other features plug into it.
// - Snippets sets the Updates bell count and its strip state here (old #bell-n and #sn-strip were drawn by the
//   snippets block; Home only copied them).
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { StripState } from '../../lib/social/snippets';

type L = () => void;
const subs = new Set<L>();
let v = 0;
const emit = () => {
  v++;
  subs.forEach((f) => f());
};

const state = {
  bell: 0,
  snippets: { ready: false, sqlMissing: false, groups: 0, loaded: false, unseen: 0 } as Omit<
    StripState,
    'viewingPastDay'
  >,
  waterOpen: null as string | null,
};

export const homeBus = {
  subscribe(f: L) {
    subs.add(f);
    return () => subs.delete(f);
  },
  version: () => v,
  get bell() {
    return state.bell;
  },
  /** Updates bell count (unseen snippets + stamps + reminders within the hour). */
  setBell(n: number) {
    if (n === state.bell) return;
    state.bell = n;
    emit();
  },
  get snippets() {
    return state.snippets;
  },
  setSnippets(s: Partial<Omit<StripState, 'viewingPastDay'>>) {
    state.snippets = { ...state.snippets, ...s };
    emit();
  },
  /** Old `window.__waterOpen`: the day whose long water list is open. */
  get waterOpen() {
    return state.waterOpen;
  },
  setWaterOpen(k: string | null) {
    state.waterOpen = k;
    emit();
  },
};

export function useHomeBus() {
  useSyncExternalStore(homeBus.subscribe, homeBus.version);
  return homeBus;
}

/** Re-render every `ms` and when the app comes back to the front. Returns the current time. */
export function useNow(ms: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = setInterval(tick, ms);
    const vis = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [ms]);
  return now;
}

export function reducedMotion(): boolean {
  return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** navigator.vibrate, guarded. */
export function buzz(p: number | number[]): void {
  try {
    if (navigator.vibrate) navigator.vibrate(p);
  } catch {
    /* ignore */
  }
}
