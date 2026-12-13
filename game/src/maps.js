// The three hand-built maps. Terrain legend:
//   . basalt   a ash drift (cover)   ^ obsidian rise (high ground)
//   ~ coolant channel (blocks lava)  # basalt pillar (wall)   v ember vent
// Lava starts on `lava` tiles; vents seed the first cracks.

export const MAPS = [
  {
    id: 'caldera',
    name: 'Map 1 · Caldera Steps',
    objective: 'Defeat every enemy. Dodge the red telegraphs!',
    rows: [
      '....a.....',
      '..^....#..',
      '....aa....',
      '.#...v....',
      '....aa..^.',
      '..a....#..',
      '....^.....',
      '.a......a.',
    ],
    lava: [[6, 3]],
    heroes: [['knight', 2, 3], ['archer', 0, 5], ['mage', 1, 6], ['warden', 0, 2]],
    enemies: [['imp', 6, 1], ['spitter', 8, 3], ['brute', 6, 5], ['imp', 8, 6], ['wraith', 6, 6]],
  },
  {
    id: 'causeway',
    name: 'Map 2 · Shattered Causeway',
    objective: 'Cross the coolant channel. Lava cannot cross water!',
    rows: [
      '....~..a..',
      '.a..~..#..',
      '..^.~.....',
      '....~..v..',
      '..#.....^.',
      '....~..a..',
      '.a..~.....',
      '....~..#..',
    ],
    lava: [[7, 3], [8, 4]],
    heroes: [['knight', 3, 4], ['archer', 0, 6], ['mage', 1, 2], ['warden', 0, 4]],
    enemies: [['wraith', 6, 1], ['spitter', 8, 2], ['brute', 6, 5], ['imp', 8, 6], ['spitter', 9, 5], ['imp', 6, 7]],
  },
  {
    id: 'kiln',
    name: 'Map 3 · The Kiln Throne',
    objective: 'Bring down the Kiln Tyrant before the floor melts!',
    rows: [
      '..a....a..',
      '.^..##..^.',
      '....vv....',
      '.a......a.',
      '....aa....',
      '..#....#..',
      '.^..~~..^.',
      '....~~....',
    ],
    lava: [[4, 1], [5, 1]],
    heroes: [['knight', 4, 6], ['archer', 2, 7], ['mage', 7, 7], ['warden', 5, 6]],
    enemies: [['tyrant', 4, 3], ['imp', 2, 2], ['spitter', 7, 2], ['wraith', 8, 4], ['imp', 1, 4]],
  },
];

export function terrainAt(map, x, y) {
  return map.rows[y][x];
}
