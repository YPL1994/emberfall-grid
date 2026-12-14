// Pure tactics rules: movement flood-fill, line of sight, damage preview,
// telegraph geometry and lava spread. No DOM, no state mutation — the node
// test suite imports this file directly.

import { COLS, ROWS, TERRAIN, key, inBoard, manhattan } from './config.js';
import { terrainAt } from './maps.js';

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Dijkstra flood fill from a unit: every tile it can end its move on, with
// the cheapest cost. Walls and vents block; lava is enterable at cost 2
// (and burns at end of turn); other units block passage and landing.
export function reachableTiles(map, units, lava, unit) {
  const occupied = new Set(units.filter((u) => u.hp > 0 && u.id !== unit.id).map((u) => key(u.x, u.y)));
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const queue = [[unit.x, unit.y, 0]];
  while (queue.length) {
    queue.sort((a, b) => a[2] - b[2]);
    const [x, y, c] = queue.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (!inBoard(nx, ny) || occupied.has(key(nx, ny))) continue;
      const terrain = TERRAIN[terrainAt(map, nx, ny)];
      let step = terrain.moveCost;
      if (lava.has(key(nx, ny))) step = 2;
      if (!Number.isFinite(step)) continue;
      const total = c + step;
      if (total > unit.move) continue;
      if (total < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), total);
        queue.push([nx, ny, total]);
      }
    }
  }
  cost.delete(key(unit.x, unit.y));
  return cost;
}

// Bresenham line of sight: basalt pillars block ranged attacks.
export function hasLineOfSight(map, ax, ay, bx, by) {
  let x = ax, y = ay;
  const dx = Math.abs(bx - ax), dy = Math.abs(by - ay);
  const sx = ax < bx ? 1 : -1, sy = ay < by ? 1 : -1;
  let err = dx - dy;
  while (x !== bx || y !== by) {
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== bx || y !== by) && terrainAt(map, x, y) === '#') return false;
  }
  return true;
}

export function inRange(map, attacker, tx, ty, range = attacker.range) {
  if (manhattan(attacker.x, attacker.y, tx, ty) > range) return false;
  if (range > 1 && !hasLineOfSight(map, attacker.x, attacker.y, tx, ty)) return false;
  return true;
}

// The exact preview the UI shows before you commit: hit chance with every
// modifier named, damage, and whether it kills.
export function previewAttack(map, attacker, defender, damage = attacker.damage, hitBonus = 0) {
  const notes = [];
  let hit = (attacker.range > 1 ? 85 : 92) + hitBonus;
  if (hitBonus) notes.push(`Surveyor Lens +${hitBonus}%`);
  const defTerrain = TERRAIN[terrainAt(map, defender.x, defender.y)];
  const atkTerrain = TERRAIN[terrainAt(map, attacker.x, attacker.y)];
  if (defTerrain.cover) { hit -= defTerrain.cover; notes.push('ash cover −25%'); }
  if (atkTerrain.high) { hit += 10; notes.push('high ground +10%'); }
  if (defTerrain.high && !atkTerrain.high) { hit -= 10; notes.push('target uphill −10%'); }
  hit = Math.max(30, Math.min(98, hit));
  const effective = Math.max(0, damage - (defender.shield || 0));
  return {
    hit, damage, effective,
    kills: effective >= defender.hp,
    notes,
    missReason: defTerrain.cover ? 'ash cover' : 'a sidestep',
  };
}

// Telegraph geometry per enemy class, aimed at a hero's current tile.
// The tiles are fixed once shown: move, push the enemy, or kill it.
export function telegraphTiles(enemy, target) {
  const { x, y } = enemy;
  switch (enemy.classId) {
    case 'imp': {
      const dx = Math.sign(target.x - x), dy = Math.sign(target.y - y);
      const tx = Math.abs(target.x - x) >= Math.abs(target.y - y) ? x + dx : x;
      const ty = tx === x ? y + (dy || 1) : y;
      return [[tx, ty]];
    }
    case 'spitter':
    case 'sniper':
      return [[target.x, target.y]];
    case 'brute':
    case 'golem': {
      const cx = x + Math.sign(target.x - x), cy = y + Math.sign(target.y - y);
      return [[cx, cy], [cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    }
    case 'wraith': {
      const dx = Math.sign(target.x - x), dy = Math.sign(target.y - y);
      if (Math.abs(target.x - x) >= Math.abs(target.y - y)) return [[x + dx, y], [x + dx * 2, y]];
      return [[x, y + dy], [x, y + dy * 2]];
    }
    case 'tyrant': {
      const row = target.y;
      const tiles = [];
      for (let tx = Math.max(0, x - 2); tx <= Math.min(COLS - 1, x + 2); tx++) tiles.push([tx, row]);
      return tiles;
    }
    default:
      return [[target.x, target.y]];
  }
}

export function shiftTiles(tiles, dx, dy) {
  return tiles.map(([x, y]) => [x + dx, y + dy]).filter(([x, y]) => inBoard(x, y));
}

export function crossTiles(cx, cy) {
  return [[cx, cy], [cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]
    .filter(([x, y]) => inBoard(x, y));
}

// Where a pushed unit lands, or null if the push is blocked (wall, vent,
// another unit, board edge). Blocked pushes deal +2 collision damage.
export function pushDestination(map, units, unit, dx, dy) {
  const nx = unit.x + dx, ny = unit.y + dy;
  if (!inBoard(nx, ny)) return null;
  if (!Number.isFinite(TERRAIN[terrainAt(map, nx, ny)].moveCost)) return null;
  if (unitAt(units, nx, ny)) return null;
  return [nx, ny];
}

// Lava spread forecast: cracks form beside lava and vents, never on
// coolant, walls or vents. Weighted toward the nearest hero so the floor
// visibly hunts the party; the chosen tiles are shown a full turn ahead.
export function forecastCracks(map, lava, cracks, heroes, rng, count = 3) {
  const sources = [...lava].map((k) => k.split(',').map(Number));
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (terrainAt(map, x, y) === 'v') sources.push([x, y]);
  }
  const candidates = new Map();
  for (const [sx, sy] of sources) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = sx + dx, y = sy + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(map, x, y);
      if (t === '~' || t === '#' || t === 'v') continue;
      const k = key(x, y);
      if (lava.has(k) || cracks.has(k)) continue;
      const nearest = Math.min(...heroes.map((h) => manhattan(x, y, h.x, h.y)), 99);
      candidates.set(k, 12 - nearest + rng.next() * 4);
    }
  }
  return [...candidates.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([k]) => k.split(',').map(Number));
}
