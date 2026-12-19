import * as THREE from 'three';
import { el } from '../ui/dom.js';
import { Dialogue } from '../ui/Dialogue.js';
import { Hud } from '../ui/Hud.js';
import { modalState } from '../ui/modalState.js';
import { RenderHost } from '../engine/RenderHost.js';
import { VoxelCharacter } from '../engine/VoxelCharacter.js';
import { CameraRig } from '../engine/CameraRig.js';
import { InputManager } from '../engine/InputManager.js';
import { blockedRects, footprints } from '../world/MapGrid.js';
import { resolveMove, toWorldRects } from '../world/Collision.js';
import { SettingsStore } from '../core/SettingsStore.js';
import { voice } from '../audio/Voice.js';
import { audio } from '../audio/AudioEngine.js';
import { Economy } from '../core/Economy.js';
import { SaveSystem } from '../core/SaveSystem.js';

const PLAYER_RADIUS = 0.3;
const NPC_RADIUS = 0.45;
const SPEED = 4.6;

export function createWorldRuntime({ app, save, map, World, handlers }) {
  const root = el('div', 'screen game-screen');
  const stage = el('div', 'stage');
  root.append(stage);
  app.root.append(root);

  const host = new RenderHost(stage);
  const world = new World(host.scene, map, { reducedMotion: SettingsStore.get().reducedMotion });
  const rig = new CameraRig(host.camera);
  const solids = toWorldRects(blockedRects(map));
  rig.setOccluders(toWorldRects(footprints(map)));
  const circles = [];
  const interactables = [];
  const npcs = [];
  const bounds = { minX: 0, maxX: map.width, minZ: 0, maxZ: map.height };
  const flashLayer = el('div', 'flash-layer');
  stage.append(flashLayer);

  const player = new VoxelCharacter(save.appearance);
  const position = { x: map.spawn.x + 0.5, z: map.spawn.y + 0.5 };
  let facing = Math.PI;
  player.group.position.set(position.x, 0, position.z);
  player.group.rotation.y = facing;
  host.scene.add(player.group);

  let destroyed = false;
  let time = 0;
  const dialogue = new Dialogue(stage);
  const isBlocked = () => dialogue.active || modalState.count > 0;
  const guarded = (fn) => () => {
    if (!destroyed && !isBlocked() && fn) fn();
  };

  const hud = new Hud(stage, {
    onJournal: guarded(handlers.onJournal),
    onMenu: guarded(handlers.onMenu),
    onNexus: handlers.onNexus ? guarded(handlers.onNexus) : null,
    onSideTasks: handlers.onSideTasks ? guarded(handlers.onSideTasks) : null,
    onHint: guarded(() => game.requestHint()),
    onVoice: () => {
      SettingsStore.set('voice', !SettingsStore.get().voice);
      voice.stop();
    },
    voiceAvailable: voice.available
  });
  const input = new InputManager(stage, { onJournal: guarded(handlers.onJournal) });
  hud.setStats(Economy.snapshot());
  const unsubscribe = [
    Economy.on((event) => {
      if (event.type === 'changed') hud.setStats(Economy.snapshot());
    }),
    SaveSystem.onChange((info) => hud.setSaveStatus(info))
  ];
  let stepTimer = 0;
  let hint = null;
  let idleTime = 0;

  const game = {
    save,
    world,
    hud,
    dialogue,
    map,
    addNpc(def) {
      const character = new VoxelCharacter(def.appearance, { npc: true });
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
    isBlocked,
    noteProgress() {
      idleTime = 0;
    },
    /** Point an on-screen arrow at the nearest useful target for a few seconds. */
    requestHint(seconds = 9) {
      let best = null;
      let bestDistance = Infinity;
      interactables.forEach((item) => {
        if (!item.active || !item.hintable) return;
        const distance = Math.hypot(position.x - item.x, position.z - item.z);
        if (distance < bestDistance) {
          best = item;
          bestDistance = distance;
        }
      });
      idleTime = 0;
      if (!best) {
        hud.setPrompt(null);
        return false;
      }
      hint = { item: best, until: time + seconds };
      return true;
    },
    leave: handlers.leave,
    showEnding: handlers.showEnding
  };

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

  function updateCompass() {
    if (!hint || time > hint.until || destroyed || !hint.item.active) {
      hint = null;
      hud.setCompass(null);
      return;
    }
    const s = toScreen(hint.item.x, 2.6, hint.item.z);
    const w = host.width;
    const h = host.height;
    const cx = w / 2;
    const cy = h / 2;
    const margin = 46;
    // behind the camera: flip so the arrow still points the right way
    const sx = s.visible ? s.x : w - s.x;
    const sy = s.visible ? s.y : h - s.y;
    const onScreen = s.visible && sx > margin && sx < w - margin && sy > margin && sy < h - margin;
    if (onScreen) {
      hud.setCompass({ x: sx, y: sy - 34 + Math.sin(time * 6) * 6, angle: Math.PI });
      return;
    }
    const dx = sx - cx;
    const dy = sy - cy;
    const scale = Math.min((cx - margin) / Math.max(Math.abs(dx), 0.001), (cy - margin) / Math.max(Math.abs(dy), 0.001));
    hud.setCompass({ x: cx + dx * scale, y: cy + dy * scale, angle: Math.atan2(dy, dx) + Math.PI / 2 });
  }

  function frame(delta) {
    time += delta;
    rig.rotate(input.consumeYaw(delta));
    rig.zoom(input.consumeZoom(delta));

    const blocked = isBlocked();
    const v = blocked ? { x: 0, y: 0 } : input.vector;
    const sin = Math.sin(rig.viewYaw);
    const cos = Math.cos(rig.viewYaw);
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
    if (wants && moved) {
      stepTimer += delta;
      if (stepTimer > 0.38) {
        stepTimer = 0;
        audio.sfx('step');
      }
    } else {
      stepTimer = 0.3;
    }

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
    if (world.setCutaway) world.setCutaway(host.camera.position, position);

    idleTime += blocked ? 0 : delta;
    if (!hint && idleTime > 75) game.requestHint();
    updateCompass();

    const target = blocked ? null : findTarget();
    if (target) {
      const screen = toScreen(target.x, 2.3, target.z);
      const key = input.touch ? 'Tap Act' : 'Space';
      hud.setPrompt(screen.visible ? { text: `${key}: ${target.verb} ${target.label}`, x: screen.x, y: screen.y } : null);
    } else {
      hud.setPrompt(null);
    }

    if (input.consumeAction()) {
      if (dialogue.active) dialogue.advance();
      else if (modalState.count === 0 && target) {
        audio.sfx('interact');
        idleTime = 0;
        target.onUse(target);
      }
    }
  }

  return {
    game,
    start() {
      host.start(frame);
    },
    destroy() {
      destroyed = true;
      unsubscribe.forEach((off) => off());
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
