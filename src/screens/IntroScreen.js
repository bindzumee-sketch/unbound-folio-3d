import * as THREE from 'three';
import { el, button } from '../ui/dom.js';
import { RenderHost } from '../engine/RenderHost.js';
import { BoxBatch, voxelMaterial } from '../engine/BoxBatch.js';
import { VoxelCharacter } from '../engine/VoxelCharacter.js';
import { Dialogue } from '../ui/Dialogue.js';
import { showToast } from '../ui/Toast.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { SAVE_SCENES, PALETTE } from '../core/constants.js';

const NARRATOR = 'Narrator';
const QUILL = "Bard's Quill";

function buildRoom() {
  const room = new THREE.Group();
  const batch = new BoxBatch();
  batch.add(-6, -0.3, -5, 12, 0.3, 10, PALETTE.brownDark);
  batch.add(-6, 0, -5.3, 12, 5, 0.3, 0x3a2a1e);
  batch.add(-6.3, 0, -5, 0.3, 5, 10, 0x33241a);
  batch.add(6, 0, -5, 0.3, 5, 10, 0x33241a);
  batch.add(-4.2, 1.4, -4.95, 2.2, 2.2, 0.1, PALETTE.brown);
  batch.add(-4.0, 1.6, -4.9, 1.8, 1.8, 0.1, 0x1a2a44);
  const bookColors = [0x8a3a2d, 0x2f5d50, 0x35507a, 0x7b4bc4, 0xd4a73a, 0x6b2f3a];
  for (let row = 0; row < 4; row += 1) {
    batch.add(5.0, 0.6 + row * 1.0, -4.5, 1.0, 0.08, 4, PALETTE.brown);
    for (let i = 0; i < 12; i += 1) batch.add(5.1, 0.68 + row * 1.0, -4.4 + i * 0.32, 0.8, 0.6 + (i % 3) * 0.08, 0.26, bookColors[(i + row) % 6]);
  }
  batch.add(-3.2, 0, -2.8, 1.8, 1.1, 1.3, 0x4a3320);
  batch.add(-3.0, 1.1, -2.6, 1.4, 0.2, 0.9, 0x6a4a2d);
  batch.add(0.2, 0.8, -2.2, 3.2, 0.15, 1.5, 0x7a4e2d);
  [[0.3, -2.1], [3.2, -2.1], [0.3, -0.85], [3.2, -0.85]].forEach(([x, z]) => batch.add(x, 0, z, 0.14, 0.8, 0.14, 0x5a3a22));
  for (let i = 0; i < 5; i += 1) batch.add(0.5, 0.95 + i * 0.05, -1.9, 0.9, 0.05, 0.7, PALETTE.parchment);
  batch.add(2.9, 0.95, -1.7, 0.1, 0.4, 0.1, 0xe8dcc0);
  room.add(batch.build(voxelMaterial()));
  const flame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xffa032 }));
  flame.position.set(2.95, 1.45, -1.65);
  room.add(flame);
  return { room, flame };
}

export function createIntroScreen(app) {
  const save = SaveSystem.load();
  if (!save || !RenderHost.supported()) {
    if (save) showToast('Your browser could not start 3D graphics. Try a different browser.', 5000);
    app.show('menu');
    return { destroy() {} };
  }

  const reduced = SettingsStore.get().reducedMotion;
  const root = el('div', 'screen game-screen');
  const stage = el('div', 'stage');
  const fade = el('div', 'fade-layer');
  root.append(stage);
  app.root.append(root);

  const host = new RenderHost(stage, { fov: 50 });
  const scene = host.scene;
  scene.background = new THREE.Color(0x120e18);
  const hemisphere = new THREE.HemisphereLight(0x9a88b8, 0x2a1d14, 1.1);
  scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xb8a8d8, 0.5);
  sun.position.set(-4, 8, 6);
  scene.add(sun);

  const { room, flame } = buildRoom();
  scene.add(room);
  const kit = new VoxelCharacter(save.appearance);
  kit.group.position.set(-0.4, 0, 0.8);
  kit.group.rotation.y = 0.6;
  scene.add(kit.group);
  const page = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.04), new THREE.MeshBasicMaterial({ color: 0xb48cff }));
  page.position.set(1.9, 1.7, -1.3);
  scene.add(page);
  const censor = new THREE.Group();
  censor.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.5), new THREE.MeshBasicMaterial({ color: 0x0a0710 })));
  const scraps = [0, 1, 2].map((i) => {
    const scrap = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.02), new THREE.MeshBasicMaterial({ color: PALETTE.parchment }));
    scrap.position.set(-0.7 + i * 0.7, 1.4 + i * 0.3, 0.3);
    censor.add(scrap);
    return scrap;
  });
  censor.position.set(1.9, 1.2, -1.3);
  censor.scale.y = 0.01;
  censor.visible = false;
  scene.add(censor);
  const nexus = new THREE.Group();
  nexus.visible = false;
  scene.add(nexus);

  const dialogue = new Dialogue(stage);
  stage.append(fade);
  let time = 0;
  let shake = 0;
  let finished = false;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  const onKey = (event) => {
    if (['Space', 'Enter', 'KeyF'].includes(event.code)) {
      event.preventDefault();
      dialogue.advance();
    }
  };
  window.addEventListener('keydown', onKey);

  const skip = button('Skip Intro', () => finish(), 'hud-button intro-skip');
  stage.append(skip);

  function finish() {
    if (finished) return;
    finished = true;
    SaveSystem.update((data) => {
      data.progress.scene = SAVE_SCENES.NEXUS;
      data.progress.flags.introSeen = true;
    });
    app.show('nexus');
  }

  function lightning() {
    hemisphere.intensity = 3;
    later(() => (hemisphere.intensity = 1.1), 90);
  }

  function partOne() {
    dialogue.show(
      [
        { speaker: NARRATOR, text: "London, 1623. The Stationers' Company print shop. It is long past midnight and rain hammers the windows." },
        { speaker: 'Kit', text: "Master Heminges and Master Condell want every page of the First Folio set by morning. My hands are black to the wrist." },
        { speaker: 'Kit', text: 'What is this? A page that is not in any stack... and the ink is pulsing violet.' }
      ],
      touchPage
    );
  }

  function touchPage() {
    dialogue.show([{ speaker: NARRATOR, text: 'Kit reaches out and touches the page. The ink surges.' }], () => {
      lightning();
      shake = 0.6;
      page.visible = false;
      censor.visible = true;
      censorRise = 0;
      later(censorSpeaks, 900);
    });
  }

  let censorRise = null;
  function censorSpeaks() {
    dialogue.show(
      [
        { speaker: 'The Censor', text: 'Feeling. Meaning. Mercy. It is all noise. I shall make every story quiet.' },
        { speaker: NARRATOR, text: 'This is the Unmaking: a creeping silence that unwrites every tale it touches, one word at a time.' },
        { speaker: NARRATOR, text: 'The Censor pours into the master manuscripts. The pages begin to bleed ink, and the floor falls away.' }
      ],
      toNexus
    );
  }

  function toNexus() {
    fade.classList.add('fade-on');
    later(() => {
      if (finished) return;
      room.visible = false;
      kit.group.visible = false;
      censor.visible = false;
      scene.background = new THREE.Color(PALETTE.violetDark);
      for (let i = 0; i < 36; i += 1) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.65, 0.18),
          new THREE.MeshBasicMaterial({ color: [PALETTE.gold, PALETTE.parchment, PALETTE.brown][i % 3] })
        );
        book.position.set((Math.random() - 0.5) * 14, Math.random() * 5, -2 - Math.random() * 8);
        book.userData = { baseY: book.position.y, phase: Math.random() * 6 };
        nexus.add(book);
      }
      nexus.visible = true;
      fade.classList.remove('fade-on');
      stage.append(el('div', 'intro-title', 'The Scriptorium Nexus'));
      dialogue.show(
        [
          { speaker: QUILL, text: "Kit Arden... can you hear me? I am what remains of William Shakespeare's memory, and it is fading as his plays unravel." },
          { speaker: QUILL, text: 'You are in the Scriptorium Nexus, a library hanging between the pages. Seven realms are breaking. Restore what the Unmaking has stolen and gather the seven Theme Shards.' },
          { speaker: QUILL, text: 'The first portal, Stratford-upon-Avon, is open. Go to it, and step through.' }
        ],
        finish
      );
    }, 1000);
  }

  if (!reduced) {
    const loop = () => {
      if (finished) return;
      lightning();
      later(loop, 5000 + Math.random() * 3000);
    };
    later(loop, 3500);
  }

  host.start((delta) => {
    time += delta;
    kit.update(delta, false, time);
    flame.scale.y = 1 + Math.sin(time * 14) * 0.2;
    page.position.y = 1.7 + Math.sin(time * 2) * 0.08;
    page.rotation.y += delta;
    if (censorRise !== null) {
      censorRise = Math.min(1, censorRise + delta / 0.8);
      censor.scale.y = Math.max(0.01, censorRise);
      censor.position.y = 0.04 + censorRise * 1.2;
    }
    scraps.forEach((scrap, i) => (scrap.rotation.z = time * (1 + i * 0.3)));
    nexus.children.forEach((book) => {
      book.position.y = book.userData.baseY + Math.sin(time + book.userData.phase) * 0.3;
      book.rotation.y += delta * 0.4;
    });
    shake = Math.max(0, shake - delta);
    const sway = reduced ? 0 : Math.sin(time * 0.2) * 1.2;
    host.camera.position.set(sway + (shake ? (Math.random() - 0.5) * shake * 0.4 : 0), 2.6, 7.2);
    host.camera.lookAt(0.4, 1.3, -1);
  });

  partOne();
  return {
    destroy() {
      finished = true;
      timers.forEach(clearTimeout);
      window.removeEventListener('keydown', onKey);
      dialogue.destroy();
      kit.dispose();
      host.dispose();
      root.remove();
    }
  };
}
