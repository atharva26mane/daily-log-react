// Gallery layer: the dev-only design kit gallery, shown over the app when ui.open('gallery') is called
// (Settings: tap the version 5 times). The screen itself is a separate chunk, loaded on first open.
import { lazy, Suspense } from 'react';
import { useSheet } from '../../app/ui';

const Gallery = lazy(() => import('./Gallery'));

export function GalleryLayer() {
  const { open, close } = useSheet('gallery');
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <Gallery onClose={close} />
    </Suspense>
  );
}
