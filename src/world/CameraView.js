import { cameraClearance } from './Collision.js';

export const CAMERA = {
  minZoom: 4.5,
  maxZoom: 12,
  defaultZoom: 7.5,
  minDistance: 4.2,
  basePitch: 0.62,
  maxPitch: 1.22,
  pitchStep: 0.1,
  yawRate: 1.8,
  zoomRate: 5
};

export const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export const clampZoom = (value) => clamp(value, CAMERA.minZoom, CAMERA.maxZoom);

/** Q turns one way and E the opposite way. Holding both cancels out. */
export function keyboardYawDirection(down) {
  return (down.has('KeyE') ? 1 : 0) - (down.has('KeyQ') ? 1 : 0);
}

/** Positive means zoom out, negative means zoom in. */
export function keyboardZoomDirection(down) {
  const out = down.has('Minus') || down.has('NumpadSubtract');
  const zoomIn = down.has('Equal') || down.has('NumpadAdd');
  return (out ? 1 : 0) - (zoomIn ? 1 : 0);
}

export const smooth = (current, target, delta, rate) => current + (target - current) * (1 - Math.exp(-delta * rate));

/**
 * Pick a camera pitch and distance for the wanted zoom. When something stands behind the
 * player the camera first rises (looking down over the obstacle) and only then shortens,
 * and it never gets closer than minDistance.
 */
export function chooseView(focus, yaw, zoom, rects, { minDistance = CAMERA.minDistance } = {}) {
  const wanted = clampZoom(zoom);
  let best = null;
  for (let pitch = CAMERA.basePitch; pitch <= CAMERA.maxPitch + 1e-6; pitch += CAMERA.pitchStep) {
    const free = cameraClearance(focus, yaw, pitch, wanted, rects, { minDistance });
    if (free >= wanted * 0.92) return { pitch, distance: wanted, obstructed: pitch > CAMERA.basePitch + 1e-6 };
    if (!best || free >= best.distance) best = { pitch, distance: free, obstructed: true };
  }
  return { pitch: best.pitch, distance: Math.max(minDistance, best.distance), obstructed: true };
}

/** Everything the camera needs to decide, with no rendering code, so it can be tested. */
export class CameraState {
  constructor() {
    this.yaw = 0;
    this.viewYaw = 0;
    this.zoomTarget = CAMERA.defaultZoom;
    this.viewZoom = CAMERA.defaultZoom;
    this.pitch = CAMERA.basePitch;
    this.distance = CAMERA.defaultZoom;
    this.hold = 0;
    this.heldView = null;
  }

  rotate(amount) {
    this.yaw += amount;
  }

  zoom(amount) {
    this.zoomTarget = clampZoom(this.zoomTarget + amount);
  }

  update(delta, focus, rects) {
    this.viewYaw = smooth(this.viewYaw, this.yaw, delta, 14);
    this.viewZoom = smooth(this.viewZoom, this.zoomTarget, delta, 10);
    let view = chooseView(focus, this.viewYaw, this.viewZoom, rects);
    if (view.obstructed) {
      this.hold = 0.4;
      this.heldView = view;
    } else if (this.hold > 0 && this.heldView) {
      this.hold -= delta;
      view = this.heldView;
    }
    const rate = view.distance < this.distance || view.pitch > this.pitch ? 4.5 : 2;
    this.pitch = smooth(this.pitch, view.pitch, delta, rate);
    this.distance = smooth(this.distance, view.distance, delta, rate);
    return { yaw: this.viewYaw, pitch: this.pitch, distance: this.distance };
  }
}
