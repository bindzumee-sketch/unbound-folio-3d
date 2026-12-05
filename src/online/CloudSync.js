import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { Connectivity } from './Connectivity.js';
import { api, ApiError } from './Api.js';
import { isConfigured, getServerUrl } from './config.js';
import { getToken, setToken, makeSyncCode, parseSyncCode } from './identity.js';
import { mergeSaves, sameContent } from './merge.js';

const KNOWN_KEY = 'unbound-folio:cloud-known-updated-at';
const listeners = new Set();
let busy = false;
let applying = false;
let debounce = null;
const state = { status: 'idle', message: '', lastSyncedAt: null };

function emit(status, message = '') {
  state.status = status;
  state.message = message;
  if (status === 'synced') state.lastSyncedAt = Date.now();
  listeners.forEach((listener) => listener({ ...state }));
}

const readKnown = () => {
  try {
    const value = localStorage.getItem(KNOWN_KEY);
    return value ? Number(value) : null;
  } catch {
    return null;
  }
};
const writeKnown = (value) => {
  try {
    localStorage.setItem(KNOWN_KEY, String(value));
  } catch {
    return;
  }
};

export const CloudSync = {
  state: () => ({ ...state }),

  enabled() {
    return SettingsStore.get().cloudEnabled && isConfigured();
  },

  onChange(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  syncCode() {
    const save = SaveSystem.load();
    return save ? makeSyncCode(save.id, getToken()) : '';
  },

  async sync() {
    if (busy) return state;
    if (!this.enabled()) {
      emit('idle', isConfigured() ? 'Cloud save is turned off.' : 'No server configured.');
      return state;
    }
    if (!SaveSystem.hasSave()) {
      emit('idle', 'Create a profile first.');
      return state;
    }
    if (!Connectivity.online) {
      emit('waiting', 'Will sync when online services are reachable.');
      return state;
    }
    busy = true;
    emit('syncing', 'Syncing...');
    try {
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const local = SaveSystem.load();
        let remote = null;
        try {
          remote = await api(`/api/saves/${encodeURIComponent(local.id)}`);
        } catch (error) {
          if (!(error instanceof ApiError) || error.status !== 404) throw error;
        }
        let merged = local;
        if (remote) merged = mergeSaves(local, remote.save);
        const changedLocally = !sameContent(merged, local);
        const changedRemotely = !remote || !sameContent(merged, remote.save);
        if (changedLocally) {
          applying = true;
          merged.updatedAt = Date.now();
          SaveSystem.replace(merged);
          applying = false;
        }
        if (!changedRemotely) {
          if (remote) writeKnown(remote.updatedAt);
          break;
        }
        try {
          const result = await api(`/api/saves/${encodeURIComponent(local.id)}`, { method: 'PUT', body: { save: merged, knownUpdatedAt: remote ? remote.updatedAt : null } });
          writeKnown(result.updatedAt);
          break;
        } catch (error) {
          if (error instanceof ApiError && error.status === 409 && attempt < 2) continue;
          throw error;
        }
      }
      emit('synced', 'Cloud save is up to date.');
    } catch (error) {
      emit('error', error instanceof ApiError ? `Sync failed (${error.code}). Your progress is safe on this device.` : 'Sync failed. Your progress is safe on this device.');
    } finally {
      busy = false;
    }
    return state;
  },

  async link(code) {
    const parsed = parseSyncCode(code);
    if (!parsed) return { ok: false, error: 'That sync code is not valid.' };
    setToken(parsed.token);
    if (SaveSystem.hasSave()) {
      SaveSystem.update((save) => {
        save.id = parsed.id;
      });
    } else {
      SaveSystem.persist(SaveSystem.load());
    }
    SettingsStore.set('cloudEnabled', true);
    await Connectivity.check();
    if (!SaveSystem.hasSave()) {
      try {
        const remote = await fetch(`${getServerUrl()}/api/saves/${encodeURIComponent(parsed.id)}`, {
          headers: { 'X-Player-Id': parsed.id, 'X-Player-Token': parsed.token }
        });
        if (!remote.ok) return { ok: false, error: 'No cloud save was found for that code.' };
        const body = await remote.json();
        SaveSystem.replace(body.save);
        writeKnown(body.updatedAt);
        return { ok: true, restored: true };
      } catch {
        return { ok: false, error: 'Could not reach the server.' };
      }
    }
    const result = await this.sync();
    return { ok: result.status === 'synced', error: result.message };
  },

  schedule() {
    if (applying || !this.enabled()) return;
    clearTimeout(debounce);
    debounce = setTimeout(() => this.sync(), 5000);
  },

  start() {
    SaveSystem.onChange((info) => {
      if (info.status === 'saved') this.schedule();
    });
    Connectivity.onChange((status) => {
      if (status === 'connected') this.sync();
    });
  }
};
