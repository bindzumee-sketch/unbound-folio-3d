import * as THREE from 'three';
import { el } from './dom.js';
import { RenderHost } from '../engine/RenderHost.js';
import { VoxelCharacter } from '../engine/VoxelCharacter.js';
import { SLOTS, SLOT_LABELS, COLOR_KEYS, COLOR_OPTIONS, BODY_FORMS, FORM_LABELS, FORM_DEFAULTS, itemsForSlot, itemById, itemFitsForm, resolveAppearance } from '../core/Appearance.js';
import { isItemUnlocked, unlockText } from '../core/Rewards.js';
import { showToast } from './Toast.js';
import achievementData from '../data/achievements.json';

const COLOR_LABELS = { skin: 'Skin tone', hair: 'Hair color', outfit: 'Clothing color', accent: 'Accent color' };
const achievementNames = Object.fromEntries(achievementData.achievements.map((a) => [a.id, a.name]));

export function createAvatarEditor({ previewParent, panelParent, appearance, getSave, onChange, onBuy, reducedMotion = false }) {
  let current = resolveAppearance(appearance);
  let activeSlot = SLOTS[0];
  let spin = 0.5;
  let showAll = false;

  const host = new RenderHost(previewParent, { fov: 35 });
  host.scene.background = new THREE.Color(0x2a2038);
  host.scene.add(new THREE.HemisphereLight(0xffffff, 0x6a5a7a, 1.3));
  const sun = new THREE.DirectionalLight(0xfff1d0, 1.1);
  sun.position.set(3, 6, 4);
  host.scene.add(sun);
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.2, 24), new THREE.MeshLambertMaterial({ color: 0x5a3a22 }));
  platform.position.y = -0.1;
  host.scene.add(platform);
  host.camera.position.set(0, 1.5, 5.2);
  host.camera.lookAt(0, 0.95, 0);

  let character = null;
  const rebuild = () => {
    if (character) {
      host.scene.remove(character.group);
      character.dispose();
    }
    character = new VoxelCharacter(current);
    character.group.rotation.y = spin;
    host.scene.add(character.group);
  };

  const root = el('div', 'avatar-editor');
  panelParent.append(root);

  function setBody(form) {
    const next = { ...current, body: form };
    // swap anything that belongs only to the other form for this form's default
    SLOTS.forEach((slot) => {
      const item = itemById(next[slot]);
      if (item && !itemFitsForm(item, form) && FORM_DEFAULTS[form][slot]) next[slot] = FORM_DEFAULTS[form][slot];
    });
    if (current.body !== form && FORM_DEFAULTS[form].hairStyle) {
      const hair = itemById(next.hairStyle);
      if (hair && hair.forms === undefined && current.hairStyle === FORM_DEFAULTS[current.body]?.hairStyle) next.hairStyle = FORM_DEFAULTS[form].hairStyle;
    }
    commit(next);
  }

  function commit(next) {
    current = resolveAppearance(next);
    rebuild();
    render();
    onChange({ ...current });
  }

  function render() {
    root.replaceChildren();
    const save = getSave();
    const formRow = el('div', 'option-row form-row');
    formRow.append(el('span', 'option-label', 'Appearance'));
    const formGroup = el('div', 'form-group');
    formGroup.setAttribute('role', 'radiogroup');
    formGroup.setAttribute('aria-label', 'Kit appearance');
    BODY_FORMS.forEach((form) => {
      const choice = el('button', `btn btn-small${current.body === form ? ' selected' : ''}`, FORM_LABELS[form]);
      choice.type = 'button';
      choice.setAttribute('role', 'radio');
      choice.setAttribute('aria-checked', String(current.body === form));
      choice.addEventListener('click', () => setBody(form));
      formGroup.append(choice);
    });
    formRow.append(formGroup);
    const allLabel = el('label', 'show-all');
    const allBox = el('input');
    allBox.type = 'checkbox';
    allBox.checked = showAll;
    allBox.addEventListener('change', () => {
      showAll = allBox.checked;
      render();
    });
    allLabel.append(allBox, document.createTextNode(' Show every style'));
    formRow.append(allLabel);
    root.append(formRow);
    COLOR_KEYS.forEach((key) => {
      const row = el('div', 'option-row');
      row.append(el('span', 'option-label', COLOR_LABELS[key]));
      COLOR_OPTIONS[key].forEach((hex, index) => {
        const swatch = el('button', 'swatch', current[key] === hex ? '\u2713' : '');
        swatch.type = 'button';
        swatch.style.background = hex;
        swatch.setAttribute('aria-label', `${COLOR_LABELS[key]} ${index + 1}`);
        swatch.setAttribute('aria-pressed', String(current[key] === hex));
        swatch.classList.toggle('selected', current[key] === hex);
        swatch.addEventListener('click', () => commit({ ...current, [key]: hex }));
        row.append(swatch);
      });
      root.append(row);
    });

    const tabs = el('div', 'slot-tabs');
    tabs.setAttribute('role', 'tablist');
    SLOTS.forEach((slot) => {
      const tab = el('button', `btn btn-small${slot === activeSlot ? ' selected' : ''}`, SLOT_LABELS[slot]);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(slot === activeSlot));
      tab.addEventListener('click', () => {
        activeSlot = slot;
        render();
      });
      tabs.append(tab);
    });
    root.append(tabs);

    const grid = el('div', 'item-grid');
    itemsForSlot(activeSlot, current.body, showAll).forEach((item) => {
      const unlocked = isItemUnlocked(save, item);
      const equipped = current[item.slot] === item.id;
      const canBuy = !unlocked && item.unlock.type === 'coins';
      let state = 'Equip';
      if (equipped) state = '\u2713 Equipped';
      else if (!unlocked) state = canBuy ? `Buy for ${item.unlock.price} coins` : `\uD83D\uDD12 ${unlockText(item, achievementNames)}`;
      const card = el('button', `item-card${equipped ? ' equipped' : ''}${!unlocked && !canBuy ? ' locked' : ''}`);
      card.type = 'button';
      card.append(el('span', 'item-name', item.name), el('span', 'item-state', state));
      card.setAttribute('aria-label', `${item.name}. ${state}`);
      card.addEventListener('click', () => {
        if (unlocked) {
          commit({ ...current, [item.slot]: item.id });
          return;
        }
        if (canBuy && onBuy) {
          const outcome = onBuy(item);
          if (outcome.ok) {
            showToast(`${item.name} purchased.`, 2200);
            commit({ ...current, [item.slot]: item.id });
          } else if (outcome.reason === 'insufficient') {
            showToast(`You need ${item.unlock.price} coins for ${item.name}.`, 2600);
          }
        } else {
          showToast(`Locked: ${unlockText(item, achievementNames)}`, 2600);
        }
      });
      grid.append(card);
    });
    root.append(grid, el('p', 'overlay-note', 'Boy and Girl each start with their own set of styles, and you can always tick "Show every style" to mix them. Unlocks come from side tasks, achievements and coins you earn.'));
  }

  rebuild();
  render();
  host.start((delta) => {
    if (!reducedMotion) {
      spin += delta * 0.7;
      character.group.rotation.y = spin;
    }
    character.update(delta, false, performance.now() / 1000);
  });

  return {
    getAppearance: () => ({ ...current }),
    setAppearance(next) {
      current = resolveAppearance(next);
      rebuild();
      render();
    },
    refresh: render,
    destroy() {
      if (character) character.dispose();
      host.dispose();
      root.remove();
    }
  };
}
