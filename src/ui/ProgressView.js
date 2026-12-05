import { el } from './dom.js';
import { openGame } from '../minigames/shell.js';
import { button } from './dom.js';
import { REALMS, shortTitle } from '../data/registry.js';
import { competencyReport, realmSummary } from '../edu/progress.js';
import { portalState } from '../core/progression.js';
import { xpProgress } from '../core/Rewards.js';
import competencyData from '../data/content/competencies.json';
import achievementData from '../data/achievements.json';
import scoring from '../data/content/scoring.json';

export function buildProgressView(save) {
  const root = el('div', 'progress-view');
  const level = xpProgress(save.economy.xp);
  root.append(
    el('p', 'overlay-sub', `${save.profile.name}${save.profile.pronouns ? ` (${save.profile.pronouns})` : ''}`),
    el('p', 'overlay-body', `Level ${level.level}  |  ${save.economy.xp} XP  |  ${save.economy.coins} coins  |  ${save.stats.streak}-day streak  |  ${save.progress.shards.length} of 7 Theme Shards`)
  );

  root.append(el('h3', '', 'Realms'));
  REALMS.forEach((entry) => {
    const summary = realmSummary(save, entry.id);
    const state = portalState(entry.id, save, scoring.unlock.minAccuracy);
    const competency = competencyData.competencies.find((c) => c.realmId === entry.id);
    const status = summary.completed ? 'Restored' : state === 'locked' ? 'Locked' : summary.stage === 'intro' ? 'Open' : 'In progress';
    const card = el('div', 'realm-card');
    card.append(
      el('h4', '', entry.realm.title),
      el('p', 'overlay-note', `${status}  |  ${competency ? competency.name : ''}`),
      el('p', 'journal-note', competency ? competency.description : ''),
      el('p', 'journal-note', `Clues ${summary.clues}/6  |  Challenge accuracy: ${summary.accuracy === null ? 'not yet' : `${summary.accuracy}%`}  |  Activity attempts: ${summary.attempts}`)
    );
    root.append(card);
  });

  root.append(el('h3', '', 'Competency progress'));
  root.append(el('p', 'overlay-note', 'Competency names are placeholders until the client supplies official competencies.'));
  competencyReport(save, competencyData.competencies).forEach((entry) => {
    root.append(el('p', 'journal-note', `${entry.name}: ${entry.percent === null ? 'no activity yet' : `${entry.percent}% (${Math.round(entry.correct * 10) / 10} of ${entry.total})`}`));
  });

  root.append(el('h3', '', 'Achievements'));
  achievementData.achievements.forEach((achievement) => {
    const done = Boolean(save.achievements[achievement.id]);
    root.append(el('p', 'journal-note', `${done ? '\u2713 Unlocked' : '\uD83D\uDD12 Locked'}: ${achievement.name}. ${achievement.description}`));
  });
  return root;
}

export function showProgressModal(save) {
  const { panel, close } = openGame('Folio Archive');
  panel.append(buildProgressView(save));
  const actions = el('div', 'overlay-nav');
  actions.append(button('Close', close, 'overlay-button overlay-primary'));
  panel.append(actions);
  actions.firstChild.focus();
}

export { shortTitle };
