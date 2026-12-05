import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dedupe, filterEvents, studentsCsv, eventsCsv, summarizeClass, summarizeQuestions, summarizeStudent } from './stats.js';

const here = dirname(fileURLToPath(import.meta.url));
const sha = (text) => createHash('sha256').update(String(text)).digest();
const SESSION_MS = 12 * 60 * 60 * 1000;
const EVENT_TYPES = ['answer', 'activity', 'lesson', 'sidetask', 'clue', 'realm', 'reward'];
const STATUSES = ['pending', 'approved', 'rejected', 'revoked'];
const DECISIONS = { approve: 'approved', reject: 'rejected', revoke: 'revoked', reset: 'pending' };
const MAX_EVENTS_PER_REQUEST = 200;

const text = (value, max) =>
  String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
const intOrNull = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : null);
const numOrNull = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);

export const normalizeName = (parts) =>
  [parts.firstName, parts.middleName, parts.lastName]
    .filter(Boolean)
    .join(' ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function cleanRegistration(body) {
  const part = (v) => text(v, 40);
  const parts = { firstName: part(body.firstName), middleName: body.noMiddleName === true ? '' : part(body.middleName), lastName: part(body.lastName), noMiddleName: body.noMiddleName === true };
  if (parts.firstName.length < 2 || parts.lastName.length < 2) return null;
  if (!parts.noMiddleName && parts.middleName.length < 1) return null;
  return parts;
}

/** Validate and normalise one uploaded event. The player id always comes from authentication, never the body. */
export function cleanEvent(raw, playerId, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const eventId = text(raw.eventId, 80);
  if (!eventId || !EVENT_TYPES.includes(raw.type)) return null;
  const at = Number.isFinite(raw.at) && raw.at > 1e12 && raw.at <= now + 5 * 60 * 1000 ? Math.floor(raw.at) : now;
  const meta = raw.meta && typeof raw.meta === 'object' ? JSON.stringify(raw.meta).slice(0, 1000) : '';
  return {
    eventId,
    playerId,
    type: raw.type,
    realmId: intOrNull(raw.realmId, 1, 7),
    activityId: text(raw.activityId, 80),
    questionId: text(raw.questionId, 80),
    questionType: text(raw.questionType, 20),
    prompt: text(raw.prompt, 400),
    answer: text(typeof raw.answer === 'object' ? JSON.stringify(raw.answer) : raw.answer, 400),
    correctAnswer: text(typeof raw.correctAnswer === 'object' ? JSON.stringify(raw.correctAnswer) : raw.correctAnswer, 400),
    correct: typeof raw.correct === 'boolean' ? raw.correct : null,
    score: numOrNull(raw.score, 0, 1),
    percent: numOrNull(raw.percent, 0, 100),
    attempt: intOrNull(raw.attempt, 1, 1000),
    durationMs: intOrNull(raw.durationMs, 0, 86400000),
    completed: typeof raw.completed === 'boolean' ? raw.completed : null,
    xp: numOrNull(raw.xp, 0, 100000),
    coins: numOrNull(raw.coins, 0, 100000),
    sessionId: text(raw.sessionId, 64),
    meta,
    at,
    receivedAt: now
  };
}

export function createTeacherModule({ store, password = '', teacherToken = '', requireApproval = false, now = () => Date.now() }) {
  const configured = Boolean(password);
  const passwordDigest = configured ? sha(password) : null;
  const sessions = new Map();
  const loginHits = new Map();
  const dashboardHtml = readFileSync(join(here, 'index.html'), 'utf8');
  const dashboardJs = readFileSync(join(here, 'dashboard.js'), 'utf8');
  const statsJs = readFileSync(join(here, 'stats.js'), 'utf8');

  const getThreshold = () => {
    const row = store.get('settings', 'main');
    return row && Number.isInteger(row.masteryThreshold) ? row.masteryThreshold : 80;
  };

  const students = () => Object.values(store.all('students'));
  const events = () => dedupe(Object.values(store.all('events')));

  function isApproved(playerId) {
    const row = store.get('students', playerId);
    return Boolean(row && row.status === 'approved');
  }

  function teacherAuth(req) {
    const header = String(req.headers.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return false;
    const entry = sessions.get(token);
    if (!entry) return false;
    if (entry.expires < now()) {
      sessions.delete(token);
      return false;
    }
    return true;
  }

  function login(ip, candidate) {
    const hit = loginHits.get(ip) || { count: 0, since: now() };
    if (now() - hit.since > 60000) {
      hit.count = 0;
      hit.since = now();
    }
    hit.count += 1;
    loginHits.set(ip, hit);
    if (hit.count > 8) return { status: 429, body: { error: 'too-many-attempts' } };
    if (!configured) return { status: 503, body: { error: 'teacher-not-configured' } };
    const ok = timingSafeEqual(sha(candidate), passwordDigest);
    if (!ok) return { status: 401, body: { error: 'bad-password' } };
    const token = randomBytes(32).toString('hex');
    sessions.set(token, { expires: now() + SESSION_MS });
    return { status: 200, body: { token, expiresIn: SESSION_MS / 1000 } };
  }

  function register(playerId, body) {
    const parts = cleanRegistration(body);
    if (!parts) return { status: 400, body: { error: 'bad-name' } };
    const existing = store.get('students', playerId);
    const normalized = normalizeName(parts);
    const t = now();
    if (existing) {
      // Same device and profile: update the spelling but never change a decision.
      const updated = { ...existing, ...parts, fullName: [parts.firstName, parts.middleName, parts.lastName].filter(Boolean).join(' '), normalized, updatedAt: t };
      store.set('students', playerId, updated);
      return { status: 200, body: { status: updated.status, created: false } };
    }
    const twin = students().find((s) => s.normalized === normalized && s.playerId !== playerId);
    const row = {
      playerId,
      ...parts,
      fullName: [parts.firstName, parts.middleName, parts.lastName].filter(Boolean).join(' '),
      normalized,
      status: 'pending',
      requestedAt: t,
      updatedAt: t,
      decidedAt: null,
      history: [{ status: 'pending', at: t }],
      possibleDuplicateOf: twin ? twin.playerId : null
    };
    store.set('students', playerId, row);
    return { status: 200, body: { status: 'pending', created: true } };
  }

  function decide(playerId, decision) {
    const row = store.get('students', playerId);
    const status = DECISIONS[decision];
    if (!row || !status) return { status: row ? 400 : 404, body: { error: row ? 'bad-decision' : 'no-student' } };
    const t = now();
    const updated = { ...row, status, updatedAt: t, decidedAt: status === 'pending' ? null : t, history: [...(row.history || []), { status, at: t }].slice(-30) };
    store.set('students', playerId, updated);
    return { status: 200, body: { ok: true, student: publicStudent(updated) } };
  }

  const publicStudent = (s) => ({
    playerId: s.playerId,
    firstName: s.firstName,
    middleName: s.middleName,
    lastName: s.lastName,
    fullName: s.fullName,
    status: s.status,
    requestedAt: s.requestedAt,
    decidedAt: s.decidedAt,
    possibleDuplicateOf: s.possibleDuplicateOf || null
  });

  function ingest(playerId, body) {
    const list = Array.isArray(body.events) ? body.events.slice(0, MAX_EVENTS_PER_REQUEST) : null;
    if (!list) return { status: 400, body: { error: 'bad-events' } };
    let accepted = 0;
    let duplicates = 0;
    let rejected = 0;
    const t = now();
    list.forEach((raw) => {
      const clean = cleanEvent(raw, playerId, t);
      if (!clean) {
        rejected += 1;
        return;
      }
      const key = `${playerId}:${clean.eventId}`;
      if (store.get('events', key)) {
        duplicates += 1;
        return;
      }
      store.set('events', key, { ...clean, eventId: key });
      accepted += 1;
    });
    return { status: 200, body: { accepted, duplicates, rejected } };
  }

  function queryFilters(url) {
    const q = url.searchParams;
    const num = (v) => (v && Number.isFinite(Number(v)) ? Number(v) : undefined);
    return { player: q.get('player') || undefined, realm: num(q.get('realm')), activity: q.get('activity') || undefined, session: q.get('session') || undefined, from: num(q.get('from')), to: num(q.get('to')), level: q.get('level') || undefined };
  }

  function visibleStudents(filters, statusFilter) {
    let list = students();
    if (statusFilter) list = list.filter((s) => s.status === statusFilter);
    if (filters.player) list = list.filter((s) => s.playerId === filters.player);
    return list;
  }

  /** Teacher routes. Returns true when the request was handled. */
  async function handleTeacher(req, res, url, path, { send, readBody, ip, cors }) {
    if (path === '/teacher' || path === '/teacher/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'", 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
      res.end(dashboardHtml);
      return true;
    }
    const assets = { '/teacher/dashboard.js': dashboardJs, '/teacher/stats.js': statsJs };
    if (assets[path]) {
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(assets[path]);
      return true;
    }
    if (!path.startsWith('/api/teacher')) return false;

    if (path === '/api/teacher/login' && req.method === 'POST') {
      const body = await readBody(req);
      const outcome = login(ip, String(body.password ?? ''));
      send(res, outcome.status, outcome.body);
      return true;
    }
    if (!teacherAuth(req)) {
      send(res, 401, { error: 'teacher-login-required' });
      return true;
    }
    const filters = queryFilters(url);
    const threshold = getThreshold();

    if (path === '/api/teacher/logout' && req.method === 'POST') {
      sessions.delete(String(req.headers.authorization || '').slice(7));
      send(res, 200, { ok: true });
      return true;
    }
    if (path === '/api/teacher/settings') {
      if (req.method === 'GET') {
        send(res, 200, { masteryThreshold: threshold });
        return true;
      }
      if (req.method === 'PUT') {
        const body = await readBody(req);
        const value = Number(body.masteryThreshold);
        if (!Number.isInteger(value) || value < 50 || value > 100) {
          send(res, 400, { error: 'threshold-must-be-50-to-100' });
          return true;
        }
        store.set('settings', 'main', { masteryThreshold: value, updatedAt: now() });
        send(res, 200, { masteryThreshold: value });
        return true;
      }
    }
    if (path === '/api/teacher/students' && req.method === 'GET') {
      const status = STATUSES.includes(url.searchParams.get('status')) ? url.searchParams.get('status') : undefined;
      const list = visibleStudents(filters, status).sort((a, b) => b.requestedAt - a.requestedAt);
      send(res, 200, { students: list.map(publicStudent), counts: STATUSES.reduce((o, s) => ({ ...o, [s]: students().filter((x) => x.status === s).length }), {}) });
      return true;
    }
    const decision = path.match(/^\/api\/teacher\/students\/([^/]+)\/decision$/);
    if (decision && req.method === 'POST') {
      const body = await readBody(req);
      const outcome = decide(decodeURIComponent(decision[1]), String(body.decision || ''));
      send(res, outcome.status, outcome.body);
      return true;
    }
    if (path === '/api/teacher/records' && req.method === 'GET') {
      let list = students();
      const approvedOnly = url.searchParams.get('approved') !== 'false';
      if (approvedOnly) list = list.filter((s) => s.status === 'approved');
      if (filters.player) list = list.filter((s) => s.playerId === filters.player);
      const evs = filterEvents(events(), filters);
      let result = list;
      if (filters.level) {
        const level = filters.level;
        result = list.filter((s) => summarizeStudent(s, events(), threshold).level === level);
      }
      const allowed = new Set(result.map((s) => s.playerId));
      const scoped = evs.filter((e) => allowed.has(e.playerId));
      send(res, 200, { threshold, students: result.map(publicStudent), events: scoped.slice(-5000), truncated: scoped.length > 5000, summary: summarizeClass(result, scoped, threshold), questions: summarizeQuestions(scoped).slice(0, 100) });
      return true;
    }
    if (path === '/api/teacher/export' && req.method === 'GET') {
      const kind = url.searchParams.get('type') === 'students' ? 'students' : 'answers';
      const list = students().filter((s) => s.status === 'approved' && (!filters.player || s.playerId === filters.player));
      const allowed = new Set(list.map((s) => s.playerId));
      const scoped = filterEvents(events(), filters).filter((e) => allowed.has(e.playerId));
      const body = kind === 'students' ? studentsCsv(list, scoped, threshold) : eventsCsv(list, scoped);
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="unbound-folio-${kind}-${new Date(now()).toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store', ...cors });
      res.end(`\uFEFF${body}`);
      return true;
    }
    send(res, 404, { error: 'not-found' });
    return true;
  }

  /** Student routes (already authenticated as a player). */
  async function handlePlayer(req, res, path, playerId, { send, readBody }) {
    if (path === '/api/play-request' && req.method === 'POST') {
      const outcome = register(playerId, await readBody(req));
      send(res, outcome.status, { ...outcome.body, masteryThreshold: getThreshold() });
      return true;
    }
    if (path === '/api/play-status' && req.method === 'GET') {
      const row = store.get('students', playerId);
      send(res, 200, { status: row ? row.status : 'unregistered', masteryThreshold: getThreshold(), approvalRequired: requireApproval });
      return true;
    }
    if (path === '/api/records' && req.method === 'POST') {
      const row = store.get('students', playerId);
      if (!row || row.status !== 'approved') {
        send(res, 403, { error: 'not-approved', status: row ? row.status : 'unregistered' });
        return true;
      }
      const outcome = ingest(playerId, await readBody(req));
      send(res, outcome.status, outcome.body);
      return true;
    }
    return false;
  }

  return { configured, handleTeacher, handlePlayer, isApproved, getThreshold, requireApproval };
}
