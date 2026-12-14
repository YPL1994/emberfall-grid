// Unit construction. A unit is a plain object; all mutation goes through
// game.js so the rules stay testable without a browser.

import { HERO_CLASSES, ENEMY_CLASSES } from './config.js';

let nextId = 1;

export function makeUnit(kind, classId, x, y, bonuses = {}) {
  const base = kind === 'hero' ? HERO_CLASSES[classId] : ENEMY_CLASSES[classId];
  const maxHp = base.hp + (kind === 'hero' ? (bonuses.hp || 0) : 0);
  return {
    id: nextId++,
    kind, classId, x, y,
    name: base.name, glyph: base.glyph,
    color: base.color, dark: base.dark,
    hp: maxHp, maxHp,
    move: base.move + (kind === 'hero' ? (bonuses.move || 0) : 0),
    range: base.range + (kind === 'hero' && base.range > 1 ? (bonuses.range || 0) : 0),
    damage: base.damage + (kind === 'hero' ? (bonuses.damage || 0) : 0),
    speed: base.speed,
    moved: false, acted: false, rooted: false,
    cooldown: 0, shield: classId === 'golem' ? 3 : 0, // golem armor
    telegraph: null, // enemies: {tiles:[[x,y]...], damage, label}
    lungeX: 0, lungeY: 0, flash: 0,
  };
}

export function resetUnitIds() { nextId = 1; }
export const alive = (u) => u.hp > 0;
export const isHero = (u) => u.kind === 'hero';
