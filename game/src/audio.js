// audio.js — tiny synthesised sound effects, no audio assets.
// Everything is an oscillator or filtered noise burst through WebAudio, so
// the game stays silent until the player first clicks (browsers require a
// gesture before audio starts).

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
  } catch {
    ctx = null;
  }
}

export function setMuted(value) {
  muted = !!value;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  try {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch {
    // Audio is decoration; never let it break the game.
  }
}

function noiseBurst(dur, gain, lowpass) {
  if (!ctx || muted) return;
  try {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(ctx.destination);
    src.start();
  } catch {
    // Audio is decoration; never let it break the game.
  }
}

// A dull thud, scaled by impact strength.
export function playThud(strength) {
  const s = Math.min(1, strength / 22);
  if (s < 0.15) return;
  tone(90 + s * 40, 0.12, 'sine', 0.12 + s * 0.25, 45);
  noiseBurst(0.07, s * 0.12, 500);
}

// A wooden crack when a beam snaps.
export function playCrack() {
  noiseBurst(0.12, 0.3, 1800);
  tone(320, 0.08, 'square', 0.08, 140);
}

// A soft click when a part is placed.
export function playPlace() {
  tone(520, 0.05, 'triangle', 0.1, 700);
}

// A rising chime when a goal is completed.
export function playWin() {
  tone(523, 0.14, 'triangle', 0.18);
  setTimeout(() => tone(659, 0.14, 'triangle', 0.18), 110);
  setTimeout(() => tone(784, 0.22, 'triangle', 0.2), 220);
  setTimeout(() => tone(1047, 0.3, 'triangle', 0.16), 330);
}

// A short whoosh when a rocket lights.
export function playWhoosh() {
  noiseBurst(0.4, 0.16, 900);
}
