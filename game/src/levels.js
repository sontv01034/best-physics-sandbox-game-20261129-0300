// levels.js — the three challenges of Tumbleworks and how each is won.
// A level is ground segments + starter parts + a goal test + a budget.
// Free Build has no goal: the sandbox itself is the point.

import { placeCart, placeCrate } from './parts.js';

export const LEVELS = [
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    tagline: 'Span the chasm so the cart can roll to the flag.',
    budget: 100,
    pitY: 830,
    segments: [
      { x1: -40, y1: 640, x2: 460, y2: 640, kind: 'ground' },
      { x1: 820, y1: 640, x2: 1320, y2: 640, kind: 'ground' },
      // Pit walls, so dropped parts fall out of sight instead of piling up.
      { x1: 460, y1: 640, x2: 460, y2: 760, kind: 'cliff' },
      { x1: 820, y1: 640, x2: 820, y2: 760, kind: 'cliff' },
    ],
    setup(world, parts) {
      const cart = placeCart(world, 300, 640);
      parts.push(cart);
      return { cart };
    },
    goalText: 'Get the cart across the gap to the flag.',
    checkGoal(state) {
      const cart = state.refs.cart;
      if (!cart) return false;
      const cx = (cart.chassis[0].x + cart.chassis[1].x) / 2;
      const cy = (cart.chassis[0].y + cart.chassis[1].y) / 2;
      return cx > 960 && cy < 660;
    },
    stars(spent) {
      if (spent <= 60) return 3;
      if (spent <= 85) return 2;
      return 1;
    },
  },
  {
    id: 'topple',
    name: 'Topple the Tower',
    tagline: 'Knock eight crates off the platform — any way you like.',
    budget: 80,
    pitY: Infinity,
    segments: [
      { x1: -40, y1: 640, x2: 1320, y2: 640, kind: 'ground' },
      // The tower platform: a raised stone slab.
      { x1: 540, y1: 600, x2: 740, y2: 600, kind: 'platform' },
      { x1: 540, y1: 600, x2: 540, y2: 640, kind: 'cliff' },
      { x1: 740, y1: 600, x2: 740, y2: 640, kind: 'cliff' },
    ],
    setup(world, parts) {
      // A pyramid of twelve crates on the platform.
      const crates = [];
      // Bottom row of four, then three, two, one, and two spares leaning
      // at the platform's foot — twelve crates in all.
      const layout = [
        [577, 577], [623, 577], [669, 577], [715, 577],
        [600, 531], [646, 531], [692, 531],
        [623, 485], [669, 485],
        [646, 439],
      ];
      // Ten crates in the pyramid, plus two spares at the platform's foot.
      for (const [cx, cy] of layout) {
        crates.push(placeCrate(world, cx, cy, 46));
      }
      crates.push(placeCrate(world, 505, 617, 46));
      crates.push(placeCrate(world, 775, 617, 46));
      for (const c of crates) parts.push(c);
      return { crates };
    },
    goalText: 'Knock 8 crates off the platform.',
    checkGoal(state) {
      return state.knocked >= 8;
    },
    stars(spent) {
      if (spent <= 35) return 3;
      if (spent <= 55) return 2;
      return 1;
    },
  },
  {
    id: 'free',
    name: 'Free Build',
    tagline: 'No goal, no clock — build the wildest machine you can.',
    budget: 200,
    pitY: Infinity,
    segments: [
      { x1: -40, y1: 700, x2: 500, y2: 700, kind: 'ground' },
      { x1: 500, y1: 700, x2: 700, y2: 620, kind: 'slope' },
      { x1: 700, y1: 620, x2: 900, y2: 620, kind: 'ground' },
      { x1: 900, y1: 620, x2: 1320, y2: 700, kind: 'slope' },
      { x1: 1320, y1: 700, x2: 1320, y2: 700, kind: 'ground' },
    ],
    setup() {
      // Nothing pre-built: the sandbox starts empty on purpose.
      return {};
    },
    goalText: 'Free play — build, break, rebuild.',
    checkGoal() { return false; },
    stars() { return 0; },
  },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

// Count crates that have left the tower platform (topple level).
export function countKnockedOff(crates, platform = { left: 540, right: 740, top: 600 }) {
  let knocked = 0;
  for (const crate of crates) {
    const cx = crate.particles.reduce((s, p) => s + p.x, 0) / crate.particles.length;
    const cy = crate.particles.reduce((s, p) => s + p.y, 0) / crate.particles.length;
    if (cx < platform.left - 20 || cx > platform.right + 20 || cy > 665) knocked++;
  }
  return knocked;
}
