import * as THREE from 'three';

const FACES = [
  { normal: [1, 0, 0], shade: 0.82, corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { normal: [-1, 0, 0], shade: 0.82, corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { normal: [0, 1, 0], shade: 1.12, corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
  { normal: [0, -1, 0], shade: 0.6, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [0, 0, 1], shade: 0.92, corners: [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]] },
  { normal: [0, 0, -1], shade: 0.74, corners: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]] }
];

export class BoxBatch {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.indices = [];
    this.vertexCount = 0;
    this.scratch = new THREE.Color();
  }

  add(x, y, z, w, h, d, color) {
    this.scratch.set(color);
    const { r, g, b } = this.scratch;
    FACES.forEach((face) => {
      const base = this.vertexCount;
      face.corners.forEach((corner) => {
        this.positions.push(x + corner[0] * w, y + corner[1] * h, z + corner[2] * d);
        this.normals.push(face.normal[0], face.normal[1], face.normal[2]);
        this.colors.push(Math.min(1, r * face.shade), Math.min(1, g * face.shade), Math.min(1, b * face.shade));
      });
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      this.vertexCount += 4;
    });
    return this;
  }

  build(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(new THREE.Uint32BufferAttribute(this.indices, 1));
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }
}

export function voxelMaterial(options = {}) {
  return new THREE.MeshLambertMaterial({ vertexColors: true, ...options });
}
