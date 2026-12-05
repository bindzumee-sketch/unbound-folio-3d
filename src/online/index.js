import { loadRuntimeConfig } from './config.js';
import { Connectivity } from './Connectivity.js';
import { CloudSync } from './CloudSync.js';
import { registerServiceWorker, requestPersistentStorage } from '../pwa.js';
import { flush } from './Records.js';
import { refreshAccess } from './Access.js';

export async function initOnline() {
  await loadRuntimeConfig();
  registerServiceWorker();
  requestPersistentStorage();
  CloudSync.start();
  Connectivity.start();
  refreshAccess().then(() => flush());
  window.addEventListener('online', () => flush());
}
