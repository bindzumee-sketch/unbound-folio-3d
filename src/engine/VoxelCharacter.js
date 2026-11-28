import * as THREE from 'three';
import { PALETTE } from '../core/constants.js';

const UNIT = 0.075;
const TINT = new THREE.Color(0x8fa0b8);

export class VoxelCharacter {
  constructor(appearance) {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.parts = [];
    this.phase = 0;
    this.hopTimer = 0;

    const skin = new THREE.Color(appearance.skin);
    const hair = new THREE.Color(appearance.hair);
    const outfit = new THREE.Color(appearance.outfit);
    const accent = new THREE.Color(appearance.accent);
    const ink = new THREE.Color(PALETTE.ink);
    const darker = (color, factor) => color.clone().multiplyScalar(factor);

    const mesh = (w, h, d, color) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * UNIT, h * UNIT, d * UNIT), new THREE.MeshLambertMaterial({ color }));
      this.parts.push({ mesh: m, base: new THREE.Color(color) });
      return m;
    };
    const place = (m, px, py, w, h, zc = 0) => {
      m.position.set((px + w / 2 - 8) * UNIT, (24 - (py + h / 2)) * UNIT, zc * UNIT);
      this.body.add(m);
      return m;
    };
    const limb = (px, py, w, h, d, color) => {
      const pivot = new THREE.Group();
      pivot.position.set((px + w / 2 - 8) * UNIT, (24 - py) * UNIT, 0);
      const m = mesh(w, h, d, color);
      m.position.y = (-h * UNIT) / 2;
      pivot.add(m);
      this.body.add(pivot);
      return pivot;
    };
    const attach = (pivot, m, offsetY) => {
      m.position.y = -offsetY * UNIT;
      pivot.add(m);
    };

    this.legLeft = limb(4, 16, 3, 5, 3, darker(outfit, 0.7));
    this.legRight = limb(9, 16, 3, 5, 3, darker(outfit, 0.7));
    attach(this.legLeft, mesh(3, 3, 3.4, PALETTE.brownDark), 6.5);
    attach(this.legRight, mesh(3, 3, 3.4, PALETTE.brownDark), 6.5);

    place(mesh(10, 8, 5, outfit), 3, 9, 10, 8);
    place(mesh(10.2, 1, 5.4, accent), 3, 14, 10, 1);
    place(mesh(2, 1, 0.6, PALETTE.gold), 7, 14, 2, 1, 2.8);
    place(mesh(1, 4, 0.6, PALETTE.parchment), 11, 10, 1, 4, 2.8);

    this.armLeft = limb(1, 9, 2, 7, 3, outfit);
    this.armRight = limb(13, 9, 2, 7, 3, outfit);
    attach(this.armLeft, mesh(2.2, 1, 3.2, accent), 6.5);
    attach(this.armRight, mesh(2.2, 1, 3.2, accent), 6.5);
    attach(this.armLeft, mesh(2, 2, 3, skin), 8);
    attach(this.armRight, mesh(2, 2, 3, skin), 8);

    place(mesh(8, 8, 8, skin), 4, 1, 8, 8);
    place(mesh(1, 2, 0.5, ink), 6, 5, 1, 2, 4.2);
    place(mesh(1, 2, 0.5, ink), 9, 5, 1, 2, 4.2);
    place(mesh(2, 1, 0.5, darker(skin, 0.7)), 7, 7, 2, 1, 4.2);

    if (appearance.hairStyle === 'scribe-cap') {
      place(mesh(10, 3, 10, darker(outfit, 0.65)), 3, 0, 10, 3);
      place(mesh(10, 1, 10.6, darker(outfit, 0.45)), 3, 3, 10, 1);
      place(mesh(1, 2, 1, hair), 4, 4, 1, 2, 4.2);
      place(mesh(1, 2, 1, hair), 11, 4, 1, 2, 4.2);
    } else {
      place(mesh(8.4, 3, 8.4, hair), 3.8, 0, 8.4, 3);
      place(mesh(8.4, 6, 1.2, hair), 3.8, 1, 8.4, 6, -4.4);
      if (appearance.hairStyle === 'long') {
        place(mesh(9.2, 10, 1.6, hair), 3.4, 1, 9.2, 10, -4.6);
        place(mesh(1, 8, 3, hair), 3, 2, 1, 8, -2.6);
        place(mesh(1, 8, 3, hair), 12, 2, 1, 8, -2.6);
      } else {
        place(mesh(1, 2, 8.4, hair), 3.6, 2, 1, 2);
        place(mesh(1, 2, 8.4, hair), 11.4, 2, 1, 2);
      }
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.group.add(shadow);
  }

  setTint(on) {
    this.parts.forEach((part) => part.mesh.material.color.copy(part.base).lerp(TINT, on ? 0.45 : 0));
  }

  hop() {
    this.hopTimer = 0.4;
  }

  update(delta, moving, time) {
    if (moving) {
      this.phase += delta * 10;
      const swing = Math.sin(this.phase) * 0.7;
      this.legLeft.rotation.x = swing;
      this.legRight.rotation.x = -swing;
      this.armLeft.rotation.x = -swing;
      this.armRight.rotation.x = swing;
      this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.05;
    } else {
      [this.legLeft, this.legRight, this.armLeft, this.armRight].forEach((limb) => {
        limb.rotation.x *= 0.8;
      });
      this.body.position.y = Math.sin(time * 2) * 0.015;
    }
    if (this.hopTimer > 0) {
      this.hopTimer -= delta;
      this.body.position.y += Math.sin((this.hopTimer / 0.4) * Math.PI) * 0.3;
    }
  }

  dispose() {
    this.group.traverse((object) => {
      if (object.geometry) object.geometry.dispose();
      if (object.material) object.material.dispose();
    });
  }
}
