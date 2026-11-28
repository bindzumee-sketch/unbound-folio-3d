import * as THREE from 'three';
import { BoxBatch, voxelMaterial } from './BoxBatch.js';
import { buildBlockedGrid } from '../world/MapGrid.js';
import { PALETTE } from '../core/constants.js';

const GLOOM = { background: 0x3b3650, hemiSky: 0x9a94b8, hemiGround: 0x3a3448, hemiIntensity: 0.95, sun: 0xb8b0d8, sunIntensity: 0.55 };
const BRIGHT = { background: 0x9fd0f0, hemiSky: 0xffffff, hemiGround: 0x8aa060, hemiIntensity: 1.05, sun: 0xfff1d0, sunIntensity: 1.0 };
const WHITE = 0xf4f7fb;
const SNOW_COUNT = 450;
const SNOW_SPAN = 12;
const FRAGMENT_COUNT = 40;

const tone = (hex, factor) => new THREE.Color(hex).multiplyScalar(factor);
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class StratfordWorld {
  constructor(scene, map, { reducedMotion = false } = {}) {
    this.scene = scene;
    this.map = map;
    this.reducedMotion = reducedMotion;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.markers = [];
    this.fragments = [];
    this.ratio = 0;
    this.targetRatio = 0;
    this.iceOpacity = 1;
    this.snowOpacity = 1;
    this.thawing = false;
    this.time = 0;

    this.hemisphere = new THREE.HemisphereLight(GLOOM.hemiSky, GLOOM.hemiGround, GLOOM.hemiIntensity);
    this.sun = new THREE.DirectionalLight(GLOOM.sun, GLOOM.sunIntensity);
    this.sun.position.set(12, 24, 10);
    scene.add(this.hemisphere, this.sun);
    scene.background = new THREE.Color(GLOOM.background);
    scene.fog = new THREE.Fog(GLOOM.background, 22, 60);

    this.snowBatch = new BoxBatch();
    this.buildTerrain();
    this.buildStructures();
    this.finishMeshes();
    this.buildFragments();
    this.buildSnowfall();
    this.applyRatio(0);
  }

  buildTerrain() {
    const { map } = this;
    const random = seeded(11);
    const ground = new BoxBatch();
    const ice = new BoxBatch();
    const pathTiles = new Set();
    map.paths.forEach((p) => {
      for (let y = p.y; y < p.y + p.h; y += 1) for (let x = p.x; x < p.x + p.w; x += 1) pathTiles.add(`${x},${y}`);
    });
    const { river, bridge } = map;

    for (let ty = 0; ty < map.height; ty += 1) {
      for (let tx = 0; tx < map.width; tx += 1) {
        const inRiver = ty >= river.y && ty < river.y + river.h;
        const onBridge = inRiver && tx >= bridge.x && tx < bridge.x + bridge.w;
        if (onBridge) {
          ground.add(tx, -0.4, ty, 1, 0.4, 1, tone(0x8b5e34, tx % 2 ? 0.92 : 1.05));
          if (tx === bridge.x) ground.add(tx, 0, ty, 0.15, 0.55, 1, PALETTE.brownDark);
          if (tx === bridge.x + bridge.w - 1) ground.add(tx + 0.85, 0, ty, 0.15, 0.55, 1, PALETTE.brownDark);
        } else if (inRiver) {
          ground.add(tx, -0.7, ty, 1, 0.5, 1, tone(0x3f7fb5, 0.9 + random() * 0.2));
          ice.add(tx, -0.2, ty, 1, 0.18, 1, tone(0xbfd9e6, 0.92 + random() * 0.14));
        } else if (pathTiles.has(`${tx},${ty}`)) {
          ground.add(tx, -0.5, ty, 1, 0.52, 1, tone(0x9d9486, 0.9 + random() * 0.2));
        } else {
          ground.add(tx, -0.5, ty, 1, 0.5, 1, tone(0x6a8a4a, 0.88 + random() * 0.24));
          if (random() < 0.22) ground.add(tx + random() * 0.7, 0, ty + random() * 0.7, 0.1, 0.18, 0.1, tone(0x6a8a4a, 0.7));
        }
      }
    }

    const blocked = buildBlockedGrid(map);
    for (let i = 0; i < 140; i += 1) {
      const tx = Math.floor(random() * map.width);
      const ty = Math.floor(random() * map.height);
      const inRiver = ty >= river.y && ty < river.y + river.h;
      if (blocked[ty][tx] || inRiver || pathTiles.has(`${tx},${ty}`)) continue;
      this.snowBatch.add(tx + random() * 0.3, 0, ty + random() * 0.3, 0.6 + random(), 0.05, 0.5 + random() * 0.8, WHITE);
    }

    this.groundBatch = ground;
    this.iceBatch = ice;
  }

  buildBuilding(batch, b) {
    const wallH = b.tower ? 3.2 : 2.6;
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

    let inset = -0.3;
    let y = wallH;
    for (let layer = 0; layer < 5; layer += 1) {
      const w = b.w - 2 * inset;
      const d = b.h - 2 * inset;
      if (w < 0.7 || d < 0.7) break;
      batch.add(b.x + inset, y, b.y + inset, w, 0.5, d, tone(roof, layer % 2 ? 0.9 : 1.08));
      this.snowBatch.add(b.x + inset + 0.1, y + 0.5, b.y + inset + 0.1, w - 0.2, 0.08, d - 0.2, WHITE);
      inset += 0.55;
      y += 0.5;
    }

    if (b.tower) {
      const tx = b.x + b.w / 2 - 1.1;
      const tz = b.y + b.h / 2 - 1.1;
      batch.add(tx, wallH, tz, 2.2, 4.8, 2.2, tone(wall, 0.95));
      batch.add(tx + 0.7, wallH + 3.4, tz + 2.2, 0.8, 1.0, 0.06, PALETTE.ink);
      batch.add(tx + 0.9, wallH + 3.5, tz + 2.26, 0.4, 0.5, 0.06, PALETTE.gold);
      for (let k = 0; k < 3; k += 1) {
        batch.add(tx - 0.2 + k * 0.35, wallH + 4.8 + k * 0.5, tz - 0.2 + k * 0.35, 2.6 - k * 0.7, 0.5, 2.6 - k * 0.7, roof);
      }
      this.snowBatch.add(tx + 0.3, wallH + 6.3, tz + 0.3, 1.6, 0.08, 1.6, WHITE);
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
    this.snowBatch.add(s.x, 2.0, s.y - 0.2, s.w, 0.07, 1.4, WHITE);
  }

  buildProp(batch, p) {
    if (p.type === 'well') {
      batch.add(p.x + 0.1, 0, p.y + 0.1, 1.8, 0.9, 1.8, 0x8a8478);
      batch.add(p.x + 0.45, 0.9, p.y + 0.45, 1.1, 0.04, 1.1, 0xbfd9e6);
      batch.add(p.x + 0.1, 0.9, p.y + 0.9, 0.15, 1.6, 0.15, PALETTE.brownDark);
      batch.add(p.x + 1.75, 0.9, p.y + 0.9, 0.15, 1.6, 0.15, PALETTE.brownDark);
      batch.add(p.x - 0.1, 2.5, p.y + 0.4, 2.2, 0.25, 1.2, 0x7a4a2b);
      this.snowBatch.add(p.x - 0.05, 2.75, p.y + 0.45, 2.1, 0.07, 1.1, WHITE);
    } else if (p.type === 'pen') {
      for (let i = 0; i <= p.w; i += 1) {
        batch.add(Math.min(p.x + i, p.x + p.w - 0.12), 0, p.y, 0.12, 0.9, 0.12, 0x7a4e2d);
        batch.add(Math.min(p.x + i, p.x + p.w - 0.12), 0, p.y + p.h - 0.12, 0.12, 0.9, 0.12, 0x7a4e2d);
      }
      for (let j = 0; j <= p.h; j += 1) {
        batch.add(p.x, 0, Math.min(p.y + j, p.y + p.h - 0.12), 0.12, 0.9, 0.12, 0x7a4e2d);
        batch.add(p.x + p.w - 0.12, 0, Math.min(p.y + j, p.y + p.h - 0.12), 0.12, 0.9, 0.12, 0x7a4e2d);
      }
      [0.4, 0.75].forEach((height) => {
        batch.add(p.x, height, p.y, p.w, 0.08, 0.1, 0x8a5a33);
        batch.add(p.x, height, p.y + p.h - 0.1, p.w, 0.08, 0.1, 0x8a5a33);
        batch.add(p.x, height, p.y, 0.1, 0.08, p.h, 0x8a5a33);
        batch.add(p.x + p.w - 0.1, height, p.y, 0.1, 0.08, p.h, 0x8a5a33);
      });
      [0.3, 1.6].forEach((offset) => {
        batch.add(p.x + offset, 0.35, p.y + 0.7, 0.9, 0.55, 0.55, 0xe8e4dc);
        batch.add(p.x + offset + 0.85, 0.55, p.y + 0.85, 0.3, 0.3, 0.3, 0x3a2f2a);
        [0.1, 0.7].forEach((leg) => batch.add(p.x + offset + leg, 0, p.y + 0.85, 0.1, 0.35, 0.1, 0x3a2f2a));
      });
    }
  }

  buildTree(batch, t, index) {
    const cx = t.x + 0.5;
    const cz = t.y + 0.5;
    const variation = 0.92 + ((index * 37) % 10) / 60;
    batch.add(cx - 0.2, 0, cz - 0.2, 0.4, 1.6, 0.4, PALETTE.brown);
    batch.add(cx - 1.1, 1.4, cz - 1.1, 2.2, 1.0, 2.2, tone(0x2f5a34, variation));
    batch.add(cx - 0.8, 2.4, cz - 0.8, 1.6, 1.0, 1.6, tone(0x3f7040, variation));
    batch.add(cx - 0.45, 3.4, cz - 0.45, 0.9, 0.8, 0.9, tone(0x5a8f50, variation));
    this.snowBatch.add(cx - 1.1, 2.4, cz - 1.1, 2.2, 0.08, 2.2, WHITE);
    this.snowBatch.add(cx - 0.45, 4.2, cz - 0.45, 0.9, 0.08, 0.9, WHITE);
  }

  buildStructures() {
    const batch = new BoxBatch();
    this.map.buildings.forEach((b) => this.buildBuilding(batch, b));
    this.map.stalls.forEach((s) => this.buildStall(batch, s));
    this.map.props.forEach((p) => this.buildProp(batch, p));
    this.map.trees.forEach((t, i) => this.buildTree(batch, t, i));
    this.structureBatch = batch;
  }

  finishMeshes() {
    this.iceMaterial = voxelMaterial({ transparent: true });
    this.snowMaterial = voxelMaterial({ transparent: true });
    this.iceMesh = this.iceBatch.build(this.iceMaterial);
    this.snowMesh = this.snowBatch.build(this.snowMaterial);
    this.group.add(this.groundBatch.build(voxelMaterial()), this.structureBatch.build(voxelMaterial()), this.iceMesh, this.snowMesh);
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

  buildSnowfall() {
    this.snowfall = null;
    if (this.reducedMotion) return;
    this.snowPositions = new Float32Array(SNOW_COUNT * 3);
    for (let i = 0; i < SNOW_COUNT; i += 1) {
      this.snowPositions[i * 3] = Math.random() * this.map.width;
      this.snowPositions[i * 3 + 1] = Math.random() * SNOW_SPAN;
      this.snowPositions[i * 3 + 2] = Math.random() * this.map.height;
    }
    this.snowBuffer = new THREE.BufferAttribute(new Float32Array(this.snowPositions), 3);
    this.snowBuffer.setUsage(THREE.DynamicDrawUsage);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.snowBuffer);
    this.snowfallMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 0.14, transparent: true, opacity: 0.85, depthWrite: false });
    this.snowfall = new THREE.Points(geometry, this.snowfallMaterial);
    this.snowfall.frustumCulled = false;
    this.group.add(this.snowfall);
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
    this.iceOpacity = 0;
    this.snowOpacity = 0;
    this.ratio = 1;
    this.targetRatio = 1;
    this.applyFades();
    this.applyRatio(1);
  }

  applyFades() {
    this.iceMaterial.opacity = this.iceOpacity;
    this.snowMaterial.opacity = this.snowOpacity;
    this.iceMesh.visible = this.iceOpacity > 0.01;
    this.snowMesh.visible = this.snowOpacity > 0.01;
    if (this.snowfall) {
      this.snowfallMaterial.opacity = 0.85 * this.snowOpacity;
      this.snowfall.visible = this.snowOpacity > 0.01;
    }
  }

  applyRatio(ratio) {
    this.scene.background.copy(mix(GLOOM.background, BRIGHT.background, ratio));
    this.scene.fog.color.copy(this.scene.background);
    this.hemisphere.color.copy(mix(GLOOM.hemiSky, BRIGHT.hemiSky, ratio));
    this.hemisphere.groundColor.copy(mix(GLOOM.hemiGround, BRIGHT.hemiGround, ratio));
    this.hemisphere.intensity = GLOOM.hemiIntensity + (BRIGHT.hemiIntensity - GLOOM.hemiIntensity) * ratio;
    this.sun.color.copy(mix(GLOOM.sun, BRIGHT.sun, ratio));
    this.sun.intensity = GLOOM.sunIntensity + (BRIGHT.sunIntensity - GLOOM.sunIntensity) * ratio;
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
    if (this.thawing && (this.iceOpacity > 0 || this.snowOpacity > 0)) {
      this.iceOpacity = Math.max(0, this.iceOpacity - delta / 3);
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
    if (this.snowfall && this.snowfall.visible) this.updateSnowfall(delta, center);
  }

  updateSnowfall(delta, center) {
    const half = 14;
    const wrap = (value, around) => around + ((((value - around + half) % (2 * half)) + 2 * half) % (2 * half)) - half;
    for (let i = 0; i < SNOW_COUNT; i += 1) {
      let y = this.snowPositions[i * 3 + 1] - delta * 1.4;
      if (y < 0) y += SNOW_SPAN;
      this.snowPositions[i * 3 + 1] = y;
      this.snowBuffer.setXYZ(i, wrap(this.snowPositions[i * 3], center.x), y, wrap(this.snowPositions[i * 3 + 2], center.z));
    }
    this.snowBuffer.needsUpdate = true;
  }
}
