import { el, button } from '../ui/dom.js';
import credits from '../data/story/credits.json';

export function createCreditsScreen(app) {
  const root = el('div', 'screen panel-screen');
  const column = el('div', 'menu-column credits-column');
  column.append(el('h2', 'screen-title', 'Credits'));
  credits.sections.forEach((section) => {
    column.append(el('h3', 'credits-heading', section.heading));
    section.lines.forEach((line) => column.append(el('p', 'credits-line', line)));
  });
  column.append(button('Back', () => app.show('menu'), 'btn btn-primary'));
  root.append(column);
  app.root.append(root);
  return { destroy: () => root.remove() };
}
