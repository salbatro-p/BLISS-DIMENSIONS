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
  if (soundOn) preloadZzfx();
  syncCombatLayer();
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

// --- ZzFX layer (v2.4 combat/hero SFX, MIT, bundled offline) ------
// zzfx creates its AudioContext at module init, so it is loaded
// lazily (never at import time: node tests / SSR stay safe, and the
// context is born after a user gesture). preloadZzfx() runs on
// sound-settings + music-mode entry, well before first combat.
type ZzfxFn = (...params: (number | undefined)[]) => unknown;
let zzfxFn: ZzfxFn | null = null;
let zzfxCtx: AudioContext | null = null;
let zzfxLoading = false;
function preloadZzfx(): void {
  if (zzfxFn || zzfxLoading || typeof window === 'undefined') return;
  zzfxLoading = true;
  // @ts-ignore -- zzfx ships no TypeScript declarations.
  import('zzfx')
    .then((mod: { zzfx?: ZzfxFn; ZZFX?: { audioContext?: AudioContext } }) => {
      zzfxFn = mod.zzfx ?? null;
      zzfxCtx = mod.ZZFX?.audioContext ?? null;
    })
    .catch(() => { /* procedural tone/noise recipes still cover SFX */ })
    .finally(() => { zzfxLoading = false; });
}
/** Play one zzfx recipe; gain 0..1 pre-scales its volume param. */
function zz(params: (number | undefined)[], gain = 1): boolean {
  if (!soundOn || soundVolume <= 0 || gain <= 0) return true; // muted
  preloadZzfx();
  if (!zzfxFn) return false; // still loading: caller may fall back
  const play = () => {
    const [vol = 1, ...rest] = params;
    zzfxFn?.(vol * gain * soundVolume * 0.55, ...rest);
  };
  if (zzfxCtx && zzfxCtx.state === 'suspended') {
    // Resume after the gesture that triggered us; drop the sound if
    // resume takes long (no stale SFX bursting out on first tap).
    const t0 = Date.now();
    void zzfxCtx.resume().then(() => {
      if (Date.now() - t0 < 300) play();
    }).catch(() => { /* silent */ });
    return true;
  }
  play();
  return true;
}
/** Distance attenuation for world/enemy events (metres -> 0..1). */
export function spatialGain(dist?: number | null): number {
  if (dist === undefined || dist === null || !Number.isFinite(dist)) return 1;
  return Math.min(1, Math.max(0.04, 1 / (1 + Math.max(0, dist) / 9)));
}
let climbStep = 0;

// --- Spatialization (v2.5): StereoPanner + distance gain ----------
// Raw Web Audio (platform API, no library): listener heading follows
// the hero, bearing is the world direction to the source. Pan is
// sin(relative bearing): source on the hero's right pans right.
// Voice cap: spatial cues steal by simply not stacking — a cue
// inside 90ms of the previous same-kind cue is dropped.
let listenerHeading = Math.PI;
export function setListenerHeading(heading: number): void {
  if (Number.isFinite(heading)) listenerHeading = heading;
}
/** Stereo pan -1..1 for a world bearing relative to hero heading. */
export function panForBearing(
  bearing: number, heading = listenerHeading,
): number {
  if (!Number.isFinite(bearing)) return 0;
  // Heading convention: forward = (sin h, cos h). Right vector is
  // (-cos h, sin h); pan = dot(sourceDir, right) clamped.
  const sx = Math.sin(bearing); const sz = Math.cos(bearing);
  const rx = -Math.cos(heading); const rz = Math.sin(heading);
  return Math.min(1, Math.max(-1, sx * rx + sz * rz));
}
const lastSpatialAt = new Map<string, number>();
function tonePan(
  freq: number, start: number, dur: number, type: OscillatorType,
  gain: number, pan: number,
): void {
  if (!soundOn || soundVolume <= 0) return;
  const audio = ac();
  if (!audio) return;
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  const t0 = audio.currentTime + start;
  g.gain.setValueAtTime(gain * soundVolume, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  if (typeof audio.createStereoPanner === 'function') {
    const panner = audio.createStereoPanner();
    panner.pan.value = Math.min(1, Math.max(-1, pan));
    osc.connect(g).connect(panner).connect(audio.destination);
  } else {
    osc.connect(g).connect(audio.destination);
  }
  osc.start(t0);
  osc.stop(t0 + dur);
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
  hurt(kind?: string) {
    const k = (kind ?? '').toLowerCase();
    const freq = k.includes('fire') ? 330 : k.includes('poison') ? 196
      : k.includes('fall') ? 130 : 220;
    const mod = k.includes('poison') ? 24 : 0;
    if (!zz([1.1, 0.04, freq, 0, 0.03, 0.22, 2, 1.4, -7, 0, 0, 0, 0, 0.25, mod])) {
      if (!playSample('hit', 0.4)) { tone(220, 0, 0.2, 'square', 0.06); tone(160, 0.1, 0.25, 'square', 0.06); }
    } else playSample('hit', 0.25);
  },
  draft() { [660, 880, 1100].forEach((f, i) => tone(f, i * 0.07, 0.16, 'triangle')); },
  // ---- v2.4 hero/enemy combat SFX (zzfx recipes) ----
  /** Weapon swing whoosh (attack button / engine swing). */
  attackSwing() {
    if (!zz([0.55, 0.08, 1500, 0.01, 0.02, 0.11, 4, 1, -16, 0, 0, 0, 0, 0.7, 0, 0, 0, 1, 0, 0, -900])) {
      noiseBurst(0.12, 1800, 0.04);
    }
  },
  /** Landed hit on an enemy; quieter with distance. */
  hitEnemy(dist?: number | null) {
    const g = spatialGain(dist);
    if (!zz([1.25, 0.05, 170, 0, 0.02, 0.13, 4, 1.2, -9, 0, 0, 0, 0, 0.55], g)) {
      noiseBurst(0.14, 700, 0.07 * g); tone(140, 0, 0.12, 'square', 0.05 * g);
    }
  },
  /** Dodge-roll whoosh. */
  dodge() {
    if (!zz([0.6, 0.06, 620, 0.02, 0.05, 0.2, 4, 1, 9, 0, 0, 0, 0, 0.8, 0, 0, 0, 1, 0, 0, -500])) {
      noiseBurst(0.22, 900, 0.045);
    }
  },
  /** Enemy alert sting: 1 = suspicious (?), 2 = aggro (!). */
  alert(level: number, dist?: number | null) {
    const g = spatialGain(dist);
    if (level >= 2) {
      if (!zz([0.95, 0.02, 233, 0, 0.06, 0.3, 5, 0.6, 4, 0, 349, 0.09, 0, 0.1], g)) {
        tone(233, 0, 0.18, 'square', 0.07 * g);
        tone(349, 0.1, 0.22, 'square', 0.07 * g);
      }
    } else if (!zz([0.7, 0.02, 880, 0, 0.04, 0.18, 0, 1, -3, 0, -220, 0.1], g)) {
      tone(880, 0, 0.12, 'sine', 0.06 * g);
      tone(660, 0.11, 0.16, 'sine', 0.06 * g);
    }
  },
  /** Water splash (dive/surface/enemy entering water). */
  splash(big = false, dist?: number | null) {
    const g = spatialGain(dist) * (big ? 1 : 0.65);
    if (!zz([0.9, 0.1, 480, 0.01, 0.06, big ? 0.42 : 0.26, 4, 1, -7, 0, 0, 0, 0, 0.9, 0, 0, 0, 1, 0, 0, -1200], g)) {
      noiseBurst(big ? 0.4 : 0.25, 1300, 0.06 * g);
    }
  },
  /** Climb scrape/tick; pitch alternates hand over hand. */
  climb() {
    climbStep += 1;
    const freq = climbStep % 2 === 0 ? 340 : 270;
    if (!zz([0.5, 0.09, freq, 0, 0.02, 0.12, 4, 1.3, -5, 0, 0, 0, 0, 0.6, 0, 0, 0, 1, 0, 0, 700])) {
      noiseBurst(0.1, 800, 0.035);
    }
  },
  /** Enemy down: descending crunch. */
  enemyDown(dist?: number | null) {
    const g = spatialGain(dist);
    if (!zz([1.1, 0.05, 300, 0, 0.05, 0.4, 2, 1.2, -11, 0, 0, 0, 0, 0.4], g)) {
      tone(300, 0, 0.3, 'sawtooth', 0.06 * g);
    }
  },
  /** Low growl/roar, distance-attenuated (night horror). */
  growl(dist?: number | null) {
    const g = spatialGain(dist);
    if (!zz([1.2, 0.06, 82, 0.08, 0.3, 0.5, 2, 1.6, 2, 0, 0, 0, 0, 0.35, 31], g)) {
      tone(82, 0, 0.5, 'sawtooth', 0.06 * g);
    }
  },
  /** Horror heartbeat double-thump; intensity 0..1. */
  heartbeat(intensity = 0.6) {
    const g = Math.min(1, Math.max(0.1, intensity));
    if (!zz([1.3, 0.01, 56, 0.005, 0.04, 0.16, 0, 1.4], g)) {
      tone(56, 0, 0.16, 'sine', 0.1 * g);
    }
    window.setTimeout(() => {
      if (!zz([1.0, 0.01, 50, 0.005, 0.03, 0.13, 0, 1.4], g * 0.75)) {
        tone(50, 0, 0.13, 'sine', 0.08 * g);
      }
    }, 190);
  },
  /**
   * Engine onEnemyEvent dispatcher: kind strings are matched loosely
   * (substring) so engine naming can evolve without breaking audio.
   * Unknown kinds get a quiet spatial blip, never a reward sound.
   */
  /**
   * Spatial cue at a world bearing: panned + distance-attenuated.
   * Kinds: alert/growl/blip/bark/whisper. Non-audio telegraphs
   * always accompany these in the HUD (accessibility law).
   */
  spatial(kind: string, dist?: number | null, bearing?: number | null) {
    const now = Date.now();
    if (now - (lastSpatialAt.get(kind) ?? 0) < 90) return;
    lastSpatialAt.set(kind, now);
    const g = spatialGain(dist);
    const pan = bearing === undefined || bearing === null
      ? 0 : panForBearing(bearing);
    const k = kind.toLowerCase();
    if (k.includes('growl') || k.includes('horror')) {
      tonePan(82, 0, 0.55, 'sawtooth', 0.07 * g, pan);
      tonePan(65, 0.08, 0.5, 'triangle', 0.05 * g, pan);
    } else if (k.includes('alert') || k.includes('attack')) {
      tonePan(233, 0, 0.16, 'square', 0.06 * g, pan);
      tonePan(349, 0.09, 0.2, 'square', 0.06 * g, pan);
    } else if (k.includes('bark')) {
      // Companion vocalization blip, pitch by urgency (dist proxy).
      tonePan(740, 0, 0.09, 'sine', 0.045 * g, pan);
      tonePan(920, 0.1, 0.11, 'sine', 0.04 * g, pan);
    } else if (k.includes('whisper') || k.includes('fog')) {
      tonePan(1560, 0, 0.3, 'sine', 0.02 * g, pan);
      tonePan(1170, 0.16, 0.34, 'sine', 0.016 * g, pan);
    } else {
      tonePan(520, 0, 0.1, 'triangle', 0.04 * g, pan);
    }
  },
  enemyEvent(kind: string, dist?: number | null, bearing?: number | null) {
    if (bearing !== undefined && bearing !== null) {
      const k0 = kind.toLowerCase();
      if (k0.includes('horror') || k0.includes('growl')) {
        sfx.spatial('growl', dist, bearing);
      } else if (k0.includes('alert') || k0.includes('chase')
        || k0.includes('attack') || k0.includes('aggro')) {
        sfx.spatial('alert', dist, bearing);
      }
    }
    const k = kind.toLowerCase();
    // Engine kinds: alert = pack entered combat, chase, attack
    // (windup), flee, stagger, horror (night stalker).
    if (k.includes('horror')) { sfx.growl(dist); sfx.alert(2, dist); }
    else if (k.includes('aggro') || k.includes('chase')
      || k.includes('alert') || k.includes('attack')) sfx.alert(2, dist);
    else if (k.includes('suspicious') || k.includes('notice')
      || k.includes('spot') || k.includes('flee')) sfx.alert(1, dist);
    else if (k.includes('death') || k.includes('die') || k.includes('down')
      || k.includes('kill')) sfx.enemyDown(dist);
    else if (k.includes('hit') || k.includes('hurt')
      || k.includes('damage') || k.includes('stagger')) sfx.hitEnemy(dist);
    else if (k.includes('splash') || k.includes('water')
      || k.includes('swim')) sfx.splash(false, dist);
    else if (k.includes('climb')) sfx.climb();
    else if (k.includes('growl') || k.includes('roar')) sfx.growl(dist);
    else if (k.includes('step') || k.includes('foot')) {
      const g = spatialGain(dist);
      if (!zz([0.4, 0.08, 95, 0, 0.01, 0.09, 4, 1.2, -4, 0, 0, 0, 0, 0.5], g)) {
        noiseBurst(0.09, 380, 0.03 * g);
      }
    } else {
      const g = spatialGain(dist);
      zz([0.35, 0.03, 520, 0, 0.02, 0.1, 1, 1, -4], g);
    }
  },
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
  if (mode !== 'off') preloadZzfx();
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

// --- Combat layer (v2.4): drum pulse over the current music mode.
// World3D switches the pad to 'encounter' + enables this layer while
// enemyAlert === 2; dropping alert restores day/night and stops it.
let combatOn = false;
let combatTimer: number | null = null;
let combatBeat = 0;
function syncCombatLayer(): void {
  const shouldRun = combatOn && soundOn && soundVolume > 0;
  if (shouldRun && combatTimer === null) {
    preloadZzfx();
    const beat = () => {
      if (!combatOn || !soundOn) return;
      combatBeat += 1;
      // Low war-drum on 1, softer on 3, tick offbeats.
      if (combatBeat % 2 === 1) {
        if (!zz([1.15, 0.02, 68, 0.002, 0.03, 0.2, 0, 1.5, -3],
          combatBeat % 4 === 1 ? 0.9 : 0.55)) {
          tone(68, 0, 0.18, 'sine', 0.09);
        }
      } else if (!zz([0.3, 0.05, 1900, 0, 0.01, 0.05, 4, 1, -6, 0, 0, 0, 0, 0.6], 0.5)) {
        noiseBurst(0.05, 2600, 0.02);
      }
    };
    beat();
    combatTimer = window.setInterval(beat, 460);
  } else if (!shouldRun && combatTimer !== null) {
    window.clearInterval(combatTimer);
    combatTimer = null;
  }
}
export function setCombatLayer(on: boolean): void {
  combatOn = on;
  syncCombatLayer();
}
export function combatLayerOn(): boolean { return combatOn; }

/** Rain ambience layer toggle (storm challenges / weather). */
export function setRainAmbience(on: boolean): void {
  if (!on) return;
  const audio = ac();
  if (!audio || !soundOn) return;
  // One soft rain wash; the storm challenge re-triggers per phase.
  noiseBurst(2.8, 2400, 0.028);
}
