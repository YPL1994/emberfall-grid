// Node test suite: pure rules + a full simulated campaign turn.
// Run: node tests/rules.test.mjs
import assert from 'node:assert';
import { MAPS } from '../game/src/maps.js';
import { reachableTiles, previewAttack, telegraphTiles, shiftTiles, forecastCracks, hasLineOfSight } from '../game/src/rules.js';
import { makeUnit } from '../game/src/units.js';
import { makeRng } from '../game/src/random.js';
import { newCampaign, endTurn, clickTile, heroes, enemies, selectUnit, checkEnd, spreadLava, startMap, lavaTide, pushUnit } from '../game/src/game.js';
import { key, LAVA_DAMAGE, ENEMY_CLASSES, RELICS } from '../game/src/config.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

check('every map is 10x8 with valid spawns', () => {
  for (const map of MAPS) {
    assert.equal(map.rows.length, 8);
    for (const row of map.rows) assert.equal(row.length, 10);
    for (const [, x, y] of [...map.heroes, ...map.enemies]) {
      assert.ok(!'#v'.includes(map.rows[y][x]), `${map.id} spawn on wall/vent`);
    }
  }
});

check('movement flood fill respects walls, costs and occupancy', () => {
  const map = MAPS[0];
  const knight = makeUnit('hero', 'knight', 1, 3);
  const blocker = makeUnit('enemy', 'imp', 2, 3);
  const reach = reachableTiles(map, [knight, blocker], new Set(), knight);
  assert.ok(!reach.has(key(2, 3)), 'occupied tile blocked');
  assert.ok(!reach.has(key(1, 3)), 'start tile excluded');
  assert.ok(reach.size > 8, 'knight has real options');
  for (const k of reach.keys()) {
    const [x, y] = k.split(',').map(Number);
    assert.ok(!'#v'.includes(map.rows[y][x]));
  }
});

check('damage preview names cover and high ground', () => {
  const map = MAPS[0];
  const archer = makeUnit('hero', 'archer', 2, 2); // obsidian rise at (2,1)? use explicit below
  archer.x = 2; archer.y = 1;
  const imp = makeUnit('enemy', 'imp', 4, 2); // ash drift
  const p = previewAttack(map, archer, imp);
  assert.ok(p.notes.some((n) => n.includes('ash cover')));
  assert.ok(p.notes.some((n) => n.includes('high ground')));
  assert.equal(p.hit, 85 - 25 + 10);
  imp.hp = 3;
  assert.ok(previewAttack(map, archer, imp).kills);
});

check('line of sight blocked by pillars only', () => {
  const map = MAPS[0];
  assert.equal(hasLineOfSight(map, 6, 1, 8, 1), false); // pillar at (7,1)
  assert.equal(hasLineOfSight(map, 0, 0, 3, 0), true);
});

check('telegraph geometry per class and push shifting', () => {
  const brute = makeUnit('enemy', 'brute', 6, 5);
  const hero = makeUnit('hero', 'knight', 4, 5);
  const tiles = telegraphTiles(brute, hero);
  assert.equal(tiles.length, 5);
  assert.ok(tiles.some(([x, y]) => x === 5 && y === 5));
  const shifted = shiftTiles(tiles, 1, 0);
  assert.ok(shifted.some(([x, y]) => x === 6 && y === 5));
  const tyrant = makeUnit('enemy', 'tyrant', 4, 3);
  assert.equal(telegraphTiles(tyrant, hero).length, 5);
});

check('lava forecast never cracks coolant, walls or vents', () => {
  const map = MAPS[1];
  const lava = new Set([key(7, 3), key(8, 4), key(5, 3)]);
  const heroList = [makeUnit('hero', 'knight', 2, 4)];
  for (let seed = 1; seed <= 40; seed++) {
    const cracks = forecastCracks(map, lava, new Set(), heroList, makeRng(seed), 3);
    for (const [x, y] of cracks) assert.ok(!'~#v'.includes(map.rows[y][x]), `crack on ${map.rows[y][x]}`);
  }
});

check('seeded RNG is deterministic', () => {
  const a = makeRng(42), b = makeRng(42);
  for (let i = 0; i < 20; i++) assert.equal(a.next(), b.next());
});

check('full turn: move, attack, end turn resolves telegraphs and lava', () => {
  const state = newCampaign(20261214);
  assert.equal(heroes(state).length, 4);
  assert.equal(enemies(state).length, 5);
  assert.ok(state.cracks.size > 0, 'lava forecast shown from turn 1');
  const knight = heroes(state).find((h) => h.classId === 'knight');
  selectUnit(state, knight);
  clickTile(state, 3, 3); // move east
  assert.equal(knight.x, 3);
  const cracksBefore = new Set(state.cracks);
  endTurn(state);
  assert.equal(state.turn, 2);
  assert.equal(state.phase, 'player');
  for (const k of cracksBefore) assert.ok(state.lava.has(k), 'cracks became lava');
  assert.ok(state.cracks.size > 0, 'new cracks forecast');
  assert.ok(enemies(state).some((e) => e.telegraph) || enemies(state).length === 0);
});

check('campaign can be won by clearing enemies (relic draft opens)', () => {
  const state = newCampaign(7);
  for (const e of enemies(state)) e.hp = 0;
  assert.ok(checkEnd(state));
  assert.equal(state.phase, 'relic');
  assert.equal(state.relicChoices.length, 3);
});

check('lava burns exactly once: crack tile and old lava both deal LAVA_DAMAGE', () => {
  const state = newCampaign(11);
  const [onCrack, onOldLava] = heroes(state);
  state.lava = new Set([key(0, 0)]);
  state.cracks = new Set([key(1, 0)]);
  onCrack.x = 1; onCrack.y = 0; onCrack.shield = 0;
  onOldLava.x = 0; onOldLava.y = 0; onOldLava.shield = 0;
  const crackHp = onCrack.hp, oldHp = onOldLava.hp;
  spreadLava(state);
  assert.equal(onCrack.hp, crackHp - LAVA_DAMAGE, 'just-melted crack burns once, not twice');
  assert.equal(onOldLava.hp, oldHp - LAVA_DAMAGE, 'standing in old lava burns once');
  assert.ok(state.lava.has(key(1, 0)), 'crack became lava');
});

check('fallen hero carries 1 HP into the next map, not full HP', () => {
  const state = newCampaign(13);
  const fallen = heroes(state)[0];
  fallen.hp = 0;
  for (const e of enemies(state)) e.hp = 0;
  assert.ok(checkEnd(state));
  assert.equal(state.heroHpCarry[fallen.classId], 1);
  startMap(state, 1);
  const revived = heroes(state).find((h) => h.classId === fallen.classId);
  assert.equal(revived.hp, 1, 'wounds carry: fallen hero returns at 1 HP');
});

check('v2 content: 5 maps, 7 enemy kinds, 12 relics, all spawns unique', () => {
  assert.equal(MAPS.length, 5);
  assert.equal(Object.keys(ENEMY_CLASSES).length, 7);
  assert.equal(RELICS.length, 12);
  for (const map of MAPS) {
    const tiles = [...map.heroes, ...map.enemies].map(([, x, y]) => key(x, y));
    assert.equal(new Set(tiles).size, tiles.length, `${map.id} overlapping spawns`);
  }
});

check('sniper marks the hero tile, golem slams a cross with armor', () => {
  const hero = makeUnit('hero', 'archer', 3, 5);
  assert.deepEqual(telegraphTiles(makeUnit('enemy', 'sniper', 8, 5), hero), [[3, 5]]);
  const golem = makeUnit('enemy', 'golem', 6, 5);
  assert.equal(golem.shield, 3);
  assert.equal(telegraphTiles(golem, hero).length, 5);
});

check('lava tide rises every 3 turns and Coolant Flood holds it back', () => {
  const state = newCampaign(21);
  assert.equal(lavaTide(state), 3);
  state.turn = 4; assert.equal(lavaTide(state), 4);
  state.turn = 10; assert.equal(lavaTide(state), 6);
  state.relics = ['flood']; assert.equal(lavaTide(state), 5);
});

check('shoving a foe into lava deals LAVA_DAMAGE at once', () => {
  const state = newCampaign(23);
  const imp = enemies(state)[0];
  imp.x = 5; imp.y = 3; imp.shield = 0;
  state.lava = new Set([key(6, 3)]);
  const hp = imp.hp;
  assert.ok(pushUnit(state, imp, 1, 0));
  assert.equal(imp.hp, hp - LAVA_DAMAGE);
});

check('phoenix feather revives at 6 HP and aegis shields at map start', () => {
  const state = newCampaign(29);
  state.relics = ['phoenix', 'aegis'];
  heroes(state)[0].hp = 0;
  for (const e of enemies(state)) e.hp = 0;
  assert.ok(checkEnd(state));
  startMap(state, 1);
  assert.equal(heroes(state)[0].hp, 6);
  assert.ok(heroes(state).every((h) => h.shield >= 3));
});

console.log(`\n${passed} tests passed`);
