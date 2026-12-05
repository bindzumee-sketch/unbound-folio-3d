export function toWorldRects(tileRects) {
  return tileRects.map((rect) => ({ x: rect.x, z: rect.y, w: rect.w, d: rect.h }));
}

export function circleHitsRect(cx, cz, radius, rect) {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const nearestZ = Math.max(rect.z, Math.min(cz, rect.z + rect.d));
  const dx = cx - nearestX;
  const dz = cz - nearestZ;
  return dx * dx + dz * dz < radius * radius;
}

function blockedAt(x, z, radius, rects, circles) {
  if (rects.some((rect) => circleHitsRect(x, z, radius, rect))) return true;
  return circles.some((circle) => {
    const dx = x - circle.x;
    const dz = z - circle.z;
    const reach = radius + circle.r;
    return dx * dx + dz * dz < reach * reach;
  });
}

export function resolveMove(position, move, { rects, circles = [], radius, bounds }) {
  let x = position.x + move.x;
  if (blockedAt(x, position.z, radius, rects, circles)) x = position.x;
  let z = position.z + move.z;
  if (blockedAt(x, z, radius, rects, circles)) z = position.z;
  x = Math.min(bounds.maxX - radius, Math.max(bounds.minX + radius, x));
  z = Math.min(bounds.maxZ - radius, Math.max(bounds.minZ + radius, z));
  return { x, z };
}

/**
 * How far the follow camera may sit behind the player before a tree, wall or
 * building would block the view. Walks the camera's ground path outwards and
 * stops just before the first footprint that is still taller than the line of
 * sight. Pure geometry, so it is unit-tested without a browser.
 */
export function cameraClearance(focus, yaw, pitch, desired, rects, { occluderHeight = 3.5, eyeY = 1.2, minDistance = 2.4, step = 0.2, margin = 0.35 } = {}) {
  const flat = Math.cos(pitch) * desired;
  const rise = Math.tan(pitch);
  const dx = Math.sin(yaw);
  const dz = Math.cos(yaw);
  for (let d = step; d <= flat; d += step) {
    if (eyeY + rise * d >= occluderHeight) return desired;
    const x = focus.x + dx * d;
    const z = focus.z + dz * d;
    if (rects.some((rect) => x > rect.x - margin && x < rect.x + rect.w + margin && z > rect.z - margin && z < rect.z + rect.d + margin)) {
      return Math.min(desired, Math.max(minDistance, (d - step) / Math.cos(pitch)));
    }
  }
  return desired;
}
