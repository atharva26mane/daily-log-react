// Gallery layer: the dev-only design kit gallery, shown over the app when ui.open('gallery') is called
// (Settings: tap the version 5 times). The screen itself is a separate chunk, loaded on first open.
import { Component, lazy, Suspense, useState, type CSSProperties, type ReactNode } from 'react';
import { useSheet } from '../../app/ui';
import { IconButton } from '../../components/kit';
import { StateView } from '../states/StateView';

const load = () => lazy(() => import('./Gallery'));
let Gallery = load();

const COVER: CSSProperties = {
  position: 'fixed',
  inset: 0,
  zIndex: 100,
  display: 'grid',
  alignContent: 'center',
  justifyItems: 'center',
  background: 'var(--bg)',
  color: 'var(--text)',
};

function Cover({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  return (
    <div className="ds-body" style={COVER}>
      {children}
      <IconButton icon="x" label="Close gallery" onClick={onClose} />
    </div>
  );
}

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function GalleryLayer() {
  const { open, close } = useSheet('gallery');
  const [attempt, setAttempt] = useState(0);
  if (!open) return null;
  const retry = () => {
    Gallery = load(); // a failed lazy() stays failed, so make a new one
    setAttempt((n) => n + 1);
  };
  return (
    <Boundary
      key={attempt}
      fallback={
        <Cover onClose={close}>
          <div role="alert">
            <StateView kind="error" action={{ label: 'Try again', onClick: retry }} />
          </div>
        </Cover>
      }
    >
      <Suspense
        fallback={
          <Cover onClose={close}>
            <p role="status">Loading…</p>
          </Cover>
        }
      >
        <Gallery onClose={close} />
      </Suspense>
    </Boundary>
  );
}
