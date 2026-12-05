import { api, ApiError } from './Api.js';
import { isConfigured } from './config.js';
import { SaveSystem } from '../core/SaveSystem.js';

const KEY = 'unbound-folio:access';
const DEFAULT_THRESHOLD = 80;
let memory = null;

function read() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // storage unavailable: fall back to memory
  }
  return memory || {};
}

function write(patch) {
  const next = { ...read(), ...patch };
  memory = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // keep the in-memory copy
  }
  return next;
}

/** Last teacher-set mastery threshold the server told us about (50 to 100), or the default of 80. */
export function getMasteryThreshold() {
  const value = Number(read().threshold);
  return Number.isInteger(value) && value >= 50 && value <= 100 ? value : DEFAULT_THRESHOLD;
}

export const cachedStatus = () => read().status || null;

/**
 * Pure decision used by the app shell.
 *  - no server configured: free play (offline classroom copy or personal use)
 *  - server says approval is not required, or the student is approved: play
 *  - pending, rejected, revoked, unregistered: show the approval screen
 *  - server unreachable: play only if this device was approved before
 */
export function gateDecision({ configured, approvalRequired, status, reachable, cached, hasNames }) {
  if (!configured) return 'play';
  if (!reachable) return cached === 'approved' ? 'play' : 'blocked-offline';
  if (!approvalRequired || status === 'approved') return 'play';
  if (status === 'unregistered' && !hasNames) return 'need-names';
  return status;
}

export async function refreshAccess() {
  if (!isConfigured()) return { configured: false, reachable: true, approvalRequired: false, status: 'approved' };
  try {
    const result = await api('/api/play-status');
    write({ status: result.status, threshold: result.masteryThreshold, approvalRequired: result.approvalRequired, checkedAt: Date.now() });
    return { configured: true, reachable: true, approvalRequired: result.approvalRequired !== false, status: result.status };
  } catch (error) {
    if (error instanceof ApiError && error.status > 0 && error.status < 500) {
      // The server answered but refused (for example a bad token): treat as not approved.
      return { configured: true, reachable: true, approvalRequired: true, status: 'unregistered' };
    }
    return { configured: true, reachable: false, approvalRequired: true, status: cachedStatus() || 'unregistered' };
  }
}

export async function requestAccess(profile) {
  const body = { firstName: profile.firstName, middleName: profile.middleName, lastName: profile.lastName, noMiddleName: profile.noMiddleName === true };
  const result = await api('/api/play-request', { method: 'POST', body });
  write({ status: result.status, threshold: result.masteryThreshold });
  return result;
}

export async function gateForSave(save) {
  const state = await refreshAccess();
  const hasNames = Boolean(save.profile.firstName && save.profile.lastName);
  let decision = gateDecision({ ...state, cached: cachedStatus(), hasNames });
  if (decision === 'play' && !state.reachable) return decision;
  if (state.reachable && state.status === 'unregistered' && hasNames && state.approvalRequired) {
    try {
      const sent = await requestAccess(save.profile);
      decision = gateDecision({ ...state, status: sent.status, cached: cachedStatus(), hasNames });
    } catch {
      decision = 'pending';
    }
  }
  return decision;
}

export const currentSave = () => SaveSystem.load();
