// Visual effects: confetti-like particles, floating score text and screen shake.

export function createFx(rng) {
  return { rng, parts: [], floats: [], shake: 0, clock: 0 };
}

/** A burst of small glowing squares from one point. */
export function burst(fx, x, y, color, count, speed = 380) {
  for (let i = 0; i < count; i += 1) {
    const angle = fx.rng() * Math.PI * 2;
    const power = speed * (0.35 + fx.rng() * 0.65);
    fx.parts.push({
      x, y,
      vx: Math.cos(angle) * power,
      vy: Math.sin(angle) * power - speed * 0.35,
      life: 0.6 + fx.rng() * 0.6,
      age: 0,
      size: 4 + fx.rng() * 6,
      spin: (fx.rng() - 0.5) * 12,
      rot: fx.rng() * 6,
      color,
    });
  }
}

/** Text that drifts upward and fades, like "+120". */
export function floatText(fx, text, x, y, color, size = 40, life = 1.3) {
  fx.floats.push({ text, x, y, color, size, life, age: 0 });
}

export function addShake(fx, amount) {
  fx.shake = Math.max(fx.shake, amount);
}

export function updateFx(fx, dt) {
  fx.clock += dt;
  fx.shake = Math.max(0, fx.shake - dt * 2.4);
  for (const p of fx.parts) {
    p.age += dt;
    p.vy += 900 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
  }
  fx.parts = fx.parts.filter((p) => p.age < p.life);
  for (const t of fx.floats) {
    t.age += dt;
    t.y -= 60 * dt;
  }
  fx.floats = fx.floats.filter((t) => t.age < t.life);
}

/** Current screen-shake offset in pixels. */
export function shakeOffset(fx) {
  if (fx.shake <= 0) return { x: 0, y: 0 };
  const amp = Math.min(1, fx.shake) * 14;
  return { x: Math.sin(fx.clock * 83) * amp, y: Math.cos(fx.clock * 71) * amp * 0.7 };
}

export function drawFx(fx, ctx) {
  for (const p of fx.parts) {
    const fade = 1 - p.age / p.life;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 10;
    const s = p.size * (0.5 + fade * 0.5);
    ctx.fillRect(-s / 2, -s / 2, s, s);
    ctx.restore();
  }
  for (const t of fx.floats) {
    const k = t.age / t.life;
    const pop = 1 + Math.max(0, 0.25 - t.age) * 2;
    ctx.save();
    ctx.globalAlpha = k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1;
    ctx.translate(t.x, t.y);
    ctx.scale(pop, pop);
    ctx.font = `bold ${t.size}px "Trebuchet MS", "Segoe UI", "DejaVu Sans", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(11, 7, 32, 0.9)';
    ctx.strokeText(t.text, 0, 0);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, 0, 0);
    ctx.restore();
  }
}
