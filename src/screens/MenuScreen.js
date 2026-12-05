import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { xpProgress } from '../core/Rewards.js';
import { confirmDialog } from '../ui/Modals.js';
import { Connectivity } from '../online/Connectivity.js';

export function createMenuScreen(app) {
  const save = SaveSystem.load();
  const root = el('div', 'screen menu-screen scroll-screen');
  for (let i = 0; i < 24; i += 1) {
    const mote = el('div', 'mote');
    mote.style.left = `${Math.random() * 100}%`;
    mote.style.animationDelay = `${-Math.random() * 14}s`;
    mote.style.animationDuration = `${9 + Math.random() * 8}s`;
    root.append(mote);
  }

  const column = el('div', 'menu-column');
  column.append(el('h1', 'game-title', 'THE UNBOUND FOLIO'), el('p', 'game-subtitle', "Chronicles of the Bard's Realm"));
  if (save) {
    const level = xpProgress(save.economy.xp).level;
    column.append(el('p', 'profile-chip', `${save.profile.name}  |  Level ${level}  |  ${save.progress.shards.length} of 7 Theme Shards`));
  }

  const cont = button('Continue', () => app.routeSave(save), 'btn btn-primary');
  cont.disabled = !save;
  const newGame = button('New Game', () => {
    if (!save) {
      app.show('creator');
      return;
    }
    confirmDialog({
      message: 'Starting a new game will erase your current save on this device. Continue?',
      confirmLabel: 'Erase and Start',
      cancelLabel: 'Keep Save',
      onConfirm: async () => {
        await SaveSystem.clear();
        app.show('creator');
      }
    });
  });
  column.append(cont, newGame);

  const grid = el('div', 'menu-grid');
  const needSave = (label, screen, params) => {
    const node = button(label, () => app.show(screen, params), 'btn');
    node.disabled = !save;
    return node;
  };
  grid.append(
    needSave('Practice Hall', 'practice'),
    button('Knowledge Duel', () => app.show('duel'), 'btn'),
    needSave('Wardrobe and Profile', 'wardrobe'),
    needSave('Progress', 'progress'),
    button('Settings', () => app.show('settings'), 'btn'),
    button('Credits', () => app.show('credits'), 'btn')
  );
  column.append(grid);

  const badge = el('p', 'status-badge');
  const showStatus = () => {
    badge.textContent = Connectivity.label();
    badge.dataset.state = Connectivity.status;
  };
  showStatus();
  const off = Connectivity.onChange(showStatus);
  column.append(badge);
  if (!save) column.append(el('p', 'overlay-note', 'Create a profile with New Game to unlock the Practice Hall, Wardrobe, and Progress.'));
  root.append(column);
  app.root.append(root);
  return {
    destroy() {
      off();
      root.remove();
    }
  };
}
