import { useEffect, useState, useSyncExternalStore } from 'react';
import { ToastHost } from '../components/kit';
import { TabBar, type TabName } from '../components/TabBar';
import { ActivityPill } from '../components/ActivityPill';
import { Toast } from '../components/Toast';
import { toast } from '../components/toast';
import { AuthGate } from '../features/auth/AuthGate';
import { UndoBar } from '../features/today/DayCards';
import { getLaunchUrl, onAppUrl } from '../lib/native/platform';
import { KEYS } from '../lib/storage/keys';
import { bootStorage } from '../lib/storage/persist';
import { store } from '../lib/storage/store';
import { applyBodyClasses, applyLook, bodyView, readTheme } from './body';
import { cloud } from './cloud';
import { LookGuard } from '../features/worlds/guard';
import { LockLayer } from '../features/lock';
import { startGo } from '../features/friends/start';
import { GO_AFTER_LOAD_MS, LAUNCH_GO_DELAY_MS, parseAppUrl, swGoMessage } from '../lib/home/router';
import { go } from './go';
import { startNative, startWebAlerts } from './native';
import { Screens } from './Screens';
import { installTestHooks } from './testHooks';
import { startLive } from './live';
import { ui, useUi } from './ui';

/**
 * App shell. Navigation is simple tab state, not a router: the old app has no page URLs
 * (only ?join= style links), and Home/Water are two views of the same today page.
 */
export function App() {
  // Local data before the first render: Home is drawn from it under the "Opening your log" cover while sign-in
  // runs, like the old page (Home was in the page from the start), so the cover lifts onto a ready Home.
  useState(() => store.init());
  // Home comes in right after the first frame (the cover, the lock and the tab bar): sign-in starts first, and as
  // it mostly waits on the network, Home is drawn while it waits instead of before it starts.
  const [page, setPage] = useState(false);
  const gate = useSyncExternalStore(cloud.subscribe, () => cloud.gate);
  const tab = useUi().tab;

  useEffect(() => {
    // old boot: restoreFromMirror() (toast "Your saved data was restored") and protectStorage()
    bootStorage(store, toast);
    installTestHooks();
    cloud.boot();
    setPage(true);
    const vis = () => cloud.onVisibility(document.visibilityState === 'hidden');
    const online = () => cloud.onOnline();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', online);
    const access = setInterval(() => {
      if (!document.hidden) cloud.refreshAccess(false);
    }, 90000);
    let off: (() => void) | undefined;
    onAppUrl(async (url) => {
      const target = await cloud.handleAppUrl(url);
      if (target) go(target);
    }).then((f) => (off = f));
    // Opened from a widget while the app was closed (handled once per URL, like the old dl_launch_go).
    // Or the sign-in return link, when Android closed the app while Google sign-in was open in the browser.
    getLaunchUrl().then((url) => {
      try {
        if (!url) return;
        const l = parseAppUrl(url);
        if (l && (l.kind === 'auth' || l.kind === 'authError')) {
          void cloud.handleAppUrl(url);
          return;
        }
        const u = new URL(url);
        if (u.host !== 'go' || sessionStorage.getItem(KEYS.launchGo) === url) return;
        sessionStorage.setItem(KEYS.launchGo, url);
        const target = u.pathname.replace(/^\/+/, '');
        if (target) setTimeout(() => go(target), LAUNCH_GO_DELAY_MS);
      } catch {
        /* ignore */
      }
    });
    // ?go= link (old goAfter), 400 ms after load like the old page.
    const goT = startGo ? setTimeout(() => go(startGo!), GO_AFTER_LOAD_MS) : undefined;
    // A notification tapped while the app is open (service worker message).
    const swMsg = (e: MessageEvent) => {
      const t = swGoMessage(e.data);
      if (t) go(t);
    };
    navigator.serviceWorker?.addEventListener('message', swMsg);
    // Android app only: widgets, phone alerts, widget water / signals, screenshot block (nothing on the website).
    const offNative = startNative();
    // Website only: keep the web-push alerts schedule in the cloud up to date (nothing in the app).
    const offWeb = startWebAlerts();
    // Back in the app, another tab, the 4 AM day turn: every screen redraws from the saved data.
    const offLive = startLive();
    // the look or the world changed (Settings, the AI, another tab): the page's <html> follows at once
    const offLook = store.subscribe(applyLook);
    return () => {
      offLook();
      offLive();
      offWeb();
      offNative();
      clearTimeout(goT);
      navigator.serviceWorker?.removeEventListener('message', swMsg);
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('online', online);
      clearInterval(access);
      off?.();
    };
  }, []);

  useEffect(() => {
    applyBodyClasses({ theme: readTheme(), view: bodyView(tab, ui.day) });
    document.body.classList.toggle('auth-open', gate !== 'open');
  }, [tab, gate]);

  // The + tab opens the quick-add sheet over the current page; Home / Water go back to today (see ui.pickTab).
  const pick = (t: TabName) => ui.pickTab(t);

  return (
    <>
      <LockLayer />
      <LookGuard>
        <AuthGate />
      </LookGuard>
      {/* the page is drawn under the sign-in cover while sign-in runs; the sheets come once the app is open (as
          before) */}
      {page && <Screens open={gate === 'open'} />}
      <TabBar current={ui.litTab()} onPick={pick} />
      <Toast />
      {/* "Entry deleted, Undo": on every tab, as entries are also deleted from History */}
      <UndoBar />
      {/* an update download or a backup, with how far it is */}
      <ActivityPill />
      {/* kit toasts (the gallery shows its own while it is open) */}
      {!ui.isOpen('gallery') && <ToastHost />}
    </>
  );
}
