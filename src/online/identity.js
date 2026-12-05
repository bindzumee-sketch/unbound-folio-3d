const TOKEN_KEY = 'unbound-folio:cloud-token';

function randomHex(bytes) {
  const array = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(array);
  else for (let i = 0; i < bytes; i += 1) array[i] = Math.floor(Math.random() * 256);
  return Array.from(array, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getToken() {
  try {
    let token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      token = randomHex(24);
      localStorage.setItem(TOKEN_KEY, token);
    }
    return token;
  } catch {
    return randomHex(24);
  }
}

export function setToken(token) {
  try {
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    return;
  }
}

export const makeSyncCode = (id, token) => `${id}~${token}`;

export function parseSyncCode(text) {
  const [id, token, extra] = String(text || '').trim().split('~');
  if (extra !== undefined || !id || !token || id.length > 80 || token.length < 16 || /\s/.test(id + token)) return null;
  return { id, token };
}
