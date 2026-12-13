// Boot, letterboxed canvas, animation loop. Screenshot mode (?shot=...)
// freezes time so frames are deterministic renders of real game states.

import { VIEW_W, VIEW_H } from './config.js';
import { newCampaign, heroes, enemies } from './game.js';
import { draw } from './render.js';
import { bindInput } from './input.js';
import { applyShot } from './shots.js';
import { seedFromQuery } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = seedFromQuery(location.search);

let state = newCampaign(seed);
if (shot) applyShot(state, shot);

function restart() {
  Object.assign(state, newCampaign(seed + Math.floor(Math.random() * 100000)));
}
bindInput(canvas, state, restart);

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  canvas.style.width = `${Math.floor(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW_H * scale)}px`;
  canvas.style.left = `${Math.floor((window.innerWidth - VIEW_W * scale) / 2)}px`;
  canvas.style.top = `${Math.floor((window.innerHeight - VIEW_H * scale) / 2)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

let last = performance.now();
let statusAt = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    state.time += dt;
    state.lock = Math.max(0, state.lock - dt);
    state.shake = Math.max(0, state.shake - dt * 26);
    for (const u of state.units) {
      u.flash = Math.max(0, (u.flash || 0) - dt * 3);
      u.lungeX = (u.lungeX || 0) * Math.max(0, 1 - dt * 7);
      u.lungeY = (u.lungeY || 0) * Math.max(0, 1 - dt * 7);
    }
    state.floaters = state.floaters.filter((f) => state.time - f.born < 1.6);
    state.particles = state.particles.filter((p) => state.time - p.born < p.life);
  }
  draw(ctx, state);
  if (now - statusAt > 800) {
    statusAt = now;
    status.textContent = `${state.map.name}, turn ${state.turn}. ${heroes(state).length} heroes standing, ${enemies(state).length} enemies left. ${state.log[0] || ''}`;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
