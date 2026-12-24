// The scenery band at the top of every other screen (Water, History, More, Settings...): a short, moving piece of the
// chosen world behind the page title. Shows nothing extra in the previous design.
import type { ReactNode } from 'react';
import { useStore } from '../../app/useStore';
import { readLook } from '../../app/body';
import { worldOf } from '../../lib/settings/look';
import { KEYS } from '../../lib/storage/keys';
import { lsGet } from '../../lib/storage/local';
import './band.css';

export type BandScreen = 'water' | 'history' | 'more' | 'settings' | 'insights' | 'friends' | 'ai' | 'welcome' | 'auth';

/** `title` keeps the screen's own heading element and id: pass the element, not only text. */
export function WorldBand({
  screen,
  title,
  children,
}: {
  screen: BandScreen;
  title: ReactNode;
  children?: ReactNode;
}) {
  useStore();
  if (readLook() !== 'worlds')
    return (
      <>
        {title}
        {children}
      </>
    );
  const w = worldOf(lsGet(KEYS.theme));
  return (
    <header className="wb" data-screen={screen} data-band={w}>
      <div className="wb-art" aria-hidden="true" />
      <div className="wb-text">
        {title}
        {children}
      </div>
    </header>
  );
}
