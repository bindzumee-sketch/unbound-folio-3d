import * as THREE from 'three';
import { el } from '../ui/dom.js';
import { Dialogue } from '../ui/Dialogue.js';
import { Hud } from '../ui/Hud.js';
import { confirmDialog, showJournal } from '../ui/Modals.js';
import { modalState } from '../ui/modalState.js';
import { RenderHost } from '../engine/RenderHost.js';
import { StratfordWorld } from '../engine/StratfordWorld.js';
import { VoxelCharacter } from '../engine/VoxelCharacter.js';
import { CameraRig } from '../engine/CameraRig.js';
import { InputManager } from '../engine/InputManager.js';
import { blockedRects } from '../world/MapGrid.js';
import { resolveMove, toWorldRects } from '../world/Collision.js';
import { SaveSystem } from '../core/SaveSystem.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { showToast } from '../ui/Toast.js';
import { Realm1Quest } from '../quest/Realm1Quest.js';
import stratford from '../data/maps/stratford.json';

const PLAYER_RADIUS = 0.3;
const NPC_RADIUS = 0.45;
const SPEED = 4.6;

export function createGameScreen(app) {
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

  const root = el('div', 'screen game-screen');
  const stage = el('div', 'stage');
  root.append(stage);
  app.root.append(root);

  const host = new RenderHost(stage);
  const world = new StratfordWorld(host.scene, stratford, { reducedMotion: SettingsStore.get().reducedMotion });
  const rig = new CameraRig(host.camera);
  const solids = toWorldRects(blockedRects(stratford));
  const circles = [];
  const interactables = [];
  const npcs = [];
  const bounds = { minX: 0, maxX: stratford.width, minZ: 0, maxZ: stratford.height };
  const flashLayer = el('div', 'flash-layer');
  stage.append(flashLayer);

  const player = new VoxelCharacter(save.appearance);
  const position = { x: stratford.spawn.x + 0.5, z: stratford.spawn.y + 0.5 };
  let facing = Math.PI;
  player.group.position.set(position.x, 0, position.z);
  player.group.rotation.y = facing;
  host.scene.add(player.group);

  const hud = new Hud(stage, {
    onJournal: () => openJournal(),
    onMenu: () => requestMenu()
  });
  const dialogue = new Dialogue(stage);
  const input = new InputManager(stage, { onJournal: () => openJournal() });
  let destroyed = false;
  let time = 0;

  const game = {
    save,
    world,
    hud,
    dialogue,
    addNpc(def) {
      const character = new VoxelCharacter(def.appearance);
      const x = def.tile.x + 0.5;
      const z = def.tile.y + 0.5;
      character.group.position.set(x, 0, z);
      host.scene.add(character.group);
      circles.push({ x, z, r: NPC_RADIUS });
      hud.addLabel(def.id, def.name);
      const npc = { def, character, x, z, yaw: 0 };
      npcs.push(npc);
      return npc;
    },
    addInteractable(item) {
      const entry = { radius: 2, active: true, ...item };
      interactables.push(entry);
      return entry;
    },
    flash() {
      flashLayer.classList.add('flash-on');
      setTimeout(() => flashLayer.classList.remove('flash-on'), 500);
    },
    leave() {
      app.show('menu');
    }
  };

  const quest = new Realm1Quest(game);

  function isBlocked() {
    return dialogue.active || modalState.count > 0;
  }

  function openJournal() {
    if (isBlocked() || destroyed) return;
    showJournal(quest.journalData());
  }

  function requestMenu() {
    if (isBlocked() || destroyed) return;
    confirmDialog({
      message: 'Return to the main menu? Your progress is saved at each step.',
      confirmLabel: 'Main Menu',
      cancelLabel: 'Stay',
      onConfirm: () => app.show('menu')
    });
  }

  function findTarget() {
    let best = null;
    let bestDistance = Infinity;
    interactables.forEach((item) => {
      if (!item.active) return;
      const distance = Math.hypot(position.x - item.x, position.z - item.z);
      if (distance < item.radius && distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    });
    return best;
  }

  const projected = new THREE.Vector3();
  function toScreen(x, y, z) {
    projected.set(x, y, z).project(host.camera);
    return {
      x: (projected.x * 0.5 + 0.5) * host.width,
      y: (-projected.y * 0.5 + 0.5) * host.height,
      visible: projected.z < 1
    };
  }

  function angleLerp(from, to, amount) {
    const full = Math.PI * 2;
    const diff = ((((to - from + Math.PI) % full) + full) % full) - Math.PI;
    return from + diff * amount;
  }

  function frame(delta) {
    time += delta;
    rig.rotate(input.consumeYaw(delta));

    const blocked = isBlocked();
    const v = blocked ? { x: 0, y: 0 } : input.vector;
    const sin = Math.sin(rig.yaw);
    const cos = Math.cos(rig.yaw);
    const move = {
      x: (cos * v.x + sin * v.y) * SPEED * delta,
      z: (-sin * v.x + cos * v.y) * SPEED * delta
    };
    const wants = v.x !== 0 || v.y !== 0;
    const next = resolveMove(position, move, { rects: solids, circles, radius: PLAYER_RADIUS, bounds });
    const moved = next.x !== position.x || next.z !== position.z;
    position.x = next.x;
    position.z = next.z;
    if (wants && moved) facing = angleLerp(facing, Math.atan2(move.x, move.z), Math.min(1, delta * 14));
    player.group.position.set(position.x, 0, position.z);
    player.group.rotation.y = facing;
    player.update(delta, wants && moved, time);

    npcs.forEach((npc) => {
      const dx = position.x - npc.x;
      const dz = position.z - npc.z;
      if (Math.hypot(dx, dz) < 5) npc.yaw = angleLerp(npc.yaw, Math.atan2(dx, dz), Math.min(1, delta * 4));
      npc.character.group.rotation.y = npc.yaw;
      npc.character.update(delta, false, time + npc.x);
      const head = toScreen(npc.x, 2.15, npc.z);
      hud.placeLabel(npc.def.id, head.x, head.y, head.visible && Math.hypot(dx, dz) < 16);
    });

    world.update(delta, position);
    rig.update(delta, position);

    const target = blocked ? null : findTarget();
    if (target) {
      const screen = toScreen(target.x, 2.3, target.z);
      const key = input.touch ? 'Tap Act' : 'E';
      hud.setPrompt(screen.visible ? { text: `${key}: ${target.verb} ${target.label}`, x: screen.x, y: screen.y } : null);
    } else {
      hud.setPrompt(null);
    }

    if (input.consumeAction()) {
      if (dialogue.active) dialogue.advance();
      else if (modalState.count === 0 && target) target.onUse(target);
    }
  }

  quest.start();
  host.start(frame);

  return {
    destroy() {
      destroyed = true;
      input.dispose();
      dialogue.destroy();
      hud.destroy();
      npcs.forEach((npc) => npc.character.dispose());
      player.dispose();
      host.dispose();
      root.remove();
    }
  };
}
