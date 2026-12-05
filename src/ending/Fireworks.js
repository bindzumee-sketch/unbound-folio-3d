const COLORS = ['#d4a73a', '#b48cff', '#f6ecd0', '#ff7a8a', '#6fd3c0', '#8ab4ff'];

/** Advances particles by dt seconds. Pure, so it can be tested without a canvas. */
export function stepParticles(particles, dt, gravity = 90) {
  const alive = [];
  particles.forEach((p) => {
    const next = { ...p, life: p.life - dt, x: p.x + p.vx * dt, y: p.y + p.vy * dt, vy: p.vy + gravity * dt, vx: p.vx * (1 - 0.6 * dt) };
    if (next.life > 0) alive.push(next);
  });
  return alive;
}

export function burst(x, y, count = 46, random = Math.random) {
  const color = COLORS[Math.floor(random() * COLORS.length)];
  return Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + random() * 0.2;
    const speed = 70 + random() * 110;
    return { x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1.1 + random() * 0.8, max: 1.9, color };
  });
}

/** Draws celebratory fireworks onto a canvas until stop() is called. */
export function startFireworks(canvas, { reducedMotion = false } = {}) {
  if (reducedMotion) return { stop() {} };
  const ctx = canvas.getContext('2d');
  let particles = [];
  let last = performance.now();
  let nextBurst = 0;
  let raf = 0;
  let stopped = false;
  const resize = () => {
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.clientWidth * ratio;
    canvas.height = canvas.clientHeight * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);
  const frame = (now) => {
    if (stopped) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    nextBurst -= dt;
    if (nextBurst <= 0) {
      particles.push(...burst(canvas.clientWidth * (0.15 + Math.random() * 0.7), canvas.clientHeight * (0.12 + Math.random() * 0.4)));
      nextBurst = 0.45 + Math.random() * 0.7;
    }
    particles = stepParticles(particles, dt);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
    });
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };
}
