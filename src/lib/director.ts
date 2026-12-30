/**
 * Encounter director pacing (v2.3 Phase B, AUDIT Bug 2 + RESEARCH
 * §4.4). Pure TS state machine: the React shell feeds it movement
 * ticks, it emits micro-beats and full-encounter telegraphs.
 *
 * Invariants (unit-tested by simulation):
 * - While moving outside safe zones, a beat (micro or encounter)
 *   lands at least every 60s: micro-beats every 35–50s of movement.
 * - Full encounters target every 120–180s of active travel, with a
 *   global grace after each one — never pile-ups, never idle firing.
 * - The walking pool is ALL 16 encounter types, weighted by context
 *   (night/rain/near-base), no-repeat of the previous type, and a
 *   cooldown-blocked roll re-rolls instead of stalling (Bug 2.4).
 * - Safe zones (base plaza, Lesson Cities, lit campfire) never
 *   ambush; agency (walking into a marked site) overrides pacing
 *   but still respects per-type cooldowns and the global grace.
 */
import {
  ENCOUNTER_TYPES, directorAllows,
  type EncounterLedger, type EncounterTypeId,
} from './encounters';
import { hashSeed } from './world';

export const MICRO_BEAT_MIN_SEC = 35;
export const MICRO_BEAT_MAX_SEC = 50;
export const ENCOUNTER_MIN_SEC = 120;
export const ENCOUNTER_MAX_SEC = 180;
/** No new full encounter this soon after the previous one ends. */
export const GLOBAL_GRACE_SEC = 75;
/** Telegraph: figure/event visible this long before any overlay. */
export const TELEGRAPH_SEC = 3.2;
/** Encounter-site trigger radius (visible ring on the ground). */
export const SITE_RADIUS_M = 11;

export type MicroBeatKind =
  | 'sparkle' | 'lore-stone' | 'companion-find' | 'vista'
  | 'shrine-glow' | 'merchant-silhouette' | 'fishing-spot';
export const MICRO_BEATS: MicroBeatKind[] = [
  'sparkle', 'lore-stone', 'companion-find', 'vista',
  'shrine-glow', 'merchant-silhouette', 'fishing-spot',
];
export const MICRO_BEAT_TEXT: Record<MicroBeatKind, {
  icon: string; tr: string; ar: string;
}> = {
  sparkle: {
    icon: '✨',
    tr: 'Parıltı! Yoldaşın bir şey buldu, işaretin yanına git.',
    ar: 'بريق! وجد رفيقك شيئًا، اذهب إلى العلامة.',
  },
  'lore-stone': {
    icon: '🪨',
    tr: 'Eski bir taş… üstünde bir kuralın izi var.',
    ar: 'حجر قديم… عليه أثر قاعدة.',
  },
  'companion-find': {
    icon: '🐾',
    tr: 'Yoldaşın bir koku aldı ve koştu: bir şey var!',
    ar: 'شمّ رفيقك شيئًا وركض: هناك شيء!',
  },
  vista: {
    icon: '🌅',
    tr: 'Güzel bir manzara. Kapı uzakta parlıyor.',
    ar: 'منظر جميل. البوابة تلمع بعيدا.',
  },
  'shrine-glow': {
    icon: '⛩️',
    tr: 'Bir tapınak parlıyor: tekrar zamanı yaklaşıyor.',
    ar: 'معبد يلمع: وقت المراجعة يقترب.',
  },
  'merchant-silhouette': {
    icon: '🐪',
    tr: 'Ufukta bir kervan silüeti…',
    ar: 'ظل قافلة في الأفق…',
  },
  'fishing-spot': {
    icon: '🎣',
    tr: 'Su kıpırdıyor: balık tutma yeri!',
    ar: 'الماء يتحرك: مكان صيد!',
  },
};

export interface SafeZone { x: number; z: number; radius: number }
export function inSafeZone(
  zones: readonly SafeZone[], x: number, z: number,
): boolean {
  return zones.some((s) => Math.hypot(x - s.x, z - s.z) <= s.radius);
}

export interface DirectorState {
  /** Seconds of movement since the last beat of any kind. */
  sinceBeatSec: number;
  /** Seconds of movement since the last full encounter resolved. */
  sinceEncounterSec: number;
  /** Movement-seconds until the next micro-beat is due. */
  nextMicroAtSec: number;
  /** Movement-seconds until the next full encounter is due. */
  nextEncounterAtSec: number;
  /** Deterministic roll counter (re-rolls advance it: no stall). */
  count: number;
  lastType: EncounterTypeId | null;
  /** Consecutive failed encounters (pity: gentle next). */
  failStreak: number;
  /** Site ids the player is currently inside (re-arm on exit). */
  insideSites: string[];
  seed: number;
}

function span(seed: number, count: number, tag: string,
  min: number, max: number): number {
  const roll = (hashSeed(`${tag}|${seed}|${count}`) % 1000) / 1000;
  return min + roll * (max - min);
}

export function freshDirector(seed = 20261223): DirectorState {
  return {
    sinceBeatSec: 0,
    // First full encounter comes a little sooner than steady state
    // (but the tutorial / authored anchor teach it first).
    sinceEncounterSec: 0,
    nextMicroAtSec: span(seed, 0, 'micro', MICRO_BEAT_MIN_SEC, MICRO_BEAT_MAX_SEC),
    nextEncounterAtSec: span(seed, 0, 'enc', ENCOUNTER_MIN_SEC, ENCOUNTER_MAX_SEC),
    count: 0, lastType: null, failStreak: 0, insideSites: [], seed,
  };
}

export interface DirectorInput {
  /** Seconds elapsed this tick (real time). */
  dtSec: number;
  /** Metres actually moved this tick (0 = idle: nothing fires). */
  movedM: number;
  x: number; z: number;
  isNight: boolean;
  raining: boolean;
  safeZones: readonly SafeZone[];
  /** Menus/panels/map/placing/sailing/tutorial freeze the director. */
  suppressed: boolean;
  ledger: EncounterLedger;
  nowMs: number;
}

export type DirectorEvent =
  | { kind: 'micro'; beat: MicroBeatKind }
  | { kind: 'encounter'; typeId: EncounterTypeId };

/**
 * Weighted pool over ALL 16 types. Context shifts weights (wolves
 * and storm at night/rain, merchant/sage/traveler near base,
 * festival by day); previous type and cooldown-blocked types are
 * excluded; after 2 failures the next is gentle (stake 0).
 * Deterministic per (seed, count); returns null only if every type
 * is blocked (caller then waits — with 16 types and 90s cooldowns
 * that cannot stall the walk, micro-beats keep landing).
 */
export function pickEncounterType(
  state: Pick<DirectorState, 'seed' | 'count' | 'lastType' | 'failStreak'>,
  ctx: { isNight: boolean; raining: boolean; nearBase: boolean },
  ledger: EncounterLedger, nowMs: number,
): EncounterTypeId | null {
  const gentle = state.failStreak >= 2;
  const weights = new Map<EncounterTypeId, number>();
  for (const type of ENCOUNTER_TYPES) {
    if (type.id === state.lastType) continue;
    if (!directorAllows(ledger, type.id, nowMs)) continue;
    if (gentle && type.stakeInsight > 0) continue;
    let w = 10;
    if (type.id === 'bandit-ambush') w = 16;
    if (type.id === 'night-wolves') w = ctx.isNight ? 26 : 2;
    if (type.id === 'storm-shelter') w = ctx.raining ? 24 : 6;
    if (type.id === 'festival-lanterns') w = ctx.isNight ? 14 : 10;
    // v2.5 creatures: horror kinds own the night, hound the day.
    if (type.id === 'asymptote-stalker') w = ctx.isNight ? 22 : 4;
    if (type.id === 'echo-mimic') w = ctx.isNight ? 18 : 7;
    if (type.id === 'derivative-hound') w = ctx.isNight ? 8 : 15;
    if (type.id === 'denominator-spider') w = ctx.raining ? 16 : 10;
    if (ctx.nearBase
      && (type.id === 'merchant-caravan' || type.id === 'wandering-sage'
        || type.id === 'lost-traveler')) w = 18;
    weights.set(type.id, w);
  }
  if (weights.size === 0) return null;
  const total = [...weights.values()].reduce((a, b) => a + b, 0);
  let roll = hashSeed(`director|${state.seed}|${state.count}`) % total;
  for (const [id, w] of weights) {
    if (roll < w) return id;
    roll -= w;
  }
  return [...weights.keys()][0] ?? null;
}

/**
 * One director tick. Movement is required: idle time never advances
 * either clock, so nothing can fire while standing still (Bug 2.4).
 * Safe zones pause the encounter clock (micro-beats still land).
 */
export function directorTick(
  state: DirectorState, input: DirectorInput,
): { state: DirectorState; event: DirectorEvent | null } {
  if (input.suppressed || input.movedM <= 0.01 || input.dtSec <= 0) {
    return { state, event: null };
  }
  const next: DirectorState = {
    ...state, insideSites: [...state.insideSites],
  };
  const safe = inSafeZone(input.safeZones, input.x, input.z);
  next.sinceBeatSec += input.dtSec;
  if (!safe) next.sinceEncounterSec += input.dtSec;

  // Full encounter due? (global grace is the floor of the span)
  if (!safe && next.sinceEncounterSec >= next.nextEncounterAtSec
    && next.sinceEncounterSec >= GLOBAL_GRACE_SEC) {
    const typeId = pickEncounterType(next, {
      isNight: input.isNight, raining: input.raining,
      nearBase: Math.hypot(input.x, input.z) < 70,
    }, input.ledger, input.nowMs);
    next.count += 1; // re-roll always advances: never a stall
    if (typeId) {
      next.lastType = typeId;
      next.sinceBeatSec = 0;
      next.sinceEncounterSec = 0;
      next.nextMicroAtSec = span(next.seed, next.count, 'micro',
        MICRO_BEAT_MIN_SEC, MICRO_BEAT_MAX_SEC);
      next.nextEncounterAtSec = span(next.seed, next.count, 'enc',
        ENCOUNTER_MIN_SEC, ENCOUNTER_MAX_SEC);
      return { state: next, event: { kind: 'encounter', typeId } };
    }
    // Every type cooldown-blocked: fall through to a micro-beat so
    // the walk still breathes; the encounter retries next tick with
    // a fresh roll (count advanced above).
  }
  if (next.sinceBeatSec >= next.nextMicroAtSec) {
    const beat = MICRO_BEATS[
      hashSeed(`micro|${next.seed}|${next.count}`) % MICRO_BEATS.length
    ] as MicroBeatKind;
    next.count += 1;
    next.sinceBeatSec = 0;
    next.nextMicroAtSec = span(next.seed, next.count, 'micro',
      MICRO_BEAT_MIN_SEC, MICRO_BEAT_MAX_SEC);
    return { state: next, event: { kind: 'micro', beat } };
  }
  return { state: next, event: null };
}

/** Record a resolved encounter (grace + pity bookkeeping). */
export function directorResolved(
  state: DirectorState, success: boolean,
): DirectorState {
  return {
    ...state,
    sinceBeatSec: 0, sinceEncounterSec: 0,
    failStreak: success ? 0 : state.failStreak + 1,
  };
}

/**
 * Site agency: walking into a marked site starts its encounter
 * (visible ring, radius SITE_RADIUS_M), but only on entry (re-arm
 * after leaving), never in a safe zone; deliberate entry overrides
 * the global grace (agency, RESEARCH §4.4.2) but the type cooldown
 * still applies. Returns the site to
 * trigger, or null. Pure: caller stores the returned inside list.
 */
export function siteTrigger(
  state: DirectorState,
  sites: readonly { id: string; typeId: EncounterTypeId; x: number; z: number }[],
  x: number, z: number, safeZones: readonly SafeZone[],
  ledger: EncounterLedger, nowMs: number,
  canTriggerSite?: (s: typeof sites[number]) => boolean,
): { site: typeof sites[number] | null; insideSites: string[] } {
  // Territory legality (v2.6): locked sites never trigger, even
  // from inside the ring via their 11m trigger radius.
  const legal = canTriggerSite ? sites.filter(canTriggerSite) : sites;
  const inside = legal
    .filter((s) => Math.hypot(x - s.x, z - s.z) <= SITE_RADIUS_M)
    .map((s) => s.id);
  const entered = legal.find((s) => inside.includes(s.id)
    && !state.insideSites.includes(s.id));
  if (!entered || inSafeZone(safeZones, x, z)
    || entered.typeId === state.lastType
    || !directorAllows(ledger, entered.typeId, nowMs)) {
    return { site: null, insideSites: inside };
  }
  return { site: entered, insideSites: inside };
}
