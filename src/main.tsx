import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Capture the install prompt as early as possible: Chromium fires it once, and often
// before React has mounted. We stash it and let the InstallPrompt component adopt it.
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  (window as Window).__deferredInstallPrompt = event as never;
  window.dispatchEvent(new Event('sv:installready'));
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The service worker only provides the offline shell; entries live in localStorage.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch(() => undefined);
  });
}
