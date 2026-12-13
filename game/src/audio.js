// Procedural WebAudio blips — no audio files, nothing to download.
// Created lazily on first user gesture; M toggles mute.

let ctx = null;
let muted = false;

export function toggleMute() { muted = !muted; return muted; }
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(330, 0.09, 'triangle', 0.05, 120),
  hit: () => { tone(180, 0.14, 'square', 0.07, -90); tone(90, 0.18, 'sine', 0.1, -40); },
  miss: () => tone(520, 0.12, 'sine', 0.05, 260),
  blast: () => { tone(120, 0.3, 'sawtooth', 0.08, -70); tone(60, 0.35, 'sine', 0.12, -25); },
  quench: () => tone(880, 0.22, 'sine', 0.06, -420),
  lava: () => tone(75, 0.4, 'sawtooth', 0.06, 45),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.22, 'triangle', 0.08), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.26, 'triangle', 0.08), i * 160)),
};
