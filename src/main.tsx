import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/global.css';
import { App } from './app/App';
import { CrashGuard } from './app/CrashGuard';
import { bootBody } from './app/body';
import { startPWA } from './app/pwa';
import { showToast } from './components/kit';
import { applyUpdate, onUpdateReady, startUpdates } from './lib/native/updates';

// <html data-theme data-mode> for the kit and body.no-copy, before the first frame (old: a script in the head).
bootBody();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <CrashGuard>
      <App />
    </CrashGuard>
  </StrictMode>,
);

// Offline support and web-push alerts (website only; not in dev or the Android app).
startPWA();

// Android app only: tell the updater this version started, then look for a newer one.
onUpdateReady((v) => {
  if (v) showToast('Update ready', { action: 'Restart', duration: 30000, onAction: () => void applyUpdate() });
});
void startUpdates();
