import assert from 'node:assert/strict';
import { createApp, loadQuestions } from './index.js';
import { shuffleOptions, correctText } from './duel.js';
import { gradeAnswer } from '../src/edu/grading.js';

const app = createApp({ config: { questions: 3, secondsPerQuestion: 2, countdownSeconds: 0.2, revealSeconds: 0.2 } });
const port = await app.listen(0);
const base = `http://127.0.0.1:${port}`;
const bank = new Map(loadQuestions(new URL('../src/data/content/questions', import.meta.url).pathname).map((q) => [q.id, q]));

const player = (id) => ({ id, token: `${id}-secret-token-0123456789` });
const call = async (who, path, method = 'GET', body) => {
  const response = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', 'X-Player-Id': who.id, 'X-Player-Token': who.token }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, json: await response.json().catch(() => ({})) };
};
const listen = async (who, code, onState) => {
  const controller = new AbortController();
  const response = await fetch(`${base}/api/duels/${code}/events?playerId=${who.id}&token=${who.token}`, { signal: controller.signal });
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  (async () => {
    let buffer = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let split;
        while ((split = buffer.indexOf('\n\n')) >= 0) {
          const chunk = buffer.slice(0, split);
          buffer = buffer.slice(split + 2);
          const line = chunk.split('\n').find((l) => l.startsWith('data: '));
          if (line) onState(JSON.parse(line.slice(6)));
        }
      }
    } catch {
      return;
    }
  })();
  return () => controller.abort();
};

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

const alice = player('alice');
const bob = player('bob');
const mallory = { id: 'alice', token: 'wrong-token-0123456789' };

await check('duel: options are shuffled, and grading and the revealed answer still agree', () => {
  const mcqs = [...bank.values()].filter((q) => q.type === 'mcq');
  assert.ok(mcqs.length >= 30);
  const firstPosition = new Array(4).fill(0);
  let trials = 0;
  for (let round = 0; round < 400; round += 1) {
    for (const q of mcqs) {
      const s = shuffleOptions(q);
      assert.equal(correctText(s), correctText(q), 'same correct text after shuffling');
      assert.ok(gradeAnswer(s, s.answer).correct, 'new answer index is graded correct');
      assert.ok(s.options.every((o, i) => i === s.answer || !gradeAnswer(s, i).correct), 'only one option is correct');
      if (q.options.length === 4) { firstPosition[s.answer] += 1; trials += 1; }
    }
  }
  firstPosition.forEach((count) => assert.ok(count / trials > 0.2 && count / trials < 0.3, `answer position skewed: ${firstPosition}`));
  assert.equal(shuffleOptions({ type: 'tf', answer: true }).answer, true);
});

await check('health endpoint', async () => {
  const r = await fetch(`${base}/api/health`).then((x) => x.json());
  assert.equal(r.ok, true);
  assert.ok(r.questions > 10);
});

await check('rejects wrong token and missing credentials', async () => {
  assert.equal((await call(alice, '/api/leaderboard')).status, 200);
  assert.equal((await call(alice, '/api/matchmaking')).status, 200);
  assert.equal((await call(mallory, '/api/matchmaking')).status, 401);
  const anon = await fetch(`${base}/api/matchmaking`);
  assert.equal(anon.status, 401);
});

await check('cloud save: create, read, conflict, update', async () => {
  assert.equal((await call(alice, '/api/saves/alice')).status, 404);
  const first = await call(alice, '/api/saves/alice', 'PUT', { save: { version: 2, n: 1 }, knownUpdatedAt: null });
  assert.equal(first.status, 200);
  const stale = await call(alice, '/api/saves/alice', 'PUT', { save: { n: 2 }, knownUpdatedAt: 123 });
  assert.equal(stale.status, 409);
  assert.equal(stale.json.remote.save.n, 1);
  const ok = await call(alice, '/api/saves/alice', 'PUT', { save: { n: 3 }, knownUpdatedAt: first.json.updatedAt });
  assert.equal(ok.status, 200);
  assert.equal((await call(alice, '/api/saves/alice')).json.save.n, 3);
  assert.equal((await call(bob, '/api/saves/alice')).status, 403);
});

await check('private room duel: join, play, scoring, winner, leaderboard, rematch', async () => {
  const created = await call(alice, '/api/duels', 'POST', { name: 'Alice' });
  const code = created.json.code;
  assert.match(code, /^[A-Z0-9]{5}$/);
  assert.equal((await call({ id: 'carol', token: 'carol-secret-token-0123456789' }, `/api/duels/${code}/events`)).status, 403);

  const states = { alice: null, bob: null };
  const stop = [];
  stop.push(await listen(alice, code, (s) => (states.alice = s)));
  assert.equal((await call(bob, `/api/duels/${code}/join`, 'POST', { name: 'Bob' })).status, 200);
  assert.equal((await call({ id: 'dave', token: 'dave-secret-token-0123456789' }, `/api/duels/${code}/join`, 'POST', { name: 'Dave' })).status, 409);
  stop.push(await listen(bob, code, (s) => (states.bob = s)));

  const answered = new Set();
  const finished = new Promise((resolve) => {
    const tick = setInterval(async () => {
      const s = states.alice;
      if (!s) return;
      if (s.phase === 'question' && s.question && !answered.has(s.index)) {
        answered.add(s.index);
        const q = bank.get(s.question.id);
        const rightText = q.type === 'mcq' ? q.options[q.answer] : null;
        const rightIndex = q.type === 'mcq' ? s.question.options.indexOf(rightText) : -1; // the server shuffles, so find it by its text like a player
        const right = q.type === 'mcq' ? rightIndex : q.type === 'tf' ? q.answer : q.accepted[0];
        const wrong = q.type === 'mcq' ? (rightIndex + 1) % s.question.options.length : q.type === 'tf' ? !q.answer : 'zzz';
        assert.equal(JSON.stringify(s.question).includes('"answer"'), false, 'question leaked the answer');
        await call(alice, `/api/duels/${code}/answer`, 'POST', { qIndex: s.index, choice: right });
        await call(bob, `/api/duels/${code}/answer`, 'POST', { qIndex: s.index, choice: wrong });
        const again = await call(alice, `/api/duels/${code}/answer`, 'POST', { qIndex: s.index, choice: right });
        assert.equal(again.status, 409, 'double answer accepted');
      }
      if (s.phase === 'finished') {
        clearInterval(tick);
        resolve(s);
      }
    }, 50);
  });
  const final = await Promise.race([finished, new Promise((_, reject) => setTimeout(() => reject(new Error('duel timed out')), 15000))]);
  assert.equal(final.result.winnerId, 'alice');
  assert.equal(final.result.ranking[0].correct, 3);
  assert.equal(final.result.ranking[1].score, 0);
  assert.ok(final.result.ranking[0].score >= 300, `score ${final.result.ranking[0].score}`);
  const board = (await call(alice, '/api/leaderboard')).json.leaderboard;
  assert.equal(board[0].name, 'Alice');
  assert.equal(board[0].wins, 1);

  await call(alice, `/api/duels/${code}/rematch`, 'POST');
  assert.equal(states.bob.phase, 'finished');
  await call(bob, `/api/duels/${code}/rematch`, 'POST');
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.ok(['countdown', 'question'].includes(states.alice.phase), `phase ${states.alice.phase}`);
  assert.equal(states.alice.players.every((p) => p.score === 0), true);
  stop.forEach((fn) => fn());
});

await check('matchmaking pairs two waiting players into a room', async () => {
  const p1 = player('zed');
  const p2 = player('yan');
  assert.equal((await call(p1, '/api/matchmaking', 'POST', { name: 'Zed' })).json.status, 'waiting');
  const second = await call(p2, '/api/matchmaking', 'POST', { name: 'Yan' });
  assert.equal(second.json.status, 'matched');
  const polled = await call(p1, '/api/matchmaking');
  assert.equal(polled.json.status, 'matched');
  assert.equal(polled.json.code, second.json.code);
});

await app.close();
console.log(failures === 0 ? '\nServer tests passed.' : `\n${failures} server test(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
