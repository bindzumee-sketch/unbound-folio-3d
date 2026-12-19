import { gradeAnswer } from '../src/edu/grading.js';

export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const publicQuestion = (q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.type === 'mcq' ? q.options : null });

/**
 * Returns the question with its multiple-choice options in a random order and `answer`
 * pointing at the same option. The question banks store the correct answer first, so
 * without this the first button in a duel would almost always be the right one.
 */
export function shuffleOptions(q, random = Math.random) {
  if (q.type !== 'mcq' || !Array.isArray(q.options)) return q;
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

export function correctText(q) {
  if (q.type === 'mcq') return q.options[q.answer];
  if (q.type === 'tf') return q.answer ? 'True' : 'False';
  return q.accepted[0];
}

export class Duel {
  constructor({ code, pickQuestions, config, now = Date.now, timers = { setTimeout, clearTimeout }, onFinish }) {
    this.code = code;
    this.pickQuestions = pickQuestions;
    this.config = config;
    this.now = now;
    this.timers = timers;
    this.onFinish = onFinish;
    this.players = new Map();
    this.subscribers = new Map();
    this.votes = new Set();
    this.questions = pickQuestions().map((q) => shuffleOptions(q));
    this.phase = 'lobby';
    this.index = -1;
    this.current = {};
    this.deadline = 0;
    this.timer = null;
    this.createdAt = now();
    this.lastActivity = now();
  }

  schedule(fn, ms) {
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.timer = this.timers.setTimeout(fn, ms);
  }

  addPlayer({ id, name }) {
    this.lastActivity = this.now();
    const existing = this.players.get(id);
    if (existing) {
      existing.name = name;
      return true;
    }
    if (this.players.size >= 2) return false;
    this.players.set(id, { id, name, score: 0, answers: [], connected: false });
    if (this.players.size === 2 && this.phase === 'lobby') this.startCountdown();
    this.broadcast();
    return true;
  }

  startCountdown() {
    this.phase = 'countdown';
    this.deadline = this.now() + this.config.countdownSeconds * 1000;
    this.schedule(() => this.nextQuestion(), this.config.countdownSeconds * 1000);
  }

  nextQuestion() {
    this.index += 1;
    if (this.index >= this.questions.length) {
      this.finish();
      return;
    }
    this.phase = 'question';
    this.current = {};
    const ms = this.config.secondsPerQuestion * 1000;
    this.startedAt = this.now();
    this.deadline = this.startedAt + ms;
    this.schedule(() => this.reveal(), ms + 200);
    this.broadcast();
  }

  answer(playerId, qIndex, choice) {
    this.lastActivity = this.now();
    const player = this.players.get(playerId);
    if (!player) return { ok: false, error: 'not-in-room' };
    if (this.phase !== 'question' || qIndex !== this.index) return { ok: false, error: 'not-current' };
    if (this.current[playerId]) return { ok: false, error: 'already-answered' };
    const now = this.now();
    if (now > this.deadline + 200) return { ok: false, error: 'too-late' };
    const question = this.questions[this.index];
    const graded = gradeAnswer(question, choice);
    const remaining = Math.max(0, this.deadline - now) / (this.config.secondsPerQuestion * 1000);
    const points = graded.correct ? this.config.basePoints + Math.round(this.config.maxTimeBonus * remaining) : 0;
    this.current[playerId] = { choice, correct: graded.correct, points };
    player.score += points;
    player.answers.push({ qIndex, correct: graded.correct, points });
    if ([...this.players.keys()].every((id) => this.current[id])) this.reveal();
    else this.broadcast();
    return { ok: true };
  }

  reveal() {
    if (this.phase !== 'question') return;
    this.phase = 'reveal';
    this.schedule(() => this.nextQuestion(), this.config.revealSeconds * 1000);
    this.broadcast();
  }

  result() {
    const ranking = [...this.players.values()]
      .map((p) => ({ id: p.id, name: p.name, score: p.score, correct: p.answers.filter((a) => a.correct).length }))
      .sort((a, b) => b.score - a.score);
    const tie = ranking.length > 1 && ranking[0].score === ranking[1].score;
    return { ranking, winnerId: tie ? null : ranking[0]?.id ?? null, total: this.questions.length };
  }

  finish() {
    this.phase = 'finished';
    this.timer = null;
    this.final = this.result();
    if (this.onFinish) this.onFinish(this.final, this);
    this.broadcast();
  }

  rematch(playerId) {
    if (this.phase !== 'finished' || !this.players.has(playerId)) return false;
    this.votes.add(playerId);
    if (this.votes.size >= this.players.size && this.players.size === 2) {
      this.players.forEach((p) => {
        p.score = 0;
        p.answers = [];
      });
      this.votes.clear();
      this.questions = this.pickQuestions().map((q) => shuffleOptions(q));
      this.index = -1;
      this.startCountdown();
    }
    this.broadcast();
    return true;
  }

  subscribe(playerId, send) {
    const player = this.players.get(playerId);
    if (!player) return false;
    this.subscribers.set(playerId, send);
    player.connected = true;
    this.broadcast();
    return true;
  }

  unsubscribe(playerId, send) {
    if (this.subscribers.get(playerId) !== send) return;
    this.subscribers.delete(playerId);
    const player = this.players.get(playerId);
    if (player) player.connected = false;
    this.broadcast();
  }

  stateFor(playerId) {
    const question = this.questions[this.index];
    const showQuestion = (this.phase === 'question' || this.phase === 'reveal') && question;
    return {
      code: this.code,
      phase: this.phase,
      index: this.index,
      total: this.questions.length,
      secondsPerQuestion: this.config.secondsPerQuestion,
      deadline: this.deadline,
      serverNow: this.now(),
      you: playerId,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, score: p.score, connected: p.connected, answered: Boolean(this.current[p.id]) })),
      question: showQuestion ? publicQuestion(question) : null,
      reveal: this.phase === 'reveal' && question
        ? { correct: correctText(question), results: [...this.players.keys()].map((id) => ({ id, correct: Boolean(this.current[id]?.correct), points: this.current[id]?.points || 0, answered: Boolean(this.current[id]) })) }
        : null,
      result: this.phase === 'finished' ? this.final : null,
      rematch: [...this.votes]
    };
  }

  broadcast() {
    this.subscribers.forEach((send, playerId) => send(JSON.stringify(this.stateFor(playerId))));
  }

  dispose() {
    if (this.timer) this.timers.clearTimeout(this.timer);
    this.subscribers.clear();
  }
}
