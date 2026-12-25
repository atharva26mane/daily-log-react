// The living worlds: Home as one tall scene you scroll through. If a world ever fails, the previous design takes over
// by itself (WorldGuard in guard.tsx), and Settings has a switch for it too (KEYS.look).
import { Suspense, type ComponentType } from 'react';
import type { WorldId } from '../../lib/settings/look';
import { lazyWorld, WorldGuard } from './guard';
import { useWorld } from './model';
import type { WorldProps } from './types';
import './worlds.css';

const HOMES: Record<WorldId, ComponentType<WorldProps>> = {
  forest: lazyWorld(() => import('./forest')),
  volcano: lazyWorld(() => import('./volcano')),
  himalaya: lazyWorld(() => import('./himalaya')),
  ocean: lazyWorld(() => import('./ocean')),
  monsoon: lazyWorld(() => import('./monsoon')),
};
const WaterWorld = lazyWorld(() => import('./water'));

export { WorldGuard };

/** "7:00 pm, in 4 h 30 min": a line may break after the comma, never inside "4 h" or "7:00 pm". */
export const keepTogether = (when: string) => when.replace(/(\d|\bin|\bh) (?=\d|am\b|pm\b|h\b|min\b)/g, '$1\u00a0');

function Home() {
  const { m: live, a } = useWorld();
  const m = live.next ? { ...live, next: { ...live.next, when: keepTogether(live.next.when) } } : live;
  const W = HOMES[m.world];
  return <W key={m.world} m={m} a={a} />;
}

export function WorldPage({ view }: { view: 'home' | 'water' }) {
  return (
    <WorldGuard>
      <Suspense fallback={<div className="wd-wait" />}>{view === 'water' ? <WaterWorld /> : <Home />}</Suspense>
    </WorldGuard>
  );
}
