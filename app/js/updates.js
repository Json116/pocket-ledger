// Offline support and updates: registers the service worker (sw.js) and shows
// "Update available. Tap to reload." when a new version has been deployed.
// Never reloads on its own: only when the banner is tapped.
import { isLocalDev } from './dev.js';

function showUpdateBanner(worker) {
  const banner = document.querySelector('#update-banner');
  banner.hidden = false;
  document.body.classList.add('update-available'); // moves the add button above the banner
  banner.onclick = () => {
    banner.disabled = true;
    worker.postMessage('skip-waiting'); // the new version takes over, then we reload (below)
  };
}

export async function startUpdates() {
  if (!('serviceWorker' in navigator)) return;
  // On the local preview, files change all the time: no offline copy (add ?sw=1 to test it).
  if (isLocalDev() && !new URLSearchParams(location.search).has('sw')) return;

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });

  let registration;
  try {
    registration = await navigator.serviceWorker.register('sw.js');
  } catch (error) {
    console.warn('Offline support unavailable:', error);
    return;
  }

  // A newer version may already be waiting (downloaded on an earlier visit).
  if (registration.waiting && navigator.serviceWorker.controller) showUpdateBanner(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    worker?.addEventListener('statechange', () => {
      // Only an UPDATE gets the banner: on the very first install there is no controller.
      if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(worker);
    });
  });

  // A home-screen app is often resumed rather than reopened: check for updates then too.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => {});
  });
}
