import * as THREE from 'three';

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0.62;
    this.distance = 7.5;
    this.target = new THREE.Vector3();
    this.snapped = false;
  }

  rotate(amount) {
    this.yaw += amount;
  }

  update(delta, focus) {
    const goal = new THREE.Vector3(focus.x, 1.2, focus.z);
    if (!this.snapped) {
      this.target.copy(goal);
      this.snapped = true;
    } else {
      this.target.lerp(goal, 1 - Math.exp(-delta * 8));
    }
    const flat = Math.cos(this.pitch) * this.distance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * flat,
      this.target.y + Math.sin(this.pitch) * this.distance,
      this.target.z + Math.cos(this.yaw) * flat
    );
    this.camera.lookAt(this.target);
  }
}
