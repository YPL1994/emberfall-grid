// Canvas rendering. The board dominates the frame: big silhouettes, HP bars
// and name pills read at thumbnail size; the right panel carries turn order,
// the selected hero, damage preview, lava forecast and the battle log.

import { VIEW_W, VIEW_H, COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, PANEL_W, HERO_CLASSES, ENEMY_CLASSES, key, manhattan } from './config.js';
import { terrainAt } from './maps.js';
import { heroes, enemies, selected, turnOrder, moveRange, score, lavaTide } from './game.js';
import { previewAttack, inRange, crossTiles, unitAt } from './rules.js';
import { isMuted } from './audio.js';

export const BUTTONS = {
  ability: { x: PANEL_X, y: 278, w: 252, h: 50 },
  wait: { x: PANEL_X + 262, y: 278, w: 118, h: 50 },
  undo: { x: PANEL_X + 390, y: 278, w: 122, h: 50 },
  endTurn: { x: PANEL_X, y: 588, w: PANEL_W, h: 56 },
};
export const RELIC_CARDS = [0, 1, 2].map((i) => ({ x: 150 + i * 340, y: 300, w: 310, h: 190 }));
export const RESTART_BUTTON = { x: 490, y: 470, w: 300, h: 60 };

const SHORT = { knight: 'KNIGHT', archer: 'ARCHER', mage: 'MAGE', warden: 'WARDEN', imp: 'IMP', spitter: 'SPITTER', brute: 'BRUTE', wraith: 'WRAITH', sniper: 'SNIPER', golem: 'GOLEM', tyrant: 'TYRANT' };
const tileXY = (x, y) => [BOARD_X + x * TILE, BOARD_Y + y * TILE];

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function wrap(ctx, str, x, y, maxW, size, color, lineH = size + 5, weight = 600) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + ' ' + word).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', weight);
      line = word; yy += lineH;
    } else line = line ? line + ' ' + word : word;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', weight);
  return yy;
}

export function draw(ctx, state) {
  const t = state.time;
  ctx.save();
  if (state.shake > 0.2) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  drawBackground(ctx, state, t);
  drawTopBar(ctx, state);
  drawBoard(ctx, state, t);
  drawPanel(ctx, state, t);
  drawHintBar(ctx, state);
  drawFloaters(ctx, state);
  if (state.phase === 'relic') drawRelicChoice(ctx, state);
  if (state.phase === 'victory' || state.phase === 'defeat') drawEndScreen(ctx, state);
  if (state.showHelp) drawHelp(ctx);
  ctx.restore();
}

function drawBackground(ctx, state, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#1a0f14');
  grad.addColorStop(0.55, '#241016');
  grad.addColorStop(1, '#120a10');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting embers, deterministic from time.
  for (let i = 0; i < 42; i++) {
    const x = ((i * 173 + t * (9 + (i % 5) * 3)) % VIEW_W);
    const y = VIEW_H - ((i * 97 + t * (14 + (i % 7) * 4)) % VIEW_H);
    ctx.fillStyle = i % 3 ? 'rgba(251,146,60,0.5)' : 'rgba(253,224,171,0.65)';
    ctx.beginPath(); ctx.arc(x, y, 1.4 + (i % 3), 0, 7); ctx.fill();
  }
}

function drawTopBar(ctx, state) {
  text(ctx, 'EMBERFALL GRID', 24, 30, 34, '#fdba74', 'left', 900);
  text(ctx, '5 maps · 7 foes · 12 relics · lava tide', 26, 58, 15, '#d6c7bd', 'left', 700);
  text(ctx, state.map.name.toUpperCase(), 724, 28, 22, '#fff7ed', 'right', 900);
  text(ctx, `TURN ${state.turn}   ·   ENEMIES LEFT ${enemies(state).length}   ·   SCORE ${score(state)}`, 724, 56, 16, '#fcd9b8', 'right', 800);
  const danger = heroes(state).filter((h) => enemies(state).some((e) => e.telegraph?.tiles.some(([x, y]) => x === h.x && y === h.y)));
  rr(ctx, PANEL_X, 14, PANEL_W, 52, 10);
  ctx.fillStyle = danger.length ? '#7f1d1d' : '#14332b';
  ctx.fill();
  ctx.strokeStyle = danger.length ? '#f87171' : '#2dd4bf'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, danger.length ? `⚠ IN DANGER: ${danger.map((h) => SHORT[h.classId]).join(', ')} — move, push or kill!` : '✓ No hero stands in a telegraph. Press the attack!',
    PANEL_X + PANEL_W / 2, 40, 17, '#ffffff', 'center', 900);
}

function drawBoard(ctx, state, t) {
  const unit = selected(state);
  const range = state.phase === 'player' && unit && !unit.acted && state.mode === 'move' ? moveRange(state, unit) : new Map();
  const telegraphTiles = new Map();
  for (const e of enemies(state)) {
    if (!e.telegraph) continue;
    for (const [x, y] of e.telegraph.tiles) telegraphTiles.set(key(x, y), e.telegraph.damage);
  }
  // Frame
  rr(ctx, BOARD_X - 6, BOARD_Y - 6, COLS * TILE + 12, ROWS * TILE + 12, 12);
  ctx.fillStyle = '#0d090c'; ctx.fill();
  ctx.strokeStyle = '#7c4a2d'; ctx.lineWidth = 3; ctx.stroke();

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const [px, py] = tileXY(x, y);
    drawTile(ctx, state, x, y, px, py, t);
    if (range.has(key(x, y))) {
      ctx.fillStyle = 'rgba(45,212,191,0.34)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(153,246,228,0.9)'; ctx.lineWidth = 2;
      ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.fillStyle = '#ccfbf1';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 5, 0, 7); ctx.fill();
    }
    if (state.mode === 'ability' && unit && manhattan(unit.x, unit.y, x, y) <= (unit.classId === 'archer' ? 3 : 2) + (state.bonuses.range || 0)) {
      ctx.fillStyle = 'rgba(196,181,253,0.22)';
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    }
    if (telegraphTiles.has(key(x, y))) drawTelegraph(ctx, px, py, telegraphTiles.get(key(x, y)), t);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  }

  // Ability cross preview at hover.
  if (state.mode === 'ability' && unit && state.hover && (unit.classId === 'mage' || unit.classId === 'warden')) {
    for (const [x, y] of crossTiles(state.hover.x, state.hover.y)) {
      const [px, py] = tileXY(x, y);
      ctx.strokeStyle = '#e9d5ff'; ctx.lineWidth = 3;
      ctx.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
    }
  }
  if (state.hover && state.phase === 'player') {
    const [px, py] = tileXY(state.hover.x, state.hover.y);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(px + 2, py + 2, TILE - 4, TILE - 4);
  }

  for (const u of state.units.filter((u) => u.hp > 0)) drawUnit(ctx, state, u, t);
  drawParticles(ctx, state);
}

function drawTile(ctx, state, x, y, px, py, t) {
  const terrain = terrainAt(state.map, x, y);
  const base = { '.': '#3a2c33', a: '#57434a', '^': '#463650', '~': '#164e63', '#': '#241a20', v: '#431407' }[terrain];
  ctx.fillStyle = (x + y) % 2 ? base : shade(base, 14);
  ctx.fillRect(px, py, TILE, TILE);
  if (terrain === 'a') { // ash drift: pale speckles = cover
    ctx.fillStyle = 'rgba(226,232,240,0.5)';
    for (let i = 0; i < 9; i++) ctx.fillRect(px + 8 + ((i * 23 + x * 7) % 54), py + 10 + ((i * 31 + y * 5) % 50), 4, 3);
  } else if (terrain === '^') { // obsidian rise
    ctx.fillStyle = '#6d5a86';
    ctx.beginPath(); ctx.moveTo(px + 14, py + 54); ctx.lineTo(px + 35, py + 16); ctx.lineTo(px + 56, py + 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath(); ctx.moveTo(px + 35, py + 16); ctx.lineTo(px + 46, py + 38); ctx.lineTo(px + 35, py + 44); ctx.closePath(); ctx.fill();
  } else if (terrain === '~') { // coolant channel
    ctx.strokeStyle = 'rgba(125,211,252,0.85)'; ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(px + 8, py + 20 + i * 16);
      ctx.quadraticCurveTo(px + 24, py + 12 + i * 16, px + 38, py + 20 + i * 16);
      ctx.quadraticCurveTo(px + 50, py + 27 + i * 16, px + 62, py + 20 + i * 16);
      ctx.stroke();
    }
  } else if (terrain === '#') { // basalt pillar
    ctx.fillStyle = '#171016'; ctx.fillRect(px + 10, py + 6, 50, 58);
    ctx.fillStyle = '#4b3742'; ctx.fillRect(px + 10, py + 6, 50, 12);
    ctx.fillStyle = '#2e2129'; ctx.fillRect(px + 18, py + 24, 10, 34); ctx.fillRect(px + 40, py + 24, 10, 34);
  } else if (terrain === 'v') { // ember vent
    ctx.fillStyle = '#292524';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 60); ctx.lineTo(px + 35, py + 18); ctx.lineTo(px + 62, py + 60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 24, 11, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.ellipse(px + 35, py + 24, 5, 3, 0, 0, 7); ctx.fill();
  }
  const k = key(x, y);
  if (state.lava.has(k)) {
    const grad = ctx.createRadialGradient(px + 35, py + 35, 4, px + 35, py + 35, 48);
    grad.addColorStop(0, '#fde68a'); grad.addColorStop(0.45, '#f97316'); grad.addColorStop(1, '#b91c1c');
    ctx.fillStyle = grad; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 3; i++) {
      const bx = px + 16 + ((i * 29 + x * 13) % 40);
      const by = py + 18 + ((i * 19 + Math.floor(t * 2) * 7 + y * 11) % 36);
      ctx.beginPath(); ctx.arc(bx, by, 3 + (i % 2) * 2, 0, 7); ctx.fill();
    }
  } else if (state.cracks.has(k)) {
    ctx.strokeStyle = `rgba(249,115,22,${0.75 + Math.sin(t * 5) * 0.25})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 40); ctx.lineTo(px + 26, py + 30); ctx.lineTo(px + 38, py + 44); ctx.lineTo(px + 60, py + 26);
    ctx.moveTo(px + 26, py + 30); ctx.lineTo(px + 34, py + 12);
    ctx.moveTo(px + 38, py + 44); ctx.lineTo(px + 44, py + 62);
    ctx.stroke();
    text(ctx, 'LAVA→', px + TILE / 2, py + 12, 12, '#fdba74', 'center', 900);
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, (n >> 16) + amt), g = Math.min(255, ((n >> 8) & 255) + amt), b = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

function drawTelegraph(ctx, px, py, damage, t) {
  ctx.save();
  ctx.beginPath(); ctx.rect(px + 2, py + 2, TILE - 4, TILE - 4); ctx.clip();
  ctx.fillStyle = 'rgba(220,38,38,0.30)';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = `rgba(248,113,113,${0.8 + Math.sin(t * 6) * 0.2})`;
  ctx.lineWidth = 5;
  for (let i = -2; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(px + i * 22, py + TILE);
    ctx.lineTo(px + i * 22 + TILE * 0.7, py);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 3;
  ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
  // Damage badge: what standing here costs.
  rr(ctx, px + TILE - 30, py + 4, 26, 22, 6);
  ctx.fillStyle = '#991b1b'; ctx.fill();
  ctx.strokeStyle = '#fecaca'; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, `!${damage}`, px + TILE - 17, py + 15, 14, '#ffffff', 'center', 900);
}

function drawUnit(ctx, state, u, t) {
  const [px, py] = tileXY(u.x, u.y);
  const cx = px + TILE / 2 + (u.lungeX || 0) * TILE;
  const cy = py + TILE / 2 - 4 + (u.lungeY || 0) * TILE + Math.sin(t * 3 + u.id) * 1.6;
  const hero = u.kind === 'hero';
  const sel = state.selectedId === u.id && state.phase === 'player';
  // Shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(cx, py + 56, 24, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = hero ? '#2dd4bf' : '#f43f5e';
  ctx.lineWidth = sel ? 5 : 3;
  ctx.beginPath(); ctx.ellipse(cx, py + 56, 26, 8, 0, 0, 7); ctx.stroke();
  if (sel) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
    ctx.strokeRect(px + 3, py + 3, TILE - 6, TILE - 6);
    text(ctx, '▼', cx, py - 2, 18, '#ffffff', 'center', 900);
  }
  drawFigure(ctx, u, cx, cy, ['brute', 'tyrant', 'golem'].includes(u.classId) ? 1.18 : 1);
  if (u.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${u.flash * 0.55})`;
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.fill();
  }
  // HP bar
  const bw = 52, bx = px + 9, by = py + 58;
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 9);
  ctx.fillStyle = hero ? '#2dd4bf' : '#fb7185';
  ctx.fillRect(bx, by, bw * Math.max(0, u.hp / u.maxHp), 7);
  if (u.shield > 0) { ctx.fillStyle = '#7dd3fc'; ctx.fillRect(bx, by - 5, Math.min(bw, u.shield * 6), 4); }
  // Name pill
  ctx.font = '900 11px system-ui, sans-serif';
  const label = SHORT[u.classId] + (u.rooted ? ' ⛓' : '') + (hero && u.acted ? ' ✓' : '');
  const w = ctx.measureText(label).width + 10;
  rr(ctx, cx - w / 2, py + 1, w, 16, 7);
  ctx.fillStyle = hero ? 'rgba(4,47,46,0.92)' : 'rgba(76,5,25,0.92)'; ctx.fill();
  ctx.strokeStyle = hero ? '#2dd4bf' : '#fb7185'; ctx.lineWidth = 1.2; ctx.stroke();
  text(ctx, label, cx, py + 9, 11, '#ffffff', 'center', 900);
  text(ctx, `${u.hp}`, px + 11, py + 24, 15, '#ffffff', 'center', 900);
}

// Distinct vector silhouettes per class — no two classes share an outline.
export function drawFigure(ctx, u, cx, cy, s = 1) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,6,8,0.85)'; ctx.lineJoin = 'round';
  const c = u.color, d = u.dark;
  const body = (path, fill) => { ctx.beginPath(); path(); ctx.fillStyle = fill; ctx.fill(); ctx.stroke(); };
  switch (u.classId) {
    case 'knight': // broad shield + plume + sword
      body(() => { ctx.moveTo(-17, -8); ctx.lineTo(10, -8); ctx.lineTo(10, 16); ctx.lineTo(-4, 27); ctx.lineTo(-17, 16); ctx.closePath(); }, c);
      body(() => { ctx.arc(-3, -17, 10, 0, 7); }, '#fde8d7');
      ctx.fillStyle = '#f97316'; ctx.fillRect(-6, -34, 7, 12);
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(13, 14); ctx.lineTo(25, -16); ctx.stroke();
      ctx.fillStyle = d; ctx.fillRect(-13, -2, 14, 5);
      break;
    case 'archer': // hooded triangle + big bow
      body(() => { ctx.moveTo(0, -27); ctx.lineTo(16, 24); ctx.lineTo(-16, 24); ctx.closePath(); }, c);
      body(() => { ctx.arc(0, -13, 9, 0, 7); }, '#fde8d7');
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(17, 0, 22, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(24, -21); ctx.lineTo(24, 21); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(27, 0); ctx.stroke();
      break;
    case 'mage': // tall hat + staff orb
      body(() => { ctx.moveTo(-14, 25); ctx.lineTo(0, -8); ctx.lineTo(14, 25); ctx.closePath(); }, c);
      body(() => { ctx.moveTo(-15, -14); ctx.lineTo(15, -14); ctx.lineTo(3, -38); ctx.closePath(); }, d);
      body(() => { ctx.arc(0, -7, 8, 0, 7); }, '#fde8d7');
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(16, 25); ctx.lineTo(20, -18); ctx.stroke();
      ctx.fillStyle = '#fb923c'; ctx.beginPath(); ctx.arc(20, -23, 7, 0, 7); ctx.fill(); ctx.stroke();
      break;
    case 'warden': // round tank + nozzle + hose
      body(() => { ctx.arc(0, 4, 19, 0, 7); }, c);
      body(() => { ctx.arc(0, -19, 9, 0, 7); }, '#fde8d7');
      ctx.fillStyle = d; ctx.fillRect(-19, -26, 38, 7);
      ctx.strokeStyle = '#bae6fd'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(14, 8); ctx.quadraticCurveTo(27, 2, 25, -14); ctx.stroke();
      ctx.fillStyle = '#e0f2fe'; ctx.beginPath(); ctx.arc(25, -17, 5, 0, 7); ctx.fill();
      ctx.fillStyle = '#0369a1'; ctx.fillRect(-11, 0, 22, 6);
      break;
    case 'imp': // small horned triangle
      body(() => { ctx.moveTo(0, -14); ctx.lineTo(15, 22); ctx.lineTo(-15, 22); ctx.closePath(); }, c);
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.moveTo(-11, -12); ctx.lineTo(-19, -26); ctx.lineTo(-4, -18); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(11, -12); ctx.lineTo(19, -26); ctx.lineTo(4, -18); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-5, -4, 3.4, 0, 7); ctx.arc(5, -4, 3.4, 0, 7); ctx.fill();
      break;
    case 'spitter': // bulbous sac + snout
      body(() => { ctx.arc(-3, 6, 19, 0, 7); }, c);
      body(() => { ctx.arc(8, -15, 11, 0, 7); }, d);
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(17, -13, 5, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(253,230,138,0.9)';
      ctx.beginPath(); ctx.arc(-9, 2, 5, 0, 7); ctx.arc(2, 13, 4, 0, 7); ctx.fill();
      break;
    case 'brute': // huge shoulders, tiny head, fists
      body(() => { ctx.moveTo(-24, 25); ctx.lineTo(-22, -12); ctx.lineTo(22, -12); ctx.lineTo(24, 25); ctx.closePath(); }, c);
      body(() => { ctx.arc(0, -19, 9, 0, 7); }, d);
      ctx.fillStyle = d;
      ctx.beginPath(); ctx.arc(-26, 12, 9, 0, 7); ctx.arc(26, 12, 9, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-14, -6); ctx.lineTo(-4, 8); ctx.lineTo(-12, 18); ctx.stroke();
      break;
    case 'wraith': // tattered cloak, floating
      body(() => {
        ctx.moveTo(0, -28); ctx.lineTo(16, 8); ctx.lineTo(9, 24); ctx.lineTo(2, 12);
        ctx.lineTo(-4, 26); ctx.lineTo(-10, 12); ctx.lineTo(-16, 22); ctx.closePath();
      }, c);
      ctx.fillStyle = '#1f1025'; ctx.beginPath(); ctx.arc(0, -14, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(-3.5, -14, 2.2, 0, 7); ctx.arc(3.5, -14, 2.2, 0, 7); ctx.fill();
      break;
    case 'sniper': // slim hood + long rifle + scope glint
      body(() => { ctx.moveTo(0, -24); ctx.lineTo(13, 24); ctx.lineTo(-13, 24); ctx.closePath(); }, c);
      body(() => { ctx.arc(0, -12, 8, 0, 7); }, '#451a03');
      ctx.strokeStyle = '#292524'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-6, 10); ctx.lineTo(28, -18); ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.beginPath(); ctx.arc(10, -6, 3.4, 0, 7); ctx.fill();
      ctx.fillStyle = d; ctx.fillRect(-13, 14, 26, 6);
      break;
    case 'golem': // blocky stone slabs + glowing core crack
      body(() => { ctx.moveTo(-20, 26); ctx.lineTo(-20, -14); ctx.lineTo(20, -14); ctx.lineTo(20, 26); ctx.closePath(); }, c);
      body(() => { ctx.rect(-11, -27, 22, 15); }, d);
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(0, 4, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(0, 4, 3.4, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(20,16,14,0.8)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-20, 2); ctx.lineTo(20, 2); ctx.moveTo(0, -14); ctx.lineTo(0, -4); ctx.stroke();
      break;
    case 'tyrant': // furnace crown boss
      body(() => { ctx.moveTo(-23, 26); ctx.lineTo(-19, -10); ctx.lineTo(19, -10); ctx.lineTo(23, 26); ctx.closePath(); }, c);
      ctx.fillStyle = '#451a03';
      ctx.beginPath(); ctx.arc(0, 8, 12, 0, 7); ctx.fill();
      ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(0, 8, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(0, 8, 4, 0, 7); ctx.fill();
      ctx.fillStyle = '#fbbf24';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 9 - 4, -12); ctx.lineTo(i * 9, -30 - (2 - Math.abs(i)) * 4); ctx.lineTo(i * 9 + 4, -12); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      break;
    default:
      body(() => { ctx.arc(0, 0, 18, 0, 7); }, c);
  }
  ctx.restore();
}

function drawPanel(ctx, state, t) {
  const x = PANEL_X;
  // Turn order strip
  text(ctx, 'TURN ORDER', x, 94, 15, '#fcd9b8', 'left', 900);
  text(ctx, state.phase === 'player' ? '— your move' : state.phase === 'enemy' ? '— enemy phase' : '', x + 118, 94, 14, '#d6c7bd', 'left', 700);
  const order = turnOrder(state);
  const step = order.length > 1 ? Math.min(46, (PANEL_W - 44) / (order.length - 1)) : 46;
  order.forEach((u, i) => {
    const cx = x + 22 + i * step, cy = 130;
    const active = (u.kind === 'hero') === (state.phase === 'player');
    rr(ctx, cx - 21, cy - 24, 42, 52, 8);
    ctx.fillStyle = active ? 'rgba(45,212,191,0.16)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = state.selectedId === u.id ? '#ffffff' : u.kind === 'hero' ? '#2dd4bf' : '#f43f5e';
    ctx.lineWidth = state.selectedId === u.id ? 3 : 1.6; ctx.stroke();
    drawFigure(ctx, u, cx, cy - 2, 0.52);
    text(ctx, `${u.hp}`, cx, cy + 20, 12, '#ffffff', 'center', 900);
    if (u.kind === 'hero' && u.acted) text(ctx, '✓', cx + 14, cy - 17, 14, '#6ee7b7', 'center', 900);
    if (u.telegraph) text(ctx, '!', cx + 14, cy - 17, 15, '#f87171', 'center', 900);
  });

  // Selected hero card
  const unit = selected(state);
  rr(ctx, x, 166, PANEL_W, 102, 12);
  ctx.fillStyle = 'rgba(20,12,16,0.92)'; ctx.fill();
  ctx.strokeStyle = unit ? unit.color : '#57534e'; ctx.lineWidth = 2.5; ctx.stroke();
  if (unit) {
    drawFigure(ctx, unit, x + 52, 220, 1.05);
    text(ctx, unit.name.toUpperCase(), x + 104, 188, 24, '#ffffff', 'left', 900);
    text(ctx, `HP ${unit.hp}/${unit.maxHp}${unit.shield ? '  +' + unit.shield + ' shield' : ''}   MOVE ${unit.move}   RANGE ${unit.range}   DMG ${unit.damage}`,
      x + 104, 214, 16, '#fcd9b8', 'left', 800);
    const ability = HERO_CLASSES[unit.classId].ability;
    wrap(ctx, `${ability.name}: ${ability.text}`, x + 104, 238, PANEL_W - 118, 14.5, '#e7ddd3', 19, 600);
    // HP bar
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x + 104, 226, 300, 5);
    ctx.fillStyle = '#2dd4bf'; ctx.fillRect(x + 104, 226, 300 * unit.hp / unit.maxHp, 5);
  }

  drawButton(ctx, BUTTONS.ability, unit ? `${HERO_CLASSES[unit.classId].ability.name}${unit.cooldown ? ' (' + unit.cooldown + ')' : ''} [Q]` : 'Ability',
    state.mode === 'ability' ? '#6d28d9' : '#3b2d4d', unit && !unit.acted && !unit.cooldown);
  drawButton(ctx, BUTTONS.wait, 'Wait [W]', '#292524', unit && !unit.acted);
  drawButton(ctx, BUTTONS.undo, 'Undo [U]', '#292524', !!state.undo);

  drawPreview(ctx, state);
  drawForecast(ctx, state);

  // Battle log
  text(ctx, 'BATTLE LOG', x, 500, 14, '#fcd9b8', 'left', 900);
  state.log.slice(0, 4).forEach((line, i) => {
    wrap(ctx, '· ' + line, x, 520 + i * 19, PANEL_W, 14, i === 0 ? '#fff7ed' : '#cbbcb0', 17, 600);
  });

  const allActed = heroes(state).every((h) => h.acted);
  drawButton(ctx, BUTTONS.endTurn,
    state.phase === 'player' ? 'END TURN ▸  [Space]' : state.phase === 'relic' ? 'CHOOSE A RELIC ▸' : state.phase === 'enemy' ? 'ENEMY PHASE…' : '—',
    allActed && state.phase === 'player' ? '#b45309' : '#7c2d12', state.phase === 'player', 24);
}

function drawButton(ctx, rect, label, fill, enabled = true, size = 17) {
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fillStyle = enabled ? fill : '#1c1917';
  ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2, size, enabled ? '#ffffff' : '#78716c', 'center', 900);
}

function drawPreview(ctx, state) {
  const x = PANEL_X, y = 338;
  rr(ctx, x, y, PANEL_W, 84, 12);
  ctx.fillStyle = 'rgba(12,20,28,0.94)'; ctx.fill();
  ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'TARGET PREVIEW', x + 14, y + 18, 14, '#7dd3fc', 'left', 900);
  const unit = selected(state);
  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  if (unit && hoverUnit && hoverUnit.kind === 'enemy' && state.phase === 'player') {
    const p = previewAttack(state.map, unit, hoverUnit, unit.damage, state.relics.includes('lens') ? 10 : 0);
    const reachable = inRange(state.map, unit, hoverUnit.x, hoverUnit.y);
    text(ctx, `${unit.name} → ${hoverUnit.name}:  ${p.hit}% to hit · ${p.damage} damage${p.kills ? ' · KILLS!' : ''}`,
      x + 14, y + 44, 17, p.kills ? '#fde68a' : '#ffffff', 'left', 900);
    text(ctx, reachable ? (p.notes.length ? p.notes.join(' · ') : 'clean shot — click to attack') : `out of range ${unit.range} — move closer first`,
      x + 14, y + 66, 14.5, '#bae6fd', 'left', 700);
  } else if (hoverUnit) {
    const cls = hoverUnit.kind === 'hero' ? HERO_CLASSES[hoverUnit.classId] : ENEMY_CLASSES[hoverUnit.classId];
    text(ctx, `${hoverUnit.name} — HP ${hoverUnit.hp}/${hoverUnit.maxHp} · move ${hoverUnit.move} · range ${hoverUnit.range} · dmg ${hoverUnit.damage}`,
      x + 14, y + 44, 16, '#ffffff', 'left', 900);
    text(ctx, hoverUnit.telegraph ? `Telegraphing ${hoverUnit.telegraph.label} for ${hoverUnit.telegraph.damage} — push, root or kill it!` : cls.blurb,
      x + 14, y + 66, 14.5, hoverUnit.telegraph ? '#fca5a5' : '#bae6fd', 'left', 700);
  } else if (state.hover) {
    const terrain = terrainAt(state.map, state.hover.x, state.hover.y);
    const names = { '.': 'Basalt — plain ground', a: 'Ash drift — defender gets −25% to be hit', '^': 'Obsidian rise — attacker +10% to hit, move cost 2', '~': 'Coolant — lava can never spread here', '#': 'Basalt pillar — blocks movement and shots', v: 'Ember vent — seeds lava cracks' };
    const k = key(state.hover.x, state.hover.y);
    const extra = state.lava.has(k) ? ' · LAVA: burns for 4' : state.cracks.has(k) ? ' · CRACKED: lava next phase!' : '';
    text(ctx, names[terrain] + extra, x + 14, y + 46, 15.5, '#ffffff', 'left', 800);
    text(ctx, unit && !unit.acted ? 'Cyan tiles = move · click an enemy in range to attack' : 'Select a hero (click or Tab)',
      x + 14, y + 68, 14.5, '#bae6fd', 'left', 700);
  } else {
    text(ctx, 'Hover an enemy to preview hit chance and damage.', x + 14, y + 48, 15.5, '#ffffff', 'left', 800);
  }
}

function drawForecast(ctx, state) {
  const x = PANEL_X, y = 432;
  rr(ctx, x, y, PANEL_W, 56, 12);
  ctx.fillStyle = 'rgba(67,20,7,0.92)'; ctx.fill();
  ctx.strokeStyle = '#f97316'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, `🌋 LAVA TIDE ${lavaTide(state)} — rises every 3 turns`, x + 14, y + 17, 15, '#fdba74', 'left', 900);
  text(ctx, `${state.cracks.size} cracked tiles melt next phase · shove foes into lava +4`,
    x + 14, y + 40, 14.5, '#ffedd5', 'left', 700);
  if (state.relics.length) {
    text(ctx, 'Relics: ' + state.relics.join(', '), x + PANEL_W - 14, y + 17, 13, '#fde68a', 'right', 800);
  }
}

function drawHintBar(ctx, state) {
  rr(ctx, 24, 658, VIEW_W - 48, 46, 10);
  ctx.fillStyle = 'rgba(12,9,12,0.94)'; ctx.fill();
  ctx.strokeStyle = '#7c4a2d'; ctx.lineWidth = 1.6; ctx.stroke();
  const legend = [
    ['#2dd4bf', 'cyan = move'], ['#ef4444', 'red !N = telegraphed hit'],
    ['#f97316', 'cracked = lava next'], ['#38bdf8', 'blue = coolant'],
  ];
  let lx = 44;
  for (const [color, label] of legend) {
    ctx.fillStyle = color; ctx.fillRect(lx, 674, 16, 16);
    text(ctx, label, lx + 22, 682, 14.5, '#f5ede4', 'left', 700);
    lx += 34 + label.length * 7.6;
  }
  text(ctx, `Tab hero · Q ability · Space end · H help · M ${isMuted() ? 'unmute' : 'mute'}`,
    VIEW_W - 44, 682, 14.5, '#d6c7bd', 'right', 700);
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const age = state.time - p.born;
    if (age > p.life) continue;
    const px = BOARD_X + (p.x + p.vx * age) * TILE;
    const py = BOARD_Y + (p.y + p.vy * age + age * age * 2.2) * TILE;
    ctx.globalAlpha = 1 - age / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(px, py, 3.4, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    const age = state.time - f.born;
    if (age > 1.5) continue;
    const [px, py] = tileXY(f.x, f.y);
    ctx.globalAlpha = Math.max(0, 1 - age / 1.5);
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    const yy = py + 18 - age * 34;
    ctx.strokeText(f.text, px + TILE / 2, yy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, px + TILE / 2, yy);
  }
  ctx.globalAlpha = 1;
}

function drawRelicChoice(ctx, state) {
  ctx.fillStyle = 'rgba(8,4,8,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'MAP CLEARED!', VIEW_W / 2, 190, 52, '#fde68a', 'center', 900);
  text(ctx, `Score ${score(state)} · heroes keep their wounds · choose 1 relic for map ${state.mapIndex + 2} of 5`,
    VIEW_W / 2, 238, 19, '#fff7ed', 'center', 800);
  state.relicChoices.forEach((relic, i) => {
    const card = RELIC_CARDS[i];
    rr(ctx, card.x, card.y, card.w, card.h, 16);
    ctx.fillStyle = '#241016'; ctx.fill();
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, ['◆', '⬢', '✦'][i], card.x + card.w / 2, card.y + 44, 40, '#fbbf24', 'center', 900);
    text(ctx, relic.name.toUpperCase(), card.x + card.w / 2, card.y + 92, 23, '#ffffff', 'center', 900);
    wrap(ctx, relic.text, card.x + 26, card.y + 126, card.w - 52, 16, '#fcd9b8', 22, 700);
    text(ctx, `press ${i + 1} or click`, card.x + card.w / 2, card.y + card.h - 20, 13, '#d6c7bd', 'center', 700);
  });
}

function drawEndScreen(ctx, state) {
  ctx.fillStyle = 'rgba(8,4,8,0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = state.phase === 'victory';
  text(ctx, state.banner || '', VIEW_W / 2, 250, 58, won ? '#fde68a' : '#fda4af', 'center', 900);
  text(ctx, won ? 'The Kiln Tyrant cools. The grid holds — for now.' : 'Every hero fell to telegraph, claw or lava.',
    VIEW_W / 2, 306, 21, '#fff7ed', 'center', 800);
  text(ctx, `Final score ${score(state)} · ${state.kills} enemies down · ${state.turnsTotal} turns · relics ${state.relics.length}`,
    VIEW_W / 2, 346, 19, '#fcd9b8', 'center', 800);
  text(ctx, `Heroes standing: ${heroes(state).map((h) => `${h.name} ${h.hp}HP`).join(' · ') || 'none'}`,
    VIEW_W / 2, 382, 17, '#e7ddd3', 'center', 700);
  drawButton(ctx, RESTART_BUTTON, 'PLAY AGAIN [R]', '#b45309', true, 22);
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,4,8,0.86)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  rr(ctx, 240, 90, 800, 540, 18);
  ctx.fillStyle = '#1c1116'; ctx.fill();
  ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 3; ctx.stroke();
  text(ctx, 'HOW TO PLAY — EMBERFALL GRID', VIEW_W / 2, 140, 32, '#fdba74', 'center', 900);
  const lines = [
    'Each hero: move once (cyan tiles), then attack or use an ability [Q].',
    'Red striped tiles are enemy attacks that fire when you End Turn.',
    'Dodge them, push the enemy (its telegraph shifts), root it, or kill it.',
    'Cracked tiles become lava next phase; new cracks are forecast on the board.',
    'Lava burns for 4. Coolant channels block lava spread forever.',
    'Ash drifts give cover (−25% to be hit); obsidian rises give +10% to hit.',
    'Hover any enemy for the exact hit chance, damage and kill preview.',
    'Clear 5 maps, draft 1 of 12 relics after each, drop the Kiln Tyrant.',
    'Lava Tide rises every 3 turns. Shoving a foe into lava deals +4 at once.',
    '',
    'Mouse: select / move / attack.  Tab: next hero.  Arrows+Enter: cursor play.',
    'Q ability · W wait · U undo move · Space end turn · M mute · R restart · H help',
  ];
  lines.forEach((line, i) => text(ctx, line, VIEW_W / 2, 196 + i * 36, 19, '#fff7ed', 'center', 700));
  text(ctx, 'press H to close', VIEW_W / 2, 596, 15, '#d6c7bd', 'center', 700);
}
