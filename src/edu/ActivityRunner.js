import { el, button } from '../ui/dom.js';
import { openGame, optionButton, shuffled } from '../minigames/shell.js';
import { gradeAnswer, percentOf, starsFor } from './grading.js';
import { secondsFor } from './QuestionBank.js';
import { starText } from './ResultCard.js';
import { audio } from '../audio/AudioEngine.js';
import scoring from '../data/content/scoring.json';
import competencyData from '../data/content/competencies.json';

const DIFFICULTY = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
const competencyName = (id) => competencyData.competencies.find((c) => c.id === id)?.name || id;
const round2 = (n) => Math.round(n * 100) / 100;

function correctText(q) {
  switch (q.type) {
    case 'mcq':
      return q.options[q.answer];
    case 'tf':
      return q.answer ? 'True' : 'False';
    case 'id':
      return q.accepted[0];
    case 'match':
      return q.pairs.map((p) => `${p.left} = ${p.right}`).join('; ');
    default:
      return q.sampleAnswer || '';
  }
}

function choiceWidget(q, items, onChange) {
  const box = el('div', 'game-options');
  box.setAttribute('role', 'radiogroup');
  let chosen = null;
  const nodes = items.map((item) => {
    const node = optionButton(item.text, () => {
      chosen = item.value;
      nodes.forEach((entry) => {
        entry.node.classList.toggle('selected', entry.item.value === chosen);
        entry.node.setAttribute('aria-checked', String(entry.item.value === chosen));
      });
      onChange(true);
    });
    node.setAttribute('role', 'radio');
    node.setAttribute('aria-checked', 'false');
    box.append(node);
    return { node, item };
  });
  return {
    node: box,
    getAnswer: () => chosen,
    lock(correctValue) {
      nodes.forEach(({ node, item }) => {
        node.disabled = true;
        if (item.value === correctValue) {
          node.classList.add('correct');
          node.textContent = `\u2713 ${item.text}`;
        } else if (item.value === chosen) {
          node.classList.add('wrong');
          node.textContent = `\u2717 ${item.text}`;
        }
      });
    }
  };
}

function textWidget(q, multiline, onChange) {
  const input = multiline ? el('textarea', 'overlay-textarea') : el('input', 'overlay-input');
  if (multiline) input.rows = 4;
  else input.type = 'text';
  input.setAttribute('aria-label', 'Your answer');
  input.autocomplete = 'off';
  input.addEventListener('input', () => onChange(input.value.trim().length > 0));
  return { node: input, getAnswer: () => input.value, lock: () => (input.disabled = true), focus: () => input.focus() };
}

function matchWidget(q, onChange) {
  const rights = shuffled(q.pairs.map((pair, i) => ({ text: pair.right, i })));
  const given = Array(q.pairs.length).fill(null);
  let selectedLeft = null;
  const box = el('div', 'match-box');
  const render = () => {
    box.replaceChildren();
    const left = el('div', 'match-col');
    const right = el('div', 'match-col');
    q.pairs.forEach((pair, i) => {
      const number = given[i] === null ? '' : ` [${rights.findIndex((r) => r.i === given[i]) + 1}]`;
      const node = optionButton(`${i + 1}. ${pair.left}${number}`, () => {
        selectedLeft = selectedLeft === i ? null : i;
        if (given[i] !== null) given[i] = null;
        render();
        onChange(given.every((g) => g !== null));
      });
      if (selectedLeft === i) node.classList.add('selected');
      left.append(node);
    });
    rights.forEach((option, position) => {
      const taken = given.includes(option.i);
      const owner = given.indexOf(option.i);
      const node = optionButton(`${position + 1}) ${option.text}${taken ? ` (to ${owner + 1})` : ''}`, () => {
        if (selectedLeft === null || taken) return;
        given[selectedLeft] = option.i;
        selectedLeft = null;
        render();
        onChange(given.every((g) => g !== null));
      });
      node.disabled = taken;
      right.append(node);
    });
    box.append(left, right);
  };
  render();
  return {
    node: box,
    getAnswer: () => given,
    lock() {
      box.querySelectorAll('button').forEach((b) => (b.disabled = true));
    }
  };
}

export function runActivity(config) {
  const { title, objective, instructions = [], questions, timed = false, passPercent = scoring.pass.activity, onDone, onCancel, retry = true } = config;
  const { panel, close } = openGame(title);
  const body = el('div');
  panel.append(body);
  let index = 0;
  let answers = [];
  let timerId = null;
  const stopTimer = () => {
    if (timerId) clearInterval(timerId);
    timerId = null;
  };

  function intro() {
    body.replaceChildren(el('p', 'overlay-sub', 'Learning objective'), el('p', 'overlay-body', objective));
    const list = el('ul', 'score-list');
    instructions.forEach((line) => list.append(el('li', '', line)));
    list.append(
      el('li', '', `${questions.length} questions${timed ? ', each with a time limit' : ''}.`),
      el('li', '', 'Each question is worth the same. Matching and short answers can earn partial credit.'),
      el('li', '', `You pass with ${passPercent}% or more. Stars: 1 at ${scoring.stars.one}%, 2 at ${scoring.stars.two}%, 3 at ${scoring.stars.three}%.`)
    );
    const actions = el('div', 'overlay-nav');
    actions.append(
      button('Cancel', () => {
        close();
        if (onCancel) onCancel();
      }, 'overlay-button'),
      button('Start', () => {
        index = 0;
        answers = [];
        question();
      }, 'overlay-button overlay-primary')
    );
    body.append(list, actions);
  }

  function question() {
    stopTimer();
    const q = questions[index];
    body.replaceChildren();
    const bar = el('div', 'meter-bar');
    const fill = el('div', 'meter-fill');
    fill.style.width = `${(index / questions.length) * 100}%`;
    bar.append(fill);
    body.append(el('p', 'overlay-note', `Question ${index + 1} of ${questions.length}  |  ${DIFFICULTY[q.difficulty]}  |  ${competencyName(q.competencyId)}`), bar);

    let timeLeft = timed ? secondsFor(q) : null;
    let timerText = null;
    if (timed) {
      timerText = el('p', 'timer-text');
      timerText.setAttribute('role', 'timer');
      body.append(timerText);
    }
    body.append(el('p', 'overlay-body', q.prompt));

    const submit = button('Submit Answer', () => finish(false), 'overlay-button overlay-primary');
    submit.disabled = true;
    const ready = (value) => (submit.disabled = !value);
    let widget;
    if (q.type === 'mcq') widget = choiceWidget(q, q.options.map((text, value) => ({ text, value })).sort(() => Math.random() - 0.5), ready);
    else if (q.type === 'tf') widget = choiceWidget(q, [{ text: 'True', value: true }, { text: 'False', value: false }], ready);
    else if (q.type === 'id') widget = textWidget(q, false, ready);
    else if (q.type === 'short') widget = textWidget(q, true, ready);
    else widget = matchWidget(q, ready);
    if (q.type === 'match') body.append(el('p', 'overlay-note', 'Tap an item on the left, then tap its match on the right.'));
    const feedback = el('div', 'game-feedback-box');
    const actions = el('div', 'overlay-nav');
    actions.append(submit);
    body.append(widget.node, feedback, actions);
    if (widget.focus) widget.focus();
    if (q.type === 'id') widget.node.addEventListener('keydown', (event) => event.key === 'Enter' && !submit.disabled && finish(false));

    const startedAt = performance.now();
    function finish(timedOut) {
      stopTimer();
      const result = gradeAnswer(q, widget.getAnswer());
      answers.push({ id: q.id, competencyId: q.competencyId, given: widget.getAnswer(), score: result.score, correct: result.correct, ms: Math.round(performance.now() - startedAt), timedOut });
      widget.lock(q.type === 'mcq' ? q.answer : q.answer);
      submit.remove();
      const verdict = result.correct ? '\u2713 Correct!' : result.score > 0 ? `\u25D0 Partly correct (${Math.round(result.score * 100)}%).` : timedOut ? "\u23F1 Time's up." : '\u2717 Not quite.';
      feedback.replaceChildren(el('p', 'game-feedback-title', verdict));
      if (!result.correct) feedback.append(el('p', 'overlay-body', `Correct answer: ${correctText(q)}`));
      feedback.append(el('p', 'overlay-body', q.explanation));
      audio.sfx(result.correct ? 'correct' : 'wrong');
      actions.append(
        button(index + 1 >= questions.length ? 'See Results' : 'Next Question', () => {
          index += 1;
          if (index < questions.length) question();
          else summary();
        }, 'overlay-button overlay-primary')
      );
      actions.firstChild.focus();
    }

    if (timed) {
      const update = () => (timerText.textContent = `Time left: ${Math.max(0, Math.ceil(timeLeft))} seconds`);
      update();
      timerId = setInterval(() => {
        timeLeft -= 0.25;
        update();
        if (timeLeft <= 0) finish(true);
      }, 250);
    }
  }

  function summary() {
    const count = questions.length;
    const points = answers.reduce((sum, a) => sum + a.score, 0);
    const percent = percentOf(points, count);
    const byCompetency = {};
    answers.forEach((a) => {
      const entry = byCompetency[a.competencyId] || { correct: 0, total: 0 };
      entry.correct = round2(entry.correct + a.score);
      entry.total += 1;
      byCompetency[a.competencyId] = entry;
    });
    const stars = starsFor(percent, scoring.stars);
    const passed = percent >= passPercent;
    const result = {
      percent,
      points: round2(points),
      count,
      correct: answers.filter((a) => a.correct).length,
      timeMs: answers.reduce((sum, a) => sum + a.ms, 0),
      passed,
      stars,
      byCompetency,
      answers
    };
    audio.sfx(passed ? 'success' : 'defeat');
    body.replaceChildren(
      el('p', 'result-score', `${percent}%`),
      el('p', 'overlay-sub result-stars', starText(stars)),
      el('p', 'overlay-body', passed ? `Well done. You passed (needed ${passPercent}%).` : `Not yet. You needed ${passPercent}% to pass, and you can try again.`),
      el('p', 'overlay-note', `${result.correct} of ${count} fully correct  |  ${Math.round(result.timeMs / 1000)} seconds total`)
    );
    body.append(el('h3', '', 'Performance by competency'));
    Object.entries(byCompetency).forEach(([id, stats]) => {
      body.append(el('p', 'journal-note', `${competencyName(id)}: ${Math.round((stats.correct / stats.total) * 100)}% (${stats.correct} of ${stats.total})`));
    });
    body.append(el('h3', '', 'Review'));
    answers.forEach((a, i) => body.append(el('p', 'journal-note', `${a.correct ? '\u2713' : a.score > 0 ? '\u25D0' : '\u2717'} ${i + 1}. ${questions[i].prompt}`)));
    const actions = el('div', 'overlay-nav');
    if (!passed && retry) actions.append(button('Try Again', intro, 'overlay-button'));
    actions.append(
      button('Finish', () => {
        close();
        if (onDone) onDone(result);
      }, 'overlay-button overlay-primary')
    );
    body.append(actions);
  }

  intro();
}
