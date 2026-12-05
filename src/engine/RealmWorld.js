import * as THREE from 'three';
import { BoxBatch, voxelMaterial } from './BoxBatch.js';
import { buildBlockedGrid } from '../world/MapGrid.js';
import { PALETTE } from '../core/constants.js';

const WHITE = 0xf4f7fb;
const WEATHER_COUNT = 450;
const WEATHER_SPAN = 12;
const FRAGMENT_COUNT = 40;

const tone = (hex, factor) => new THREE.Color(hex).multiplyScalar(factor);
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const lerp = (a, b, t) => a + (b - a) * t;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RealmWorld {
  constructor(scene, map, { reducedMotion = false } = {}) {
    this.scene = scene;
    this.map = map;
    this.theme = map.theme;
    this.reducedMotion = reducedMotion;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.markers = [];
    this.fragments = [];
    this.ratio = 0;
    this.targetRatio = 0;
    this.coverOpacity = 1;
    this.snowOpacity = 1;
    this.thawing = false;
    this.time = 0;

    const dim = this.theme.corrupt;
    this.hemisphere = new THREE.HemisphereLight(dim.hemiSky, dim.hemiGround, dim.hemiIntensity);
    this.sun = new THREE.DirectionalLight(dim.sun, dim.sunIntensity);
    this.sun.position.set(12, 24, 10);
    scene.add(this.hemisphere, this.sun);
    scene.background = new THREE.Color(dim.background);
    scene.fog = new THREE.Fog(dim.background, dim.fog[0], dim.fog[1]);

    this.snowBatch = this.theme.snowCaps ? new BoxBatch() : null;
    this.coverBatch = new BoxBatch();
    this.groundBatch = new BoxBatch();
    this.structureBatch = new BoxBatch();
    this.buildTerrain();
    this.buildStructures();
    this.buildExtras();
    this.finishMeshes();
    this.buildFragments();
    this.buildWeather();
    this.applyRatio(0);
  }

  snowAdd(x, y, z, w, h, d) {
    if (this.snowBatch) this.snowBatch.add(x, y, z, w, h, d, WHITE);
  }

  buildExtras() {}

  buildTerrain() {
    const { map, theme } = this;
    const random = seeded(11);
    const ground = this.groundBatch;
    const pathTiles = new Set();
    (map.paths || []).forEach((p) => {
      for (let y = p.y; y < p.y + p.h; y += 1) for (let x = p.x; x < p.x + p.w; x += 1) pathTiles.add(`${x},${y}`);
    });
    const waterAt = (tx, ty) => (map.water || []).find((w) => tx >= w.x && tx < w.x + w.w && ty >= w.y && ty < w.y + w.h);
    const bridgeAt = (tx, ty) => (map.bridges || []).find((b) => tx >= b.x && tx < b.x + b.w && ty >= b.y && ty < b.y + b.h);
    const tuft = theme.tuftColor || tone(theme.ground, 0.7);

    for (let ty = 0; ty < map.height; ty += 1) {
      for (let tx = 0; tx < map.width; tx += 1) {
        const bridge = bridgeAt(tx, ty);
        const water = waterAt(tx, ty);
        if (bridge) {
          ground.add(tx, -0.4, ty, 1, 0.4, 1, tone(bridge.color || '#8b5e34', tx % 2 ? 0.92 : 1.05));
          if (!this.bridgeRail) this.bridgeRail = new Set();
        } else if (water) {
          ground.add(tx, -0.7, ty, 1, 0.5, 1, tone(theme.water || '#3f7fb5', 0.9 + random() * 0.2));
          if (theme.cover && theme.cover.kind === 'ice') this.coverBatch.add(tx, -0.2, ty, 1, 0.18, 1, tone(theme.cover.color, 0.92 + random() * 0.14));
          if (theme.cover && theme.cover.kind === 'mud') this.coverBatch.add(tx, -0.45, ty, 1, 0.44, 1, tone(theme.cover.color, 0.85 + random() * 0.25));
        } else if (pathTiles.has(`${tx},${ty}`)) {
          ground.add(tx, -0.5, ty, 1, 0.52, 1, tone(theme.path, 0.9 + random() * 0.2));
        } else {
          ground.add(tx, -0.5, ty, 1, 0.5, 1, tone(theme.ground, 0.88 + random() * 0.24));
          if (theme.tufts && random() < 0.22) ground.add(tx + random() * 0.7, 0, ty + random() * 0.7, 0.1, 0.18, 0.1, tuft);
        }
      }
    }

    (map.bridges || []).forEach((bridge) => {
      const water = waterAt(bridge.x, bridge.y);
      const acrossZ = water ? water.w >= water.h : true;
      const color = PALETTE.brownDark;
      if (acrossZ) {
        ground.add(bridge.x, 0, bridge.y, 0.15, 0.55, bridge.h, color);
        ground.add(bridge.x + bridge.w - 0.15, 0, bridge.y, 0.15, 0.55, bridge.h, color);
      } else {
        ground.add(bridge.x, 0, bridge.y, bridge.w, 0.55, 0.15, color);
        ground.add(bridge.x, 0, bridge.y + bridge.h - 0.15, bridge.w, 0.55, 0.15, color);
      }
    });

    if (this.snowBatch) {
      const blocked = buildBlockedGrid(map);
      for (let i = 0; i < 140; i += 1) {
        const tx = Math.floor(random() * map.width);
        const ty = Math.floor(random() * map.height);
        if (blocked[ty][tx] || waterAt(tx, ty) || pathTiles.has(`${tx},${ty}`)) continue;
        this.snowAdd(tx + random() * 0.3, 0, ty + random() * 0.3, 0.6 + random(), 0.05, 0.5 + random() * 0.8);
      }
    }
  }

  buildBuilding(batch, b) {
    const wallH = b.tower && !b.flat ? 3.2 : b.flat ? 3.6 : 2.6;
    const wall = new THREE.Color(b.wall);
    const roof = new THREE.Color(b.roof);
    batch.add(b.x, 0, b.y, b.w, wallH, b.h, wall);

    for (let i = 0; i <= b.w; i += 1) {
      const px = b.x + i - (i === b.w ? 0.12 : 0);
      batch.add(px, 0, b.y + b.h, 0.12, wallH, 0.06, PALETTE.brownDark);
      batch.add(px, 0, b.y - 0.06, 0.12, wallH, 0.06, PALETTE.brownDark);
    }
    for (let i = 0; i < b.w; i += 1) {
      const tx = b.x + i;
      if (b.door === tx) {
        batch.add(tx + 0.2, 0, b.y + b.h, 0.6, 1.6, 0.09, PALETTE.brownDark);
        batch.add(tx + 0.25, 0, b.y + b.h + 0.02, 0.5, 1.55, 0.09, tone(PALETTE.brown, 1.2));
        batch.add(tx + 0.62, 0.75, b.y + b.h + 0.06, 0.08, 0.08, 0.08, PALETTE.gold);
        continue;
      }
      batch.add(tx + 0.22, 1.1, b.y + b.h, 0.56, 0.7, 0.06, PALETTE.brownDark);
      batch.add(tx + 0.28, 1.16, b.y + b.h + 0.03, 0.44, 0.58, 0.06, 0x9ec3d8);
      batch.add(tx + 0.22, 1.1, b.y - 0.06, 0.56, 0.7, 0.06, PALETTE.brownDark);
      batch.add(tx + 0.28, 1.16, b.y - 0.09, 0.44, 0.58, 0.06, 0x9ec3d8);
    }

    if (b.flat) {
      batch.add(b.x - 0.15, wallH, b.y - 0.15, b.w + 0.3, 0.3, b.h + 0.3, roof);
      for (let i = 0; i < b.w * 2; i += 2) {
        batch.add(b.x - 0.15 + i * 0.5, wallH + 0.3, b.y - 0.15, 0.5, 0.45, 0.3, roof);
        batch.add(b.x - 0.15 + i * 0.5, wallH + 0.3, b.y + b.h - 0.15, 0.5, 0.45, 0.3, roof);
      }
      this.snowAdd(b.x, wallH + 0.3, b.y, b.w, 0.08, b.h);
    } else {
      let inset = -0.3;
      let y = wallH;
      for (let layer = 0; layer < 5; layer += 1) {
        const w = b.w - 2 * inset;
        const d = b.h - 2 * inset;
        if (w < 0.7 || d < 0.7) break;
        batch.add(b.x + inset, y, b.y + inset, w, 0.5, d, tone(roof, layer % 2 ? 0.9 : 1.08));
        this.snowAdd(b.x + inset + 0.1, y + 0.5, b.y + inset + 0.1, w - 0.2, 0.08, d - 0.2);
        inset += 0.55;
        y += 0.5;
      }
    }

    if (b.tower) {
      const tx = b.x + b.w / 2 - 1.1;
      const tz = b.y + b.h / 2 - 1.1;
      const base = b.flat ? wallH + 0.3 : wallH;
      batch.add(tx, base, tz, 2.2, 4.8, 2.2, tone(wall, 0.95));
      batch.add(tx + 0.7, base + 3.4, tz + 2.2, 0.8, 1.0, 0.06, PALETTE.ink);
      batch.add(tx + 0.9, base + 3.5, tz + 2.26, 0.4, 0.5, 0.06, PALETTE.gold);
      for (let k = 0; k < 3; k += 1) {
        batch.add(tx - 0.2 + k * 0.35, base + 4.8 + k * 0.5, tz - 0.2 + k * 0.35, 2.6 - k * 0.7, 0.5, 2.6 - k * 0.7, roof);
      }
      this.snowAdd(tx + 0.3, base + 6.3, tz + 0.3, 1.6, 0.08, 1.6);
    }

    if (b.balcony) {
      const bx = b.x + b.w / 2 - 1.5;
      const bz = b.y + b.h;
      batch.add(bx, 2.0, bz, 3, 0.15, 1.2, 0xc8c0b0);
      batch.add(bx, 2.15, bz + 1.05, 3, 0.5, 0.1, 0xc8c0b0);
      batch.add(bx, 2.15, bz, 0.1, 0.5, 1.2, 0xc8c0b0);
      batch.add(bx + 2.9, 2.15, bz, 0.1, 0.5, 1.2, 0xc8c0b0);
      batch.add(bx + 0.1, 0, bz + 1.0, 0.15, 2.0, 0.15, 0xb0a890);
      batch.add(bx + 2.75, 0, bz + 1.0, 0.15, 2.0, 0.15, 0xb0a890);
    }
  }

  buildStall(batch, s) {
    batch.add(s.x, 0, s.y, s.w, 0.85, 1, 0x7a4e2d);
    batch.add(s.x, 0.85, s.y, s.w, 0.08, 1, 0xa87a4a);
    for (let i = 0; i < s.w * 2; i += 1) {
      batch.add(s.x + 0.2 + i * 0.45, 0.93, s.y + 0.3, 0.28, 0.2, 0.28, [0xa8452d, 0xd4a73a, 0x5a8f50][i % 3]);
    }
    [[s.x, s.y], [s.x + s.w - 0.1, s.y], [s.x, s.y + 0.9], [s.x + s.w - 0.1, s.y + 0.9]].forEach(([px, pz]) => {
      batch.add(px, 0, pz, 0.1, 1.9, 0.1, PALETTE.brownDark);
    });
    for (let i = 0; i < s.w * 2; i += 1) {
      batch.add(s.x + i * 0.5, 1.9, s.y - 0.2, 0.5, 0.1, 1.4, i % 2 ? PALETTE.parchment : 0xa8452d);
    }
    this.snowAdd(s.x, 2.0, s.y - 0.2, s.w, 0.07, 1.4);
  }

  buildWall(batch, w) {
    const color = new THREE.Color(w.color);
    batch.add(w.x, 0, w.y, w.w, w.height, w.h, color);
    if (w.style === 'hedge') {
      batch.add(w.x, w.height, w.y, w.w, 0.15, w.h, tone(w.color, 1.25));
    } else if (w.style === 'timber') {
      for (let level = 1; level < w.height; level += 1) batch.add(w.x - 0.02, level, w.y - 0.02, w.w + 0.04, 0.12, w.h + 0.04, PALETTE.brownDark);
      batch.add(w.x - 0.1, w.height, w.y - 0.1, w.w + 0.2, 0.25, w.h + 0.2, tone(w.color, 0.8));
    } else {
      const long = w.w >= w.h;
      const steps = long ? w.w : w.h;
      for (let i = 0; i < steps; i += 2) {
        if (long) batch.add(w.x + i, w.height, w.y, 1, 0.4, w.h, tone(w.color, 1.1));
        else batch.add(w.x, w.height, w.y + i, w.w, 0.4, 1, tone(w.color, 1.1));
      }
    }
  }

  buildProp(batch, p) {
    const x = p.x;
    const y = p.y;
    const w = p.w || 1;
    const h = p.h || 1;
    switch (p.type) {
      case 'well':
        batch.add(x + 0.1, 0, y + 0.1, 1.8, 0.9, 1.8, 0x8a8478);
        batch.add(x + 0.45, 0.9, y + 0.45, 1.1, 0.04, 1.1, 0xbfd9e6);
        batch.add(x + 0.1, 0.9, y + 0.9, 0.15, 1.6, 0.15, PALETTE.brownDark);
        batch.add(x + 1.75, 0.9, y + 0.9, 0.15, 1.6, 0.15, PALETTE.brownDark);
        batch.add(x - 0.1, 2.5, y + 0.4, 2.2, 0.25, 1.2, 0x7a4a2b);
        this.snowAdd(x - 0.05, 2.75, y + 0.45, 2.1, 0.07, 1.1);
        break;
      case 'pen':
        for (let i = 0; i <= w; i += 1) {
          batch.add(Math.min(x + i, x + w - 0.12), 0, y, 0.12, 0.9, 0.12, 0x7a4e2d);
          batch.add(Math.min(x + i, x + w - 0.12), 0, y + h - 0.12, 0.12, 0.9, 0.12, 0x7a4e2d);
        }
        for (let j = 0; j <= h; j += 1) {
          batch.add(x, 0, Math.min(y + j, y + h - 0.12), 0.12, 0.9, 0.12, 0x7a4e2d);
          batch.add(x + w - 0.12, 0, Math.min(y + j, y + h - 0.12), 0.12, 0.9, 0.12, 0x7a4e2d);
        }
        [0.4, 0.75].forEach((height) => {
          batch.add(x, height, y, w, 0.08, 0.1, 0x8a5a33);
          batch.add(x, height, y + h - 0.1, w, 0.08, 0.1, 0x8a5a33);
          batch.add(x, height, y, 0.1, 0.08, h, 0x8a5a33);
          batch.add(x + w - 0.1, height, y, 0.1, 0.08, h, 0x8a5a33);
        });
        [0.3, 1.6].forEach((offset) => {
          batch.add(x + offset, 0.35, y + 0.7, 0.9, 0.55, 0.55, 0xe8e4dc);
          batch.add(x + offset + 0.85, 0.55, y + 0.85, 0.3, 0.3, 0.3, 0x3a2f2a);
          [0.1, 0.7].forEach((leg) => batch.add(x + offset + leg, 0, y + 0.85, 0.1, 0.35, 0.1, 0x3a2f2a));
        });
        break;
      case 'fountain':
        batch.add(x + 0.1, 0, y + 0.1, w - 0.2, 0.7, h - 0.2, 0xb0a890);
        batch.add(x + 0.4, 0.7, y + 0.4, w - 0.8, 0.05, h - 0.8, 0x6a9ac8);
        batch.add(x + w / 2 - 0.2, 0.7, y + h / 2 - 0.2, 0.4, 1.4, 0.4, 0xc8c0b0);
        batch.add(x + w / 2 - 0.5, 2.0, y + h / 2 - 0.5, 1.0, 0.15, 1.0, 0xc8c0b0);
        break;
      case 'cauldron':
        batch.add(x + 0.15, 0.15, y + 0.15, 0.7, 0.55, 0.7, 0x1b1620);
        batch.add(x + 0.25, 0.7, y + 0.25, 0.5, 0.06, 0.5, 0x6a8a4a);
        [[0.1, 0.1], [0.75, 0.1], [0.1, 0.75], [0.75, 0.75]].forEach(([dx, dz]) => batch.add(x + dx, 0, y + dz, 0.15, 0.2, 0.15, 0x1b1620));
        break;
      case 'stone':
        batch.add(x + 0.1, 0, y + 0.1, 0.8, 2.2, 0.5, 0x8a8478);
        batch.add(x + 0.2, 2.2, y + 0.15, 0.6, 0.3, 0.4, 0x9a9488);
        break;
      case 'rock':
        batch.add(x + 0.1, 0, y + 0.1, 0.8, 0.6, 0.8, 0x7a7870);
        batch.add(x + 0.25, 0.6, y + 0.25, 0.5, 0.3, 0.5, 0x8a8880);
        break;
      case 'gondola':
        batch.add(x, -0.15, y + 0.2, w, 0.3, 0.6, 0x1b1620);
        batch.add(x - 0.2, 0.05, y + 0.3, 0.3, 0.3, 0.4, 0x1b1620);
        batch.add(x + w - 0.1, 0.05, y + 0.3, 0.3, 0.3, 0.4, 0x1b1620);
        break;
      case 'lantern':
        batch.add(x + 0.4, 0, y + 0.4, 0.15, 2.4, 0.15, PALETTE.brownDark);
        batch.add(x + 0.3, 2.4, y + 0.3, 0.35, 0.4, 0.35, 0xffd070);
        break;
      case 'tent':
        for (let i = 0; i < 4; i += 1) batch.add(x + i * 0.25, 0.0 + i * 0.35, y, w - i * 0.5, 0.35, h, i % 2 ? 0xb89a6a : 0xc8aa7a);
        break;
      case 'stage':
        batch.add(x, 0, y, w, 0.8, h, 0x7a5a3a);
        batch.add(x - 0.05, 0.8, y - 0.05, w + 0.1, 0.1, h + 0.1, 0x9a7a4a);
        batch.add(x, 0.9, y, 0.3, 3.2, 0.3, PALETTE.brownDark);
        batch.add(x + w - 0.3, 0.9, y, 0.3, 3.2, 0.3, PALETTE.brownDark);
        batch.add(x, 4.1, y, w, 0.4, 0.3, 0x8a3a2d);
        batch.add(x + 0.3, 0.9, y, w - 0.6, 3.2, 0.1, 0x6b2f3a);
        break;
      case 'throne':
        batch.add(x + 0.1, 0, y + 0.1, 0.8, 0.5, 0.8, 0x6b2f3a);
        batch.add(x + 0.1, 0.5, y + 0.6, 0.8, 1.1, 0.25, 0x6b2f3a);
        batch.add(x + 0.05, 1.6, y + 0.55, 0.9, 0.2, 0.3, PALETTE.gold);
        break;
      case 'pillar':
        batch.add(x + 0.15, 0, y + 0.15, 0.7, 3.4, 0.7, 0x9a9aa4);
        batch.add(x + 0.05, 3.4, y + 0.05, 0.9, 0.25, 0.9, 0xb0b0ba);
        break;
      case 'banner':
        batch.add(x + 0.2, 2.2, y + 0.3, 0.7, 1.5, 0.08, 0x8a3a2d);
        batch.add(x + 0.45, 2.7, y + 0.28, 0.2, 0.3, 0.1, PALETTE.gold);
        break;
      case 'fire':
        for (let i = 0; i < 5; i += 1) this.coverBatch.add(x + 0.2 + (i % 3) * 0.25, i * 0.4, y + 0.3 + (i % 2) * 0.25, 0.4 - i * 0.05, 0.5, 0.4 - i * 0.05, i % 2 ? 0xff8a2a : 0xffd070);
        break;
      default:
        break;
    }
  }

  buildTree(batch, t, index) {
    const cx = t.x + 0.5;
    const cz = t.y + 0.5;
    const style = t.kind || this.theme.treeStyle || 'oak';
    const variation = 0.92 + ((index * 37) % 10) / 60;
    if (style === 'dead') {
      batch.add(cx - 0.18, 0, cz - 0.18, 0.36, 2.6, 0.36, 0x4a3a2e);
      batch.add(cx - 0.8, 1.7, cz - 0.1, 0.8, 0.2, 0.2, 0x4a3a2e);
      batch.add(cx + 0.18, 2.1, cz - 0.1, 0.8, 0.2, 0.2, 0x4a3a2e);
      batch.add(cx - 0.1, 2.4, cz + 0.18, 0.2, 0.2, 0.7, 0x4a3a2e);
      return;
    }
    batch.add(cx - 0.2, 0, cz - 0.2, 0.4, 1.6, 0.4, PALETTE.brown);
    batch.add(cx - 1.1, 1.4, cz - 1.1, 2.2, 1.0, 2.2, tone(0x2f5a34, variation));
    batch.add(cx - 0.8, 2.4, cz - 0.8, 1.6, 1.0, 1.6, tone(0x3f7040, variation));
    batch.add(cx - 0.45, 3.4, cz - 0.45, 0.9, 0.8, 0.9, tone(0x5a8f50, variation));
    if (style === 'fruit') {
      [[-1.0, 1.0], [0.8, 1.2], [-0.7, 0.9], [0.5, -1.0]].forEach(([dx, dz]) => batch.add(cx + dx, 1.7, cz + dz, 0.22, 0.22, 0.22, 0xc8302a));
    }
    this.snowAdd(cx - 1.1, 2.4, cz - 1.1, 2.2, 0.08, 2.2);
    this.snowAdd(cx - 0.45, 4.2, cz - 0.45, 0.9, 0.08, 0.9);
  }

  buildStructures() {
    const batch = this.structureBatch;
    const map = this.map;
    (map.buildings || []).forEach((b) => this.buildBuilding(batch, b));
    (map.stalls || []).forEach((s) => this.buildStall(batch, s));
    (map.walls || []).forEach((w) => this.buildWall(batch, w));
    (map.props || []).forEach((p) => this.buildProp(batch, p));
    (map.trees || []).forEach((t, i) => this.buildTree(batch, t, i));
  }

  finishMeshes() {
    this.coverMaterial = voxelMaterial({ transparent: true });
    this.snowMaterial = voxelMaterial({ transparent: true });
    this.cutaway = { camera: new THREE.Vector3(), focus: new THREE.Vector3(), radius: { value: 1.6 } };
    this.structureMaterial = voxelMaterial();
    this.installCutaway(this.structureMaterial);
    this.group.add(this.groundBatch.build(voxelMaterial()), this.structureBatch.build(this.structureMaterial));
    this.coverMesh = this.coverBatch.vertexCount ? this.coverBatch.build(this.coverMaterial) : null;
    this.snowMesh = this.snowBatch && this.snowBatch.vertexCount ? this.snowBatch.build(this.snowMaterial) : null;
    if (this.coverMesh) this.group.add(this.coverMesh);
    if (this.snowMesh) this.group.add(this.snowMesh);
  }

  // Dithered see-through cutaway: any trunk, leaf or wall that sits between the
  // camera and the player (inside a small tube around that line of sight) is
  // drawn as a checkerboard, so dense forests never hide Kit or a target.
  installCutaway(material) {
    const { camera, focus, radius } = this.cutaway;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCutCam = { value: camera };
      shader.uniforms.uCutFocus = { value: focus };
      shader.uniforms.uCutRadius = radius;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCutWorld;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCutWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCutWorld;\nuniform vec3 uCutCam;\nuniform vec3 uCutFocus;\nuniform float uCutRadius;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
          {
            vec3 toFocus = uCutFocus - uCutCam;
            float len = length(toFocus);
            vec3 dir = toFocus / max(len, 0.0001);
            vec3 rel = vCutWorld - uCutCam;
            float along = dot(rel, dir);
            float side = length(rel - dir * along);
            if (along > 0.5 && along < len - 0.2 && side < uCutRadius) {
              float checker = mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0);
              if (checker < 1.0) discard;
            }
          }`);
    };
    material.needsUpdate = true;
  }

  setCutaway(cameraPosition, focus) {
    if (!this.cutaway) return;
    this.cutaway.camera.copy(cameraPosition);
    this.cutaway.focus.set(focus.x, 1.0, focus.z);
  }

  buildFragments() {
    const geometry = new THREE.BoxGeometry(0.28, 0.2, 0.2);
    const materials = [PALETTE.ink, PALETTE.violetDark, PALETTE.violet].map((color) => new THREE.MeshBasicMaterial({ color }));
    for (let i = 0; i < FRAGMENT_COUNT; i += 1) {
      const mesh = new THREE.Mesh(geometry, materials[i % materials.length]);
      mesh.position.set(1 + Math.random() * (this.map.width - 2), 1 + Math.random() * 4, 1 + Math.random() * (this.map.height - 2));
      mesh.userData = { baseY: mesh.position.y, phase: Math.random() * Math.PI * 2 };
      this.group.add(mesh);
      this.fragments.push(mesh);
    }
  }

  buildWeather() {
    this.weather = null;
    const spec = this.theme.weather;
    if (this.reducedMotion || !spec) return;
    this.weatherSpeed = spec.speed;
    this.weatherPositions = new Float32Array(WEATHER_COUNT * 3);
    for (let i = 0; i < WEATHER_COUNT; i += 1) {
      this.weatherPositions[i * 3] = Math.random() * this.map.width;
      this.weatherPositions[i * 3 + 1] = Math.random() * WEATHER_SPAN;
      this.weatherPositions[i * 3 + 2] = Math.random() * this.map.height;
    }
    this.weatherBuffer = new THREE.BufferAttribute(new Float32Array(this.weatherPositions), 3);
    this.weatherBuffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.weatherBuffer);
    this.weatherMaterial = new THREE.PointsMaterial({ color: spec.color, size: spec.size, transparent: true, opacity: 0.85, depthWrite: false });
    this.weather = new THREE.Points(geometry, this.weatherMaterial);
    this.weather.frustumCulled = false;
    this.group.add(this.weather);
  }

  addMarker({ x, z, color }) {
    const group = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial({ color }));
    gem.position.y = 1.3;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 4, 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false })
    );
    beam.position.y = 2;
    group.add(gem, beam);
    group.position.set(x, 0, z);
    this.group.add(group);
    const marker = { group, gem, phase: Math.random() * Math.PI * 2, setVisible: (visible) => (group.visible = visible) };
    this.markers.push(marker);
    return marker;
  }

  setRestoration(ratio, animate) {
    this.targetRatio = ratio;
    if (!animate) {
      this.ratio = ratio;
      this.applyRatio(ratio);
    }
  }

  thaw() {
    this.thawing = true;
    this.targetRatio = 1;
  }

  settleThawed() {
    this.thawing = true;
    this.coverOpacity = 0;
    this.snowOpacity = 0;
    this.ratio = 1;
    this.targetRatio = 1;
    this.applyFades();
    this.applyRatio(1);
  }

  applyFades() {
    this.coverMaterial.opacity = this.coverOpacity;
    this.snowMaterial.opacity = this.snowOpacity;
    if (this.coverMesh) this.coverMesh.visible = this.coverOpacity > 0.01;
    if (this.snowMesh) this.snowMesh.visible = this.snowOpacity > 0.01;
    if (this.weather) {
      this.weatherMaterial.opacity = 0.85 * this.snowOpacity;
      this.weather.visible = this.snowOpacity > 0.01;
    }
  }

  applyRatio(ratio) {
    const a = this.theme.corrupt;
    const b = this.theme.restored;
    this.scene.background.copy(mix(a.background, b.background, ratio));
    this.scene.fog.color.copy(this.scene.background);
    this.scene.fog.near = lerp(a.fog[0], b.fog[0], ratio);
    this.scene.fog.far = lerp(a.fog[1], b.fog[1], ratio);
    this.hemisphere.color.copy(mix(a.hemiSky, b.hemiSky, ratio));
    this.hemisphere.groundColor.copy(mix(a.hemiGround, b.hemiGround, ratio));
    this.hemisphere.intensity = lerp(a.hemiIntensity, b.hemiIntensity, ratio);
    this.sun.color.copy(mix(a.sun, b.sun, ratio));
    this.sun.intensity = lerp(a.sunIntensity, b.sunIntensity, ratio);
    const visible = Math.round(this.fragments.length * (1 - ratio));
    this.fragments.forEach((fragment, i) => {
      fragment.visible = i < visible;
    });
  }

  update(delta, center) {
    this.time += delta;
    const diff = this.targetRatio - this.ratio;
    if (Math.abs(diff) > 0.0005) {
      this.ratio += diff * Math.min(1, delta * 2.2);
      this.applyRatio(this.ratio);
    }
    if (this.thawing && (this.coverOpacity > 0 || this.snowOpacity > 0)) {
      this.coverOpacity = Math.max(0, this.coverOpacity - delta / 3);
      this.snowOpacity = Math.max(0, this.snowOpacity - delta / 3);
      this.applyFades();
    }
    this.markers.forEach((marker) => {
      marker.gem.rotation.y += delta * 2;
      marker.gem.position.y = 1.3 + Math.sin(this.time * 2 + marker.phase) * 0.15;
    });
    if (!this.reducedMotion) {
      this.fragments.forEach((fragment) => {
        const data = fragment.userData;
        fragment.position.y = data.baseY + Math.sin(this.time + data.phase) * 0.3;
        fragment.rotation.y += delta;
        fragment.rotation.x += delta * 0.5;
      });
    }
    if (this.weather && this.weather.visible) this.updateWeather(delta, center);
  }

  updateWeather(delta, center) {
    const half = 14;
    const wrap = (value, around) => around + ((((value - around + half) % (2 * half)) + 2 * half) % (2 * half)) - half;
    for (let i = 0; i < WEATHER_COUNT; i += 1) {
      let y = this.weatherPositions[i * 3 + 1] - delta * this.weatherSpeed;
      if (y < 0) y += WEATHER_SPAN;
      if (y > WEATHER_SPAN) y -= WEATHER_SPAN;
      this.weatherPositions[i * 3 + 1] = y;
      this.weatherBuffer.setXYZ(i, wrap(this.weatherPositions[i * 3], center.x), y, wrap(this.weatherPositions[i * 3 + 2], center.z));
    }
    this.weatherBuffer.needsUpdate = true;
  }
}
