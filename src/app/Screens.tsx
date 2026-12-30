import { lazy, Suspense, useEffect, useLayoutEffect, useState, type ComponentType, type ReactNode } from 'react';
import { TodayPage } from '../features/today';
import { LookGuard } from '../features/worlds/guard';
import { loadGsap } from '../lib/lazyGsap';
import { AiGate } from '../features/ai/Gate';
import { LoadBoundary } from './LoadBoundary';
import { PageSkeleton } from './PageSkeleton';
import { ui as uiState, useUi } from './ui';
import { startWorldFiles } from './worldFiles';

// Code splitting: the Home / Water page (the first screen) comes with the app's first file. History, Settings
// and every feature's sheets come in their own files, loaded right after the first screen is on show, so it
// shows sooner. Sheets asked to open before their code is in wait for it (ui.holdOpens), then open as usual.

const loadHistory = () => import('../features/history');
const loadSettings = () => import('../features/settings');
const HistoryPage = lazy(() => loadHistory().then((m) => ({ default: m.HistoryPage })));
const SettingsPage = lazy(() => loadSettings().then((m) => ({ default: m.SettingsPage })));
const loadMore = () => import('../features/more');
const MorePage = lazy(() => loadMore().then((m) => ({ default: m.MorePage })));

/** Every feature's sheets, in the same order as always (closed sheets show nothing). */
const LAYERS: Array<[string, ComponentType]> = [
  ['water', lazy(() => import('../features/water').then((m) => ({ default: m.WaterLayer })))],
  ['add', lazy(() => import('../features/add').then((m) => ({ default: m.AddLayer })))],
  ['ai', lazy(() => import('../features/ai').then((m) => ({ default: m.AiLayer })))],
  ['todos', lazy(() => import('../features/todos').then((m) => ({ default: m.TodosLayer })))],
  ['reminders', lazy(() => import('../features/reminders').then((m) => ({ default: m.RemindersLayer })))],
  ['checkins', lazy(() => import('../features/checkins').then((m) => ({ default: m.CheckinsLayer })))],
  ['insights', lazy(() => import('../features/insights').then((m) => ({ default: m.InsightsLayer })))],
  ['friends', lazy(() => import('../features/friends').then((m) => ({ default: m.FriendsLayer })))],
  ['snippets', lazy(() => import('../features/snippets').then((m) => ({ default: m.SnippetsLayer })))],
  ['plans', lazy(() => import('../features/plans').then((m) => ({ default: m.PlansLayer })))],
  ['forest', lazy(() => import('../features/forest').then((m) => ({ default: m.ForestLayer })))],
  ['admin', lazy(() => import('../features/admin').then((m) => ({ default: m.AdminLayer })))],
  ['feedback', lazy(() => import('../features/feedback').then((m) => ({ default: m.FeedbackLayer })))],
  ['onboarding', lazy(() => import('../features/onboarding').then((m) => ({ default: m.OnboardingLayer })))],
  ['welcome', lazy(() => import('../features/welcome').then((m) => ({ default: m.WelcomeLayer })))],
  ['track', lazy(() => import('../features/track').then((m) => ({ default: m.TrackLayer })))],
  ['counts', lazy(() => import('../features/counts').then((m) => ({ default: m.CountsLayer })))],
  ['gallery', lazy(() => import('../features/gallery').then((m) => ({ default: m.GalleryLayer })))],
  ['share', lazy(() => import('../features/share').then((m) => ({ default: m.ShareLayer })))],
];

/**
 * True from just after the first screen is painted (the frame after mount), or after 150 ms at the latest
 * (a hidden page gets no frames), so the other files load without slowing the first screen.
 */
function useAfterFirstPaint(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const go = () => setOn(true);
    const raf = requestAnimationFrame(() => {
      t = setTimeout(go, 0);
    });
    const late = setTimeout(go, 150);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      clearTimeout(late);
    };
  }, []);
  return on;
}

/** All sheets are in the page (closed): the opens asked for meanwhile go ahead. */
function SheetsReady() {
  useEffect(() => uiState.releaseOpens(), []);
  return null;
}

/** One Suspense for all sheets: they come into the page together, in their usual order, like before. */
function Layers() {
  return (
    <Suspense fallback={<AiGate state="loading" />}>
      {LAYERS.map(([k, Layer]) => (
        <LoadBoundary key={k} fallback={k === 'ai' ? <AiGate state="failed" /> : undefined}>
          <LookGuard>
            <Layer />
          </LookGuard>
        </LoadBoundary>
      ))}
      <SheetsReady />
    </Suspense>
  );
}

/** A page that threw while drawing says so (a skeleton would look like it is still loading). */
const pageBroken = (retry: () => void) => (
  <main className="page-broken" role="alert" style={{ padding: '96px 24px', textAlign: 'center' }}>
    <h2>This page could not be shown</h2>
    <p style={{ margin: '12px 0 24px' }}>Your logs are safe on this phone.</p>
    <button type="button" style={{ minHeight: 48, padding: '0 24px' }} onClick={retry}>
      Try again
    </button>
  </main>
);

function Page({ children }: { children: ReactNode }) {
  return (
    <LoadBoundary fallback={<PageSkeleton />} broken={pageBroken}>
      <LookGuard>
        <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
      </LookGuard>
    </LoadBoundary>
  );
}

/**
 * The page for the current tab, plus every feature's sheets (each feature owns its folder). The page shows from the
 * first frame, under the sign-in cover; the sheets come in once `open` (the app is open), as they did before.
 */
export function Screens({ open = true }: { open?: boolean }) {
  const ui = useUi();
  const tab = ui.tab;
  const later = useAfterFirstPaint();
  // sheets opened before their code is in wait for it (released by SheetsReady)
  useLayoutEffect(() => {
    uiState.holdOpens();
    return () => uiState.releaseOpens();
  }, []);
  useEffect(startWorldFiles, []);
  useEffect(() => {
    if (!later || !open) return;
    // History, Settings and the animation library: load now too, so they are in before the first tap (once the
    // app is open, so they do not slow down sign-in under the cover)
    loadHistory().catch(() => {});
    loadSettings().catch(() => {});
    loadMore().catch(() => {});
    loadGsap().catch(() => {});
  }, [later, open]);
  return (
    <>
      {tab === 'history' ? (
        <Page key="history">
          <HistoryPage />
        </Page>
      ) : tab === 'more' ? (
        <Page key="more">
          <MorePage />
        </Page>
      ) : tab === 'settings' ? (
        <Page key="settings">
          <SettingsPage />
        </Page>
      ) : (
        <TodayPage view={tab === 'water' ? 'water' : 'home'} />
      )}
      {later && open && <Layers />}
    </>
  );
}
