import { el, button } from '../ui/dom.js';
import { RenderHost } from '../engine/RenderHost.js';
import { createAvatarEditor } from '../ui/AvatarEditor.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { Economy } from '../core/Economy.js';
import { validateName, cleanPronouns, PRONOUN_CHOICES } from '../core/Profile.js';
import { equipItem } from '../core/Rewards.js';
import { showToast } from '../ui/Toast.js';

export function createWardrobeScreen(app, params = {}) {
  const save = SaveSystem.load();
  if (!save || !RenderHost.supported()) {
    if (save) showToast('Your browser could not start 3D graphics. Try a different browser.', 5000);
    app.show('menu');
    return { destroy() {} };
  }

  const root = el('div', 'screen creator-screen');
  const preview = el('div', 'creator-preview');
  const panel = el('div', 'creator-panel');
  root.append(preview, panel);
  app.root.append(root);
  panel.append(el('h2', 'screen-title', 'Wardrobe and Profile'));

  const coins = el('p', 'overlay-sub');
  const refreshCoins = () => {
    const snap = Economy.snapshot();
    coins.textContent = `Level ${snap.level}  |  ${snap.coins} coins`;
  };
  refreshCoins();

  const nameInput = el('input', 'overlay-input');
  nameInput.type = 'text';
  nameInput.maxLength = 24;
  nameInput.value = save.profile.name;
  nameInput.setAttribute('aria-label', 'Player name');
  const pronouns = el('select', 'overlay-input');
  pronouns.setAttribute('aria-label', 'Pronouns');
  const choices = PRONOUN_CHOICES.includes(save.profile.pronouns) ? PRONOUN_CHOICES : [...PRONOUN_CHOICES, save.profile.pronouns];
  choices.forEach((choice) => {
    const option = el('option', '', choice || 'Prefer not to say');
    option.value = choice;
    pronouns.append(option);
  });
  pronouns.value = save.profile.pronouns;
  const nameError = el('p', 'field-error');
  nameError.setAttribute('role', 'alert');
  const saveProfile = button('Save Profile', () => {
    const check = validateName(nameInput.value);
    if (!check.ok) {
      nameError.textContent = check.error;
      return;
    }
    nameError.textContent = '';
    Economy.setProfile({ name: check.name, pronouns: cleanPronouns(pronouns.value) });
    showToast('Profile saved.', 1800);
  }, 'btn btn-small');
  panel.append(coins, el('label', 'field-label', 'Name'), nameInput, nameError, el('label', 'field-label', 'Pronouns (optional)'), pronouns, saveProfile);

  const editor = createAvatarEditor({
    previewParent: preview,
    panelParent: panel,
    appearance: save.appearance,
    getSave: () => SaveSystem.load(),
    onChange: (next) => {
      SaveSystem.update((data) => {
        Object.assign(data.appearance, next);
      });
      refreshCoins();
    },
    onBuy: (item) => {
      const outcome = Economy.buy(item);
      refreshCoins();
      return outcome;
    },
    reducedMotion: SettingsStore.get().reducedMotion
  });

  const actions = el('div', 'option-actions');
  actions.append(button('Back', () => app.show(params.from === 'nexus' ? 'nexus' : 'menu'), 'btn btn-small btn-primary'));
  panel.append(actions);

  return {
    destroy() {
      editor.destroy();
      root.remove();
    }
  };
}

export { equipItem };
