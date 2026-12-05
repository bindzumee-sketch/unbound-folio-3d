import { el, button } from '../ui/dom.js';
import { trackModal } from '../ui/modalState.js';

export const starText = (stars) => `${'\u2605'.repeat(stars)}${'\u2606'.repeat(3 - stars)} (${stars} of 3 stars)`;

export function showResultCard({ title, percent, stars, details = [], rewards = null, continueLabel = 'Continue', onClose }) {
  const root = el('div', 'overlay');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', title);
  const panel = el('div', 'overlay-panel modal-small');
  root.append(panel);
  document.body.append(root);
  const release = trackModal();
  panel.append(el('h2', 'award-title', title), el('p', 'result-score', `${percent}%`), el('p', 'overlay-sub result-stars', starText(stars)));
  details.forEach((line) => panel.append(el('p', 'overlay-body', line)));
  if (rewards && (rewards.xp || rewards.coins)) panel.append(el('p', 'overlay-note', `Rewards earned: +${rewards.xp} XP, +${rewards.coins} coins`));
  const actions = el('div', 'overlay-nav');
  actions.append(
    button(continueLabel, () => {
      root.remove();
      release();
      if (onClose) onClose();
    }, 'overlay-button overlay-primary')
  );
  panel.append(actions);
  actions.firstChild.focus();
}
