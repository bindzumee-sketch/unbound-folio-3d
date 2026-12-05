import { el, button } from '../ui/dom.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { initOnline } from '../online/index.js';
import { audio } from '../audio/AudioEngine.js';
import { voice } from '../audio/Voice.js';
import { showToast } from '../ui/Toast.js';

export function createSplashScreen(app) {
  const root = el('div', 'screen menu-screen');
  const column = el('div', 'menu-column');
  const status = el('p', 'overlay-sub', 'Loading...');
  status.setAttribute('role', 'status');
  const bar = el('div', 'meter-bar');
  const fill = el('div', 'meter-fill');
  bar.append(fill);
  const actions = el('div', 'splash-actions');
  column.append(el('h1', 'game-title', 'THE UNBOUND FOLIO'), el('p', 'game-subtitle', "Chronicles of the Bard's Realm"), bar, status, actions);
  root.append(column);
  app.root.append(root);

  const begin = (withSound) => {
    SettingsStore.set('muted', !withSound);
    audio.enable();
    voice.unlock();
    app.show('menu');
  };

  (async () => {
    fill.style.width = '25%';
    status.textContent = 'Loading your saved data...';
    let info = { notice: '' };
    try {
      info = await SaveSystem.init();
    } catch {
      info = { notice: 'Saved data could not be read on this device.' };
    }
    fill.style.width = '65%';
    status.textContent = 'Checking online services...';
    try {
      await initOnline();
    } catch {
      status.textContent = 'Offline mode.';
    }
    fill.style.width = '100%';
    status.textContent = info.loaded ? 'Welcome back. Ready when you are.' : 'Ready.';
    if (info.notice) showToast(info.notice, 6000);
    if (audio.supported) {
      actions.append(button('Start with Sound', () => begin(true), 'btn btn-primary'), button('Play Silently', () => begin(false), 'btn'));
    } else {
      actions.append(button('Start', () => begin(false), 'btn btn-primary'));
    }
    actions.firstChild.focus();
  })();

  return { destroy: () => root.remove() };
}
