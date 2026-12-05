import { createServer } from 'node:http';
import { createHash, randomInt } from 'node:crypto';
import { readFileSync, readdirSync, existsSync, statSync, createReadStream } from 'node:fs';
import { dirname, join, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './store.js';
import { CODE_ALPHABET, Duel } from './duel.js';
import { createTeacherModule } from './teacher/module.js';

const here = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CONFIG = { questions: 8, secondsPerQuestion: 15, basePoints: 100, maxTimeBonus: 50, countdownSeconds: 3, revealSeconds: 4 };
const DUEL_TYPES = ['mcq', 'tf', 'id'];
const MAX_BODY = 512 * 1024;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.map': 'application/json'
};
const sha = (text) => createHash('sha256').update(String(text)).digest('hex');
const cleanName = (value) => String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) || 'Player';

export function loadQuestions(dir) {
  return readdirSync(dir)
    .filter((file) => /^realm\d+\.json$/.test(file))
    .flatMap((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')).questions)
    .filter((q) => DUEL_TYPES.includes(q.type));
}

/** Serves the built game (dist/). Returns false when no file matches so the caller can answer 404. */
function serveStatic(root, urlPath, req, res) {
  let rel;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return false;
  }
  if (rel.includes('\0')) return false;
  let file = normalize(join(root, rel));
  if (file !== root && !file.startsWith(root + sep)) return false;
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file) || !statSync(file).isFile()) return false;
  const base = file.slice(root.length + 1).replace(/\\/g, '/');
  const immutable = base.startsWith('assets/');
  res.writeHead(200, {
    'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
    'Content-Length': statSync(file).size,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
  return true;
}

export function createApp({ dataDir = null, questionsDir = join(here, '..', 'src', 'data', 'content', 'questions'), config = {}, allowedOrigin = '*', timers, teacherPassword = '', requireApproval = false, publicLeaderboard = true, staticDir = null, publicUrl = '', rateLimit = 600 } = {}) {
  const settings = { ...DEFAULT_CONFIG, ...config };
  const pool = loadQuestions(questionsDir);
  const store = createStore(dataDir);
  const teacher = createTeacherModule({ store, password: teacherPassword, requireApproval });
  const rooms = new Map();
  const queue = [];
  const matched = new Map();
  const hits = new Map();

  const pickQuestions = () => {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = randomInt(i + 1);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy.slice(0, settings.questions);
  };
  const newCode = () => {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const code = Array.from({ length: 5 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      if (!rooms.has(code)) return code;
    }
    throw new Error('No room codes available');
  };

  const onFinish = (result) => {
    result.ranking.forEach((entry) => {
      const row = store.get('leaderboard', entry.id) || { name: entry.name, wins: 0, played: 0, points: 0 };
      row.name = entry.name;
      row.played += 1;
      row.points += entry.score;
      if (result.winnerId === entry.id) row.wins += 1;
      store.set('leaderboard', entry.id, row);
    });
  };

  const createRoom = () => {
    const code = newCode();
    const duel = new Duel({ code, pickQuestions, config: settings, onFinish, timers });
    rooms.set(code, duel);
    return duel;
  };

  const sweep = setInterval(() => {
    const now = Date.now();
    rooms.forEach((room, code) => {
      if (now - room.lastActivity > 30 * 60 * 1000 && room.subscribers.size === 0) {
        room.dispose();
        rooms.delete(code);
      }
    });
    for (let i = queue.length - 1; i >= 0; i -= 1) if (now - queue[i].at > 60000) queue.splice(i, 1);
    hits.clear();
  }, 60000);
  sweep.unref();

  const cors = { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'Content-Type, X-Player-Id, X-Player-Token, Authorization', 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS' };
  const send = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', ...cors });
    res.end(JSON.stringify(body));
  };
  const readBody = (req) =>
    new Promise((resolve, reject) => {
      let size = 0;
      const chunks = [];
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BODY) {
          reject(new Error('too-large'));
          req.destroy();
        } else chunks.push(chunk);
      });
      req.on('end', () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
        } catch {
          reject(new Error('bad-json'));
        }
      });
    });

  function authenticate(playerId, token) {
    if (!playerId || !token || playerId.length > 80 || token.length < 16) return false;
    const known = store.get('players', playerId);
    if (!known) {
      store.set('players', playerId, { hash: sha(token), createdAt: Date.now() });
      return true;
    }
    return known.hash === sha(token);
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      res.end();
      return;
    }
    const ip = req.socket.remoteAddress || 'x';
    hits.set(ip, (hits.get(ip) || 0) + 1);
    if (hits.get(ip) > rateLimit) return send(res, 429, { error: 'rate-limited' });

    if (path === '/api/health') return send(res, 200, { ok: true, time: Date.now(), features: ['saves', 'duels', 'matchmaking', 'leaderboard', 'approval', 'records'], questions: pool.length, approvalRequired: requireApproval, teacherConfigured: teacher.configured, masteryThreshold: teacher.getThreshold() });
    try {
      if (await teacher.handleTeacher(req, res, url, path, { send, readBody, ip, cors })) return undefined;
    } catch (error) {
      return send(res, error.message === 'too-large' ? 413 : 400, { error: error.message });
    }
    if (path === '/api/leaderboard') {
      if (!publicLeaderboard) return send(res, 404, { error: 'leaderboard-disabled' });
      const rows = Object.values(store.all('leaderboard')).sort((a, b) => b.wins - a.wins || b.points - a.points).slice(0, 20);
      return send(res, 200, { leaderboard: rows });
    }

    if (staticDir && (req.method === 'GET' || req.method === 'HEAD') && !path.startsWith('/api/')) {
      if (path === '/config.json') {
        // Same-origin hosting: tell the game where its own server is, so nothing needs editing after deploy.
        const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim() === 'https' ? 'https' : 'http';
        const host = String(req.headers.host || '').replace(/[^a-zA-Z0-9.:\-\[\]]/g, '');
        const origin = publicUrl || (host ? `${proto}://${host}` : '');
        res.writeHead(200, { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ serverUrl: origin }));
        return undefined;
      }
      if (serveStatic(staticDir, path, req, res)) return undefined;
    }

    const playerId = req.headers['x-player-id'] || url.searchParams.get('playerId') || '';
    const token = req.headers['x-player-token'] || url.searchParams.get('token') || '';
    if (!authenticate(String(playerId), String(token))) return send(res, 401, { error: 'unauthorized' });

    try {
      if (await teacher.handlePlayer(req, res, path, String(playerId), { send, readBody })) return undefined;
      // Approval gate: online features are only for students the teacher accepted.
      if (requireApproval && /^\/api\/(saves|matchmaking|duels)/.test(path) && !teacher.isApproved(String(playerId))) {
        return send(res, 403, { error: 'not-approved' });
      }
      let match = path.match(/^\/api\/saves\/([^/]+)$/);
      if (match) {
        if (match[1] !== playerId) return send(res, 403, { error: 'forbidden' });
        if (req.method === 'GET') {
          const row = store.get('saves', playerId);
          return row ? send(res, 200, row) : send(res, 404, { error: 'no-save' });
        }
        if (req.method === 'PUT') {
          const body = await readBody(req);
          if (!body.save || typeof body.save !== 'object') return send(res, 400, { error: 'bad-save' });
          const current = store.get('saves', playerId);
          if (current && body.knownUpdatedAt !== current.updatedAt) return send(res, 409, { error: 'conflict', remote: current });
          const row = { save: body.save, updatedAt: Date.now() };
          store.set('saves', playerId, row);
          return send(res, 200, { ok: true, updatedAt: row.updatedAt });
        }
      }

      if (path === '/api/matchmaking') {
        if (req.method === 'DELETE') {
          const at = queue.findIndex((q) => q.id === playerId);
          if (at >= 0) queue.splice(at, 1);
          matched.delete(playerId);
          return send(res, 200, { ok: true });
        }
        if (req.method === 'POST') {
          const body = await readBody(req);
          const name = cleanName(body.name);
          const other = queue.findIndex((q) => q.id !== playerId);
          if (other >= 0) {
            const partner = queue.splice(other, 1)[0];
            const duel = createRoom();
            duel.addPlayer({ id: partner.id, name: partner.name });
            duel.addPlayer({ id: playerId, name });
            matched.set(partner.id, duel.code);
            return send(res, 200, { status: 'matched', code: duel.code });
          }
          if (!queue.some((q) => q.id === playerId)) queue.push({ id: playerId, name, at: Date.now() });
          return send(res, 200, { status: 'waiting' });
        }
        if (req.method === 'GET') {
          if (matched.has(playerId)) {
            const code = matched.get(playerId);
            matched.delete(playerId);
            return send(res, 200, { status: 'matched', code });
          }
          return send(res, 200, { status: queue.some((q) => q.id === playerId) ? 'waiting' : 'idle' });
        }
      }

      if (path === '/api/duels' && req.method === 'POST') {
        const body = await readBody(req);
        const duel = createRoom();
        duel.addPlayer({ id: playerId, name: cleanName(body.name) });
        return send(res, 200, { code: duel.code });
      }

      match = path.match(/^\/api\/duels\/([A-Z0-9]{5})\/(join|events|answer|rematch|leave)$/);
      if (match) {
        const duel = rooms.get(match[1]);
        if (!duel) return send(res, 404, { error: 'no-room' });
        const action = match[2];
        if (action === 'join' && req.method === 'POST') {
          const body = await readBody(req);
          return duel.addPlayer({ id: playerId, name: cleanName(body.name) }) ? send(res, 200, { ok: true }) : send(res, 409, { error: 'room-full' });
        }
        if (action === 'events' && req.method === 'GET') {
          if (!duel.players.has(playerId)) return send(res, 403, { error: 'not-in-room' });
          res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', ...cors });
          const push = (json) => res.write(`event: state\ndata: ${json}\n\n`);
          duel.subscribe(playerId, push);
          push(JSON.stringify(duel.stateFor(playerId)));
          const keepAlive = setInterval(() => res.write(': ping\n\n'), 15000);
          req.on('close', () => {
            clearInterval(keepAlive);
            duel.unsubscribe(playerId, push);
          });
          return undefined;
        }
        if (action === 'answer' && req.method === 'POST') {
          const body = await readBody(req);
          const outcome = duel.answer(playerId, body.qIndex, body.choice);
          return send(res, outcome.ok ? 200 : 409, outcome);
        }
        if (action === 'rematch' && req.method === 'POST') return send(res, 200, { ok: duel.rematch(playerId) });
        if (action === 'leave' && req.method === 'POST') {
          duel.unsubscribe(playerId, duel.subscribers.get(playerId));
          return send(res, 200, { ok: true });
        }
      }
      return send(res, 404, { error: 'not-found' });
    } catch (error) {
      return send(res, error.message === 'too-large' ? 413 : 400, { error: error.message });
    }
  });

  return {
    server,
    rooms,
    listen: (port = 8787) => new Promise((resolve) => server.listen(port, () => resolve(server.address().port))),
    close: () => {
      clearInterval(sweep);
      rooms.forEach((room) => room.dispose());
      return new Promise((resolve) => {
        server.closeAllConnections?.();
        server.close(resolve);
      });
    }
  };
}

function resolveStaticDir() {
  const dir = process.env.STATIC_DIR ? join(process.cwd(), process.env.STATIC_DIR) : join(here, '..', 'dist');
  return existsSync(join(dir, 'index.html')) ? normalize(dir) : null;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const app = createApp({
    dataDir: process.env.DATA_DIR || join(here, 'data'),
    questionsDir: process.env.QUESTIONS_DIR || undefined,
    allowedOrigin: process.env.ALLOWED_ORIGIN || '*',
    teacherPassword: process.env.TEACHER_PASSWORD || '',
    requireApproval: process.env.REQUIRE_APPROVAL !== 'false',
    publicLeaderboard: process.env.PUBLIC_LEADERBOARD === 'true',
    staticDir: resolveStaticDir(),
    publicUrl: (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, ''),
    rateLimit: Number(process.env.RATE_LIMIT_PER_MIN) || 600
  });
  if (!resolveStaticDir()) console.warn('No dist/ folder found: serving the API only. Run "npm run build" first to serve the game from this server too.');
  if (!process.env.TEACHER_PASSWORD) console.warn('TEACHER_PASSWORD is not set: the teacher dashboard and approvals are disabled until you set it.');
  app.listen(Number(process.env.PORT) || 8787).then((port) => console.log(`Unbound Folio server listening on port ${port}`));
}
