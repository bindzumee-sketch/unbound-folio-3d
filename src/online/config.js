import { SettingsStore } from '../core/SettingsStore.js';

const runtime = { serverUrl: '' };

export async function loadRuntimeConfig() {
  try {
    const response = await fetch('config.json', { cache: 'no-store' });
    if (response.ok) {
      const json = await response.json();
      runtime.serverUrl = typeof json.serverUrl === 'string' ? json.serverUrl.trim() : '';
    }
  } catch {
    runtime.serverUrl = '';
  }
}

export function getServerUrl() {
  const build = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env.VITE_SERVER_URL : '';
  return String(SettingsStore.get().serverUrl || runtime.serverUrl || build || '').replace(/\/+$/, '');
}

export const isConfigured = () => Boolean(getServerUrl());
