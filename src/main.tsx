import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/global.css';
import { App } from './app/App';
import { bootBody } from './app/body';
import { startPWA } from './app/pwa';

// <html data-theme data-mode> for the kit and body.no-copy, before the first frame (old: a script in the head).
bootBody();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support and web-push alerts (website only; not in dev or the Android app).
startPWA();
