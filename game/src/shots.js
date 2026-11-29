// shots.js — scripted scenes for the screenshots, built with the same part
// factories the player uses, then played forward by the real simulation.
// Nothing here is staged art: each shot is the game itself, mid-play.

import { placeSpanPart, placePointPart, placeCart } from './parts.js';

function span(game, type, x1, y1, x2, y2) {
  const part = placeSpanPart(game.world, type, x1, y1, x2, y2);
  if (part) {
    game.parts.push(part);
    game.spent += part.cost;
  }
  return part;
}

function point(game, type, x, y, opts) {
  const part = placePointPart(game.world, type, x, y, opts);
  if (part) {
    game.parts.push(part);
    game.spent += part.cost;
  }
  return part;
}

// A truss bridge across the chasm. The deck is a straight run at ground
// level, and the whole truss hangs BELOW it: diagonals that rise above the
// deck would wall off the cart's wheels, so every brace stays under the
// wheel path and only meets the deck at its joints.
export function buildBridge(game) {
  // Anchors sit 10 px below the deck line so they pin the deck without
  // blocking a wheel rolling onto it.
  point(game, 'anchor', 460, 650);
  point(game, 'anchor', 820, 650);
  // Deck.
  span(game, 'beam', 460, 640, 550, 640);
  span(game, 'beam', 550, 640, 640, 640);
  span(game, 'beam', 640, 640, 730, 640);
  span(game, 'beam', 730, 640, 820, 640);
  // Vertical posts down to the lower chord.
  span(game, 'beam', 550, 640, 550, 700);
  span(game, 'beam', 640, 640, 640, 700);
  span(game, 'beam', 730, 640, 730, 700);
  // Lower chord.
  span(game, 'beam', 550, 700, 640, 700);
  span(game, 'beam', 640, 700, 730, 700);
  // X-bracing between deck and lower chord, one diagonal per bay.
  span(game, 'beam', 550, 700, 640, 640);
  span(game, 'beam', 730, 700, 640, 640);
}

// name is one of: motion, collapse, flight, result.
export function setupShot(game, name) {
  if (name === 'motion') {
    // Bridge built, cart halfway across, a wrecker ball rolling in.
    game.loadLevel('bridge');
    buildBridge(game);
    point(game, 'ball', 180, 480);
    point(game, 'ball', 240, 380);
    game.running = true;
    // Step until the cart is on the bridge, then hold the frame.
    for (let i = 0; i < 900; i++) {
      game.stepSim(1);
      const cart = game.refs.cart;
      if (cart) {
        const cx = (cart.chassis[0].x + cart.chassis[1].x) / 2;
        if (cx > 620) break;
      }
    }
    return;
  }
  if (name === 'collapse') {
    // Three wrecker balls dropped on the tower, frozen mid-tumble.
    game.loadLevel('topple');
    point(game, 'ball', 600, 170);
    point(game, 'ball', 646, 120);
    point(game, 'ball', 700, 170);
    game.running = true;
    game.stepSim(95);
    return;
  }
  if (name === 'flight') {
    // A rocket cart lifting off the hill, flames lit, mid-flight.
    game.loadLevel('free');
    const cart = placeCart(game.world, 350, 700);
    game.parts.push(cart);
    point(game, 'rocket', 316, 638, { angle: -Math.PI / 2 });
    point(game, 'rocket', 384, 638, { angle: -Math.PI / 2 });
    // A spring lying on the hill, clear of the cart: it shows the part
    // without tethering the rocket (an endpoint welded to the rocket
    // would hold the whole cart down).
    span(game, 'spring', 170, 700, 220, 630);
    game.running = true;
    game.stepSim(80);
    return;
  }
  if (name === 'result') {
    // The whole playthrough: bridge built, cart driven to the flag.
    game.loadLevel('bridge');
    buildBridge(game);
    game.running = true;
    for (let i = 0; i < 1800; i++) {
      game.stepSim(1);
      game.updateGoal();
      if (game.won) break;
    }
    return;
  }
  // Unknown shot name: plain free build.
  game.loadLevel('free');
}
