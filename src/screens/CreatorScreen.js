import { el, button } from '../ui/dom.js';
import { RenderHost } from '../engine/RenderHost.js';
import { createAvatarEditor } from '../ui/AvatarEditor.js';
import { defaultAppearance, COLOR_KEYS, COLOR_OPTIONS, SLOTS, itemsForSlot } from '../core/Appearance.js';
import { isItemUnlocked } from '../core/Rewards.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { PRONOUN_CHOICES, displayNameOf } from '../core/Profile.js';
import { createNameFields } from '../ui/NameFields.js';
import { showToast } from '../ui/Toast.js';

const freshSave = () => ({ economy: { xp: 0, coins: 0 }, progress: { completedRealms: [] }, achievements: {}, inventory: { owned: [] } });
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createCreatorScreen(app) {
  if (!RenderHost.supported()) {
    showToast('Your browser could not start 3D graphics. Try a different browser.', 5000);
    app.show('menu');
    return { destroy() {} };
  }

  const root = el('div', 'screen creator-screen');
  const preview = el('div', 'creator-preview');
  const panel = el('div', 'creator-panel');
  root.append(preview, panel);
  app.root.append(root);

  panel.append(el('h2', 'screen-title', 'Create Your Scribe'), el('p', 'creator-note', "You play as Kit Arden, an apprentice scribe. Enter your own name, then choose how Kit looks."));

  const nameFields = createNameFields();

  const pronounLabel = el('label', 'field-label', 'Pronouns (optional)');
  pronounLabel.setAttribute('for', 'player-pronouns');
  const pronouns = el('select', 'overlay-input');
  pronouns.id = 'player-pronouns';
  PRONOUN_CHOICES.forEach((choice) => {
    const option = el('option', '', choice || 'Prefer not to say');
    option.value = choice;
    pronouns.append(option);
  });
  panel.append(nameFields.node, pronounLabel, pronouns);

  let appearance = defaultAppearance();
  const editor = createAvatarEditor({
    previewParent: preview,
    panelParent: panel,
    appearance,
    getSave: freshSave,
    onChange: (next) => {
      appearance = next;
    },
    reducedMotion: SettingsStore.get().reducedMotion
  });

  const randomize = () => {
    const next = { ...appearance };
    COLOR_KEYS.forEach((key) => {
      next[key] = pick(COLOR_OPTIONS[key]);
    });
    SLOTS.forEach((slot) => {
      const available = itemsForSlot(slot, appearance.body, false).filter((item) => isItemUnlocked(freshSave(), item));
      next[slot] = pick(available).id;
    });
    appearance = next;
    editor.setAppearance(next);
  };

  const begin = () => {
    const check = nameFields.validate();
    if (!check.ok) return;
    const save = SaveSystem.create(editor.getAppearance(), { ...check.parts, name: displayNameOf(check.parts), pronouns: pronouns.value });
    if (!save) {
      showToast('Could not save. Check that browser storage is enabled, then try again.');
      return;
    }
    app.routeSave(save);
  };

  const actions = el('div', 'option-actions');
  actions.append(
    button('Back', () => app.show('menu'), 'btn btn-small'),
    button('Randomize', randomize, 'btn btn-small'),
    button('Begin Journey', begin, 'btn btn-small btn-primary')
  );
  panel.append(actions);

  return {
    destroy() {
      editor.destroy();
      root.remove();
    }
  };
}
