// Emberfall Grid core state and turn flow.
// Player phase: move + one action per hero, in any order.
// End Turn: enemy telegraphs fire on their fixed tiles, cracked ground
// becomes lava, new cracks are forecast, enemies advance and telegraph
// again. Everything the player must dodge is shown a full turn ahead.

import { HERO_CLASSES, RELICS, LAVA_DAMAGE, key, manhattan } from './config.js';
import { MAPS } from './maps.js';
import { makeUnit, resetUnitIds, alive, isHero } from './units.js';
import { reachableTiles, inRange, previewAttack, telegraphTiles, shiftTiles, crossTiles, pushDestination, forecastCracks, unitAt } from './rules.js';
import { makeRng } from './random.js';
import { sfx } from './audio.js';

export function newCampaign(seed) {
  resetUnitIds();
  const state = {
    seed, rng: makeRng(seed),
    mapIndex: 0, map: null, turn: 1, phase: 'player',
    units: [], lava: new Set(), cracks: new Set(),
    selectedId: null, mode: 'move', hover: null,
    log: [], floaters: [], particles: [], shake: 0, time: 0, lock: 0,
    relics: [], bonuses: { hp: 0, move: 0, range: 0, damage: 0 },
    relicChoices: [], kills: 0, turnsTotal: 0, undo: null,
    banner: null, heroHpCarry: null,
  };
  startMap(state, 0);
  return state;
}

export const heroes = (s) => s.units.filter((u) => isHero(u) && alive(u));
export const enemies = (s) => s.units.filter((u) => !isHero(u) && alive(u));
export const selected = (s) => s.units.find((u) => u.id === s.selectedId && alive(u)) || null;
export const turnOrder = (s) => s.units.filter(alive).slice().sort((a, b) => b.speed - a.speed);

export function startMap(state, index) {
  state.mapIndex = index;
  state.map = MAPS[index];
  state.turn = 1;
  state.phase = 'player';
  state.lava = new Set(state.map.lava.map(([x, y]) => key(x, y)));
  state.cracks = new Set();
  state.units = [
    ...state.map.heroes.map(([c, x, y]) => makeUnit('hero', c, x, y, state.bonuses)),
    ...state.map.enemies.map(([c, x, y]) => makeUnit('enemy', c, x, y)),
  ];
  if (state.heroHpCarry) {
    for (const h of heroes(state)) {
      const carry = state.heroHpCarry[h.classId];
      if (carry) h.hp = Math.min(h.maxHp, Math.max(1, carry));
    }
  }
  if (state.relics.includes('aegis')) for (const h of heroes(state)) h.shield += 3;
  state.log = [state.map.objective, 'Red stripes = enemy attack next phase. Cracked tiles become lava.'];
  state.floaters = []; state.particles = []; state.undo = null; state.banner = null;
  for (const e of enemies(state)) setTelegraph(state, e);
  forecastNextCracks(state);
  selectUnit(state, heroes(state)[0]);
}

export function selectUnit(state, unit) {
  if (!unit) return;
  state.selectedId = unit.id;
  state.mode = 'move';
  sfx.select();
}

function log(state, text) {
  state.log.unshift(text);
  state.log = state.log.slice(0, 6);
}

export function floater(state, x, y, text, color = '#fff') {
  state.floaters.push({ x, y, text, color, born: state.time });
}

function burst(state, x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x: x + 0.5, y: y + 0.5,
      vx: (state.rng.next() - 0.5) * 3.2, vy: (state.rng.next() - 0.7) * 3.2,
      born: state.time, life: 0.5 + state.rng.next() * 0.5, color,
    });
  }
}

export function applyDamage(state, target, amount, sourceLabel) {
  if (!alive(target) || amount <= 0) return 0;
  const absorbed = Math.min(target.shield, amount);
  target.shield -= absorbed;
  const dealt = amount - absorbed;
  target.hp -= dealt;
  target.flash = 1;
  floater(state, target.x, target.y, absorbed ? `-${dealt} (${absorbed} shield)` : `-${dealt}`, isHero(target) ? '#fda4af' : '#fde68a');
  burst(state, target.x, target.y, isHero(target) ? '#fb7185' : '#fbbf24', 12);
  if (target.hp <= 0) {
    target.hp = 0;
    target.telegraph = null;
    floater(state, target.x, target.y - 0.4, 'DOWN!', '#fff');
    log(state, `${target.name} is down${sourceLabel ? ' — ' + sourceLabel : ''}.`);
    if (!isHero(target)) state.kills++;
  }
  return dealt;
}

export function pushUnit(state, unit, dx, dy) {
  const dest = pushDestination(state.map, state.units, unit, dx, dy);
  if (!dest) {
    applyDamage(state, unit, 2, 'slammed into basalt');
    log(state, `${unit.name} slams into basalt (+2).`);
    return false;
  }
  unit.x = dest[0]; unit.y = dest[1];
  if (state.lava.has(key(dest[0], dest[1]))) {
    floater(state, dest[0], dest[1], 'INTO LAVA!', '#fdba74');
    applyDamage(state, unit, LAVA_DAMAGE, 'shoved into lava');
    log(state, `${unit.name} shoved INTO LAVA (+${LAVA_DAMAGE})!`);
  }
  if (unit.telegraph) {
    unit.telegraph.tiles = shiftTiles(unit.telegraph.tiles, dx, dy);
    log(state, `${unit.name} pushed — its telegraph shifts with it!`);
  }
  return true;
}

// --- telegraphs -----------------------------------------------------------

export function setTelegraph(state, enemy) {
  const targets = heroes(state);
  if (!targets.length) { enemy.telegraph = null; return; }
  const target = targets.slice().sort((a, b) =>
    manhattan(enemy.x, enemy.y, a.x, a.y) - manhattan(enemy.x, enemy.y, b.x, b.y))[0];
  const dist = manhattan(enemy.x, enemy.y, target.x, target.y);
  const reach = { imp: 2, spitter: 4, brute: 2, wraith: 3, sniper: 5, golem: 2, tyrant: 9 }[enemy.classId];
  if (dist > reach) { enemy.telegraph = null; return; }
  enemy.telegraph = {
    tiles: telegraphTiles(enemy, target),
    damage: enemy.damage,
    label: { imp: 'Stab', spitter: 'Spit', brute: 'Slam', wraith: 'Lance', sniper: 'Snipe', golem: 'Slam', tyrant: 'Eruption' }[enemy.classId],
  };
}

function executeTelegraphs(state) {
  const order = enemies(state).sort((a, b) => b.speed - a.speed);
  for (const enemy of order) {
    if (!alive(enemy) || !enemy.telegraph) continue;
    const { tiles, damage, label } = enemy.telegraph;
    enemy.telegraph = null;
    let hitAny = false;
    for (const [tx, ty] of tiles) {
      burst(state, tx, ty, '#f97316', 8);
      const victim = unitAt(state.units, tx, ty);
      if (victim && victim.id !== enemy.id) {
        hitAny = true;
        applyDamage(state, victim, damage, `${enemy.name} ${label}`);
        log(state, `${enemy.name} ${label} hits ${victim.name} for ${damage}.`);
      }
    }
    if (!hitAny) log(state, `${enemy.name} ${label} hits empty ground — dodged!`);
    if (label === 'Slam' || label === 'Eruption') { state.shake = Math.max(state.shake, 7); sfx.blast(); }
    else sfx.hit();
  }
}

// --- lava -----------------------------------------------------------------

// Lava Tide: the melt accelerates — one extra forecast crack every 3 turns
// (cap 6), so stalling visibly drowns the board. Coolant Flood holds it back.
export function lavaTide(state) {
  const base = Math.min(6, 3 + Math.floor((state.turn - 1) / 3) + Math.floor(state.mapIndex / 2));
  return Math.max(2, base - (state.relics.includes('flood') ? 1 : 0));
}

function forecastNextCracks(state) {
  for (const [x, y] of forecastCracks(state.map, state.lava, state.cracks, heroes(state), state.rng, lavaTide(state))) {
    state.cracks.add(key(x, y));
  }
}

export function spreadLava(state) {
  const oldLava = new Set(state.lava); // snapshot: newly melted tiles burn once, below
  let spread = 0;
  for (const k of state.cracks) {
    state.lava.add(k);
    spread++;
    const [x, y] = k.split(',').map(Number);
    burst(state, x, y, '#fb923c', 10);
    const victim = unitAt(state.units, x, y);
    if (victim) {
      applyDamage(state, victim, LAVA_DAMAGE, 'the floor melted');
      log(state, `Lava swallows ${victim.name} for ${LAVA_DAMAGE}!`);
    }
  }
  state.cracks = new Set();
  if (spread) { log(state, `Lava spreads to ${spread} cracked tile${spread > 1 ? 's' : ''}.`); sfx.lava(); state.shake = Math.max(state.shake, 4); }
  // Standing in old lava burns too — only the pre-spread snapshot, so a unit
  // on a just-melted crack is not burned a second time in the same phase.
  for (const u of state.units.filter(alive)) {
    if (oldLava.has(key(u.x, u.y))) applyDamage(state, u, LAVA_DAMAGE, 'standing in lava');
  }
  forecastNextCracks(state);
}

// --- hero actions ---------------------------------------------------------

export function moveRange(state, unit) {
  if (!unit || unit.moved || unit.acted) return new Map();
  return reachableTiles(state.map, state.units, state.lava, unit);
}

function afterAction(state, unit) {
  unit.acted = true;
  state.mode = 'move';
  state.undo = null;
  if (checkEnd(state)) return;
  const next = heroes(state).find((h) => !h.acted);
  if (next) selectUnit(state, next);
  else log(state, 'All heroes acted — press END TURN (Space).');
}

function rollAttack(state, attacker, defender, damage, label) {
  const preview = previewAttack(state.map, attacker, defender, damage, isHero(attacker) && state.relics.includes('lens') ? 10 : 0);
  attacker.lungeX = Math.sign(defender.x - attacker.x) * 0.25;
  attacker.lungeY = Math.sign(defender.y - attacker.y) * 0.25;
  if (state.rng.chance(preview.hit)) {
    applyDamage(state, defender, damage, label);
    log(state, `${attacker.name} ${label} hits ${defender.name} for ${damage} (${preview.hit}%).`);
    sfx.hit();
    return true;
  }
  floater(state, defender.x, defender.y, 'MISS', '#e2e8f0');
  log(state, `${attacker.name} misses ${defender.name} — ${preview.missReason} (${preview.hit}% to hit).`);
  sfx.miss();
  return false;
}

export function clickTile(state, x, y) {
  if (state.phase !== 'player' || state.lock > 0) return;
  const unit = selected(state);
  const clicked = unitAt(state.units, x, y);
  if (clicked && isHero(clicked) && state.mode !== 'ability') { selectUnit(state, clicked); return; }
  if (!unit || unit.acted) return;

  if (state.mode === 'ability') { useAbilityAt(state, unit, x, y); return; }

  if (clicked && !isHero(clicked)) {
    if (inRange(state.map, unit, x, y)) {
      const hit = rollAttack(state, unit, clicked, unit.damage, 'attacks');
      if (hit && unit.classId === 'warden' && alive(clicked)) {
        pushUnit(state, clicked, Math.sign(clicked.x - unit.x), Math.sign(clicked.y - unit.y));
      }
      afterAction(state, unit);
    } else {
      log(state, `${clicked.name} is out of ${unit.name}'s range ${unit.range}.`);
    }
    return;
  }

  const range = moveRange(state, unit);
  if (range.has(key(x, y))) {
    state.undo = { unitId: unit.id, x: unit.x, y: unit.y };
    unit.x = x; unit.y = y; unit.moved = true;
    if (state.lava.has(key(x, y))) log(state, `${unit.name} stands in lava — move off or burn for ${LAVA_DAMAGE}!`);
    else if (state.cracks.has(key(x, y))) log(state, `${unit.name} stands on cracked ground — lava next phase!`);
    sfx.move();
  }
}

export function undoMove(state) {
  const unit = selected(state);
  if (!unit || !state.undo || state.undo.unitId !== unit.id || unit.acted) return;
  unit.x = state.undo.x; unit.y = state.undo.y; unit.moved = false;
  state.undo = null;
  log(state, `${unit.name} takes the move back.`);
}

export function startAbility(state) {
  const unit = selected(state);
  if (!unit || unit.acted || state.phase !== 'player') return;
  const ability = HERO_CLASSES[unit.classId].ability;
  if (unit.cooldown > 0) { log(state, `${ability.name} recharges in ${unit.cooldown} turn(s).`); return; }
  if (unit.classId === 'knight') {
    // Cleave resolves immediately: every adjacent enemy, pushed outward.
    let hit = 0;
    for (const e of enemies(state)) {
      if (manhattan(unit.x, unit.y, e.x, e.y) === 1) {
        hit++;
        applyDamage(state, e, 4, 'Cleave');
        if (alive(e)) pushUnit(state, e, Math.sign(e.x - unit.x), Math.sign(e.y - unit.y));
      }
    }
    log(state, hit ? `Pyre Knight Cleaves ${hit} enem${hit > 1 ? 'ies' : 'y'}!` : 'Cleave swings at empty air.');
    unit.cooldown = Math.max(1, ability.cooldown - (state.relics.includes('swift') ? 1 : 0));
    sfx.blast(); state.shake = Math.max(state.shake, 5);
    afterAction(state, unit);
    return;
  }
  state.mode = state.mode === 'ability' ? 'move' : 'ability';
  if (state.mode === 'ability') log(state, `${ability.name}: click a target tile.`);
}

function useAbilityAt(state, unit, x, y) {
  const ability = HERO_CLASSES[unit.classId].ability;
  const target = unitAt(state.units, x, y);
  if (unit.classId === 'archer') {
    if (!target || isHero(target) || !inRange(state.map, unit, x, y, 3 + (state.bonuses.range || 0))) {
      log(state, 'Pin Shot needs an enemy within range 3.'); return;
    }
    if (rollAttack(state, unit, target, 3, 'Pin Shot') && alive(target)) {
      target.rooted = true;
      floater(state, target.x, target.y - 0.4, 'ROOTED', '#7dd3fc');
      log(state, `${target.name} is rooted — it cannot advance next phase.`);
    }
  } else if (unit.classId === 'mage') {
    if (manhattan(unit.x, unit.y, x, y) > 2 + (state.bonuses.range || 0)) {
      log(state, 'Ember Burst reaches range 2.'); return;
    }
    for (const [tx, ty] of crossTiles(x, y)) burst(state, tx, ty, '#c4b5fd', 10);
    for (const e of enemies(state)) {
      if (crossTiles(x, y).some(([tx, ty]) => tx === e.x && ty === e.y)) {
        applyDamage(state, e, 3, 'Ember Burst');
        if (alive(e)) pushUnit(state, e, Math.sign(e.x - x) || 1, Math.sign(e.y - y));
      }
    }
    log(state, 'Cinder Mage Ember Bursts the cross!');
    sfx.blast(); state.shake = Math.max(state.shake, 5);
  } else if (unit.classId === 'warden') {
    if (manhattan(unit.x, unit.y, x, y) > 2 + (state.bonuses.range || 0)) {
      log(state, 'Quench reaches range 2.'); return;
    }
    let cooled = 0;
    for (const [tx, ty] of crossTiles(x, y)) {
      if (state.lava.delete(key(tx, ty))) cooled++;
      if (state.cracks.delete(key(tx, ty))) cooled++;
      burst(state, tx, ty, '#6ee7b7', 8);
    }
    if (target && isHero(target)) {
      const shield = 4 + (state.relics.includes('tanks') ? 2 : 0);
      target.shield += shield;
      floater(state, target.x, target.y - 0.4, `+${shield} SHIELD`, '#6ee7b7');
    }
    log(state, `Quench cools ${cooled} tile${cooled === 1 ? '' : 's'}${target && isHero(target) ? ' and shields ' + target.name : ''}.`);
    sfx.quench();
  }
  unit.cooldown = Math.max(1, ability.cooldown - (unit.classId === 'warden' && state.relics.includes('tanks') ? 1 : 0) - (state.relics.includes('swift') ? 1 : 0));
  afterAction(state, unit);
}

export function waitUnit(state) {
  const unit = selected(state);
  if (!unit || unit.acted || state.phase !== 'player') return;
  log(state, `${unit.name} holds position.`);
  afterAction(state, unit);
}

// --- enemy phase ----------------------------------------------------------

function enemyAdvance(state, enemy) {
  if (enemy.rooted) { enemy.rooted = false; return; }
  const targets = heroes(state);
  if (!targets.length) return;
  const options = reachableTiles(state.map, state.units, state.lava, enemy);
  options.set(key(enemy.x, enemy.y), 0);
  let best = [enemy.x, enemy.y], bestScore = Infinity;
  for (const k of options.keys()) {
    const [x, y] = k.split(',').map(Number);
    const dist = Math.min(...targets.map((h) => manhattan(x, y, h.x, h.y)));
    let score = dist * 10;
    if (state.lava.has(k)) score += 60;
    if (state.cracks.has(k)) score += 25;
    if (state.map.rows[y][x] === 'a') score -= 3; // ash cover
    if (dist <= enemy.range) score -= 6; // in striking distance
    if (score < bestScore) { bestScore = score; best = [x, y]; }
  }
  enemy.x = best[0]; enemy.y = best[1];
}

export function endTurn(state) {
  if (state.phase !== 'player' || state.lock > 0) return;
  state.phase = 'enemy';
  state.lock = 0.9;
  state.turnsTotal++;
  log(state, `— Enemy phase, turn ${state.turn} —`);
  executeTelegraphs(state);
  if (checkEnd(state)) return;
  spreadLava(state);
  if (checkEnd(state)) return;
  for (const enemy of enemies(state).sort((a, b) => b.speed - a.speed)) {
    enemyAdvance(state, enemy);
    setTelegraph(state, enemy);
  }
  state.turn++;
  state.phase = 'player';
  for (const h of heroes(state)) {
    h.moved = false; h.acted = false;
    h.cooldown = Math.max(0, h.cooldown - 1);
    if (state.relics.includes('heart') && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + 2);
      floater(state, h.x, h.y - 0.4, '+2', '#6ee7b7');
    }
  }
  state.undo = null;
  const first = heroes(state)[0];
  if (first) selectUnit(state, first);
  log(state, `Turn ${state.turn}: dodge the red stripes, mind the cracks.`);
}

// --- campaign flow --------------------------------------------------------

export function checkEnd(state) {
  if (state.phase === 'relic' || state.phase === 'victory' || state.phase === 'defeat') return true;
  if (!heroes(state).length) {
    state.phase = 'defeat';
    state.banner = 'THE GRID GOES DARK';
    sfx.lose();
    return true;
  }
  if (!enemies(state).length) {
    // Wounds carry between maps; a fallen hero returns at 1 HP, not full.
    state.heroHpCarry = Object.fromEntries(
      state.units.filter(isHero).map((h) => [h.classId, Math.max(state.relics.includes('phoenix') ? 6 : 1, h.hp)]),
    );
    if (state.mapIndex >= MAPS.length - 1) {
      state.phase = 'victory';
      state.banner = 'EMBERFALL HELD!';
      sfx.win();
    } else {
      state.phase = 'relic';
      state.banner = 'MAP CLEARED!';
      const pool = RELICS.filter((r) => !state.relics.includes(r.id));
      state.relicChoices = state.rng.shuffle(pool).slice(0, 3);
      sfx.win();
    }
    return true;
  }
  return false;
}

export function chooseRelic(state, index) {
  if (state.phase !== 'relic') return;
  const relic = state.relicChoices[index];
  if (!relic) return;
  state.relics.push(relic.id);
  if (relic.id === 'boots') state.bonuses.move += 1;
  if (relic.id === 'plating') {
    state.bonuses.hp += 4;
    for (const c of Object.keys(state.heroHpCarry || {})) state.heroHpCarry[c] += 4;
  }
  if (relic.id === 'string') state.bonuses.range += 1;
  if (relic.id === 'edge') state.bonuses.damage += 1;
  log(state, `Relic taken: ${relic.name}.`);
  startMap(state, state.mapIndex + 1);
}

export function score(state) {
  const hpLeft = heroes(state).reduce((sum, h) => sum + h.hp, 0);
  return state.kills * (state.relics.includes('greed') ? 150 : 100) + hpLeft * 5 + state.relics.length * 150 - state.turnsTotal * 10;
}
