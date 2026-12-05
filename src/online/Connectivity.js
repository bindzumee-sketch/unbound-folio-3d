import { isConfigured } from './config.js';
import { publicApi } from './Api.js';

const listeners = new Set();
let status = 'offline';
let timer = null;

function set(next) {
  if (next === status) return;
  status = next;
  listeners.forEach((listener) => listener(status));
}

export const Connectivity = {
  async check() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return set('offline');
    if (!isConfigured()) return set('no-server');
    try {
      const health = await publicApi('/api/health');
      set(health && health.ok ? 'connected' : 'unreachable');
    } catch {
      set('unreachable');
    }
    return undefined;
  },

  start() {
    if (timer) return;
    window.addEventListener('online', () => this.check());
    window.addEventListener('offline', () => set('offline'));
    this.check();
    timer = setInterval(() => this.check(), 30000);
  },

  get status() {
    return status;
  },

  get online() {
    return status === 'connected';
  },

  label() {
    return {
      offline: 'Offline: single-player and saved progress work',
      'no-server': 'Online services not configured',
      unreachable: 'Online services unreachable',
      connected: 'Online services connected'
    }[status];
  },

  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }
};
