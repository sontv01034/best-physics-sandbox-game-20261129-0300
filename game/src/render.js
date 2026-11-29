// render.js — everything the player sees: sky, ground, parts, effects.
// All art is drawn with canvas primitives (gradients, strokes, arcs), so the
// game ships no image assets and still reads as wood, steel and stone.

export const VIEW_W = 1280;
export const VIEW_H = 800;

const SKY_TOP = '#1d2f4d';
const SKY_MID = '#3d5a7d';
const SKY_LOW = '#8fa8bf';

export function drawBackground(ctx, level, time, cover = { x: 0, y: 0, w: VIEW_W, h: VIEW_H }) {
  // Sky, painted over `cover` (the whole canvas in world units) so a
  // window wider or taller than the 1280x800 world still shows sky at
  // the edges instead of a black bar.
  const sky = ctx.createLinearGradient(0, cover.y, 0, cover.y + cover.h);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(0.55, SKY_MID);
  sky.addColorStop(1, SKY_LOW);
  ctx.fillStyle = sky;
  ctx.fillRect(cover.x, cover.y, cover.w, cover.h);
  // Sun and slow clouds.
  ctx.fillStyle = 'rgba(255, 236, 180, 0.95)';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 236, 180, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 90, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let i = 0; i < 3; i++) {
    const cx = cover.x - 110 + ((time * 6 + i * 470) % (cover.w + 220));
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 90, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 60, cy + 8, 60, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = 'rgba(38, 58, 74, 0.55)';
  ctx.beginPath();
  ctx.moveTo(cover.x, 640);
  for (let x = cover.x; x <= cover.x + cover.w; x += 80) {
    ctx.lineTo(x, 600 - Math.sin(x * 0.006 + 1.2) * 46 - Math.sin(x * 0.013) * 18);
  }
  ctx.lineTo(cover.x + cover.w, 640);
  ctx.closePath();
  ctx.fill();
  // Ground segments.
  for (const s of level.segments) {
    drawGroundSegment(ctx, s);
  }
  // Goal flag (bridge level).
  if (level.id === 'bridge') {
    drawFlag(ctx, 1010, 640);
  }
}

function drawGroundSegment(ctx, s) {
  const w = s.kind === 'platform' ? 14 : 18;
  ctx.lineCap = 'round';
  ctx.strokeStyle = s.kind === 'cliff' ? '#5a5148' : '#6b5a44';
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(s.x1, s.y1);
  ctx.lineTo(s.x2, s.y2);
  ctx.stroke();
  ctx.strokeStyle = s.kind === 'platform' ? '#8a7a5c' : '#7d9b52';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(s.x1, s.y1 - w / 2 + 2);
  ctx.lineTo(s.x2, s.y2 - w / 2 + 2);
  ctx.stroke();
  // Grass tufts on horizontal ground.
  if (Math.abs(s.y2 - s.y1) < 1) {
    ctx.strokeStyle = '#5d7f3e';
    ctx.lineWidth = 2;
    for (let x = Math.min(s.x1, s.x2) + 14; x < Math.max(s.x1, s.x2); x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, s.y1 - 8);
      ctx.lineTo(x - 3, s.y1 - 16);
      ctx.moveTo(x + 4, s.y1 - 8);
      ctx.lineTo(x + 7, s.y1 - 15);
      ctx.stroke();
    }
  }
}

function drawFlag(ctx, x, y) {
  ctx.strokeStyle = '#3a2f24';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 74);
  ctx.stroke();
  const wave = Math.sin(Date.now() / 300) * 4;
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.moveTo(x, y - 74);
  ctx.lineTo(x + 44, y - 64 + wave);
  ctx.lineTo(x, y - 52);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GOAL', x - 6, y - 84);
}

export function drawParts(ctx, parts, world, time) {
  // Springs and beams first (under wheels and balls).
  for (const part of parts) {
    for (const c of part.constraints) {
      if (c.kind === 'spring') drawSpring(ctx, c);
      else if (c.kind === 'beam') drawBeam(ctx, c, '#a9803e', '#8a6a30');
      else if (c.kind === 'plank') drawBeam(ctx, c, '#9aa4ae', '#6e7883', 12);
      else if (c.kind === 'crate') drawBeam(ctx, c, '#c96f2e', '#a5561f', 5);
    }
  }
  // Crates as filled boxes over their edges.
  for (const part of parts) {
    if (part.type === 'crate') drawCrate(ctx, part);
  }
  // Wheels, balls, rockets, anchors.
  for (const part of parts) {
    for (const p of part.particles) {
      if (p.kind === 'wheel') drawWheel(ctx, p, part);
      else if (p.kind === 'ball') drawBall(ctx, p);
      else if (p.kind === 'rocket') drawRocket(ctx, p, part, time);
      else if (p.kind === 'anchor') drawAnchor(ctx, p);
      else if (p.kind === 'joint' && part.type !== 'cart') drawJoint(ctx, p);
    }
  }
  // Cart chassis flag: a little pennant so the cart reads as a vehicle.
  for (const part of parts) {
    if (part.type === 'cart') drawCartBody(ctx, part);
  }
}

function drawBeam(ctx, c, color, dark, width = 9) {
  const { a, b } = c;
  ctx.lineCap = 'round';
  ctx.strokeStyle = dark;
  ctx.lineWidth = width + 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Grain: a lighter line along the beam.
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y - 2);
  ctx.lineTo(b.x, b.y - 2);
  ctx.stroke();
  // Bolts at both joints.
  for (const p of [a, b]) {
    ctx.fillStyle = '#2c2620';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSpring(ctx, c) {
  const { a, b } = c;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const coils = 7;
  ctx.strokeStyle = '#d8dee6';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = (i % 2 === 0 ? 1 : -1) * 9;
    ctx.lineTo(a.x + dx * t + px * off, a.y + dy * t + py * off);
  }
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  for (const p of [a, b]) {
    ctx.fillStyle = '#2c2620';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrate(ctx, part) {
  const [tl, tr, br, bl] = part.particles;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.fillStyle = '#d08030';
  ctx.fill();
  ctx.strokeStyle = '#8a4d16';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Cross brace.
  ctx.strokeStyle = 'rgba(90, 50, 10, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(br.x, br.y);
  ctx.moveTo(tr.x, tr.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.stroke();
}

function drawWheel(ctx, p, part) {
  // Spokes rotate with rolling: angle grows with horizontal travel.
  const angle = part.spin ?? 0;
  ctx.fillStyle = '#22252b';
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d434d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius - 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#c8ccd4';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = angle + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * (p.radius - 5), p.y + Math.sin(a) * (p.radius - 5));
    ctx.stroke();
  }
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2620';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx, p) {
  const g = ctx.createRadialGradient(p.x - 5, p.y - 6, 2, p.x, p.y, p.radius + 2);
  g.addColorStop(0, '#aeb8c4');
  g.addColorStop(1, '#4a525e');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c313a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(p.x - 5, p.y - 6, 3.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawRocket(ctx, p, part, time) {
  const angle = p.rocket ? p.rocket.angle : part.angle;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle + Math.PI / 2);
  // Body.
  ctx.fillStyle = '#d8443c';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(8, 4);
  ctx.lineTo(5, 12);
  ctx.lineTo(-5, 12);
  ctx.lineTo(-8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(-5, -2, 10, 10);
  ctx.fillStyle = '#2c313a';
  ctx.beginPath();
  ctx.arc(0, 2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Flame while the motor burns.
  if (p.rocket && p.rocket.fuel > 0 && p.rocket.lit) {
    const flick = 10 + Math.sin(time * 40) * 4 + Math.random() * 5;
    const fg = ctx.createLinearGradient(0, 12, 0, 12 + flick + 14);
    fg.addColorStop(0, '#ffd23e');
    fg.addColorStop(0.5, '#ff7a2e');
    fg.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flick + 14);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawAnchor(ctx, p) {
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5c10';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawJoint(ctx, p) {
  ctx.fillStyle = '#2c2620';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8b93c';
  ctx.beginPath();
  ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawCartBody(ctx, part) {
  const [c1, c2] = part.chassis;
  const mx = (c1.x + c2.x) / 2;
  const my = (c1.y + c2.y) / 2;
  // A little pennant on the chassis so the cart is unmistakable.
  ctx.strokeStyle = '#3a2f24';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx, my);
  ctx.lineTo(mx, my - 26);
  ctx.stroke();
  ctx.fillStyle = '#e84c3d';
  ctx.beginPath();
  ctx.moveTo(mx, my - 26);
  ctx.lineTo(mx + 18, my - 20);
  ctx.lineTo(mx, my - 14);
  ctx.closePath();
  ctx.fill();
}

export function drawPlacementPreview(ctx, preview) {
  if (!preview) return;
  const { kind, x1, y1, x2, y2, valid, radius } = preview;
  ctx.save();
  if (kind === 'span') {
    ctx.strokeStyle = valid ? 'rgba(232,185,60,0.95)' : 'rgba(232,76,61,0.95)';
    ctx.lineWidth = 6;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, y] of [[x1, y1], [x2, y2]]) {
      ctx.fillStyle = valid ? '#e8b93c' : '#e84c3d';
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const len = Math.round(Math.hypot(x2 - x1, y2 - y1));
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${len} px`, (x1 + x2) / 2, (y1 + y2) / 2 - 12);
  } else {
    ctx.strokeStyle = 'rgba(232,185,60,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.arc(x1, y1, radius ?? 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (kind === 'rocket' && x2 !== undefined) {
      // Aim arrow for the rocket's thrust direction.
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('thrust', (x1 + x2) / 2, (y1 + y2) / 2 - 10);
    }
  }
  ctx.restore();
}

export function drawEffects(ctx, effects) {
  for (const fx of effects) {
    const age = fx.age / fx.life;
    if (age >= 1) continue;
    const alpha = 1 - age;
    if (fx.type === 'dust') {
      ctx.fillStyle = `rgba(190, 175, 150, ${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 3 + age * 14, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.type === 'spark') {
      ctx.strokeStyle = `rgba(255, 200, 60, ${alpha})`;
      ctx.lineWidth = 2;
      for (const s of fx.sparks) {
        ctx.beginPath();
        ctx.moveTo(fx.x + s.dx * age, fx.y + s.dy * age);
        ctx.lineTo(fx.x + s.dx * (age + 0.12), fx.y + s.dy * (age + 0.12));
        ctx.stroke();
      }
    } else if (fx.type === 'flame') {
      ctx.fillStyle = `rgba(255, ${140 + Math.floor(80 * alpha)}, 40, ${alpha})`;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 2 + age * 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx.type === 'confetti') {
      ctx.fillStyle = fx.color;
      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.rotate(fx.rot + age * 6);
      ctx.globalAlpha = alpha;
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
  }
}
