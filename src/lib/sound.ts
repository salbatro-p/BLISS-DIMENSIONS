/** Procedural Web Audio sound effects — no audio files shipped.
 * v2.1 soundscape touches re-expressed from the owner's
 * All-Micro-Details-World harvest (docs/ALL_WORLD_HARVEST.md #3):
 * surface footsteps, material-pitch pickup, and a quiet two-tone
 * denied cue that never plays a reward. Recipes only — no Godot
 * code or audio assets copied. */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType, gain = 0.12) {
  const audio = ac();
  if (!audio) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = audio.currentTime + start;
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + dur);
}

function noiseBurst(dur: number, filterFreq: number, gain = 0.05) {
  const audio = ac();
  if (!audio) return;
  const len = Math.max(1, Math.floor(audio.sampleRate * dur));
  const buffer = audio.createBuffer(1, len, audio.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic pseudo-noise (variant bank feel, no Math.random).
  let seed = 22222;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    data[i] = (seed / 1073741824 - 1) * (1 - i / len);
  }
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = audio.createGain();
  g.gain.setValueAtTime(gain, audio.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
  src.connect(filter).connect(g).connect(audio.destination);
  src.start();
}

export type FootSurface = 'earth' | 'shore' | 'wade' | 'stone';
const FOOTSTEP: Record<FootSurface, { freq: number; dur: number; gain: number }> = {
  earth: { freq: 420, dur: 0.09, gain: 0.035 },
  shore: { freq: 900, dur: 0.12, gain: 0.03 },
  wade: { freq: 1400, dur: 0.16, gain: 0.045 },
  stone: { freq: 2200, dur: 0.05, gain: 0.025 },
};
/** Material pickup pitch ladder (harvest: pitch tells the material). */
const MATERIAL_PITCH: Record<string, number> = {
  ember: 523, pearl: 659, crystal: 784, iron: 392,
  rune: 880, amber: 587, star: 1046, token: 988,
};

export const sfx = {
  footstep(surface: FootSurface) {
    const f = FOOTSTEP[surface];
    noiseBurst(f.dur, f.freq, f.gain);
  },
  pickup(material: string) {
    const base = MATERIAL_PITCH[material] ?? 660;
    tone(base, 0, 0.1, 'triangle', 0.07);
    tone(base * 1.5, 0.06, 0.14, 'sine', 0.06);
  },
  /** Quiet two-tone denied cue — never a reward sound. */
  denied() { tone(233, 0, 0.14, 'sine', 0.06); tone(196, 0.13, 0.2, 'sine', 0.06); },
  /** Exact-receipt chime for hit->receive toasts. */
  receipt() { tone(784, 0, 0.09, 'triangle', 0.07); tone(1175, 0.07, 0.16, 'sine', 0.06); },
  correct() { tone(660, 0, 0.12, 'sine'); tone(880, 0.09, 0.18, 'sine'); },
  wrong() { tone(180, 0, 0.25, 'sawtooth', 0.07); },
  combo(n: number) { tone(520 + n * 60, 0, 0.1, 'triangle'); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle')); },
  defeat() { [392, 330, 262].forEach((f, i) => tone(f, i * 0.18, 0.35, 'sine')); },
  tap() { tone(440, 0, 0.05, 'sine', 0.05); },
  cast(combo: number) {
    const base = 520 + Math.min(combo, 16) * 45;
    tone(base, 0, 0.1, 'triangle'); tone(base * 1.5, 0.05, 0.14, 'sine');
  },
  explosion() {
    tone(140, 0, 0.3, 'sawtooth', 0.1); tone(880, 0.03, 0.22, 'triangle', 0.09);
    tone(1320, 0.09, 0.26, 'sine', 0.08);
  },
  hurt() { tone(220, 0, 0.2, 'square', 0.06); tone(160, 0.1, 0.25, 'square', 0.06); },
  draft() { [660, 880, 1100].forEach((f, i) => tone(f, i * 0.07, 0.16, 'triangle')); },
};
