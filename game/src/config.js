// Emberfall Grid: shared constants, terrain table and class definitions.
// One job: the numbers every other module reads. No state lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const COLS = 10;
export const ROWS = 8;
export const TILE = 70;
export const BOARD_X = 24;
export const BOARD_Y = 84;
export const PANEL_X = 744;
export const PANEL_W = 512;

// Terrain: moveCost Infinity = impassable. cover = hit-chance penalty for a
// defender standing there. high = attacker bonus. lava/vent/crack are dynamic
// overlays tracked in state, not terrain.
export const TERRAIN = {
  '.': { name: 'Basalt', moveCost: 1, cover: 0, high: false },
  a: { name: 'Ash drift', moveCost: 1, cover: 25, high: false },
  '^': { name: 'Obsidian rise', moveCost: 2, cover: 0, high: true },
  '~': { name: 'Coolant channel', moveCost: 2, cover: 0, high: false },
  '#': { name: 'Basalt pillar', moveCost: Infinity, cover: 0, high: false },
  v: { name: 'Ember vent', moveCost: Infinity, cover: 0, high: false },
};

// Hero classes: distinct silhouette, move/range profile and one ability each.
export const HERO_CLASSES = {
  knight: {
    name: 'Pyre Knight', glyph: 'K', hp: 19, move: 4, range: 1, damage: 6, speed: 6,
    color: '#2dd4bf', dark: '#0f766e',
    ability: { name: 'Cleave', cooldown: 3, text: 'Hit every adjacent enemy for 4 and push them 1 tile.' },
    blurb: 'Front line. Shoves telegraphs out of line.',
  },
  archer: {
    name: 'Ash Archer', glyph: 'A', hp: 12, move: 4, range: 3, damage: 4, speed: 9,
    color: '#7dd3fc', dark: '#0369a1',
    ability: { name: 'Pin Shot', cooldown: 2, text: 'Range 3, damage 3, and the target is rooted next turn.' },
    blurb: 'Long reach. Pins brutes before they slam.',
  },
  mage: {
    name: 'Cinder Mage', glyph: 'M', hp: 11, move: 3, range: 2, damage: 4, speed: 7,
    color: '#c4b5fd', dark: '#6d28d9',
    ability: { name: 'Ember Burst', cooldown: 3, text: 'Cross blast at range 2: damage 3, pushes enemies 1 tile.' },
    blurb: 'Area denial. Blasts packs off cracked ground.',
  },
  warden: {
    name: 'Quench Warden', glyph: 'W', hp: 15, move: 4, range: 2, damage: 2, speed: 8,
    color: '#6ee7b7', dark: '#047857',
    ability: { name: 'Quench', cooldown: 2, text: 'Range 2: erase lava or cracks, shield an ally for 4.' },
    blurb: 'Firebreak. Cools lava and shields allies.',
  },
};

// Enemy classes: each telegraphs a fixed set of tiles a turn ahead.
export const ENEMY_CLASSES = {
  imp: {
    name: 'Cinder Imp', glyph: 'i', hp: 8, move: 4, range: 1, damage: 3, speed: 10,
    color: '#fb7185', dark: '#9f1239', telegraph: 'stab',
    blurb: 'Fast. Telegraphs one adjacent tile.',
  },
  spitter: {
    name: 'Ash Spitter', glyph: 's', hp: 9, move: 3, range: 3, damage: 3, speed: 5,
    color: '#f472b6', dark: '#9d174d', telegraph: 'spit',
    blurb: 'Ranged. Telegraphs the tile you stood on.',
  },
  brute: {
    name: 'Magma Brute', glyph: 'B', hp: 18, move: 3, range: 1, damage: 5, speed: 3,
    color: '#e879f9', dark: '#86198f', telegraph: 'slam',
    blurb: 'Slow. Telegraphs a cross slam for 5.',
  },
  wraith: {
    name: 'Ember Wraith', glyph: 'e', hp: 9, move: 5, range: 2, damage: 3, speed: 11,
    color: '#fda4af', dark: '#881337', telegraph: 'lance',
    blurb: 'Very fast. Telegraphs a 2-tile lance line.',
  },
  sniper: {
    name: 'Sulfur Sniper', glyph: 'S', hp: 8, move: 3, range: 4, damage: 4, speed: 6,
    color: '#facc15', dark: '#854d0e', telegraph: 'snipe',
    blurb: 'Long shot. Telegraphs your exact tile from range 4.',
  },
  golem: {
    name: 'Basalt Golem', glyph: 'G', hp: 24, move: 2, range: 1, damage: 4, speed: 2,
    color: '#a8a29e', dark: '#44403c', telegraph: 'slam',
    blurb: 'Armored (3 shield). Telegraphs a cross slam for 4.',
  },
  tyrant: {
    name: 'Kiln Tyrant', glyph: 'T', hp: 32, move: 2, range: 2, damage: 6, speed: 4,
    color: '#ff5d47', dark: '#7f1d1d', telegraph: 'eruption',
    blurb: 'Boss. Telegraphs a whole eruption row.',
  },
};

export const RELICS = [
  { id: 'boots', name: 'Ember Boots', text: '+1 move for every hero, every map.' },
  { id: 'plating', name: 'Basalt Plating', text: '+4 max HP and heal 4 for every hero.' },
  { id: 'string', name: 'Longbow String', text: '+1 range for Archer, Mage and Warden.' },
  { id: 'tanks', name: 'Coolant Tanks', text: 'Quench recharges 1 turn faster; shields +2.' },
  { id: 'edge', name: 'Obsidian Edge', text: '+1 damage on every hero attack.' },
  { id: 'heart', name: 'Cinder Heart', text: 'Heroes heal 2 at the start of each turn.' },
  { id: 'swift', name: 'Ember Sigil', text: 'Every hero ability recharges 1 turn faster.' },
  { id: 'aegis', name: 'Aegis Plate', text: 'Heroes start every map with 3 shield.' },
  { id: 'lens', name: 'Surveyor Lens', text: '+10% hit chance on every hero attack.' },
  { id: 'phoenix', name: 'Phoenix Feather', text: 'A fallen hero returns next map at 6 HP, not 1.' },
  { id: 'flood', name: 'Coolant Flood', text: 'Lava Tide forecasts 1 fewer crack each phase.' },
  { id: 'greed', name: 'Ember Greed', text: 'Each kill scores 150 instead of 100.' },
];

export const LAVA_DAMAGE = 4;
export const key = (x, y) => x + ',' + y;
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
