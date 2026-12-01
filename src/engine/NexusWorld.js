import * as THREE from 'three';
import { RealmWorld } from './RealmWorld.js';
import { PALETTE } from '../core/constants.js';

const PORTAL_COLORS = [0x6aa8d8, 0xb48cff, 0x8aa0a8, 0xd8b060, 0x5aaa5a, 0xd06a6a, 0xffd070];

export class NexusWorld extends RealmWorld {
  buildProp(batch, p) {
    if (p.type !== 'portal') {
      super.buildProp(batch, p);
      return;
    }
    if (!this.portals) this.portals = [];
    batch.add(p.x - 0.2, 0, p.y, 0.5, 3.4, 0.9, 0x9a9aa4);
    batch.add(p.x + 1.7, 0, p.y, 0.5, 3.4, 0.9, 0x9a9aa4);
    batch.add(p.x - 0.3, 3.4, p.y - 0.05, 2.8, 0.5, 1.0, 0xb0b0ba);
    batch.add(p.x - 0.3, 0, p.y - 0.05, 2.8, 0.2, 1.0, 0x8a8a94);
    const material = new THREE.MeshBasicMaterial({ color: 0x3a3448, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 3.2), material);
    plane.position.set(p.x + 1, 1.7, p.y + 0.45);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial({ color: PALETTE.gold }));
    shard.position.set(p.x + 1, 4.3, p.y + 0.45);
    shard.visible = false;
    this.group.add(plane, shard);
    this.portals.push({ index: p.portal, plane, shard, state: 'locked', phase: p.portal });
  }

  buildExtras() {
    const { map } = this;
    const under = this.groundBatch;
    for (let i = 0; i < 6; i += 1) {
      const inset = 1.5 + i * 2.2;
      under.add(inset, -0.5 - (i + 1), inset, map.width - inset * 2, 1, map.height - inset * 2, i % 2 ? 0x5a4a6a : 0x6a5a7a);
    }
    const stars = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i += 1) {
      stars[i * 3] = (Math.random() - 0.5) * 140 + map.width / 2;
      stars[i * 3 + 1] = Math.random() * 50 - 20;
      stars[i * 3 + 2] = (Math.random() - 0.5) * 140 + map.height / 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(stars, 3));
    this.group.add(new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, fog: false })));

    this.books = [];
    const bookColors = [PALETTE.gold, PALETTE.parchment, PALETTE.violet];
    for (let i = 0; i < 26; i += 1) {
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.18), new THREE.MeshBasicMaterial({ color: bookColors[i % 3] }));
      const angle = (i / 26) * Math.PI * 2;
      book.position.set(map.width / 2 + Math.cos(angle) * 14, 3 + Math.random() * 5, map.height / 2 + Math.sin(angle) * 11);
      book.userData = { baseY: book.position.y, phase: Math.random() * 6 };
      this.group.add(book);
      this.books.push(book);
    }
    this.quill = new THREE.Group();
    const feather = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.04), new THREE.MeshBasicMaterial({ color: PALETTE.parchment }));
    feather.rotation.z = 0.5;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), new THREE.MeshBasicMaterial({ color: PALETTE.gold }));
    tip.position.set(-0.28, -0.6, 0);
    tip.rotation.z = 0.5;
    this.quill.add(feather, tip);
    this.quill.position.set(15.5, 1.7, 8.5);
    this.group.add(this.quill);
  }

  setPortalStates(states) {
    this.portals.forEach((portal) => {
      portal.state = states[portal.index] || 'locked';
      portal.shard.visible = portal.state === 'complete';
    });
  }

  update(delta, center) {
    super.update(delta, center);
    this.portals.forEach((portal) => {
      const color = PORTAL_COLORS[portal.index - 1];
      const material = portal.plane.material;
      const pulse = 0.5 + Math.sin(this.time * 2 + portal.phase) * 0.12;
      if (portal.state === 'locked') {
        material.color.set(0x3a3448);
        material.opacity = 0.65;
      } else if (portal.state === 'open') {
        material.color.set(color);
        material.opacity = pulse + 0.15;
      } else {
        material.color.set(PALETTE.gold);
        material.opacity = pulse;
      }
      portal.shard.rotation.y += delta * 2;
      portal.shard.position.y = 4.3 + Math.sin(this.time * 2 + portal.phase) * 0.12;
    });
    this.books.forEach((book) => {
      book.position.y = book.userData.baseY + Math.sin(this.time + book.userData.phase) * 0.4;
      book.rotation.y += delta * 0.4;
    });
    this.quill.position.y = 1.7 + Math.sin(this.time * 1.5) * 0.15;
    this.quill.rotation.y += delta;
  }
}
