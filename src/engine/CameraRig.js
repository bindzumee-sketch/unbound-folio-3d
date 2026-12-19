import * as THREE from 'three';
import { CameraState } from '../world/CameraView.js';

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.state = new CameraState();
    this.occluders = [];
    this.target = new THREE.Vector3();
    this.snapped = false;
  }

  /** Tree, wall and building footprints (world rects) the camera should not sit inside or behind. */
  setOccluders(rects) {
    this.occluders = rects || [];
  }

  /** The direction the player sees. Movement is relative to this, so controls always match the screen. */
  get viewYaw() {
    return this.state.viewYaw;
  }

  rotate(amount) {
    this.state.rotate(amount);
  }

  zoom(amount) {
    this.state.zoom(amount);
  }

  update(delta, focus) {
    const goal = new THREE.Vector3(focus.x, 1.2, focus.z);
    if (!this.snapped) {
      this.target.copy(goal);
      this.snapped = true;
    } else {
      this.target.lerp(goal, 1 - Math.exp(-delta * 10));
    }
    const view = this.state.update(delta, this.target, this.occluders);
    const flat = Math.cos(view.pitch) * view.distance;
    this.camera.position.set(
      this.target.x + Math.sin(view.yaw) * flat,
      Math.max(1.0, this.target.y + Math.sin(view.pitch) * view.distance),
      this.target.z + Math.cos(view.yaw) * flat
    );
    this.camera.lookAt(this.target);
  }
}
