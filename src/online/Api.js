import { getServerUrl } from './config.js';
import { getToken } from './identity.js';
import { SaveSystem } from '../core/SaveSystem.js';

export class ApiError extends Error {
  constructor(code, status = 0, body = {}) {
    super(code);
    this.code = code;
    this.status = status;
    this.body = body;
  }
}

export function credentials() {
  const save = SaveSystem.load();
  return save ? { id: save.id, token: getToken() } : null;
}

export async function api(path, { method = 'GET', body, timeout = 8000 } = {}) {
  const base = getServerUrl();
  if (!base) throw new ApiError('not-configured');
  const who = credentials();
  if (!who) throw new ApiError('no-profile');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Player-Id': who.id, 'X-Player-Token': who.token },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const json = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(json.error || `http-${response.status}`, response.status, json);
    return json;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error.name === 'AbortError' ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
  }
}

export async function publicApi(path, timeout = 6000) {
  const base = getServerUrl();
  if (!base) throw new ApiError('not-configured');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(base + path, { signal: controller.signal });
    return await response.json();
  } catch {
    throw new ApiError('network');
  } finally {
    clearTimeout(timer);
  }
}
