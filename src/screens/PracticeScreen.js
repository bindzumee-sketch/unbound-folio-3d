import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { Economy } from '../core/Economy.js';
import { portalState } from '../core/progression.js';
import { REALMS, shortTitle } from '../data/registry.js';
import { allQuestions, pickQuestions } from '../edu/QuestionBank.js';
import { runActivity } from '../edu/ActivityRunner.js';
import { showToast } from '../ui/Toast.js';
import scoring from '../data/content/scoring.json';

const MODES = [
  { id: 'standard', name: 'Standard Quiz', text: 'Eight mixed questions at your own pace.' },
  { id: 'timed', name: 'Timed Quiz', text: 'Each question has a time limit. Unanswered questions count as incorrect.' },
  { id: 'challenge', name: 'Knowledge Challenge', text: 'Questions get harder as you go: easy, then medium, then hard.' }
];

export function createPracticeScreen(app) {
  const save = SaveSystem.load();
  if (!save) {
    app.show('menu');
    return { destroy() {} };
  }
  const open = REALMS.filter((entry) => portalState(entry.id, save, scoring.unlock.minAccuracy) !== 'locked');
  const chosen = new Set(open.map((entry) => entry.id));
  let mode = 'standard';
  let difficulty = 0;

  const root = el('div', 'screen panel-screen scroll-screen');
  const column = el('div', 'menu-column wide-column');
  column.append(el('h2', 'screen-title', 'Practice Hall'), el('p', 'creator-note', 'Strengthen what you have learned. Questions come from the realms you have unlocked. Rewards go up only when you beat your best score, so there is no benefit to repeating the same quiz.'));

  column.append(el('h3', '', 'Realms'));
  open.forEach((entry) => {
    const label = el('label', 'check-row');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = true;
    box.addEventListener('change', () => (box.checked ? chosen.add(entry.id) : chosen.delete(entry.id)));
    label.append(box, el('span', '', ` ${shortTitle(entry.realm)}`));
    column.append(label);
  });

  column.append(el('h3', '', 'Mode'));
  MODES.forEach((entry, i) => {
    const label = el('label', 'check-row');
    const radio = el('input');
    radio.type = 'radio';
    radio.name = 'mode';
    radio.checked = i === 0;
    radio.addEventListener('change', () => (mode = entry.id));
    label.append(radio, el('span', '', ` ${entry.name}: ${entry.text}`));
    column.append(label);
  });

  column.append(el('h3', '', 'Difficulty'));
  const select = el('select', 'overlay-input');
  select.setAttribute('aria-label', 'Difficulty');
  [['All levels', 0], ['Easy', 1], ['Medium', 2], ['Hard', 3]].forEach(([text, value]) => {
    const option = el('option', '', text);
    option.value = String(value);
    select.append(option);
  });
  select.addEventListener('change', () => (difficulty = Number(select.value)));
  column.append(select);

  const history = Object.entries(save.activities).filter(([id]) => id.startsWith('practice:'));
  if (history.length) {
    column.append(el('h3', '', 'Your best scores'));
    history.forEach(([id, entry]) => column.append(el('p', 'journal-note', `${id.replace('practice:', '')}: best ${entry.best}% in ${entry.attempts} attempts`)));
  }

  const start = () => {
    const realmIds = [...chosen];
    if (!realmIds.length) {
      showToast('Choose at least one realm.', 2200);
      return;
    }
    const questions = pickQuestions(allQuestions(), { realmIds, mode, difficulty: difficulty || null, count: 8 });
    if (questions.length < 3) {
      showToast('Not enough questions match those choices. Pick more realms or all levels.', 3200);
      return;
    }
    const key = realmIds.length === 1 ? `realm${realmIds[0]}` : 'mixed';
    const modeInfo = MODES.find((entry) => entry.id === mode);
    runActivity({
      title: modeInfo.name,
      objective: 'Strengthen your understanding of how composers use character, setting, plot, conflict, and dialogue to develop theme.',
      instructions: [modeInfo.text, 'Read the explanation after each question, even when you are correct.'],
      questions,
      timed: mode === 'timed',
      onDone: (result) => {
        Economy.recordActivity(`practice:${key}:${mode}`, result);
        Economy.rewardForPercent(`practice:${key}:${mode}`, result.percent, 'practice', 'Practice');
      }
    });
  };

  column.append(button('Start', start, 'btn btn-primary'), button('Back', () => app.show('menu'), 'btn'));
  root.append(column);
  app.root.append(root);
  return { destroy: () => root.remove() };
}
