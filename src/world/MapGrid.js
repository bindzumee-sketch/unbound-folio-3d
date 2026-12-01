const sizeOf = (item) => ({ w: item.w || 1, h: item.h || 1 });

export function footprints(map) {
  const rects = [];
  (map.buildings || []).forEach((b) => rects.push({ x: b.x, y: b.y, w: b.w, h: b.h }));
  (map.stalls || []).forEach((s) => rects.push({ x: s.x, y: s.y, w: s.w, h: s.h }));
  (map.walls || []).forEach((w) => rects.push({ x: w.x, y: w.y, w: w.w, h: w.h }));
  (map.props || []).forEach((p) => {
    if (p.blocks !== false) rects.push({ x: p.x, y: p.y, ...sizeOf(p) });
  });
  (map.trees || []).forEach((t) => rects.push({ x: t.x, y: t.y, w: 1, h: 1 }));
  return rects;
}

function bridged(map, x, y) {
  return (map.bridges || []).some((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
}

export function waterRects(map) {
  const rects = [];
  (map.water || []).forEach((water) => {
    for (let y = water.y; y < water.y + water.h; y += 1) {
      let start = null;
      for (let x = water.x; x <= water.x + water.w; x += 1) {
        const open = x < water.x + water.w && !bridged(map, x, y);
        if (open && start === null) start = x;
        if (!open && start !== null) {
          rects.push({ x: start, y, w: x - start, h: 1 });
          start = null;
        }
      }
    }
  });
  return rects;
}

export function blockedRects(map) {
  return [...footprints(map), ...waterRects(map)];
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
