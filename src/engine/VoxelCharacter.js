import * as THREE from 'three';
import { PALETTE } from '../core/constants.js';
import { resolveAppearance, itemById } from '../core/Appearance.js';

const UNIT = 0.075;
const TINT = new THREE.Color(0x8fa0b8);

export class VoxelCharacter {
  constructor(appearance, { npc = false } = {}) {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    this.parts = [];
    this.phase = 0;
    this.hopTimer = 0;

    const look = resolveAppearance(appearance, { npc });
    const skin = new THREE.Color(look.skin);
    const hair = new THREE.Color(look.hair);
    const outfit = new THREE.Color(look.outfit);
    const accent = new THREE.Color(look.accent);
    const ink = new THREE.Color(PALETTE.ink);
    const parchment = new THREE.Color(PALETTE.parchment);
    const gold = new THREE.Color(PALETTE.gold);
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

    if (look.accessory === 'acc-cape') {
      place(mesh(10.4, 14, 1.2, accent), 2.8, 9, 10.4, 14, -3.4);
    }

    this.legLeft = limb(4, 16, 3, 5, 3, darker(outfit, 0.7));
    this.legRight = limb(9, 16, 3, 5, 3, darker(outfit, 0.7));
    const shoe = (pivot) => {
      if (look.shoes === 'shoes-sandals') {
        attach(pivot, mesh(3, 1, 3.6, PALETTE.brownDark), 7.5);
        attach(pivot, mesh(2.4, 2, 2.6, skin), 6);
      } else if (look.shoes === 'shoes-buskins') {
        attach(pivot, mesh(3.2, 5, 3.4, accent), 5.5);
      } else if (look.shoes === 'shoes-gold') {
        attach(pivot, mesh(3.2, 3, 3.6, gold), 6.5);
      } else if (look.shoes === 'shoes-snow') {
        attach(pivot, mesh(3.4, 5, 3.8, PALETTE.brownDark), 5.6);
        attach(pivot, mesh(3.8, 1.2, 4.2, parchment), 3.4);
      } else if (look.shoes === 'shoes-riding') {
        attach(pivot, mesh(3.2, 5.6, 3.6, new THREE.Color(0x4a2a18)), 5.8);
        attach(pivot, mesh(3.6, 0.8, 4, gold), 3.2);
      } else if (look.shoes === 'shoes-trail') {
        attach(pivot, mesh(3.2, 4, 3.6, new THREE.Color(0x5a4a2a)), 6);
        attach(pivot, mesh(3.5, 0.7, 3.9, accent), 4.6);
      } else {
        attach(pivot, mesh(3, 3, 3.4, PALETTE.brownDark), 6.5);
      }
    };
    shoe(this.legLeft);
    shoe(this.legRight);

    place(mesh(10, 8, 5, outfit), 3, 9, 10, 8);
    const style = look.outfitStyle;
    if (style === 'outfit-robe') {
      place(mesh(10.8, 7, 5.8, darker(outfit, 0.92)), 2.6, 16, 10.8, 7);
    }
    if (style === 'outfit-doublet') {
      place(mesh(2.4, 8, 5.3, accent), 6.8, 9, 2.4, 8);
      place(mesh(3.4, 3, 3.8, darker(outfit, 1.15)), 0.4, 8.6, 3.4, 3);
      place(mesh(3.4, 3, 3.8, darker(outfit, 1.15)), 12.2, 8.6, 3.4, 3);
    }
    if (style === 'outfit-jerkin') {
      place(mesh(1, 6, 5.3, parchment), 7.5, 9, 1, 6);
      [10, 12].forEach((y) => place(mesh(3, 0.6, 5.4, accent), 6.5, y, 3, 0.6));
    }
    if (style === 'outfit-vest') {
      place(mesh(10.2, 5.6, 5.4, darker(outfit, 0.78)), 2.9, 9.4, 10.2, 5.6);
      [10.2, 12].forEach((y) => place(mesh(0.9, 0.9, 5.6, gold), 7.6, y, 0.9, 0.9));
    }
    if (style === 'outfit-pinafore') {
      place(mesh(10.4, 4.6, 5.6, accent), 2.8, 9.6, 10.4, 4.6);
      place(mesh(11.4, 6, 6.2, accent), 2.3, 15.4, 11.4, 6);
    }
    if (style === 'outfit-ruffled') {
      place(mesh(11.2, 1.8, 6.2, parchment), 2.4, 8.4, 11.2, 1.8);
    }
    place(mesh(10.2, 1, 5.4, accent), 3, 14, 10, 1);
    place(mesh(2, 1, 0.6, PALETTE.gold), 7, 14, 2, 1, 2.8);

    const coatItem = look.coat && look.coat !== 'coat-none' ? itemById(look.coat) : null;
    if (coatItem) {
      const coatColor = new THREE.Color(coatItem.color || '#6b5a48');
      const trim = new THREE.Color(coatItem.trim || '#d9d4cc');
      place(mesh(10.8, 8.4, 5.9, coatColor), 2.6, 8.8, 10.8, 8.4);
      place(mesh(11, coatItem.length === 'short' ? 3 : 6.2, 6.1, darker(coatColor, 0.92)), 2.5, 17, 11, coatItem.length === 'short' ? 3 : 6.2);
      place(mesh(11, 1.2, 6.2, trim), 2.5, 8.4, 11, 1.2);
      place(mesh(1.2, 8.4, 6, trim), 7.4, 8.8, 1.2, 8.4, 0);
      this.coatSleeve = coatColor;
    }
    const sleeve = coatItem ? this.coatSleeve : style === 'outfit-jerkin' ? parchment : outfit;
    this.armLeft = limb(1, 9, 2, 7, 3, sleeve);
    this.armRight = limb(13, 9, 2, 7, 3, sleeve);
    attach(this.armLeft, mesh(2.2, 1, 3.2, accent), 6.5);
    attach(this.armRight, mesh(2.2, 1, 3.2, accent), 6.5);
    attach(this.armLeft, mesh(2, 2, 3, skin), 8);
    attach(this.armRight, mesh(2, 2, 3, skin), 8);

    place(mesh(8, 8, 8, skin), 4, 1, 8, 8);
    if (look.eyes === 'eyes-narrow') {
      place(mesh(1.8, 1, 0.5, ink), 5.6, 5.5, 1.8, 1, 4.2);
      place(mesh(1.8, 1, 0.5, ink), 8.8, 5.5, 1.8, 1, 4.2);
    } else if (look.eyes === 'eyes-wide') {
      place(mesh(1.8, 2.4, 0.5, ink), 5.6, 4.8, 1.8, 2.4, 4.2);
      place(mesh(1.8, 2.4, 0.5, ink), 8.8, 4.8, 1.8, 2.4, 4.2);
    } else {
      place(mesh(1, 2, 0.5, ink), 6, 5, 1, 2, 4.2);
      place(mesh(1, 2, 0.5, ink), 9, 5, 1, 2, 4.2);
      if (look.eyes === 'eyes-sparkle') {
        place(mesh(0.5, 0.5, 0.3, parchment), 6.5, 5, 0.5, 0.5, 4.5);
        place(mesh(0.5, 0.5, 0.3, parchment), 9.5, 5, 0.5, 0.5, 4.5);
        place(mesh(0.8, 0.8, 0.4, gold), 11, 3.8, 0.8, 0.8, 4.2);
      }
    }
    place(mesh(2, 1, 0.5, darker(skin, 0.7)), 7, 7, 2, 1, 4.2);

    const hairStyle = look.hairStyle;
    if (hairStyle !== 'hair-bald') {
      place(mesh(8.4, 3, 8.4, hair), 3.8, 0, 8.4, 3);
      place(mesh(8.4, 6, 1.2, hair), 3.8, 1, 8.4, 6, -4.4);
      if (hairStyle === 'hair-long') {
        place(mesh(9.2, 10, 1.6, hair), 3.4, 1, 9.2, 10, -4.6);
        place(mesh(1, 8, 3, hair), 3, 2, 1, 8, -2.6);
        place(mesh(1, 8, 3, hair), 12, 2, 1, 8, -2.6);
      } else if (hairStyle === 'hair-bun') {
        place(mesh(3.4, 3.4, 3.4, hair), 6.3, -2.6, 3.4, 3.4, -1.5);
      } else if (hairStyle === 'hair-curly') {
        [[3.2, -0.6], [5.6, -1.2], [8, -1.2], [10.4, -0.6], [3, 2.2], [11.6, 2.2]].forEach(([px, py]) => place(mesh(2.4, 2.4, 2.4, hair), px, py, 2.4, 2.4, 0.6));
      } else if (hairStyle === 'hair-ponytail') {
        place(mesh(2.2, 8, 2.2, hair), 6.9, 2, 2.2, 8, -5.6);
        place(mesh(2.6, 1.2, 2.6, accent), 6.7, 2.6, 2.6, 1.2, -5.6);
      } else if (hairStyle === 'hair-bob') {
        place(mesh(9.2, 6.5, 1.6, hair), 3.4, 1, 9.2, 6.5, -4.6);
        [3.2, 12].forEach((px) => place(mesh(1.4, 5.5, 7.4, hair), px, 2, 1.4, 5.5, -0.6));
      } else if (hairStyle === 'hair-quiff') {
        place(mesh(6, 2.6, 3.2, hair), 5, -1.8, 6, 2.6, 2.2);
        place(mesh(1, 2, 8.4, hair), 3.6, 2, 1, 2);
        place(mesh(1, 2, 8.4, hair), 11.4, 2, 1, 2);
      } else if (hairStyle === 'hair-wavy') {
        [[4, -0.8], [6.4, -1.4], [8.8, -1.4], [11.2, -0.8]].forEach(([px, py]) => place(mesh(2.6, 2.2, 3, hair), px, py, 2.6, 2.2, 1.6));
        place(mesh(1, 3, 8.4, hair), 3.6, 2, 1, 3);
        place(mesh(1, 3, 8.4, hair), 11.4, 2, 1, 3);
      } else if (hairStyle === 'hair-braids') {
        [3, 11.5].forEach((px) => {
          place(mesh(1.6, 9, 1.6, hair), px, 3, 1.6, 9, -2.8);
          place(mesh(1.8, 1.4, 1.8, accent), px - 0.1, 12, 1.8, 1.4, -2.8);
        });
      } else {
        place(mesh(1, 2, 8.4, hair), 3.6, 2, 1, 2);
        place(mesh(1, 2, 8.4, hair), 11.4, 2, 1, 2);
      }
    }

    const hat = look.hat;
    if (hat === 'hat-scribe-cap') {
      place(mesh(10, 3, 10, darker(outfit, 0.65)), 3, -0.6, 10, 3);
      place(mesh(10, 1, 10.6, darker(outfit, 0.45)), 3, 2.4, 10, 1);
    } else if (hat === 'hat-feather') {
      place(mesh(9.6, 2.4, 9.6, darker(accent, 0.7)), 3.2, -0.8, 9.6, 2.4);
      place(mesh(10, 0.8, 10.6, darker(accent, 0.5)), 3, 1.4, 10, 0.8);
      const feather = place(mesh(0.8, 5, 0.6, parchment), 12.4, -5, 0.8, 5, 0);
      feather.rotation.z = -0.5;
    } else if (hat === 'hat-jester') {
      place(mesh(9.6, 1.6, 9.6, outfit), 3.2, 0, 9.6, 1.6);
      const left = place(mesh(3, 5, 3, accent), 3, -4.4, 3, 5, 0);
      const right = place(mesh(3, 5, 3, darker(outfit, 1.2)), 10, -4.4, 3, 5, 0);
      left.rotation.z = 0.35;
      right.rotation.z = -0.35;
      place(mesh(1.2, 1.2, 1.2, gold), 2.6, -5.6, 1.2, 1.2, 0);
      place(mesh(1.2, 1.2, 1.2, gold), 12.2, -5.6, 1.2, 1.2, 0);
    } else if (hat === 'hat-laurel') {
      const leaf = new THREE.Color(0x4f8a3f);
      for (let i = 0; i < 6; i += 1) place(mesh(1.6, 1.6, 1.6, leaf), 3.6 + i * 1.4, 0.4 + (i % 2) * 0.4, 1.6, 1.6, 4.4);
      [3.4, 11.4].forEach((px) => place(mesh(1.4, 1.6, 6, leaf), px, 0.8, 1.4, 1.6, 0));
    } else if (hat === 'hat-flower') {
      const petals = [0xe86a8a, 0xf0c84a, 0xffffff, 0xb48cff];
      for (let i = 0; i < 7; i += 1) place(mesh(1.8, 1.8, 1.8, new THREE.Color(petals[i % petals.length])), 3.4 + i * 1.3, 0.2 + (i % 2) * 0.5, 1.8, 1.8, 4.4);
      place(mesh(8.8, 1, 1, new THREE.Color(0x4f8a3f)), 3.6, 1.2, 8.8, 1, 4.4);
    } else if (hat === 'hat-hood') {
      place(mesh(9.8, 3.2, 9.8, darker(outfit, 0.6)), 3.1, -0.8, 9.8, 3.2);
      place(mesh(9.8, 8, 1.6, darker(outfit, 0.55)), 3.1, 0.8, 9.8, 8, -5);
      [3.1, 11.8].forEach((px) => place(mesh(1.2, 6, 8, darker(outfit, 0.6)), px, 1.6, 1.2, 6, -0.6));
    } else if (hat === 'hat-crown') {
      place(mesh(9, 2, 9, gold), 3.5, -1, 9, 2);
      [3.8, 7.2, 10.6].forEach((px) => place(mesh(1.6, 2.4, 1.6, gold), px, -3.2, 1.6, 2.4, 3.4));
      place(mesh(1.2, 1.2, 0.6, new THREE.Color(PALETTE.violet)), 7.4, -0.6, 1.2, 1.2, 4.5);
    }

    const accessory = look.accessory;
    if (accessory === 'acc-quill') {
      place(mesh(1, 4, 0.6, PALETTE.parchment), 11, 10, 1, 4, 2.8);
      place(mesh(1, 1, 0.6, PALETTE.gold), 11, 9, 1, 1, 2.8);
    } else if (accessory === 'acc-scarf') {
      place(mesh(9.4, 1.8, 6.4, accent), 3.3, 8.2, 9.4, 1.8);
      place(mesh(2, 5, 1, accent), 10.4, 9.6, 2, 5, 3.2);
    } else if (accessory === 'acc-glasses') {
      [5.2, 8.6].forEach((px) => {
        place(mesh(3, 3, 0.4, ink), px, 4.4, 3, 3, 4.5);
        place(mesh(2, 2, 0.5, 0x9ec3d8), px + 0.5, 4.9, 2, 2, 4.6);
      });
      place(mesh(1, 0.5, 0.4, ink), 7.8, 5.4, 1, 0.5, 4.5);
    } else if (accessory === 'acc-mask') {
      place(mesh(8.4, 2.6, 0.6, ink), 3.8, 4.4, 8.4, 2.6, 4.4);
      place(mesh(8.4, 0.5, 0.7, gold), 3.8, 4.2, 8.4, 0.5, 4.4);
    }

    const carry = look.carry;
    if (carry === 'carry-basket') {
      attach(this.armRight, mesh(4.4, 3, 4.4, new THREE.Color(0x9a6a32)), 10.8);
      attach(this.armRight, mesh(4.6, 0.7, 4.6, new THREE.Color(0x6a4420)), 9.2);
      attach(this.armRight, mesh(0.7, 2.6, 0.7, new THREE.Color(0x6a4420)), 8.4);
    } else if (carry === 'carry-lantern') {
      attach(this.armRight, mesh(3, 3.6, 3, new THREE.Color(0xffe08a)), 10.6);
      attach(this.armRight, mesh(3.4, 0.7, 3.4, new THREE.Color(0x3a2415)), 8.6);
      attach(this.armRight, mesh(3.4, 0.7, 3.4, new THREE.Color(0x3a2415)), 12.6);
    } else if (carry === 'carry-satchel') {
      place(mesh(0.9, 10, 0.7, new THREE.Color(0x5a3a22)), 7.4, 9, 0.9, 10, 3).rotation.z = 0.55;
      place(mesh(4.2, 4, 2, new THREE.Color(0x7a4e2d)), 10.6, 13.4, 4.2, 4, 3.8);
      place(mesh(4.4, 1, 2.2, new THREE.Color(0x5a3a22)), 10.5, 13.2, 4.4, 1, 3.8);
    } else if (carry === 'carry-book') {
      attach(this.armLeft, mesh(3.2, 4.2, 1, new THREE.Color(PALETTE.violet)), 10);
      attach(this.armLeft, mesh(2.6, 3.6, 1.1, parchment), 10);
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
