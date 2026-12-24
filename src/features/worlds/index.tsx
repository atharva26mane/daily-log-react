// The living worlds: Home as one tall scene you scroll through. If a world ever fails, the previous design takes over
// by itself (WorldGuard), and Settings has a switch for it too (KEYS.look).
import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { setLookCrashed } from '../../app/body';
import { redraw } from '../../app/actions';
import { toast } from '../../components/toast';
import type { WorldId } from '../../lib/settings/look';
import { useWorld } from './model';
import type { WorldProps } from './types';
import './worlds.css';

const HOMES: Record<WorldId, ComponentType<WorldProps>> = {
  forest: lazy(() => import('./forest')),
  volcano: lazy(() => import('./volcano')),
  himalaya: lazy(() => import('./himalaya')),
  ocean: lazy(() => import('./ocean')),
  monsoon: lazy(() => import('./monsoon')),
};
const WaterWorld = lazy(() => import('./water'));

/** A crash in the new look never leaves a blank page: the previous design shows until the app is opened again. */
export class WorldGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error('world failed, showing the previous design', e);
    // after this render, so the page above can switch
    setTimeout(() => {
      setLookCrashed(true);
      redraw('look');
      toast('Something went wrong here. Showing the previous design');
    }, 0);
  }
  render() {
    return this.state.failed ? <div className="wd-wait" /> : this.props.children;
  }
}

function Home() {
  const { m, a } = useWorld();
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
