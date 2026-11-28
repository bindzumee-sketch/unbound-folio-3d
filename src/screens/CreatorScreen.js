import * as THREE from 'three';
import { el, button } from '../ui/dom.js';
import { RenderHost } from '../engine/RenderHost.js';
import { VoxelCharacter } from '../engine/VoxelCharacter.js';
import { SaveSystem, defaultAppearance } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { showToast } from '../ui/Toast.js';
import options from '../data/characters/kit-options.json';

const COLOR_ROWS = [
  { key: 'skin', label: 'Skin' },
  { key: 'hair', label: 'Hair' },
  { key: 'outfit', label: 'Outfit' },
  { key: 'accent', label: 'Accent' }
];

export function createCreatorScreen(app) {
  if (!RenderHost.supported()) {
    showToast('Your browser could not start 3D graphics. Try a different browser.', 5000);
    app.show('menu');
    return { destroy() {} };
  }

  let appearance = defaultAppearance();
  const reduced = SettingsStore.get().reducedMotion;
  const root = el('div', 'screen creator-screen');
  const preview = el('div', 'creator-preview');
  const panel = el('div', 'creator-panel');
  root.append(preview, panel);
  app.root.append(root);

  const host = new RenderHost(preview, { fov: 35 });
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
  let spin = 0.5;
  function rebuild() {
    if (character) {
      host.scene.remove(character.group);
      character.dispose();
    }
    character = new VoxelCharacter(appearance);
    character.group.rotation.y = spin;
    host.scene.add(character.group);
  }

  const swatches = [];
  const styleButtons = [];
  function refresh() {
    swatches.forEach(({ node, key, value }) => node.classList.toggle('selected', appearance[key] === value));
    styleButtons.forEach(({ node, id }) => node.classList.toggle('selected', appearance.hairStyle === id));
  }

  function choose(key, value) {
    appearance = { ...appearance, [key]: value };
    rebuild();
    refresh();
  }

  panel.append(el('h2', 'screen-title', 'Who is Kit Arden?'), el('p', 'creator-note', "An apprentice scribe at the Stationers' Company. Shape how Kit looks."));
  COLOR_ROWS.forEach((row) => {
    const line = el('div', 'option-row');
    line.append(el('span', 'option-label', row.label));
    options[row.key].forEach((hex) => {
      const node = el('button', 'swatch');
      node.type = 'button';
      node.style.background = hex;
      node.setAttribute('aria-label', `${row.label} ${hex}`);
      node.addEventListener('click', () => choose(row.key, hex));
      line.append(node);
      swatches.push({ node, key: row.key, value: hex });
    });
    panel.append(line);
  });
  const styleRow = el('div', 'option-row');
  styleRow.append(el('span', 'option-label', 'Hair Style'));
  options.hairStyles.forEach((style) => {
    const node = button(style.label, () => choose('hairStyle', style.id), 'btn btn-small');
    styleRow.append(node);
    styleButtons.push({ node, id: style.id });
  });
  panel.append(styleRow);

  const randomize = () => {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    appearance = {
      skin: pick(options.skin),
      hair: pick(options.hair),
      outfit: pick(options.outfit),
      accent: pick(options.accent),
      hairStyle: pick(options.hairStyles).id
    };
    rebuild();
    refresh();
  };
  const begin = () => {
    const save = SaveSystem.create(appearance);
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

  rebuild();
  refresh();
  host.start((delta) => {
    if (!reduced) {
      spin += delta * 0.7;
      character.group.rotation.y = spin;
    }
    character.update(delta, false, performance.now() / 1000);
  });

  return {
    destroy() {
      if (character) character.dispose();
      host.dispose();
      root.remove();
    }
  };
}
