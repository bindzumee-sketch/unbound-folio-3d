const CACHE = 'folio-videos';
const WARN_BYTES = 50 * 1024 * 1024;

export const supported = () => typeof caches !== 'undefined' && typeof navigator !== 'undefined' && 'storage' in navigator;

export async function isCached(url) {
  if (!supported()) return false;
  return Boolean(await (await caches.open(CACHE)).match(url));
}

export async function estimate() {
  try {
    const { usage, quota } = await navigator.storage.estimate();
    return { usage, quota };
  } catch {
    return null;
  }
}

export async function saveForOffline(url) {
  const cache = await caches.open(CACHE);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Download failed');
  const length = Number(response.headers.get('content-length')) || 0;
  const space = await estimate();
  if (space && length && length > space.quota - space.usage) throw new Error('Not enough storage space on this device.');
  await cache.put(url, response.clone());
  return length;
}

export async function removeOffline(url) {
  return (await caches.open(CACHE)).delete(url);
}

export const needsWarning = (bytes) => bytes > WARN_BYTES;
