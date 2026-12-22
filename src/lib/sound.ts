/** Procedural Web Audio sound effects — no audio files shipped. */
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

export const sfx = {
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
