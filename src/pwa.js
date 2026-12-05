import { el, button } from './ui/dom.js';

export async function requestPersistentStorage() {
  try {
    if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist();
  } catch {
    return false;
  }
  return false;
}

function showUpdateBanner(registration) {
  if (document.getElementById('update-banner')) return;
  const banner = el('div', 'update-banner');
  banner.id = 'update-banner';
  banner.setAttribute('role', 'status');
  banner.append(
    el('span', '', 'A new version of the game is ready.'),
    button('Reload', () => {
      if (registration.waiting) registration.waiting.postMessage('SKIP_WAITING');
      else location.reload();
    }, 'hud-button')
  );
  document.body.append(banner);
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !import.meta.env || !import.meta.env.PROD) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (sessionStorage.getItem('folio-reloading')) return;
    sessionStorage.setItem('folio-reloading', '1');
    location.reload();
  });
  navigator.serviceWorker
    .register('sw.js')
    .then((registration) => {
      if (registration.waiting && navigator.serviceWorker.controller) showUpdateBanner(registration);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdateBanner(registration);
        });
      });
    })
    .catch(() => {});
  sessionStorage.removeItem('folio-reloading');
}
