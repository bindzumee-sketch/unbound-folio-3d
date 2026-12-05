import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { buildProgressView } from '../ui/ProgressView.js';

export function createProgressScreen(app, params = {}) {
  const save = SaveSystem.load();
  if (!save) {
    app.show('menu');
    return { destroy() {} };
  }
  const root = el('div', 'screen panel-screen scroll-screen');
  const column = el('div', 'menu-column wide-column');
  column.append(el('h2', 'screen-title', 'Your Progress'), buildProgressView(save), button('Back', () => app.show(params.from === 'nexus' ? 'nexus' : 'menu'), 'btn btn-primary'));
  root.append(column);
  app.root.append(root);
  return { destroy: () => root.remove() };
}
