import { RenderHost } from '../engine/RenderHost.js';
import { NexusWorld } from '../engine/NexusWorld.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { overallAccuracy, realmAccuracies } from '../core/Scoring.js';
import { SAVE_SCENES } from '../core/constants.js';
import { confirmDialog, showArchive } from '../ui/Modals.js';
import { showToast } from '../ui/Toast.js';
import { REALMS, NEXUS_MAP, shortTitle } from '../data/registry.js';
import { createWorldRuntime } from './WorldRuntime.js';

const QUILL = "Bard's Quill";

export function portalState(id, completed) {
  if (completed.includes(id)) return 'complete';
  if (id === 1) return 'open';
  if (id === 7) return completed.filter((n) => n < 7).length >= 6 ? 'open' : 'locked';
  return completed.includes(id - 1) ? 'open' : 'locked';
}

export function createNexusScreen(app) {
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
  SaveSystem.update((data) => {
    data.progress.scene = SAVE_SCENES.NEXUS;
  });

  const completed = save.progress.completedRealms;
  const flags = save.progress.flags;
  const overall = overallAccuracy(flags);

  const runtime = createWorldRuntime({
    app,
    save,
    map: NEXUS_MAP,
    World: NexusWorld,
    handlers: {
      onJournal: () => openArchive(),
      onMenu: () =>
        confirmDialog({
          message: 'Return to the main menu? Your progress is saved.',
          confirmLabel: 'Main Menu',
          cancelLabel: 'Stay',
          onConfirm: () => app.show('menu')
        }),
      leave: () => {},
      showEnding: () => app.show('ending')
    }
  });
  const { game } = runtime;
  game.hud.setTitle('The Scriptorium Nexus');
  game.hud.setCounts(`Theme Shards ${completed.length}/7   Accuracy ${overall}%`);
  const next = REALMS.find((entry) => portalState(entry.id, completed) === 'open');
  game.hud.setObjective(
    completed.includes(7)
      ? 'All realms restored. Speak to the Bard\'s Quill for the ending.'
      : next
        ? `Enter the glowing portal: ${shortTitle(next.realm)}.`
        : 'Choose an open portal.'
  );
  game.world.setRestoration(completed.length / 7, false);
  const states = {};
  REALMS.forEach((entry) => {
    states[entry.id] = portalState(entry.id, completed);
  });
  game.world.setPortalStates(states);

  function openArchive() {
    const accuracies = realmAccuracies(flags);
    showArchive({
      overall,
      rows: REALMS.map((entry) => ({
        title: entry.realm.title,
        status: { complete: 'Restored', open: 'Open', locked: 'Locked' }[states[entry.id]],
        accuracy: accuracies[entry.id] ?? null,
        reflection: save.progress.reflections[`realm${entry.id}`] || ''
      }))
    });
  }

  NEXUS_MAP.props
    .filter((prop) => prop.type === 'portal')
    .forEach((prop) => {
      const entry = REALMS.find((r) => r.id === prop.portal);
      game.addInteractable({
        id: `portal-${prop.portal}`,
        label: shortTitle(entry.realm),
        verb: states[prop.portal] === 'locked' ? 'Inspect' : 'Enter',
        x: prop.x + prop.w / 2,
        z: prop.y + prop.h + 1.2,
        radius: 2.2,
        onUse: () => {
          if (states[prop.portal] === 'locked') {
            const text =
              prop.portal === 7
                ? 'The Globe is sealed until the first six realms are restored.'
                : `This portal is sealed until Realm ${prop.portal - 1} is restored.`;
            game.dialogue.show([{ speaker: QUILL, text }], () => {});
            return;
          }
          game.dialogue.choose(
            {
              speaker: QUILL,
              prompt: `${states[prop.portal] === 'complete' ? 'Revisit' : 'Enter'} ${entry.realm.title}?`,
              options: [
                { label: 'Step through the portal', value: true },
                { label: 'Not yet', value: false }
              ]
            },
            (go) => {
              if (go) app.show('game', { realmId: prop.portal });
            }
          );
        }
      });
    });

  game.addInteractable({
    id: 'quill',
    label: "Bard's Quill",
    verb: 'Talk to',
    x: 15.5,
    z: 9.2,
    radius: 2.2,
    onUse: () => {
      if (completed.includes(7)) {
        game.dialogue.choose(
          { speaker: QUILL, prompt: 'The seven realms are restored. Shall we see how the story ends?', options: [{ label: 'Watch the ending', value: true }, { label: 'Not yet', value: false }] },
          (go) => {
            if (go) app.show('ending');
          }
        );
        return;
      }
      const target = REALMS.find((entry) => states[entry.id] === 'open');
      const hint = target
        ? `Your next stop is ${target.realm.title}. Its portal glows. Seek the clues, read the Muse's Scroll, and help the characters whose stories are failing.`
        : 'Every open realm is restored. The remaining portals await.';
      game.dialogue.show(
        [
          { speaker: QUILL, text: `You hold ${completed.length} of the seven Theme Shards.` },
          { speaker: QUILL, text: hint }
        ],
        () => {}
      );
    }
  });

  game.addInteractable({
    id: 'archive',
    label: 'Folio Archive',
    verb: 'Open',
    x: 15.5,
    z: 15.6,
    radius: 2,
    onUse: openArchive
  });

  runtime.start();
  if (!flags.nexusSeen) {
    SaveSystem.update((data) => {
      data.progress.flags.nexusSeen = true;
    });
    game.dialogue.show(
      [
        { speaker: QUILL, text: 'Welcome to the Scriptorium Nexus, Kit. Seven portals ring this library. Only the first is open.' },
        { speaker: QUILL, text: 'Each restored realm unlocks the next, and as the Theme Shards return, this place will brighten.' },
        { speaker: QUILL, text: 'Move with the keys or the on-screen stick. Walk up to a portal and interact to step through.' }
      ],
      () => {}
    );
  }
  return { destroy: runtime.destroy };
}
