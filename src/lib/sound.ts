/** Procedural Web Audio sound effects + v2.3 Kenney CC0 samples
 * (public/assets3d/audio/*.ogg, bundled offline). Samples decode
 * lazily on first use; until a sample is ready — or if decode
 * fails — the procedural recipe plays, so sound never waits on IO.
 * v2.1 soundscape touches re-expressed from the owner's
 * All-Micro-Details-World harvest (docs/ALL_WORLD_HARVEST.md #3):
 * surface footsteps, material-pitch pickup, and a quiet two-tone
 * denied cue that never plays a reward. Recipes only — no Godot
 * code or audio assets copied. */
let ctx: AudioContext | null = null;

/** Title-screen sound settings (persisted in store.settings). */
let soundOn = true;
let soundVolume = 0.8;
export function setSoundSettings(on: boolean, volume: number): void {
  soundOn = on;
  soundVolume = Math.min(1, Math.max(0, volume));
  // Music/ambience master follows mute+volume immediately; turning
  // sound back on restarts the current mode's loops.
  if (master) master.gain.value = soundOn ? soundVolume * 0.5 : 0;
  if (soundOn && soundVolume > 0 && musicMode !== 'off'
    && musicTimer === null) {
    const mode = musicMode;
    musicMode = 'off';
    setMusicMode(mode);
  }
  if (!soundOn && musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
    stopAmbience();
  }
}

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
  if (!soundOn || soundVolume <= 0) return;
  gain *= soundVolume;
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
  if (!soundOn || soundVolume <= 0) return;
  gain *= soundVolume;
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

// --- Kenney CC0 sample layer (v2.3) --------------------------------
const SAMPLE_FILES: Record<string, string> = {
  click: 'ui-click.ogg', confirm: 'ui-confirm.ogg',
  error: 'ui-error.ogg', back: 'ui-back.ogg', open: 'ui-open.ogg',
  close: 'ui-close.ogg', coins: 'coins.ogg', book: 'book-open.ogg',
  blade: 'draw-blade.ogg', jingle: 'jingle-pizzicato.ogg',
  hit: 'hit-light.ogg', bong: 'ui-bong.ogg',
};
const sampleBuffers = new Map<string, AudioBuffer>();
const sampleLoading = new Set<string>();
function preloadSample(name: string): void {
  if (sampleBuffers.has(name) || sampleLoading.has(name)) return;
  const file = SAMPLE_FILES[name];
  const audio = ac();
  if (!file || !audio || typeof fetch !== 'function') return;
  sampleLoading.add(name);
  const base = import.meta.env?.BASE_URL ?? '/';
  fetch(`${base}assets3d/audio/${file}`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('404'))))
    .then((buf) => audio.decodeAudioData(buf))
    .then((decoded) => { sampleBuffers.set(name, decoded); })
    .catch(() => { /* procedural fallback stays */ })
    .finally(() => sampleLoading.delete(name));
}
/** Play a decoded sample; returns false while loading/absent. */
function playSample(name: string, gain = 0.5): boolean {
  if (!soundOn || soundVolume <= 0) return true; // muted: handled
  preloadSample(name);
  const buffer = sampleBuffers.get(name);
  const audio = ac();
  if (!buffer || !audio) return false;
  const src = audio.createBufferSource();
  src.buffer = buffer;
  const g = audio.createGain();
  g.gain.value = gain * soundVolume;
  src.connect(g).connect(audio.destination);
  src.start();
  return true;
}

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
  denied() { if (!playSample('error', 0.35)) { tone(233, 0, 0.14, 'sine', 0.06); tone(196, 0.13, 0.2, 'sine', 0.06); } },
  /** Exact-receipt chime for hit->receive toasts. */
  receipt() { if (!playSample('coins', 0.4)) { tone(784, 0, 0.09, 'triangle', 0.07); tone(1175, 0.07, 0.16, 'sine', 0.06); } },
  correct() { playSample('confirm', 0.3); tone(660, 0, 0.12, 'sine'); tone(880, 0.09, 0.18, 'sine'); },
  wrong() { tone(180, 0, 0.25, 'sawtooth', 0.07); },
  combo(n: number) { tone(520 + n * 60, 0, 0.1, 'triangle'); },
  victory() { playSample('jingle', 0.45); [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle')); },
  defeat() { [392, 330, 262].forEach((f, i) => tone(f, i * 0.18, 0.35, 'sine')); },
  tap() { if (!playSample('click', 0.35)) tone(440, 0, 0.05, 'sine', 0.05); },
  cast(combo: number) {
    const base = 520 + Math.min(combo, 16) * 45;
    tone(base, 0, 0.1, 'triangle'); tone(base * 1.5, 0.05, 0.14, 'sine');
  },
  explosion() {
    tone(140, 0, 0.3, 'sawtooth', 0.1); tone(880, 0.03, 0.22, 'triangle', 0.09);
    tone(1320, 0.09, 0.26, 'sine', 0.08);
  },
  hurt() { if (!playSample('hit', 0.4)) { tone(220, 0, 0.2, 'square', 0.06); tone(160, 0.1, 0.25, 'square', 0.06); } },
  draft() { [660, 880, 1100].forEach((f, i) => tone(f, i * 0.07, 0.16, 'triangle')); },
};

// ------------------------------------------------------------------
// Procedural music + ambience (v2.3 Phase B): no audio assets.
// A slow generative pad (day = major, night = minor, encounter =
// tense pulse) plus wind/birds/crickets/rain ambience, all through
// one master gain so mute/volume settings govern everything.
// ------------------------------------------------------------------
export type MusicMode = 'off' | 'day' | 'night' | 'encounter' | 'title';
let musicMode: MusicMode = 'off';
let master: GainNode | null = null;
let musicTimer: number | null = null;
let step = 0;
let ambienceNodes: { stop: () => void }[] = [];

function masterGain(audio: AudioContext): GainNode {
  if (!master) {
    master = audio.createGain();
    master.connect(audio.destination);
  }
  master.gain.value = soundOn ? soundVolume * 0.5 : 0;
  return master;
}

const CHORDS: Record<Exclude<MusicMode, 'off'>, number[][]> = {
  // Warm exploration: C – G – Am – F (frequencies, Hz).
  day: [
    [261.6, 329.6, 392], [196, 246.9, 392],
    [220, 261.6, 329.6], [174.6, 220, 349.2],
  ],
  title: [
    [261.6, 329.6, 392, 523.3], [220, 261.6, 329.6],
    [174.6, 220, 349.2], [196, 293.7, 392],
  ],
  // Night: Am – F – C – E, lower and sparser.
  night: [
    [110, 164.8, 261.6], [87.3, 130.8, 220],
    [98, 146.8, 246.9], [82.4, 123.5, 207.7],
  ],
  // Encounter tension: low pulse + minor second shimmer.
  encounter: [
    [110, 116.5, 164.8], [98, 103.8, 146.8],
    [110, 116.5, 220], [87.3, 92.5, 130.8],
  ],
};

function padChord(audio: AudioContext, freqs: number[], dur: number) {
  const out = masterGain(audio);
  for (const freq of freqs) {
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const t0 = audio.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.045, t0 + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.1);
  }
  // Sparse melody pluck on top (pentatonic over the chord root).
  const root = freqs[0] as number;
  const scale = [2, 2.25, 2.67, 3, 4];
  const note = root * (scale[step % scale.length] as number);
  if (step % 2 === 0) {
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = note;
    const t0 = audio.currentTime + dur * 0.4;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
    osc.connect(g).connect(out);
    osc.start(t0);
    osc.stop(t0 + 1.5);
  }
}

function startAmbience(audio: AudioContext, mode: MusicMode) {
  stopAmbience();
  const out = masterGain(audio);
  // Wind: looping filtered noise, slow LFO on the filter.
  const len = audio.sampleRate * 2;
  const buffer = audio.createBuffer(1, len, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 987654;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    data[i] = seed / 1073741824 - 1;
  }
  const src = audio.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mode === 'encounter' ? 300 : 520;
  const g = audio.createGain();
  g.gain.value = mode === 'night' ? 0.016 : 0.022;
  const lfo = audio.createOscillator();
  const lfoGain = audio.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 160;
  lfo.connect(lfoGain).connect(filter.frequency);
  src.connect(filter).connect(g).connect(out);
  src.start();
  lfo.start();
  ambienceNodes.push({
    stop: () => { try { src.stop(); lfo.stop(); } catch { /* done */ } },
  });
  // Birds by day / crickets by night: tiny scheduled chirps.
  if (mode === 'day' || mode === 'title' || mode === 'night') {
    const chirp = () => {
      if (musicMode !== mode || !soundOn) return;
      const base = mode === 'night' ? 4200 : 2400 + (step % 5) * 220;
      tone(base, 0, 0.09, 'sine', 0.012);
      tone(base * 1.18, 0.12, 0.08, 'sine', 0.01);
    };
    const id = window.setInterval(chirp, mode === 'night' ? 2600 : 3400);
    ambienceNodes.push({ stop: () => window.clearInterval(id) });
  }
}
function stopAmbience() {
  for (const n of ambienceNodes) n.stop();
  ambienceNodes = [];
}

/**
 * Set the music/ambience mode. Safe before any user gesture: the
 * AudioContext resumes on the first pointer interaction (callers
 * invoke this from tap handlers / world entry after tap-to-start).
 */
export function setMusicMode(mode: MusicMode): void {
  if (mode === musicMode && mode !== 'off') {
    if (master) master.gain.value = soundOn ? soundVolume * 0.5 : 0;
    return;
  }
  musicMode = mode;
  if (musicTimer !== null) {
    window.clearInterval(musicTimer);
    musicTimer = null;
  }
  stopAmbience();
  if (mode === 'off' || !soundOn || soundVolume <= 0) return;
  const audio = ac();
  if (!audio) return;
  masterGain(audio);
  const chordDur = mode === 'encounter' ? 2.4 : 4.8;
  const play = () => {
    if (musicMode !== mode || !soundOn) return;
    const chords = CHORDS[mode];
    padChord(audio, chords[step % chords.length] as number[], chordDur);
    step += 1;
  };
  play();
  musicTimer = window.setInterval(play, chordDur * 1000);
  startAmbience(audio, mode);
}
export function currentMusicMode(): MusicMode { return musicMode; }

/** Rain ambience layer toggle (storm challenges / weather). */
export function setRainAmbience(on: boolean): void {
  if (!on) return;
  const audio = ac();
  if (!audio || !soundOn) return;
  // One soft rain wash; the storm challenge re-triggers per phase.
  noiseBurst(2.8, 2400, 0.028);
}
