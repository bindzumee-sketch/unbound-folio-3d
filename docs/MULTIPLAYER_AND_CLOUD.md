# Multiplayer (Knowledge Duel) and cloud saves

These features need a running server. GitHub Pages hosts only static files. Without a server the Duel screen says so and offers solo practice against the clock; cloud settings stay disabled. Nothing is simulated.

## The server (`server/`)
A Node 18+ HTTP server with no dependencies. It provides: cloud saves, private duel rooms, quick-match matchmaking, live updates via Server-Sent Events, and a leaderboard.
- The server is authoritative: it picks the questions from the same question-bank JSON, never sends correct answers, grades answers, enforces timing, and scores (100 points plus up to 50 for speed).
- Duels use multiple-choice, true/false, and identification questions.
- Run locally: `npm run server` (port 8787). Test it: `npm run test:server` (simulates two players through a full duel, a rematch, matchmaking, and save conflicts).

Endpoints: `GET /api/health`, `GET /api/leaderboard`, `GET|PUT /api/saves/:playerId`, `POST /api/duels`, `POST /api/duels/:code/(join|answer|rematch|leave)`, `GET /api/duels/:code/events` (SSE), `POST|GET|DELETE /api/matchmaking`.

## Deploying
1. Host the repository (or at least `server/` plus `src/edu/grading.js` and `src/data/content/questions/`) on any Node host (Render, Railway, Fly.io, a VPS).
2. Start command `node server/index.js`. Environment: `PORT`, `ALLOWED_ORIGIN` (your game's origin, for example `https://yourname.github.io`), `DATA_DIR` (a persistent disk path), `QUESTIONS_DIR` (optional).
3. Use HTTPS. Point the game at it by editing `config.json` next to `index.html` after deployment: `{ "serverUrl": "https://your-server.example.com" }`. No rebuild is needed. Players can also paste the address in Settings.

## Cloud save design
Identity is a random player id plus a secret token stored on the device. There are no passwords. To use another device, show your sync code in Settings and paste it on the other device ("Link this device"). Treat the code like a password.
The server stores a save per player and returns 409 when a client's `knownUpdatedAt` is stale. The client then merges: progress, claimed rewards, achievements, items, and activity bests are unioned or maxed; profile, appearance, and coins follow the newer save; XP takes the maximum. Known limitation: coins spent on one device while another device was offline can be lost or restored depending on timestamps.

## Security and limits
Tokens are stored hashed. The server rate-limits by IP and limits body size. It does not provide accounts, email recovery, moderation, or anti-cheat beyond server-side grading. Leaderboard names are player-chosen. Do not store real personal data. If the game is used with minors, review local privacy rules before enabling online features.
