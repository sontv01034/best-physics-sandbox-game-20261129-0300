// main.js — Tumbleworks: game state, the loop, effects and the win check.
// Wires the physics world, the part catalog, the levels, the renderer and
// the input together. Also runs the scripted screenshot scenes (?shot=) and
// a self-test (?selftest=1) that headless Chrome can read back.

import { World } from './physics.js';
import {
  PART_DEFS, TOOL_ORDER, placeSpanPart, placePointPart, erasePart, partAt,
} from './parts.js';
import { LEVELS, levelById, countKnockedOff } from './levels.js';
import { VIEW_W, VIEW_H, drawBackground, drawParts, drawPlacementPreview, drawEffects } from './render.js';
import { bindInput, buildToolbar, buildLevelTabs } from './input.js';
import { setupShot, buildBridge } from './shots.js';
import { placeCart } from './parts.js';
import {
  ensureAudio, setMuted, playThud, playCrack, playPlace, playWin, playWhoosh,
} from './audio.js';

const DT = 1 / 60;
const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot');
const SELFTEST = params.get('selftest') === '1';

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.levels = LEVELS;
    this.world = new World();
    this.parts = []; // every part, level-owned and player-built
    this.playerParts = [];
    this.tool = 'beam';
    this.running = false;
    this.spent = 0;
    this.won = false;
    this.starsEarned = 0;
    this.knocked = 0;
    this.muted = false;
    this.hover = null;
    this.level = LEVELS[0];
    this.refs = {};
    this.effects = [];
    this.input = null;
    this.shotMode = !!SHOT;
    this.time = 0;
    this.view = { scale: 1, ox: 0, oy: 0 };
  }

  loadLevel(id) {
    this.level = levelById(id);
    this.world = new World();
    this.world.pitY = this.level.pitY;
    for (const s of this.level.segments) {
      this.world.addSegment(s.x1, s.y1, s.x2, s.y2, { kind: s.kind, friction: 0.6 });
    }
    this.parts = [];
    this.playerParts = [];
    this.spent = 0;
    this.won = false;
    this.starsEarned = 0;
    this.knocked = 0;
    this.running = false;
    this.effects = [];
    this.refs = this.level.setup(this.world, this.parts) ?? {};
    if (this.input) this.input.refreshHud();
  }

  resetLevel() {
    this.loadLevel(this.level.id);
  }

  clearPlayerParts() {
    for (const part of [...this.playerParts]) {
      erasePart(this.world, part, this.parts);
      this.parts = this.parts.filter((p) => p !== part);
    }
    this.playerParts = [];
    this.spent = 0;
    if (this.input) this.input.refreshHud();
  }

  setTool(tool) {
    this.tool = tool;
    if (this.input) this.input.refreshHud();
  }

  togglePlay() {
    this.running = !this.running;
    if (this.input) this.input.refreshHud();
  }

  toggleMute() {
    this.muted = !this.muted;
    setMuted(this.muted);
    if (this.input) this.input.refreshHud();
  }

  wakeAudio() {
    ensureAudio();
  }

  budgetLeft() {
    return Math.max(0, this.level.budget - this.spent);
  }

  canAfford(type) {
    return (PART_DEFS[type]?.cost ?? 0) <= this.budgetLeft();
  }

  tryPlaceSpan(type, x1, y1, x2, y2) {
    if (!this.canAfford(type)) return null;
    const part = placeSpanPart(this.world, type, x1, y1, x2, y2);
    if (!part) return null;
    this.parts.push(part);
    this.playerParts.push(part);
    this.spent += part.cost;
    playPlace();
    if (this.input) this.input.refreshHud();
    return part;
  }

  tryPlacePoint(type, x, y, opts = {}) {
    if (!this.canAfford(type)) return null;
    const part = placePointPart(this.world, type, x, y, opts);
    if (!part) return null;
    this.parts.push(part);
    this.playerParts.push(part);
    this.spent += part.cost;
    if (type === 'rocket') playWhoosh();
    else playPlace();
    if (this.input) this.input.refreshHud();
    return part;
  }

  eraseAt(x, y) {
    const part = partAt(this.playerParts, x, y, 18);
    if (!part) return false;
    erasePart(this.world, part, this.parts);
    this.parts = this.parts.filter((p) => p !== part);
    this.playerParts = this.playerParts.filter((p) => p !== part);
    this.spent = Math.max(0, this.spent - part.cost);
    if (this.input) this.input.refreshHud();
    return true;
  }

  stepSim(steps = 1) {
    for (let i = 0; i < steps; i++) {
      this.world.step(DT);
      this.time += DT;
      this.processEvents();
      this.updateWheelSpin();
      this.updateRocketFlames();
      if (this.level.id === 'topple' && this.refs.crates) {
        this.knocked = countKnockedOff(this.refs.crates);
      }
    }
    if (this.input) this.input.refreshHud();
  }

  processEvents() {
    for (const ev of this.world.events) {
      if (ev.type === 'break') {
        playCrack();
        const sparks = [];
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          const r = 12 + Math.random() * 22;
          sparks.push({ dx: Math.cos(a) * r, dy: Math.sin(a) * r });
        }
        this.effects.push({ type: 'spark', x: ev.x, y: ev.y, age: 0, life: 0.45, sparks });
      } else if (ev.type === 'impact' && ev.strength > 11) {
        playThud(ev.strength);
        this.effects.push({ type: 'dust', x: ev.x, y: ev.y, age: 0, life: 0.6 });
      }
    }
    this.world.events.length = 0;
  }

  updateWheelSpin() {
    for (const part of this.parts) {
      if (part.type !== 'wheel' && part.type !== 'cart') continue;
      const wheels = part.type === 'cart' ? part.wheels : part.particles;
      for (const p of wheels) {
        const vx = p.x - p.ox;
        part.spin = (part.spin ?? 0) + vx / Math.max(1, p.radius);
      }
    }
  }

  updateRocketFlames() {
    for (const part of this.parts) {
      for (const p of part.particles) {
        if (p.kind === 'rocket' && p.rocket && p.rocket.fuel > 0 && p.rocket.lit && this.running) {
          if (Math.random() < 0.7) {
            const back = p.rocket.angle + Math.PI;
            this.effects.push({
              type: 'flame',
              x: p.x + Math.cos(back) * 16 + (Math.random() - 0.5) * 6,
              y: p.y + Math.sin(back) * 16 + (Math.random() - 0.5) * 6,
              age: 0, life: 0.35,
            });
          }
        }
      }
    }
  }

  updateGoal() {
    if (this.won || this.level.id === 'free') return;
    const state = { knocked: this.knocked, refs: this.refs };
    if (this.level.checkGoal(state)) {
      this.won = true;
      this.starsEarned = this.level.stars(this.spent);
      playWin();
      // Confetti over the goal.
      const colors = ['#e8b93c', '#e84c3d', '#4caf7d', '#4a90d9', '#ff7ad9'];
      for (let i = 0; i < 60; i++) {
        this.effects.push({
          type: 'confetti',
          x: 700 + Math.random() * 500,
          y: 120 + Math.random() * 200,
          age: 0, life: 1.6 + Math.random(),
          color: colors[i % colors.length],
          rot: Math.random() * Math.PI,
        });
      }
      if (this.input) this.input.refreshHud();
    }
  }

  render() {
    const ctx = this.ctx;
    const v = this.view;
    // Fit the 1280x800 world into the canvas without stretching, centred;
    // the sky cover paints the letterbox strips the same sky.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy);
    drawBackground(ctx, this.level, this.shotMode ? 0 : this.time, {
      x: -v.ox / v.scale,
      y: -v.oy / v.scale,
      w: this.canvas.width / v.scale,
      h: this.canvas.height / v.scale,
    });
    drawParts(ctx, this.parts, this.world, this.time);
    drawEffects(ctx, this.effects);
    if (this.input) drawPlacementPreview(ctx, this.input.preview);
  }

  resize() {
    const stage = document.getElementById('stage');
    const w = stage.clientWidth || VIEW_W;
    const h = stage.clientHeight || VIEW_H;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    const scale = Math.min(w / VIEW_W, h / VIEW_H);
    this.view = {
      scale,
      ox: (w - VIEW_W * scale) / 2,
      oy: (h - VIEW_H * scale) / 2,
    };
  }

  frame = () => {
    if (this.running) {
      this.stepSim(1);
      this.updateGoal();
    }
    // Age effects even while paused so sparks fade.
    for (const fx of this.effects) fx.age += DT;
    this.effects = this.effects.filter((fx) => fx.age < fx.life);
    this.render();
    if (this.input) this.input.refreshHud();
    requestAnimationFrame(this.frame);
  };

  start() {
    this.loadLevel('bridge');
    buildToolbar(this);
    buildLevelTabs(this, this.levels);
    this.input = bindInput(this.canvas, this);
    this.resize();
    // A resize clears the canvas (setting its size resets it), so repaint
    // right away — in shot mode there is no animation loop to do it.
    window.addEventListener('resize', () => {
      this.resize();
      this.render();
    });
    if (SHOT) {
      setupShot(this, SHOT);
      this.updateGoal();
      this.render();
      document.title = 'shot-ready';
      window.__shotReady = true;
      // Headless Chrome can settle the layout a beat after load; repaint
      // twice more so a late resize cannot leave a blank canvas behind.
      setTimeout(() => this.render(), 300);
      setTimeout(() => this.render(), 1000);
      return;
    }
    if (SELFTEST) {
      runSelfTest(this);
      return;
    }
    requestAnimationFrame(this.frame);
  }
}

function runSelfTest(game) {
  const results = {};
  const ok = (name, cond, detail) => {
    results[name] = { pass: !!cond, detail: detail ?? '' };
  };
  try {
    // 1. A dropped ball falls under gravity.
    game.loadLevel('free');
    const ball = game.tryPlacePoint('ball', 640, 200);
    const y0 = ball.particles[0].y;
    game.running = true;
    game.stepSim(30);
    ok('ball-falls', ball.particles[0].y > y0 + 50, `y ${y0.toFixed(1)} -> ${ball.particles[0].y.toFixed(1)}`);
    // 2. A beam snaps when overstretched.
    game.loadLevel('free');
    const beam = game.tryPlaceSpan('beam', 300, 300, 500, 300);
    const before = game.world.constraints.length;
    beam.constraints[0].breakStrain = 0.001;
    beam.constraints[0].b.x = 560; // yank one end 60 px past its rest length
    game.running = true;
    game.stepSim(5);
    const broke = game.world.constraints.length < before;
    ok('beam-breaks', broke, `constraints ${before} -> ${game.world.constraints.length}`);
    // 3. The bridge holds and the cart reaches the flag.
    game.loadLevel('bridge');
    game.running = true;
    // Build the bridge with the same helper the screenshots use.
    buildBridge(game);
    let crossed = false;
    for (let i = 0; i < 1800; i++) {
      game.stepSim(1);
      game.updateGoal();
      if (game.won) { crossed = true; break; }
    }
    ok('cart-crosses', crossed, `won=${game.won} spent=${game.spent}`);
    // 4. The tower collapses when hit.
    game.loadLevel('topple');
    game.tryPlacePoint('ball', 600, 170);
    game.tryPlacePoint('ball', 646, 120);
    game.tryPlacePoint('ball', 700, 170);
    game.running = true;
    game.stepSim(95);
    ok('tower-tumbles', game.knocked >= 1, `knocked=${game.knocked}`);
    // 5. A rocket cart lifts off.
    game.loadLevel('free');
    const cart = placeCart(game.world, 350, 700);
    game.parts.push(cart);
    game.tryPlacePoint('rocket', 316, 638, { angle: -Math.PI / 2 });
    game.tryPlacePoint('rocket', 384, 638, { angle: -Math.PI / 2 });
    const yStart = cart.chassis[0].y;
    game.running = true;
    game.stepSim(120);
    ok('rocket-lifts', cart.chassis[0].y < yStart - 40, `chassis y ${yStart.toFixed(1)} -> ${cart.chassis[0].y.toFixed(1)}`);
    // 6. No network requests: everything the page loaded is local.
    const external = performance.getEntriesByType('resource')
      .map((e) => e.name)
      .filter((u) => !u.startsWith('http://localhost') && !u.startsWith('http://127.0.0.1'));
    ok('no-network', external.length === 0, external.join(', ') || 'all local');
    finishSelfTest(results);
  } catch (err) {
    results.exception = { pass: false, detail: String(err && err.stack || err) };
    finishSelfTest(results);
  }
}

function finishSelfTest(results) {
  const pre = document.createElement('pre');
  pre.id = 'selftest';
  pre.textContent = JSON.stringify(results, null, 2);
  document.body.appendChild(pre);
  document.title = 'selftest-done';
  window.__selftest = results;
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
window.__game = game;
game.start();
