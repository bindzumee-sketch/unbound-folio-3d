import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore, TEXT_SCALES } from '../core/SettingsStore.js';
import { confirmDialog } from '../ui/Modals.js';
import { showToast } from '../ui/Toast.js';
import { voice } from '../audio/Voice.js';
import { audio } from '../audio/AudioEngine.js';
import { fullscreenSupported, isFullscreen, toggleFullscreen } from '../core/fullscreen.js';
import { Connectivity } from '../online/Connectivity.js';
import { CloudSync } from '../online/CloudSync.js';
import { isConfigured } from '../online/config.js';
import { downloadBlob } from '../ending/Certificate.js';

export function createSettingsScreen(app) {
  const root = el('div', 'screen panel-screen scroll-screen');
  const column = el('div', 'menu-column wide-column');
  const refreshers = [];
  const refresh = () => refreshers.forEach((fn) => fn());

  const section = (title) => column.append(el('h3', '', title));
  const toggle = (label, read, change, disabled = () => false) => {
    const node = button('', () => {
      change();
      refresh();
    }, 'btn');
    refreshers.push(() => {
      node.textContent = `${label}: ${read()}`;
      node.disabled = disabled();
    });
    column.append(node);
    return node;
  };
  const slider = (label, key) => {
    const wrap = el('label', 'slider-row');
    const text = el('span', '');
    const input = el('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.setAttribute('aria-label', label);
    input.addEventListener('input', () => {
      SettingsStore.set(key, Number(input.value) / 100);
      text.textContent = `${label}: ${input.value}%`;
    });
    input.addEventListener('change', () => audio.sfx('reward'));
    refreshers.push(() => {
      input.value = String(Math.round(SettingsStore.get()[key] * 100));
      text.textContent = `${label}: ${input.value}%`;
    });
    wrap.append(text, input);
    column.append(wrap);
  };

  column.append(el('h2', 'screen-title', 'Settings'));

  section('Audio');
  toggle('Mute all sound', () => (SettingsStore.get().muted ? 'On' : 'Off'), () => {
    SettingsStore.set('muted', !SettingsStore.get().muted);
    audio.enable();
  });
  slider('Music volume', 'musicVolume');
  slider('Sound effects volume', 'sfxVolume');
  toggle('Voice narration', () => (voice.available ? (SettingsStore.get().voice ? 'On' : 'Off') : 'Not supported'), () => {
    SettingsStore.set('voice', !SettingsStore.get().voice);
    voice.stop();
  }, () => !voice.available);
  toggle('Voice speed', () => ({ 0.85: 'Slow', 1: 'Normal', 1.15: 'Fast' })[SettingsStore.get().voiceRate], () => SettingsStore.cycleVoiceRate(), () => !voice.available || !SettingsStore.get().voice);

  section('Display and accessibility');
  toggle('Reduced motion', () => (SettingsStore.get().reducedMotion ? 'On' : 'Off'), () => SettingsStore.set('reducedMotion', !SettingsStore.get().reducedMotion));
  toggle('Text size', () => `${Math.round(SettingsStore.get().textScale * 100)}%`, () => SettingsStore.cycle('textScale', TEXT_SCALES));
  toggle('High contrast', () => (SettingsStore.get().highContrast ? 'On' : 'Off'), () => SettingsStore.set('highContrast', !SettingsStore.get().highContrast));
  toggle('Fullscreen', () => (fullscreenSupported() ? (isFullscreen() ? 'On' : 'Off') : 'Unavailable'), toggleFullscreen, () => !fullscreenSupported());

  section('Your data');
  const info = el('p', 'overlay-note');
  refreshers.push(() => {
    const status = SaveSystem.info();
    info.textContent = `Storage: ${status.backend}. ${SaveSystem.hasSave() ? 'Save found on this device.' : 'No save on this device.'}`;
  });
  column.append(info);
  const exportButton = button('Export save file', () => {
    downloadBlob(new Blob([SaveSystem.exportJson()], { type: 'application/json' }), 'unbound-folio-save.json');
  }, 'btn');
  const importInput = el('input');
  importInput.type = 'file';
  importInput.accept = 'application/json,.json';
  importInput.setAttribute('aria-label', 'Import save file');
  importInput.addEventListener('change', async () => {
    const file = importInput.files[0];
    if (!file) return;
    const result = SaveSystem.importJson(await file.text());
    showToast(result.ok ? 'Save imported.' : result.error, 3000);
    refresh();
  });
  refreshers.push(() => (exportButton.disabled = !SaveSystem.hasSave()));
  const erase = button('Delete saved game', () => {
    confirmDialog({
      message: 'Delete your saved game on this device? This cannot be undone. Export a backup first if you want to keep it.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      onConfirm: async () => {
        await SaveSystem.clear();
        showToast('Saved game deleted.');
        refresh();
      }
    });
  }, 'btn');
  refreshers.push(() => (erase.disabled = !SaveSystem.hasSave()));
  column.append(exportButton, el('label', 'field-label', 'Import a save file (replaces the current save):'), importInput, erase);

  section('Online services');
  const onlineInfo = el('p', 'overlay-note');
  refreshers.push(() => {
    onlineInfo.textContent = `${Connectivity.label()}. ${isConfigured() ? '' : 'Enter a server address below, or see docs/MULTIPLAYER_AND_CLOUD.md.'}`;
  });
  column.append(onlineInfo);
  const serverInput = el('input', 'overlay-input');
  serverInput.type = 'url';
  serverInput.placeholder = 'https://your-server.example.com';
  serverInput.setAttribute('aria-label', 'Server address');
  serverInput.value = SettingsStore.get().serverUrl;
  const saveServer = button('Save server address', async () => {
    SettingsStore.set('serverUrl', serverInput.value);
    await Connectivity.check();
    refresh();
  }, 'btn');
  column.append(serverInput, saveServer);
  toggle('Cloud save', () => (SettingsStore.get().cloudEnabled ? 'On' : 'Off'), () => {
    SettingsStore.set('cloudEnabled', !SettingsStore.get().cloudEnabled);
    if (SettingsStore.get().cloudEnabled) CloudSync.sync();
  }, () => !isConfigured());
  const syncInfo = el('p', 'overlay-note');
  refreshers.push(() => (syncInfo.textContent = CloudSync.state().message || ''));
  const off = CloudSync.onChange(refresh);
  const syncNow = button('Sync now', () => CloudSync.sync(), 'btn');
  refreshers.push(() => (syncNow.disabled = !CloudSync.enabled()));
  const showCode = button('Show my sync code', () => {
    const code = CloudSync.syncCode();
    if (!code) return;
    confirmDialog({
      message: `Your sync code lets another device load your cloud save. Keep it private.\n\n${code}`,
      confirmLabel: 'Copy',
      cancelLabel: 'Close',
      onConfirm: () => {
        if (navigator.clipboard) navigator.clipboard.writeText(code).then(() => showToast('Sync code copied.', 1800));
      }
    });
  }, 'btn');
  refreshers.push(() => (showCode.disabled = !SaveSystem.hasSave()));
  const codeInput = el('input', 'overlay-input');
  codeInput.placeholder = 'Paste a sync code to link this device';
  codeInput.setAttribute('aria-label', 'Sync code');
  const link = button('Link this device', async () => {
    const result = await CloudSync.link(codeInput.value);
    showToast(result.ok ? 'Device linked and synced.' : result.error || 'Could not link.', 3200);
    refresh();
  }, 'btn');
  refreshers.push(() => (link.disabled = !isConfigured()));
  column.append(syncInfo, syncNow, showCode, codeInput, link);

  const unsubscribe = Connectivity.onChange(refresh);
  column.append(button('Back', () => app.show('menu'), 'btn btn-primary'));
  root.append(column);
  app.root.append(root);
  refresh();
  const settingsOff = SettingsStore.onChange(() => app.applySettings());
  return {
    destroy() {
      off();
      unsubscribe();
      settingsOff();
      root.remove();
    }
  };
}
