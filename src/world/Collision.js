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
