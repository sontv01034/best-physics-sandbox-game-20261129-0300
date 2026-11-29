// input.js — mouse, keyboard and the build toolbar.
// Placement is click-drag for beams, planks and springs (with weld snapping
// to nearby joints), click for wheels, balls, rockets and anchors, and drag
// to aim a rocket's thrust. The toolbar is real DOM so it stays crisp and
// clickable at any window size.

import { PART_DEFS, TOOL_ORDER } from './parts.js';

const SPAN_TOOLS = new Set(['beam', 'plank', 'spring']);
const POINT_TOOLS = new Set(['wheel', 'ball', 'rocket', 'anchor']);
const WELD_RADIUS = 20;

export function buildToolbar(game) {
  const bar = document.getElementById('toolbar');
  bar.innerHTML = '';
  const mkButton = (id, label, sub, action) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `tool-${id}`;
    b.className = 'tool-btn';
    b.innerHTML = `<span class="tool-name">${label}</span><span class="tool-sub">${sub}</span>`;
    b.addEventListener('click', () => action());
    bar.appendChild(b);
    return b;
  };
  for (const type of TOOL_ORDER) {
    const def = PART_DEFS[type];
    mkButton(type, def.label, `${def.key} · ${def.cost} scrap`, () => game.setTool(type));
  }
  mkButton('eraser', 'Eraser', '8 · free', () => game.setTool('eraser'));
  mkButton('play', '▶ Run', 'Space', () => game.togglePlay());
  mkButton('reset', 'Reset', 'R', () => game.resetLevel());
  mkButton('clear', 'Clear', 'C', () => game.clearPlayerParts());
  mkButton('mute', 'Sound', 'M', () => game.toggleMute());
}

export function buildLevelTabs(game, levels) {
  const tabs = document.getElementById('level-tabs');
  tabs.innerHTML = '';
  for (const level of levels) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'level-tab';
    b.id = `level-${level.id}`;
    b.textContent = level.name;
    b.addEventListener('click', () => game.loadLevel(level.id));
    tabs.appendChild(b);
  }
}

export function bindInput(canvas, game) {
  const state = {
    dragging: false,
    dragStart: null, // { x, y } in world coords
    dragCurrent: null,
    erasing: false,
    preview: null,
    lastHudSig: '',
  };

  function toWorld(event) {
    const rect = canvas.getBoundingClientRect();
    const v = game.view || { scale: 1, ox: 0, oy: 0 };
    const x = (event.clientX - rect.left - v.ox) / v.scale;
    const y = (event.clientY - rect.top - v.oy) / v.scale;
    return { x, y };
  }

  function snapJoint(x, y) {
    let best = null;
    let bestD = WELD_RADIUS;
    for (const p of game.world.particles) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  function spanValid(type, x1, y1, x2, y2) {
    const def = PART_DEFS[type];
    const len = Math.hypot(x2 - x1, y2 - y1);
    return len >= def.minLen && len <= def.maxLen;
  }

  function updatePreview() {
    if (!state.dragging || !state.dragStart || !state.dragCurrent) {
      state.preview = null;
      return;
    }
    const tool = game.tool;
    const s = state.dragStart;
    const c = state.dragCurrent;
    if (SPAN_TOOLS.has(tool)) {
      const joint = snapJoint(c.x, c.y);
      const ex = joint ? joint.x : c.x;
      const ey = joint ? joint.y : c.y;
      state.preview = {
        kind: 'span',
        x1: s.x, y1: s.y, x2: ex, y2: ey,
        valid: spanValid(tool, s.x, s.y, ex, ey),
      };
    } else if (tool === 'rocket') {
      const dist = Math.hypot(c.x - s.x, c.y - s.y);
      state.preview = {
        kind: 'rocket', x1: s.x, y1: s.y,
        x2: dist > 8 ? c.x : s.x, y2: dist > 8 ? c.y : s.y - 40,
        radius: 14, valid: true,
      };
    } else if (POINT_TOOLS.has(tool)) {
      const radius = tool === 'wheel' ? 18 : tool === 'ball' ? 14 : 10;
      state.preview = { kind: 'point', x1: c.x, y1: c.y, radius, valid: true };
    } else {
      state.preview = null;
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const pos = toWorld(event);
    game.wakeAudio();
    if (game.tool === 'eraser') {
      state.erasing = true;
      game.eraseAt(pos.x, pos.y);
      return;
    }
    const joint = snapJoint(pos.x, pos.y);
    state.dragging = true;
    state.dragStart = joint ? { x: joint.x, y: joint.y } : pos;
    state.dragCurrent = pos;
    if (POINT_TOOLS.has(game.tool) && game.tool !== 'rocket') {
      // Wheels, balls and anchors place on click, not on release.
      game.tryPlacePoint(game.tool, pos.x, pos.y);
      state.dragging = false;
      state.dragStart = null;
      state.dragCurrent = null;
    }
    updatePreview();
  });

  canvas.addEventListener('pointermove', (event) => {
    const pos = toWorld(event);
    game.hover = pos;
    if (state.erasing) {
      game.eraseAt(pos.x, pos.y);
      return;
    }
    if (state.dragging) {
      state.dragCurrent = pos;
      updatePreview();
    }
  });

  function endDrag(event) {
    if (state.erasing) {
      state.erasing = false;
      return;
    }
    if (!state.dragging) return;
    const pos = event ? toWorld(event) : state.dragCurrent;
    const tool = game.tool;
    const s = state.dragStart;
    if (SPAN_TOOLS.has(tool) && s && pos) {
      const joint = snapJoint(pos.x, pos.y);
      const ex = joint ? joint.x : pos.x;
      const ey = joint ? joint.y : pos.y;
      game.tryPlaceSpan(tool, s.x, s.y, ex, ey);
    } else if (tool === 'rocket' && s && pos) {
      const dist = Math.hypot(pos.x - s.x, pos.y - s.y);
      const angle = dist > 12 ? Math.atan2(pos.y - s.y, pos.x - s.x) : -Math.PI / 2;
      game.tryPlacePoint('rocket', s.x, s.y, { angle });
    }
    state.dragging = false;
    state.dragStart = null;
    state.dragCurrent = null;
    state.preview = null;
  }

  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', () => endDrag(null));
  canvas.addEventListener('pointerleave', () => {
    game.hover = null;
    if (state.dragging) endDrag(null);
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      event.preventDefault();
      game.togglePlay();
      return;
    }
    if (key === 'r') { game.resetLevel(); return; }
    if (key === 'c') { game.clearPlayerParts(); return; }
    if (key === 'm') { game.toggleMute(); return; }
    if (key === 'escape') { game.setTool(game.tool); return; }
    if (key === '8') { game.setTool('eraser'); return; }
    for (const type of TOOL_ORDER) {
      if (PART_DEFS[type].key === key) {
        game.setTool(type);
        return;
      }
    }
  });

  function refreshHud() {
    // Budget, goal and level tabs.
    const sig = [
      game.tool, game.running, game.spent, game.budgetLeft(),
      game.level.id, game.won, game.knocked, game.muted,
    ].join('|');
    if (sig === state.lastHudSig) return;
    state.lastHudSig = sig;
    document.getElementById('budget').textContent =
      `Scrap ${game.budgetLeft()} / ${game.level.budget}`;
    document.getElementById('goal').textContent = game.level.goalText;
    document.getElementById('level-name').textContent = game.level.name;
    const status = document.getElementById('status-line');
    if (game.won) {
      status.textContent = `Goal complete! ${'★'.repeat(game.starsEarned)}${'☆'.repeat(3 - game.starsEarned)} — ${game.spent} scrap spent`;
    } else if (game.level.id === 'topple') {
      status.textContent = `Crates knocked off: ${game.knocked} / 8 · ${game.running ? 'Running — press Space to pause' : 'Paused — press Space to run'}`;
    } else {
      status.textContent = game.running ? 'Running — press Space to pause' : 'Paused — build, then press Space to run';
    }
    for (const type of TOOL_ORDER) {
      const b = document.getElementById(`tool-${type}`);
      if (!b) continue;
      b.classList.toggle('selected', game.tool === type);
      b.classList.toggle('too-expensive', !game.canAfford(type));
    }
    const eraser = document.getElementById('tool-eraser');
    if (eraser) eraser.classList.toggle('selected', game.tool === 'eraser');
    const play = document.getElementById('tool-play');
    if (play) {
      play.querySelector('.tool-name').textContent = game.running ? '❚❚ Pause' : '▶ Run';
      play.classList.toggle('selected', game.running);
    }
    const mute = document.getElementById('tool-mute');
    if (mute) mute.querySelector('.tool-name').textContent = game.muted ? 'Muted' : 'Sound';
    for (const level of game.levels) {
      const tab = document.getElementById(`level-${level.id}`);
      if (tab) tab.classList.toggle('selected', level.id === game.level.id);
    }
    const banner = document.getElementById('win-banner');
    if (banner) banner.classList.toggle('show', game.won);
    if (game.won) {
      document.getElementById('win-stars').textContent =
        '★'.repeat(game.starsEarned) + '☆'.repeat(3 - game.starsEarned);
      document.getElementById('win-detail').textContent =
        `${game.level.name} complete — ${game.spent} scrap spent. Try it cheaper for more stars, or build something wilder in Free Build.`;
    }
  }

  return {
    get preview() { return state.preview; },
    refreshHud,
  };
}
