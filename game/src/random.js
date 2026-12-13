// Deterministic seeded RNG (mulberry32). Same seed = same battle, so
// screenshots, tests and replays agree byte for byte.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(n) { return Math.floor(this.next() * n); },
    pick(list) { return list[this.int(list.length)]; },
    chance(pct) { return this.next() * 100 < pct; },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = this.int(i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}

export function seedFromQuery(search) {
  const params = new URLSearchParams(search || '');
  const seed = Number(params.get('seed'));
  return Number.isInteger(seed) && seed > 0 ? seed : 20261214;
}
