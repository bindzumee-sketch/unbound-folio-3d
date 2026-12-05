import { el, button } from './dom.js';
import { openGame } from '../minigames/shell.js';

export function showBriefing({ title, sections = [], steps = [], startLabel = 'Begin', cancelLabel = null, onStart, onCancel }) {
  const { panel, close } = openGame(title);
  sections.forEach((section) => {
    panel.append(el('h3', '', section.heading), el('p', 'overlay-body', section.text));
  });
  if (steps.length) {
    panel.append(el('h3', '', 'How it works'));
    const list = el('ol', 'score-list');
    steps.forEach((step) => list.append(el('li', '', step)));
    panel.append(list);
  }
  const actions = el('div', 'overlay-nav');
  if (cancelLabel) {
    actions.append(
      button(cancelLabel, () => {
        close();
        if (onCancel) onCancel();
      }, 'overlay-button')
    );
  }
  actions.append(
    button(startLabel, () => {
      close();
      if (onStart) onStart();
    }, 'overlay-button overlay-primary')
  );
  panel.append(actions);
  actions.lastChild.focus();
}
