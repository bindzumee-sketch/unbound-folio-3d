import * as THREE from 'three';
import { cameraClearance } from '../world/Collision.js';

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = 0;
    this.pitch = 0.62;
    this.distance = 7.5;
    this.currentDistance = 7.5;
    this.occluders = [];
    this.target = new THREE.Vector3();
    this.snapped = false;
  }

  /** Tree, wall and building footprints (world rects) the camera should not sit inside or behind. */
  setOccluders(rects) {
    this.occluders = rects || [];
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
    // Pull in quickly when something blocks the view, ease back out when it clears.
    const wanted = cameraClearance(this.target, this.yaw, this.pitch, this.distance, this.occluders);
    const rate = wanted < this.currentDistance ? 14 : 3;
    this.currentDistance += (wanted - this.currentDistance) * (1 - Math.exp(-delta * rate));
    const flat = Math.cos(this.pitch) * this.currentDistance;
    this.camera.position.set(
      this.target.x + Math.sin(this.yaw) * flat,
      this.target.y + Math.sin(this.pitch) * this.currentDistance,
      this.target.z + Math.cos(this.yaw) * flat
    );
    this.camera.lookAt(this.target);
  }
}
