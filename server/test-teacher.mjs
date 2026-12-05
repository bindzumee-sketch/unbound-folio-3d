import assert from 'node:assert/strict';
import { createApp } from './index.js';
import { summarizeStudent, summarizeClass, csvCell, dedupe, levelOf } from './teacher/stats.js';

const app = createApp({ teacherPassword: 'correct horse battery', requireApproval: true, publicLeaderboard: false });
const port = await app.listen(0);
const base = `http://127.0.0.1:${port}`;
let failures = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    failures += 1;
    console.log(`FAIL ${name}\n  ${error.message}`);
  }
};
const player = (id) => ({ id, token: `${id}-secret-token-0123456789` });
const asPlayer = async (who, path, method = 'GET', body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Player-Id': who.id, 'X-Player-Token': who.token }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), headers: r.headers };
};
let teacherToken = '';
const asTeacher = async (path, method = 'GET', body) => {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${teacherToken}` }, body: body ? JSON.stringify(body) : undefined });
  const type = r.headers.get('content-type') || '';
  return { status: r.status, json: type.includes('json') ? await r.json().catch(() => ({})) : null, text: type.includes('json') ? '' : await r.text() };
};

const ana = player('ana-id');
const ben = player('ben-id');
const names = { firstName: 'Ana', middleName: 'Reyes', lastName: 'Santos' };
const ev = (n, extra = {}) => ({ eventId: `e${n}`, type: 'answer', realmId: 1, activityId: 'realm1:check', questionId: `q${n}`, prompt: `Question ${n}`, answer: 'x', correctAnswer: 'y', correct: true, attempt: 1, durationMs: 4000, sessionId: 's1', at: Date.now() - 1000, ...extra });

await check('teacher endpoints reject anonymous callers and bad passwords', async () => {
  assert.equal((await fetch(`${base}/api/teacher/students`)).status, 401);
  const bad = await fetch(`${base}/api/teacher/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'nope' }) });
  assert.equal(bad.status, 401);
  const forged = await fetch(`${base}/api/teacher/students`, { headers: { Authorization: 'Bearer ffffffffffffffff' } });
  assert.equal(forged.status, 401);
  // a student's own credentials must never open teacher routes
  const asStudent = await fetch(`${base}/api/teacher/students`, { headers: { 'X-Player-Id': ana.id, 'X-Player-Token': ana.token } });
  assert.equal(asStudent.status, 401);
});

await check('teacher can sign in with the configured password', async () => {
  const ok = await fetch(`${base}/api/teacher/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'correct horse battery' }) });
  assert.equal(ok.status, 200);
  teacherToken = (await ok.json()).token;
  assert.ok(teacherToken.length >= 32);
});

await check('without TEACHER_PASSWORD the dashboard login is disabled (no default password)', async () => {
  const bare = createApp({});
  const p = await bare.listen(0);
  const r = await fetch(`http://127.0.0.1:${p}/api/teacher/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: '' }) });
  assert.equal(r.status, 503);
  await bare.close();
});

await check('student request flow: invalid names rejected, valid request is pending', async () => {
  assert.equal((await asPlayer(ana, '/api/play-request', 'POST', { firstName: 'A', lastName: 'S' })).status, 400);
  assert.equal((await asPlayer(ana, '/api/play-request', 'POST', { firstName: 'Ana', lastName: 'Santos' })).status, 400, 'middle name or no-middle flag required');
  const r = await asPlayer(ana, '/api/play-request', 'POST', names);
  assert.equal(r.status, 200);
  assert.equal(r.json.status, 'pending');
  assert.equal((await asPlayer(ana, '/api/play-status')).json.status, 'pending');
  assert.equal((await asPlayer(ben, '/api/play-status')).json.status, 'unregistered');
});

await check('re-submitting the same profile does not create a duplicate or reset the decision', async () => {
  await asPlayer(ana, '/api/play-request', 'POST', names);
  const list = await asTeacher('/api/teacher/students');
  assert.equal(list.json.students.filter((s) => s.playerId === ana.id).length, 1);
});

await check('pending students cannot upload records, save to the cloud, or duel', async () => {
  assert.equal((await asPlayer(ana, '/api/records', 'POST', { events: [ev(1)] })).status, 403);
  assert.equal((await asPlayer(ana, `/api/saves/${ana.id}`, 'PUT', { save: { a: 1 } })).status, 403);
  assert.equal((await asPlayer(ana, '/api/duels', 'POST', { name: 'Ana' })).status, 403);
  assert.equal((await asPlayer(ana, '/api/matchmaking', 'POST', { name: 'Ana' })).status, 403);
});

await check('teacher approval changes access for real', async () => {
  const d = await asTeacher(`/api/teacher/students/${ana.id}/decision`, 'POST', { decision: 'approve' });
  assert.equal(d.status, 200);
  assert.equal((await asPlayer(ana, '/api/play-status')).json.status, 'approved');
  const r = await asPlayer(ana, '/api/records', 'POST', { events: [ev(1), ev(2, { correct: false })] });
  assert.equal(r.status, 200);
  assert.equal(r.json.accepted, 2);
  assert.equal((await asPlayer(ana, `/api/saves/${ana.id}`, 'PUT', { save: { a: 1 } })).status, 200);
});

await check('records are idempotent: retries and duplicates are not double counted', async () => {
  const again = await asPlayer(ana, '/api/records', 'POST', { events: [ev(1), ev(2, { correct: false }), ev(3)] });
  assert.equal(again.json.duplicates, 2);
  assert.equal(again.json.accepted, 1);
  const rec = await asTeacher('/api/teacher/records');
  assert.equal(rec.json.summary.totalAnswered, 3);
});

await check('server ignores a spoofed player id in the body and sanitises hostile text', async () => {
  const r = await asPlayer(ana, '/api/records', 'POST', { events: [{ ...ev(4), playerId: 'someone-else', answer: '=cmd|calc <script>alert(1)</script>' }, { eventId: '', type: 'answer' }, { eventId: 'bad-type', type: 'hack' }, null] });
  assert.equal(r.json.accepted, 1);
  assert.equal(r.json.rejected, 3);
  const rec = await asTeacher('/api/teacher/records');
  const stored = rec.json.events.find((e) => e.eventId.endsWith(':e4'));
  assert.equal(stored.playerId, ana.id);
  assert.ok(!stored.answer.includes('<'));
});

await check('statistics come only from recorded data (no fake students, null is not zero)', async () => {
  await asPlayer(ben, '/api/play-request', 'POST', { firstName: 'Ben', noMiddleName: true, lastName: 'Cruz' });
  await asTeacher(`/api/teacher/students/${ben.id}/decision`, 'POST', { decision: 'approve' });
  const rec = await asTeacher('/api/teacher/records');
  const sum = rec.json.summary;
  assert.equal(sum.students, 2);
  const benRow = sum.perStudent.find((p) => p.playerId === ben.id);
  assert.equal(benRow.answered, 0);
  assert.equal(benRow.accuracy, null, 'no answers means no accuracy, not 0%');
  assert.equal(benRow.overallScore, null);
  const anaRow = sum.perStudent.find((p) => p.playerId === ana.id);
  assert.equal(anaRow.answered, 4);
  assert.equal(anaRow.correct, 3);
  assert.equal(anaRow.accuracy, 75);
  assert.equal(sum.realms[0].averageScore, null, 'no realm results yet');
  assert.equal(sum.realms[1].answered, 0);
});

await check('realm results feed scores, completion, and improvement flags', async () => {
  await asPlayer(ana, '/api/records', 'POST', { events: [
    { eventId: 'r1', type: 'realm', realmId: 1, percent: 90, completed: true, at: Date.now() - 500, sessionId: 's1' },
    { eventId: 'r2', type: 'realm', realmId: 2, percent: 60, completed: true, at: Date.now() - 400, sessionId: 's1' }
  ] });
  const sum = (await asTeacher('/api/teacher/records')).json.summary;
  const row = sum.perStudent.find((p) => p.playerId === ana.id);
  assert.equal(row.overallScore, 75);
  assert.deepEqual(row.completedRealms, [1, 2]);
  assert.equal(row.completionPercent, Math.round((2 / 7) * 100));
  assert.deepEqual(row.improvement, [2]);
  assert.equal(row.level, 'developing');
});

await check('filters narrow records by student, realm, and level', async () => {
  const byStudent = await asTeacher(`/api/teacher/records?player=${ben.id}`);
  assert.equal(byStudent.json.summary.students, 1);
  const byRealm = await asTeacher('/api/teacher/records?realm=2');
  assert.ok(byRealm.json.events.every((e) => e.realmId === 2));
  const byLevel = await asTeacher('/api/teacher/records?level=none');
  assert.deepEqual(byLevel.json.students.map((s) => s.playerId), [ben.id]);
});

await check('CSV export neutralises spreadsheet formulas and includes names for the teacher only', async () => {
  const csv = await asTeacher('/api/teacher/export?type=answers');
  assert.equal(csv.status, 200);
  assert.ok(csv.text.includes('Santos'));
  assert.ok(!/(^|,)=cmd/.test(csv.text), 'formula prefix escaped');
  assert.ok(csv.text.includes("'=cmd|calc"));
  const students = await asTeacher('/api/teacher/export?type=students');
  assert.ok(students.text.includes('Player ID'));
  const anon = await fetch(`${base}/api/teacher/export?type=answers`);
  assert.equal(anon.status, 401);
});

await check('mastery threshold is configurable by the teacher and reaches players', async () => {
  assert.equal((await asTeacher('/api/teacher/settings', 'PUT', { masteryThreshold: 30 })).status, 400);
  assert.equal((await asTeacher('/api/teacher/settings', 'PUT', { masteryThreshold: 'x' })).status, 400);
  const ok = await asTeacher('/api/teacher/settings', 'PUT', { masteryThreshold: 85 });
  assert.equal(ok.json.masteryThreshold, 85);
  assert.equal((await asPlayer(ana, '/api/play-status')).json.masteryThreshold, 85);
  assert.equal((await asTeacher('/api/teacher/records')).json.threshold, 85);
});

await check('teacher can reject and revoke; revoked players lose access immediately', async () => {
  const d = await asTeacher(`/api/teacher/students/${ana.id}/decision`, 'POST', { decision: 'revoke' });
  assert.equal(d.json.student.status, 'revoked');
  assert.equal((await asPlayer(ana, '/api/records', 'POST', { events: [ev(9)] })).status, 403);
  assert.equal((await asPlayer(ana, '/api/play-status')).json.status, 'revoked');
  assert.equal((await asTeacher(`/api/teacher/students/${ana.id}/decision`, 'POST', { decision: 'explode' })).status, 400);
  assert.equal((await asTeacher('/api/teacher/students/missing/decision', 'POST', { decision: 'approve' })).status, 404);
  const rec = await asTeacher('/api/teacher/records');
  assert.ok(!rec.json.students.some((s) => s.playerId === ana.id), 'revoked students leave the approved analytics');
});

await check('dashboard is served with a strict CSP and public leaderboard is off', async () => {
  const page = await fetch(`${base}/teacher`);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'none'/);
  assert.equal((await fetch(`${base}/api/leaderboard`)).status, 404);
  assert.equal((await fetch(`${base}/teacher/stats.js`)).status, 200);
});

await check('teacher login is rate limited', async () => {
  let last = 0;
  for (let i = 0; i < 12; i += 1) {
    const r = await fetch(`${base}/api/teacher/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) });
    last = r.status;
  }
  assert.equal(last, 429);
});

await check('stats helpers: dedupe, levels, csv cells', () => {
  assert.equal(dedupe([{ eventId: 'a' }, { eventId: 'a' }, { eventId: 'b' }]).length, 2);
  assert.equal(levelOf(null), 'none');
  assert.equal(levelOf(0), 'support');
  assert.equal(levelOf(80, 80), 'mastery');
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  const s = summarizeStudent({ playerId: 'p' }, []);
  assert.equal(s.accuracy, null);
  assert.equal(summarizeClass([], []).overallAccuracy, null);
});

await app.close();
console.log(failures === 0 ? '\nAll teacher checks passed.' : `\n${failures} teacher check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
