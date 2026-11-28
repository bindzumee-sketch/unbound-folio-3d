import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { confirmDialog } from '../ui/Modals.js';

export function createMenuScreen(app) {
  const save = SaveSystem.load();
  const root = el('div', 'screen menu-screen');
  for (let i = 0; i < 24; i += 1) {
    const mote = el('div', 'mote');
    mote.style.left = `${Math.random() * 100}%`;
    mote.style.animationDelay = `${-Math.random() * 14}s`;
    mote.style.animationDuration = `${9 + Math.random() * 8}s`;
    root.append(mote);
  }

  const column = el('div', 'menu-column');
  const newGame = button('New Game', () => {
    if (!save) {
      app.show('creator');
      return;
    }
    confirmDialog({
      message: 'Starting a new game will erase your current save. Continue?',
      confirmLabel: 'Erase and Start',
      cancelLabel: 'Keep Save',
      onConfirm: () => app.show('creator')
    });
  }, 'btn btn-primary');
  const continueButton = button('Continue', () => app.routeSave(save));
  continueButton.disabled = !save;
  column.append(
    el('h1', 'game-title', 'THE UNBOUND FOLIO'),
    el('p', 'game-subtitle', "Chronicles of the Bard's Realm"),
    newGame,
    continueButton,
    button('Settings', () => app.show('settings')),
    button('Credits', () => app.show('credits'))
  );
  root.append(column);
  app.root.append(root);
  return { destroy: () => root.remove() };
}
