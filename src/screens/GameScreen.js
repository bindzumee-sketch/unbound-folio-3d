import { RenderHost } from '../engine/RenderHost.js';
import { RealmWorld } from '../engine/RealmWorld.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { confirmDialog, showJournal, showPauseMenu } from '../ui/Modals.js';
import { showToast } from '../ui/Toast.js';
import { RealmQuest } from '../quest/RealmQuest.js';
import { realmById } from '../data/registry.js';
import { createWorldRuntime } from './WorldRuntime.js';
import { showSideTasks } from '../ui/SideTasks.js';

export function createGameScreen(app, params = {}) {
  const entry = realmById(params.realmId || 1);
  const save = SaveSystem.load();
  if (!save) {
    app.show('menu');
    return { destroy() {} };
  }
  if (!RenderHost.supported()) {
    showToast('Your browser could not start 3D graphics. Try a different browser.', 5000);
    app.show('menu');
    return { destroy() {} };
  }

  let quest = null;
  const runtime = createWorldRuntime({
    app,
    save,
    map: entry.map,
    World: RealmWorld,
    handlers: {
      onJournal: () => showJournal(quest.journalData()),
      onSideTasks: () => showSideTasks(entry.id),
      onNexus: () =>
        confirmDialog({
          message: 'Return to the Scriptorium Nexus? Your progress is saved at each step.',
          confirmLabel: 'Go to Nexus',
          cancelLabel: 'Stay',
          onConfirm: () => app.show('nexus')
        }),
      onMenu: () => showPauseMenu({ onNexus: () => app.show('nexus'), onMenu: () => app.show('menu'), onSettings: () => app.show('settings') }),
      leave: () => app.show('nexus'),
      showEnding: () => app.show('ending')
    }
  });
  quest = new RealmQuest(runtime.game, entry.realm);
  quest.start();
  runtime.start();
  return { destroy: runtime.destroy };
}
