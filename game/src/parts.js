// parts.js — every buildable thing in Tumbleworks, and what it costs.
// A part is a small bundle of particles + constraints with a render kind.
// Parts weld to each other when a placement endpoint lands near an existing
// particle, so bridges and vehicles are built from shared joints.

import { Particle, Constraint } from './physics.js';

export const PART_DEFS = {
  beam: {
    label: 'Beam', key: '1', cost: 6, minLen: 30, maxLen: 240,
    hint: 'Drag between two points — welds to nearby joints',
  },
  plank: {
    label: 'Plank', key: '2', cost: 8, minLen: 60, maxLen: 340,
    hint: 'Drag a long stiff board — heavier than a beam',
  },
  wheel: {
    label: 'Wheel', key: '3', cost: 10, minLen: 0, maxLen: 0,
    hint: 'Click to drop a rolling wheel — drag onto a beam to axle it',
  },
  ball: {
    label: 'Wrecker ball', key: '4', cost: 5, minLen: 0, maxLen: 0,
    hint: 'Click to drop a heavy steel ball',
  },
  spring: {
    label: 'Spring', key: '5', cost: 7, minLen: 40, maxLen: 260,
    hint: 'Drag a bouncy spring between two points',
  },
  rocket: {
    label: 'Rocket', key: '6', cost: 14, minLen: 0, maxLen: 0,
    hint: 'Click to place, drag to aim the thrust, burns 4 s',
  },
  anchor: {
    label: 'Anchor', key: '7', cost: 4, minLen: 0, maxLen: 0,
    hint: 'Click to pin a joint to the world — holds a bridge up',
  },
};

export const TOOL_ORDER = ['beam', 'plank', 'wheel', 'ball', 'spring', 'rocket', 'anchor'];

// A placed part, so the game can erase it, price it and count it.
export class Part {
  constructor(type, particles, constraints, extra = {}) {
    this.type = type;
    this.particles = particles;
    this.constraints = constraints;
    this.cost = PART_DEFS[type]?.cost ?? 0;
    this.label = extra.label ?? PART_DEFS[type]?.label ?? type;
    this.angle = extra.angle ?? 0; // rocket thrust direction, wheel spin
    this.spin = 0; // wheel spoke angle, advanced by rolling
    this.bornAt = extra.bornAt ?? 0;
  }
}

function nearParticle(world, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const p of world.particles) {
    if (p.pinned && p.kind === 'anchor') {
      // Anchors are weldable too.
    }
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

function endpoint(world, x, y, opts = {}) {
  const weld = nearParticle(world, x, y, opts.weldRadius ?? 20);
  if (weld) return weld;
  const p = new Particle(x, y, { radius: opts.radius ?? 5, mass: opts.mass ?? 1, kind: opts.kind ?? 'joint' });
  world.addParticle(p);
  return p;
}

// Two-point parts: beam, plank, spring. Returns a Part or null when the
// drag is too short or too long for the part.
export function placeSpanPart(world, type, x1, y1, x2, y2) {
  const def = PART_DEFS[type];
  if (!def) return null;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < def.minLen || len > def.maxLen) return null;
  if (type === 'beam') {
    const a = endpoint(world, x1, y1, { mass: 1 });
    const b = endpoint(world, x2, y2, { mass: 1 });
    const c = new Constraint(a, b, { stiffness: 1, breakStrain: 0.3, kind: 'beam' });
    world.addConstraint(c);
    return new Part('beam', [a, b], [c]);
  }
  if (type === 'plank') {
    const a = endpoint(world, x1, y1, { mass: 1.6, radius: 6 });
    const b = endpoint(world, x2, y2, { mass: 1.6, radius: 6 });
    const c = new Constraint(a, b, { stiffness: 1, breakStrain: 0.38, kind: 'plank' });
    world.addConstraint(c);
    return new Part('plank', [a, b], [c]);
  }
  if (type === 'spring') {
    const a = endpoint(world, x1, y1, { mass: 0.8 });
    const b = endpoint(world, x2, y2, { mass: 0.8 });
    const c = new Constraint(a, b, { stiffness: 0.28, breakStrain: 0, kind: 'spring' });
    world.addConstraint(c);
    return new Part('spring', [a, b], [c]);
  }
  return null;
}

// Single-point parts: wheel, ball, rocket, anchor.
export function placePointPart(world, type, x, y, opts = {}) {
  if (type === 'wheel') {
    // Find the joint to axle to BEFORE adding the wheel: the wheel itself
    // is the nearest particle once it is in the world.
    const joint = nearParticle(world, x, y, 34);
    const p = new Particle(x, y, { radius: 18, mass: 3, friction: 0.9, kind: 'wheel' });
    world.addParticle(p);
    // Axle it to a beam joint if one is close: a vehicle needs its wheels
    // attached, not just dropped beside the chassis.
    const cons = [];
    if (joint) {
      const c = new Constraint(joint, p, { stiffness: 1, breakStrain: 0.55, kind: 'axle' });
      world.addConstraint(c);
      cons.push(c);
    }
    return new Part('wheel', [p], cons);
  }
  if (type === 'ball') {
    const p = new Particle(x, y, { radius: 14, mass: 4, friction: 0.3, kind: 'ball' });
    world.addParticle(p);
    return new Part('ball', [p], []);
  }
  if (type === 'rocket') {
    const angle = opts.angle ?? -Math.PI / 2;
    // Find the joint to strap to BEFORE adding the rocket (see wheel).
    const joint = nearParticle(world, x, y, 30);
    const p = new Particle(x, y, {
      radius: 10, mass: 1.6, friction: 0.2, kind: 'rocket',
      rocket: { angle, thrust: 6500, fuel: 4, lit: true },
    });
    world.addParticle(p);
    const cons = [];
    if (joint) {
      const c = new Constraint(joint, p, { stiffness: 1, breakStrain: 0.5, kind: 'axle' });
      world.addConstraint(c);
      cons.push(c);
    }
    return new Part('rocket', [p], cons, { angle });
  }
  if (type === 'anchor') {
    const existing = nearParticle(world, x, y, 16);
    if (existing) {
      existing.pinned = true;
      existing.invMass = 0;
      existing.kind = 'anchor';
      return new Part('anchor', [existing], []);
    }
    const p = new Particle(x, y, { radius: 6, mass: 0, pinned: true, kind: 'anchor' });
    world.addParticle(p);
    return new Part('anchor', [p], []);
  }
  return null;
}

// A crate: four corner particles braced into a rigid box. Crates are the
// tower's blocks in the Topple level; they tumble, stack and slide.
export function placeCrate(world, cx, cy, size = 46) {
  const h = size / 2;
  const m = 1.3;
  const tl = new Particle(cx - h, cy - h, { radius: 6, mass: m, friction: 0.5, kind: 'crate' });
  const tr = new Particle(cx + h, cy - h, { radius: 6, mass: m, friction: 0.5, kind: 'crate' });
  const br = new Particle(cx + h, cy + h, { radius: 6, mass: m, friction: 0.5, kind: 'crate' });
  const bl = new Particle(cx - h, cy + h, { radius: 6, mass: m, friction: 0.5, kind: 'crate' });
  for (const p of [tl, tr, br, bl]) world.addParticle(p);
  const edges = [
    [tl, tr], [tr, br], [br, bl], [bl, tl],
    [tl, br], [tr, bl],
  ];
  const cons = edges.map(([a, b]) => {
    const c = new Constraint(a, b, { stiffness: 1, breakStrain: 0.6, kind: 'crate' });
    world.addConstraint(c);
    return c;
  });
  return new Part('crate', [tl, tr, br, bl], cons, { label: 'Crate' });
}

// The bridge cart: a chassis beam on two motor wheels. It drives right on
// its own once the simulation runs — the payoff for a bridge that holds.
export function placeCart(world, x, y) {
  const wheelR = 18;
  const w1 = new Particle(x - 34, y - wheelR, { radius: wheelR, mass: 3, friction: 0.9, kind: 'wheel', motor: 600, motorMaxSpeed: 320 });
  const w2 = new Particle(x + 34, y - wheelR, { radius: wheelR, mass: 3, friction: 0.9, kind: 'wheel', motor: 600, motorMaxSpeed: 320 });
  const c1 = new Particle(x - 34, y - wheelR - 26, { radius: 5, mass: 1.2, kind: 'joint' });
  const c2 = new Particle(x + 34, y - wheelR - 26, { radius: 5, mass: 1.2, kind: 'joint' });
  for (const p of [w1, w2, c1, c2]) world.addParticle(p);
  const cons = [];
  const link = (a, b, kind, strain) => {
    const c = new Constraint(a, b, { stiffness: 1, breakStrain: strain, kind });
    world.addConstraint(c);
    cons.push(c);
  };
  link(c1, c2, 'beam', 0.3);
  link(c1, w1, 'axle', 0.55);
  link(c2, w2, 'axle', 0.55);
  link(c1, w2, 'axle', 0.55);
  link(c2, w1, 'axle', 0.55);
  const part = new Part('cart', [w1, w2, c1, c2], cons, { label: 'Cart' });
  part.wheels = [w1, w2];
  part.chassis = [c1, c2];
  return part;
}

// Remove a part and any particle it alone owned. Shared joints stay when
// another part still uses them.
export function erasePart(world, part, allParts) {
  for (const c of part.constraints) world.removeConstraint(c);
  for (const p of part.particles) {
    const stillUsed = allParts.some(
      (q) => q !== part && q.particles.includes(p),
    ) || world.constraints.some((c) => c.a === p || c.b === p);
    if (!stillUsed && !p.pinned) world.removeParticle(p);
    if (p.kind === 'anchor' && !stillUsed) world.removeParticle(p);
  }
}

// Find the part whose body is nearest a point (for the eraser).
export function partAt(parts, x, y, radius = 16) {
  let best = null;
  let bestD = radius;
  for (const part of parts) {
    for (const p of part.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        best = part;
        bestD = d;
      }
    }
    for (const c of part.constraints) {
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < bestD) {
        best = part;
        bestD = d;
      }
    }
  }
  return best;
}
