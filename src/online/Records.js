import { api } from './Api.js';
import { isConfigured } from './config.js';
import { cachedStatus } from './Access.js';

const KEY = 'unbound-folio:records-queue';
const SESSION = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const MAX_QUEUE = 2000;
const BATCH = 100;
let memory = [];
let timer = null;
let sending = false;
let counter = 0;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // fall through to memory
  }
  return memory;
}

function save(queue) {
  memory = queue;
  try {
    localStorage.setItem(KEY, JSON.stringify(queue));
  } catch {
    // memory copy only
  }
}

export const pending = () => load().length;

/** Builds one event. Ids are unique per device and stable across retries, so the server never double counts. */
export function makeEvent(type, fields = {}, now = Date.now()) {
  counter += 1;
  return { eventId: `${now.toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 7)}`, type, at: now, sessionId: SESSION, ...fields };
}

/** Queue an event for the teacher's Data Center. Does nothing when no server is configured. */
export function record(type, fields) {
  if (!isConfigured()) return null;
  const event = makeEvent(type, fields);
  const queue = load();
  queue.push(event);
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  save(queue);
  schedule();
  return event;
}

function schedule(delay = 2500) {
  if (timer || typeof setTimeout === 'undefined') return;
  timer = setTimeout(() => {
    timer = null;
    flush();
  }, delay);
}

export async function flush() {
  if (sending || !isConfigured() || cachedStatus() === 'pending' || cachedStatus() === 'rejected' || cachedStatus() === 'revoked') return false;
  const queue = load();
  if (!queue.length) return true;
  sending = true;
  try {
    const batch = queue.slice(0, BATCH);
    await api('/api/records', { method: 'POST', body: { events: batch }, timeout: 12000 });
    const sent = new Set(batch.map((e) => e.eventId));
    save(load().filter((e) => !sent.has(e.eventId)));
    sending = false;
    if (load().length) schedule(300);
    return true;
  } catch {
    sending = false;
    schedule(30000);
    return false;
  }
}

/** Turn a finished activity into one 'activity' event plus one 'answer' event per question. */
export function recordActivityResult(activityId, result, questionLookup) {
  const realmMatch = /^realm(\d)/.exec(activityId);
  const realmId = realmMatch ? Number(realmMatch[1]) : null;
  (result.answers || []).forEach((a, i) => {
    const q = questionLookup ? questionLookup(a.id) : null;
    record('answer', {
      realmId: q?.realmId ?? realmId,
      activityId,
      questionId: a.id,
      questionType: q?.type,
      prompt: q?.prompt,
      answer: a.given,
      correctAnswer: q?.answer,
      correct: a.correct,
      score: a.score,
      durationMs: a.ms,
      attempt: i + 1
    });
  });
  record('activity', { realmId, activityId, percent: result.percent, completed: Boolean(result.passed), durationMs: result.timeMs, meta: { count: result.count, correct: result.correct, stars: result.stars } });
}

export function recordRealmComplete(realmId, percent) {
  record('realm', { realmId, percent, completed: true });
}
