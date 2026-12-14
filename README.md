# EMBERFALL GRID — Turn-Based Tactics on a Melting Floor

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/YPL1994/emberfall-grid/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/YPL1994/emberfall-grid/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in plain static files. Four heroes —
**Pyre Knight, Ash Archer, Cinder Mage, Quench Warden** — fight across
**five hand-built maps** while the floor melts under them — and the
**Lava Tide rises**: one extra forecast crack every 3 turns, so stalling
drowns the board. Shoving an enemy into lava deals +4 at once. Every enemy
**telegraphs its attack a full turn ahead** (red striped tiles with the
damage number on them), and **lava spreads on a forecast**: cracked tiles
are shown before they melt, coolant channels block the spread forever.
No assets, no libraries, no network — every silhouette, sound and ember
is drawn and sounded in code.

## How to play

Each turn, every hero may **move once** (cyan tiles) and take **one action**:
attack, use an ability, or wait. Then press **END TURN** and watch the
telegraphs fire on their fixed tiles.

- **Dodge, push, root, or kill.** A pushed enemy's telegraph shifts with it;
  a rooted enemy cannot advance; a dead enemy never fires.
- **Hover any enemy** for the exact preview: hit chance with every modifier
  named (ash cover −25%, high ground +10%), damage, and whether it kills.
  Misses tell you why, in the battle log.
- **Mind the cracks.** Cracked tiles become lava next phase and burn for 4.
  The Quench Warden can cool lava and cracks back to safe ground.
- **Terrain matters:** ash drifts give cover, obsidian rises give high
  ground, basalt pillars block movement and shots, coolant stops lava.
- Clear a map and **draft 1 of 3 from 12 relics** (Ember Boots, Surveyor Lens,
  Phoenix Feather, Coolant Flood, …). Heroes keep their wounds between maps —
  a hero who fell returns at 1 HP, never full. Bring down the
  **Kiln Tyrant** on map 5 — it telegraphs a whole eruption row.

Seven enemy kinds: Cinder Imp (fast stab), Ash Spitter (spit at the tile you
stood on), Magma Brute (cross slam), Ember Wraith (2-tile lance), Sulfur
Sniper (marks your tile from range 4), Basalt Golem (armored cross slam),
and the Kiln Tyrant boss.

**Controls:** mouse select/move/attack · Tab next hero · Q ability ·
W wait · U undo move · Space end turn · arrows + Enter cursor play ·
H help · M mute · R restart after victory/defeat.

## Run it

```sh
node serve.ts        # serves game/ on http://localhost:8080
node tests/rules.test.mjs   # pure-rules + full-turn test suite
```

Outside the grader, `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
writes the dossier the judge reads.

## Structure

One job per file under `game/src/`: `config.js` (numbers and classes),
`maps.js` (the five maps), `units.js`, `rules.js` (pure movement, line of
sight, damage preview, telegraph geometry, lava forecast — unit-tested in
node), `game.js` (turn flow, abilities, enemy phase, relic draft),
`render.js` (canvas board, silhouettes, panel), `input.js`, `audio.js`
(procedural WebAudio), `shots.js` (deterministic screenshot scenes),
`random.js` (seeded RNG), `main.js` (boot and loop).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
