import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './design/global.css';
import { App } from './app/App';
import { startPWA } from './app/pwa';

performance.mark?.('dl:main');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline support and web-push alerts (website only; not in dev or the Android app).
startPWA();
