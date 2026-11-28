export function footprints(map) {
  const rects = [];
  map.buildings.forEach((b) => rects.push({ x: b.x, y: b.y, w: b.w, h: b.h }));
  map.stalls.forEach((s) => rects.push({ x: s.x, y: s.y, w: s.w, h: s.h }));
  map.props.forEach((p) => rects.push({ x: p.x, y: p.y, w: p.w, h: p.h }));
  map.trees.forEach((t) => rects.push({ x: t.x, y: t.y, w: 1, h: 1 }));
  return rects;
}

export function riverRects(map) {
  const { y, h } = map.river;
  const { x, w } = map.bridge;
  return [
    { x: 0, y, w: x, h },
    { x: x + w, y, w: map.width - (x + w), h }
  ];
}

export function blockedRects(map) {
  return [...footprints(map), ...riverRects(map)];
}

export function buildBlockedGrid(map) {
  const grid = Array.from({ length: map.height }, () => Array(map.width).fill(false));
  blockedRects(map).forEach((rect) => {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        if (y >= 0 && y < map.height && x >= 0 && x < map.width) grid[y][x] = true;
      }
    }
  });
  return grid;
}

export function reachableTiles(grid, start) {
  const seen = new Set();
  if (grid[start.y]?.[start.x] !== false) return seen;
  const queue = [start];
  seen.add(`${start.x},${start.y}`);
  while (queue.length) {
    const { x, y } = queue.shift();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (grid[ny]?.[nx] === false && !seen.has(key)) {
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    });
  }
  return seen;
}
