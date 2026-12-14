// Deterministic staged scenes for screenshots (?shot=cover|telegraph|boss|victory).
// Each scene is a real reachable game state, arranged so the four frames show
// the whole loop: move range + preview, telegraphs + lava forecast, the boss
// map, and a cleared map with its relic draft.

import { key } from './config.js';
import { RELICS } from './config.js';
import { startMap, selectUnit } from './game.js';

const byClass = (state, classId, nth = 0) => state.units.filter((u) => u.classId === classId)[nth];
function place(state, classId, x, y, hp, nth = 0) {
  const u = byClass(state, classId, nth);
  u.x = x; u.y = y;
  if (hp !== undefined) u.hp = hp;
  return u;
}
function telegraph(unit, tiles, label) {
  unit.telegraph = { tiles, damage: unit.damage, label };
}

export function applyShot(state, shot) {
  state.time = 10;
  if (shot === 'cover') {
    state.turn = 3; state.turnsTotal = 2; state.kills = 1;
    place(state, 'knight', 4, 4, 15);
    const archer = place(state, 'archer', 3, 5, 12);
    place(state, 'mage', 2, 6, 9);
    place(state, 'warden', 3, 3, 13);
    const brute = place(state, 'brute', 6, 5, 13);
    place(state, 'imp', 6, 1, 8, 0);
    place(state, 'spitter', 8, 2, 9);
    place(state, 'wraith', 7, 6, 9);
    place(state, 'imp', 9, 7, 0, 1); // already down
    telegraph(brute, [[5, 5], [6, 5], [4, 5], [5, 4], [5, 6]], 'Slam');
    telegraph(byClass(state, 'spitter'), [[3, 5]], 'Spit');
    telegraph(byClass(state, 'wraith'), [[6, 6], [5, 6]], 'Lance');
    telegraph(byClass(state, 'imp', 0), [[5, 1]], 'Stab');
    state.lava.add(key(7, 3));
    state.cracks = new Set([key(5, 3), key(6, 2), key(6, 4)]);
    selectUnit(state, archer);
    state.hover = { x: 6, y: 5 };
    state.log = [
      'Ash Archer lines up the Magma Brute — preview says it can drop.',
      'Spitter telegraphs the Archer tile: shoot, then step off!',
      'Lava Tide 3: cracked tiles melt next phase — shove foes in!',
    ];
  } else if (shot === 'telegraph') {
    startMap(state, 1);
    state.time = 10;
    state.turn = 4; state.turnsTotal = 9; state.kills = 6; state.relics = ['boots'];
    place(state, 'knight', 4, 4, 14);
    place(state, 'archer', 2, 6, 10);
    const mage = place(state, 'mage', 5, 6, 11);
    place(state, 'warden', 3, 3, 12);
    const brute = place(state, 'brute', 6, 5, 16);
    place(state, 'wraith', 6, 2, 7);
    place(state, 'spitter', 8, 2, 9, 0);
    place(state, 'imp', 6, 6, 5, 0);
    place(state, 'spitter', 9, 5, 9, 1);
    place(state, 'imp', 8, 7, 8, 1);
    telegraph(brute, [[5, 5], [6, 5], [4, 5], [5, 4], [5, 6]], 'Slam');
    telegraph(byClass(state, 'wraith'), [[5, 2], [4, 2]], 'Lance');
    telegraph(byClass(state, 'spitter', 0), [[5, 6]], 'Spit');
    telegraph(byClass(state, 'imp', 0), [[5, 6]], 'Stab');
    state.lava.add(key(6, 3)); state.lava.add(key(6, 4));
    state.cracks = new Set([key(5, 3), key(7, 4), key(8, 3)]);
    selectUnit(state, mage);
    state.mode = 'ability';
    state.hover = { x: 6, y: 5 };
    state.log = [
      'Ember Burst cross preview: blast the Brute and Imp, push both.',
      'Coolant channel blocks lava — the west bank stays safe.',
      'Mage stands in the Spitter telegraph: burst, then move!',
    ];
  } else if (shot === 'boss') {
    startMap(state, 4);
    state.time = 10;
    state.turn = 2; state.turnsTotal = 21; state.kills = 24; state.relics = ['boots', 'edge', 'lens'];
    place(state, 'knight', 4, 5, 16);
    const archer = place(state, 'archer', 3, 5, 11);
    place(state, 'mage', 6, 6, 10);
    place(state, 'warden', 5, 5, 14);
    const tyrant = place(state, 'tyrant', 4, 3, 27);
    place(state, 'imp', 2, 3, 8, 0);
    place(state, 'spitter', 7, 3, 9);
    place(state, 'wraith', 7, 4, 9);
    place(state, 'imp', 1, 5, 6, 1);
    telegraph(tyrant, [[2, 6], [3, 6], [4, 6], [5, 6], [6, 6]], 'Eruption');
    telegraph(byClass(state, 'wraith'), [[6, 4], [5, 4]], 'Lance');
    telegraph(byClass(state, 'spitter'), [[6, 6]], 'Spit');
    telegraph(byClass(state, 'imp', 0), [[2, 4]], 'Stab');
    const sniper = place(state, 'sniper', 8, 5, 8);
    telegraph(sniper, [[3, 5]], 'Snipe');
    state.lava.add(key(3, 2)); state.lava.add(key(6, 2)); state.lava.add(key(4, 4));
    state.cracks = new Set([key(3, 3), key(5, 3), key(5, 4)]);
    selectUnit(state, archer);
    state.hover = { x: 4, y: 3 };
    state.log = [
      'Kiln Tyrant telegraphs an eruption row — clear row 6!',
      'Push the Tyrant and its whole eruption row shifts.',
      'Quench Warden can cool the cracked throne tiles.',
    ];
  } else if (shot === 'victory') {
    state.turn = 6; state.turnsTotal = 6; state.kills = 5;
    place(state, 'knight', 5, 4, 13);
    place(state, 'archer', 3, 5, 10);
    place(state, 'mage', 4, 6, 8);
    place(state, 'warden', 4, 3, 12);
    for (const e of state.units.filter((u) => u.kind === 'enemy')) { e.hp = 0; e.telegraph = null; }
    state.lava.add(key(7, 3)); state.lava.add(key(6, 4));
    state.cracks = new Set([key(5, 3)]);
    state.phase = 'relic';
    state.banner = 'MAP CLEARED!';
    state.relicChoices = [RELICS[6], RELICS[8], RELICS[9]]; // Ember Sigil / Surveyor Lens / Phoenix Feather
    state.log = ['Caldera Steps cleared in 6 turns.', 'Choose 1 of 12 relics for the Shattered Causeway.'];
  }
  return state;
}
