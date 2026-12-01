import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { confirmDialog } from '../ui/Modals.js';
import { showToast } from '../ui/Toast.js';
import { voice } from '../audio/Voice.js';
import { fullscreenSupported, isFullscreen, toggleFullscreen } from '../core/fullscreen.js';

export function createSettingsScreen(app) {
  const root = el('div', 'screen panel-screen');
  const column = el('div', 'menu-column');
  const motion = button('', () => {
    SettingsStore.set('reducedMotion', !SettingsStore.get().reducedMotion);
    app.applySettings();
    refresh();
  });
  const voiceToggle = button('', () => {
    SettingsStore.set('voice', !SettingsStore.get().voice);
    voice.stop();
    refresh();
  });
  const voiceSpeed = button('', () => {
    SettingsStore.cycleVoiceRate();
    refresh();
  });
  const fullscreen = button('', toggleFullscreen);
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
    const settings = SettingsStore.get();
    voiceToggle.textContent = voice.available ? `Voice Narration: ${settings.voice ? 'On' : 'Off'}` : 'Voice Narration: Not supported';
    voiceToggle.disabled = !voice.available;
    const speedNames = { 0.85: 'Slow', 1: 'Normal', 1.15: 'Fast' };
    voiceSpeed.textContent = `Voice Speed: ${speedNames[settings.voiceRate]}`;
    voiceSpeed.disabled = !voice.available || !settings.voice;
    const available = fullscreenSupported();
    fullscreen.disabled = !available;
    fullscreen.textContent = available ? `Fullscreen: ${isFullscreen() ? 'On' : 'Off'}` : 'Fullscreen: Unavailable';
    erase.disabled = !SaveSystem.hasSave();
  }

  document.addEventListener('fullscreenchange', refresh);
  document.addEventListener('webkitfullscreenchange', refresh);
  column.append(el('h2', 'screen-title', 'Settings'), motion, voiceToggle, voiceSpeed, fullscreen, erase, button('Back', () => app.show('menu'), 'btn btn-primary'));
  root.append(column);
  app.root.append(root);
  refresh();
  return {
    destroy() {
      document.removeEventListener('fullscreenchange', refresh);
      document.removeEventListener('webkitfullscreenchange', refresh);
      root.remove();
    }
  };
}
