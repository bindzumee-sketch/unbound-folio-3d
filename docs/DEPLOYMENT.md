# Build and deployment

Requires Node 20+.

```
npm install
npm run dev          # local development
npm test             # automated tests (includes the server test)
npm run validate:content
npm run build        # production build to dist/ (also injects the service worker file list)
npm run preview      # serve dist/ locally to test the PWA
```
Test offline with `npm run build` and `npm run preview`; the service worker registers only in the production build.

## Static hosting (GitHub Pages and similar)
The `.github/workflows/deploy.yml` workflow builds and deploys on push to `main` (Settings, Pages, Source: GitHub Actions). The build uses relative paths, so it works from a repository subpath. This package does not commit or push anything; do that yourself.

## Server (optional)
See `docs/MULTIPLAYER_AND_CLOUD.md`. After deploying it, set `serverUrl` in the deployed `config.json`.

## Hosting everything on Render (game + server + teacher dashboard)
One Render web service runs `node server/index.js`. It serves the built game from `dist/`, the cloud-save and duel API, and the teacher dashboard at `/teacher`, all on one address, so there is no CORS or `config.json` editing. The server answers `/config.json` with its own address.

1. Push the project to GitHub (package.json at the top level, `render.yaml` included).
2. In Render: New, Blueprint, choose the repository. When asked for `TEACHER_PASSWORD`, enter a long password only you know.
3. Wait for the build (`npm install && npm run build`). The game is at `https://<name>.onrender.com/` and the teacher dashboard at `https://<name>.onrender.com/teacher`.

**Use a paid instance with the disk.** The blueprint uses the `starter` plan and a 1 GB disk at `/var/data`. Student registrations, approvals and records are stored there. On Render's Free plan the filesystem is erased on every restart, redeploy and after 15 idle minutes, which would delete all approvals and records, and the service takes about a minute to wake. Free is fine only for trying the game with throw-away data.

Environment variables: `TEACHER_PASSWORD` (required, no default), `DATA_DIR`, `REQUIRE_APPROVAL` (default true), `PUBLIC_LEADERBOARD` (default false), `RATE_LIMIT_PER_MIN`, `PUBLIC_URL` (optional override), `STATIC_DIR` (optional).

Notes: every visitor reaches the app through Render's proxy, so the per-address rate limit is shared (hence the raised default in `render.yaml`); the teacher-login lockout is shared too, which fails safe. Back up `/var/data` (Render disk snapshots, or download the CSV exports from the dashboard) before big changes.

Run the same thing locally: `npm run build`, then `TEACHER_PASSWORD=secret npm start` and open http://localhost:8787.

## Updating content after release
Edit the JSON under `src/data/` and rebuild. Players receive the update through the service-worker "Reload" banner.
