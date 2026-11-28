import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { confirmDialog } from '../ui/Modals.js';
import { showToast } from '../ui/Toast.js';

export function createSettingsScreen(app) {
  const root = el('div', 'screen panel-screen');
  const column = el('div', 'menu-column');
  const motion = button('', () => {
    SettingsStore.set('reducedMotion', !SettingsStore.get().reducedMotion);
    app.applySettings();
    refresh();
  });
  const fullscreen = button('', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  });
  const erase = button('Delete Saved Game', () => {
    confirmDialog({
      message: 'Delete your saved game? This cannot be undone.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      onConfirm: () => {
        SaveSystem.clear();
        refresh();
        showToast('Saved game deleted.');
      }
    });
  });

  function refresh() {
    motion.textContent = `Reduced Motion: ${SettingsStore.get().reducedMotion ? 'On' : 'Off'}`;
    const available = Boolean(document.fullscreenEnabled);
    fullscreen.disabled = !available;
    fullscreen.textContent = available ? `Fullscreen: ${document.fullscreenElement ? 'On' : 'Off'}` : 'Fullscreen: Unavailable';
    erase.disabled = !SaveSystem.hasSave();
  }

  document.addEventListener('fullscreenchange', refresh);
  column.append(el('h2', 'screen-title', 'Settings'), motion, fullscreen, erase, button('Back', () => app.show('menu'), 'btn btn-primary'));
  root.append(column);
  app.root.append(root);
  refresh();
  return {
    destroy() {
      document.removeEventListener('fullscreenchange', refresh);
      root.remove();
    }
  };
}
