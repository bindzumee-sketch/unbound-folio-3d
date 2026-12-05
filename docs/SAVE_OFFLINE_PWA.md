# Saving, progress, offline, and PWA

## Save system
- Stored in IndexedDB with a localStorage mirror. On load the newer valid copy wins and the other is repaired.
- A synchronous in-memory cache is written on every change (automatic saves after clues, lessons, activities, challenges, reflections, purchases, and equips). Writes are queued, so they finish in order. The HUD shows "Saving..." then "Progress saved".
- Manual save: Pause menu, "Save Progress Now". Export and import a save file from Settings (also the recommended backup).
- Corrupted data: unreadable copies are backed up under a separate key and the game recovers from the other copy or starts fresh with a notice. A v1 save migrates to v2 automatically.
- The splash screen asks the browser for persistent storage to reduce the chance of eviction.
- Saved: profile, avatar, progress, unlocked realms, lessons (position and completion), activity results and per-competency totals, XP, coins, items, achievements, streak, duel stats. Settings are saved separately in localStorage.

## Offline
The first visit must be online so the service worker can cache the game. After that the game launches offline with single-player play, local progress, avatar editing, quizzes, music, and sound. Cached lesson videos are optional and per-file. Without a connection, online screens say so plainly and offer solo practice.

## PWA
`public/manifest.webmanifest`, icons, `public/offline.html`, and `public/sw.js`. During `npm run build`, `tools/pwa.js` (called from `vite.config.js`) injects the list of built files and a build id into `dist/sw.js`. The worker precaches the app shell, serves navigations network-first with a cached fallback, caches other same-origin files at runtime, never touches `/api/` or cross-origin requests, and serves cached videos with HTTP range support. A banner offers "Reload" when a new version is ready. The service worker registers only in production builds.

Browser storage limits vary, especially on phones, so videos are never cached automatically.

## Reconnect synchronization
When cloud save is on and the server is reachable, `CloudSync` pulls the remote save, merges it (see `docs/MULTIPLAYER_AND_CLOUD.md`), and pushes only when something changed. Re-running a sync is idempotent. Without a server, nothing is claimed or simulated.
