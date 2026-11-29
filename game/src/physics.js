// physics.js — a small verlet rigid-body engine for Tumbleworks.
// Everything is plain particles + distance constraints: beams, planks, crates,
// wheels and balls are all built from the same two primitives, so a structure
// bends, snaps and tumbles the way a player expects it to.
//
// Units are pixels and seconds. The world steps at a fixed 1/60 s with two
// substeps; each substep runs several constraint-relaxation passes.

export const GRAVITY = 1400;

let nextParticleId = 1;
let nextConstraintId = 1;

export class Particle {
  constructor(x, y, opts = {}) {
    this.id = nextParticleId++;
    this.x = x;
    this.y = y;
    this.ox = x;
    this.oy = y;
    this.ax = 0;
    this.ay = 0;
    this.radius = opts.radius ?? 5;
    this.mass = opts.mass ?? 1;
    this.invMass = this.mass > 0 ? 1 / this.mass : 0;
    this.pinned = !!opts.pinned;
    if (this.pinned) this.invMass = 0;
    this.friction = opts.friction ?? 0.4;
    // Rolling contact, filled in by collideSegments: { nx, ny } of the surface.
    this.contact = null;
    this.contactStrength = 0;
    // Optional behaviour flags, read by the world step.
    this.motor = opts.motor ?? 0; // horizontal drive, px/s^2, 0 = free rolling
    this.motorMaxSpeed = opts.motorMaxSpeed ?? 320;
    this.rocket = opts.rocket ?? null; // { angle, thrust, fuel }
    this.kind = opts.kind ?? 'particle';
    this.dead = false;
  }

  velocityX() { return this.x - this.ox; }
  velocityY() { return this.y - this.oy; }

  speed() {
    const vx = this.velocityX();
    const vy = this.velocityY();
    return Math.hypot(vx, vy);
  }
}

export class Constraint {
  constructor(a, b, opts = {}) {
    this.id = nextConstraintId++;
    this.a = a;
    this.b = b;
    this.rest = opts.rest ?? Math.hypot(b.x - a.x, b.y - a.y);
    this.stiffness = opts.stiffness ?? 1;
    this.breakStrain = opts.breakStrain ?? 0; // 0 = never breaks
    this.kind = opts.kind ?? 'beam';
    this.broken = false;
  }

  strain() {
    const dx = this.b.x - this.a.x;
    const dy = this.b.y - this.a.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    return (d - this.rest) / this.rest;
  }
}

export class World {
  constructor() {
    this.particles = [];
    this.constraints = [];
    // Static ground: line segments { x1, y1, x2, y2, radius, friction }.
    this.segments = [];
    this.gravity = GRAVITY;
    this.time = 0;
    this.iterations = 12;
    this.substeps = 2;
    // Events drained by the game each frame: breaks, hard impacts.
    this.events = [];
    this.bounds = { left: 0, top: 0, right: 1280, bottom: 800 };
    this.pitY = Infinity; // parts falling below this are removed
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addSegment(x1, y1, x2, y2, opts = {}) {
    const s = {
      x1, y1, x2, y2,
      radius: opts.radius ?? 0,
      friction: opts.friction ?? 0.6,
      kind: opts.kind ?? 'ground',
    };
    this.segments.push(s);
    return s;
  }

  removeParticle(p) {
    p.dead = true;
    this.constraints = this.constraints.filter(
      (c) => c.a !== p && c.b !== p,
    );
    this.particles = this.particles.filter((q) => q !== p);
  }

  removeConstraint(c) {
    c.broken = true;
    this.constraints = this.constraints.filter((q) => q !== c);
  }

  step(dt) {
    const sub = dt / this.substeps;
    for (let s = 0; s < this.substeps; s++) {
      this.applyForces(sub);
      this.integrate(sub);
      for (let i = 0; i < this.iterations; i++) this.solveConstraints();
      this.collideSegments(sub);
      this.collideParticles();
      this.collideBounds();
    }
    this.time += dt;
    this.sweepPit();
  }

  applyForces(dt) {
    for (const p of this.particles) {
      if (p.pinned || p.invMass === 0) continue;
      p.ax = 0;
      p.ay = this.gravity;
      // Rocket thrust, while fuel lasts.
      if (p.rocket && p.rocket.fuel > 0 && p.rocket.lit) {
        p.ax += Math.cos(p.rocket.angle) * p.rocket.thrust;
        p.ay += Math.sin(p.rocket.angle) * p.rocket.thrust;
        p.rocket.fuel -= dt;
        if (p.rocket.fuel <= 0) this.events.push({ type: 'burnout', x: p.x, y: p.y });
      }
      // Motor wheels push along the ground they touch.
      if (p.motor !== 0 && p.contact && p.contact.ny < -0.4) {
        const vx = p.velocityX() / dt;
        const want = Math.sign(p.motor) * p.motorMaxSpeed;
        if ((p.motor > 0 && vx < want) || (p.motor < 0 && vx > want)) {
          p.ax += p.motor;
        }
      }
    }
  }

  integrate(dt) {
    const damping = 0.999;
    const dt2 = dt * dt;
    for (const p of this.particles) {
      if (p.pinned || p.invMass === 0) {
        p.ox = p.x;
        p.oy = p.y;
        continue;
      }
      const nx = p.x + (p.x - p.ox) * damping + p.ax * dt2;
      const ny = p.y + (p.y - p.oy) * damping + p.ay * dt2;
      p.ox = p.x;
      p.oy = p.y;
      p.x = nx;
      p.y = ny;
    }
  }

  solveConstraints() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a;
      const b = c.b;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - c.rest) / d;
      // A beam snaps when it is stretched too far: that is what makes a
      // bridge fail loudly instead of stretching like rubber.
      if (c.breakStrain > 0 && Math.abs(diff) > c.breakStrain) {
        c.broken = true;
        this.events.push({
          type: 'break',
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          kind: c.kind,
        });
        continue;
      }
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const k = c.stiffness * diff;
      const wa = a.invMass / wSum;
      const wb = b.invMass / wSum;
      a.x += dx * k * wa;
      a.y += dy * k * wa;
      b.x -= dx * k * wb;
      b.y -= dy * k * wb;
    }
    this.constraints = this.constraints.filter((c) => !c.broken);
  }

  collideSegments(dt) {
    for (const p of this.particles) {
      if (p.pinned || p.invMass === 0) continue;
      p.contact = null;
      p.contactStrength = 0;
      for (const s of this.segments) {
        this.collideParticleWithSegment(p, s.x1, s.y1, s.x2, s.y2, s.radius, s.friction, dt);
      }
      // Beams, planks and crate edges are solid too: a wheel must be able
      // to roll along a bridge deck, not fall through it between joints.
      for (const c of this.constraints) {
        if (c.kind !== 'beam' && c.kind !== 'plank' && c.kind !== 'crate') continue;
        if (p === c.a || p === c.b) continue;
        const radius = c.kind === 'crate' ? 3 : 4;
        this.collideParticleWithSegment(p, c.a.x, c.a.y, c.b.x, c.b.y, radius, 0.6, dt);
      }
    }
  }

  collideParticleWithSegment(p, x1, y1, x2, y2, radius, friction, dt) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - x1) * dx + (p.y - y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    const nx = p.x - cx;
    const ny = p.y - cy;
    const dist = Math.hypot(nx, ny);
    const minDist = p.radius + radius;
    if (dist >= minDist || dist <= 0.0001) return;
    const ux = nx / dist;
    const uy = ny / dist;
    const push = minDist - dist;
    p.x += ux * push;
    p.y += uy * push;
    // Friction: bleed off a little tangential velocity per second, so
    // wheels grip and beams do not slide forever — but never so much that
    // a motor wheel cannot roll. (The old per-substep factor of 0.59
    // halved a wheel's speed every two substeps and stalled the cart.)
    const vx = p.x - p.ox;
    const vy = p.y - p.oy;
    const vn = vx * ux + vy * uy;
    const tx = vx - vn * ux;
    const ty = vy - vn * uy;
    const mu = Math.min(1, (p.friction + friction) * 0.5);
    const grip = Math.max(0, 1 - mu * 3 * dt);
    const tx2 = tx * grip;
    const ty2 = ty * grip;
    // Kill velocity into the surface, keep the rest.
    p.ox = p.x - (tx2 + Math.max(0, vn) * ux * 0.2);
    p.oy = p.y - (ty2 + Math.max(0, vn) * uy * 0.2);
    const impact = Math.abs(vn);
    if (impact > 7 && p.contactStrength === 0) {
      this.events.push({ type: 'impact', x: p.x, y: p.y, strength: impact });
    }
    if (uy < -0.3 || p.contact === null) {
      p.contact = { nx: ux, ny: uy };
      p.contactStrength = Math.max(p.contactStrength, impact);
    }
  }

  collideParticles() {
    const ps = this.particles;
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.invMass === 0 && a.pinned) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minDist * minDist || d2 === 0) continue;
        const d = Math.sqrt(d2) || 0.0001;
        const ux = dx / d;
        const uy = dy / d;
        const overlap = (minDist - d) / 2;
        const wSum = a.invMass + b.invMass;
        if (wSum === 0) continue;
        const wa = a.invMass / wSum;
        const wb = b.invMass / wSum;
        a.x -= ux * overlap * 2 * wa;
        a.y -= uy * overlap * 2 * wa;
        b.x += ux * overlap * 2 * wb;
        b.y += uy * overlap * 2 * wb;
      }
    }
  }

  collideBounds() {
    const { left, top, right, bottom } = this.bounds;
    for (const p of this.particles) {
      if (p.pinned || p.invMass === 0) continue;
      if (p.x < left + p.radius) {
        p.x = left + p.radius;
        p.ox = p.x + (p.x - p.ox) * 0.4;
      } else if (p.x > right - p.radius) {
        p.x = right - p.radius;
        p.ox = p.x + (p.x - p.ox) * 0.4;
      }
      if (p.y < top + p.radius) {
        p.y = top + p.radius;
        p.oy = p.y + (p.y - p.oy) * 0.4;
      } else if (p.y > bottom - p.radius) {
        p.y = bottom - p.radius;
        p.oy = p.y + (p.y - p.oy) * 0.4;
      }
    }
  }

  sweepPit() {
    if (!Number.isFinite(this.pitY)) return;
    for (const p of [...this.particles]) {
      if (!p.pinned && p.y > this.pitY) {
        this.events.push({ type: 'fell', x: p.x, y: this.pitY, kind: p.kind });
        this.removeParticle(p);
      }
    }
  }
}
