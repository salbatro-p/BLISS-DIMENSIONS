/**
 * Enemy + companion brain primitives (v2.5).
 *
 * Clean-room systems code from published techniques (RESEARCH_v25_oss):
 * - IAUS-style utility scoring (Dave Mark): each action scores itself
 *   through considerations (input 0..1 -> response curve -> 0..1),
 *   combined with the compensation factor so many-consideration
 *   actions are not punished, plus a commitment bonus + dwell so the
 *   winner does not flip-flop every tick.
 * - Reynolds steering: seek / arrive / flee / pursuit / wander /
 *   separation with prioritised, truncated force summing (OpenSteer
 *   grammar). No Yuka dependency: behaviours are 5-15 lines each and
 *   a second entity model would need per-frame syncing.
 * - Perception memory: last-seen strength decays over ~8s; a leash
 *   pulls site figures home instead of chasing across lesson cities.
 *
 * Pure TS, no THREE, no allocation-heavy paths: callers tick utility
 * at 5Hz staggered and steering per frame with plain numbers.
 */

export interface Vec2 { x: number; z: number }

export const clamp01 = (v: number): number =>
  Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

// ------------------------------------------------------------------
// Utility scoring (IAUS)
// ------------------------------------------------------------------

export type ResponseCurve =
  | 'linear' | 'quadratic' | 'inverse-quadratic' | 'logistic' | 'step';

/** Map a normalised input through a response curve, output 0..1. */
export function responseCurve(curve: ResponseCurve, x: number): number {
  const t = clamp01(x);
  switch (curve) {
    case 'linear': return t;
    case 'quadratic': return t * t;
    case 'inverse-quadratic': return 1 - (1 - t) * (1 - t);
    case 'logistic': {
      // Steep mid-point switch, normalised to hit 0/1 at the ends.
      const k = 10;
      const lo = 1 / (1 + Math.exp(k / 2));
      const hi = 1 / (1 + Math.exp(-k / 2));
      return clamp01((1 / (1 + Math.exp(-k * (t - 0.5))) - lo) / (hi - lo));
    }
    case 'step': return t >= 0.5 ? 1 : 0;
  }
}

export interface Consideration {
  /** Normalised input 0..1 (caller normalises distance/hp/etc). */
  input: number;
  curve: ResponseCurve;
}

export interface UtilityAction<Id extends string = string> {
  id: Id;
  considerations: Consideration[];
  /** Base weight multiplier (personality), default 1. */
  weight?: number;
}

export interface ScoredAction<Id extends string = string> {
  id: Id;
  score: number;
}

/**
 * Score every action. IAUS compensation:
 *   product = Π curve(input)
 *   score   = product + (1-product) * (1 - 1/n) * product
 * so an action with many considerations is not crushed by count.
 * The currently-committed action gets a ×1.25 hysteresis bonus.
 */
export function scoreUtility<Id extends string>(
  actions: readonly UtilityAction<Id>[],
  currentId?: Id | null,
): ScoredAction<Id>[] {
  return actions.map((a) => {
    const n = Math.max(1, a.considerations.length);
    let product = 1;
    for (const c of a.considerations) {
      product *= responseCurve(c.curve, c.input);
    }
    let score = product + (1 - product) * (1 - 1 / n) * product;
    score *= a.weight ?? 1;
    if (currentId !== undefined && currentId !== null && a.id === currentId) {
      score *= 1.25; // commitment: finishing a thought beats jitter
    }
    return { id: a.id, score };
  }).sort((a, b) => b.score - a.score);
}

export function pickUtility<Id extends string>(
  actions: readonly UtilityAction<Id>[],
  currentId?: Id | null,
): ScoredAction<Id> {
  const scored = scoreUtility(actions, currentId);
  return scored[0] as ScoredAction<Id>;
}

// ------------------------------------------------------------------
// Reynolds steering (desired-velocity form, matches agents.ts)
// ------------------------------------------------------------------

const len = (x: number, z: number): number => Math.hypot(x, z);

/** Full speed toward the target. */
export function steerSeek(
  pos: Vec2, target: Vec2, maxSpeed: number,
): Vec2 {
  const dx = target.x - pos.x; const dz = target.z - pos.z;
  const d = len(dx, dz);
  if (d < 1e-4) return { x: 0, z: 0 };
  return { x: (dx / d) * maxSpeed, z: (dz / d) * maxSpeed };
}

/** Seek with deceleration inside `slowRadius` (no orbit jitter). */
export function steerArrive(
  pos: Vec2, target: Vec2, maxSpeed: number, slowRadius = 3,
): Vec2 {
  const dx = target.x - pos.x; const dz = target.z - pos.z;
  const d = len(dx, dz);
  if (d < 1e-4) return { x: 0, z: 0 };
  const speed = maxSpeed * clamp01(d / Math.max(slowRadius, 0.1));
  return { x: (dx / d) * speed, z: (dz / d) * speed };
}

/** Full speed directly away, fading out beyond `panicRadius`. */
export function steerFlee(
  pos: Vec2, threat: Vec2, maxSpeed: number, panicRadius = 24,
): Vec2 {
  const dx = pos.x - threat.x; const dz = pos.z - threat.z;
  const d = len(dx, dz);
  if (d < 1e-4) return { x: maxSpeed, z: 0 };
  const urgency = clamp01(1 - d / Math.max(panicRadius, 0.1));
  const speed = maxSpeed * (0.35 + 0.65 * urgency);
  return { x: (dx / d) * speed, z: (dz / d) * speed };
}

/**
 * Predictive pursuit: aim at where the target will be, not where it
 * is. This is the Derivative Hound's whole personality — it reads
 * your velocity (your derivative) and cuts the corner.
 */
export function steerPursuit(
  pos: Vec2, target: Vec2, targetVel: Vec2, maxSpeed: number,
): Vec2 {
  const d = len(target.x - pos.x, target.z - pos.z);
  const t = d / Math.max(maxSpeed, 0.1);
  return steerSeek(pos, {
    x: target.x + targetVel.x * t * 0.85,
    z: target.z + targetVel.z * t * 0.85,
  }, maxSpeed);
}

/**
 * Wander: jittered target on a circle ahead of the heading. The
 * caller owns `angle` state and advances it with small random steps,
 * so headings drift instead of snapping.
 */
export function steerWander(
  pos: Vec2, heading: number, angle: number, maxSpeed: number,
): Vec2 {
  const ahead = 4;
  const circleR = 2.2;
  const cx = pos.x + Math.sin(heading) * ahead;
  const cz = pos.z + Math.cos(heading) * ahead;
  return steerSeek(pos, {
    x: cx + Math.sin(angle) * circleR,
    z: cz + Math.cos(angle) * circleR,
  }, maxSpeed);
}

/** Push away from neighbours inside `radius` (pack spacing). */
export function steerSeparation(
  pos: Vec2, neighbours: readonly Vec2[], radius = 2.1,
): Vec2 {
  let x = 0; let z = 0;
  for (const n of neighbours) {
    const dx = pos.x - n.x; const dz = pos.z - n.z;
    const d = len(dx, dz);
    if (d > 0.01 && d < radius) {
      const push = (radius - d) * 2.4;
      x += (dx / d) * push;
      z += (dz / d) * push;
    }
  }
  return { x, z };
}

/**
 * Prioritised force summing (OpenSteer): earlier forces keep their
 * full magnitude; later ones only get the remaining budget up to
 * `maxSpeed`. Avoidance/separation first, arrive/wander last.
 */
export function combineSteering(
  forces: readonly Vec2[], maxSpeed: number,
): Vec2 {
  let x = 0; let z = 0;
  for (const f of forces) {
    const used = len(x, z);
    if (used >= maxSpeed) break;
    const room = maxSpeed - used;
    const fl = len(f.x, f.z);
    if (fl < 1e-4) continue;
    const take = Math.min(1, room / fl);
    x += f.x * take;
    z += f.z * take;
  }
  return { x, z };
}

// ------------------------------------------------------------------
// Perception memory + leash
// ------------------------------------------------------------------

/** How strongly an agent still believes the last-seen position. */
export function memoryStrength(
  secondsSinceSeen: number, decaySec = 8,
): number {
  if (!Number.isFinite(secondsSinceSeen) || secondsSinceSeen < 0) return 1;
  return clamp01(1 - secondsSinceSeen / Math.max(decaySec, 0.1));
}

/**
 * Leash: beyond `leashRadius` from home the agent's target becomes
 * home again (it gives up the chase rather than invading the next
 * lesson city). Returns the effective target.
 */
export function leashTarget(
  pos: Vec2, home: Vec2, target: Vec2, leashRadius: number,
): { target: Vec2; leashed: boolean } {
  const fromHome = len(pos.x - home.x, pos.z - home.z);
  const targetFromHome = len(target.x - home.x, target.z - home.z);
  if (fromHome > leashRadius || targetFromHome > leashRadius * 1.35) {
    return { target: { ...home }, leashed: true };
  }
  return { target, leashed: false };
}

// ------------------------------------------------------------------
// Enemy intent (utility inside the mistreevous selector)
// ------------------------------------------------------------------

export type EnemyIntent =
  | 'patrol' | 'investigate' | 'approach' | 'circle' | 'stalk'
  | 'telegraph' | 'flee' | 'call-pack';

export interface EnemySense {
  /** Distance to hero, metres. */
  dist: number;
  /** Alert meter 0..1.25 (1 = combat). */
  meter: number;
  hpFrac: number;
  /** Hero ground speed m/s. */
  heroSpeed: number;
  night: boolean;
  /** Personality knobs 0..1. */
  aggression: number;
  cowardice: number;
  /** Seconds since hero last seen (memory). */
  sinceSeen: number;
  /** Packmates alive nearby. */
  packmates: number;
}

/**
 * The BT still owns hard states (stagger/dead/attack phases); utility
 * picks the *flavour* of chase/investigate so packs stop moving like
 * one scripted unit: bold ones approach, hurt ones flee, night
 * stalkers circle, a lone weak agent calls the pack.
 */
export function chooseEnemyIntent(
  sense: EnemySense, current?: EnemyIntent | null,
): ScoredAction<EnemyIntent> {
  const near = clamp01(1 - sense.dist / 30);
  const combat = clamp01(sense.meter);
  const hurt = clamp01(1 - sense.hpFrac);
  const memory = memoryStrength(sense.sinceSeen);
  const heroFast = clamp01(sense.heroSpeed / 7);
  return pickUtility<EnemyIntent>([
    {
      id: 'patrol',
      considerations: [
        { input: 1 - combat, curve: 'quadratic' },
        { input: 1 - near, curve: 'linear' },
      ],
    },
    {
      id: 'investigate',
      considerations: [
        { input: clamp01(sense.meter / 0.9) * (1 - combat), curve: 'linear' },
        { input: memory, curve: 'linear' },
      ],
      weight: 1.1,
    },
    {
      id: 'approach',
      considerations: [
        { input: combat, curve: 'logistic' },
        { input: sense.aggression, curve: 'linear' },
        { input: 1 - hurt * 0.7, curve: 'linear' },
      ],
      weight: 1.15,
    },
    {
      id: 'circle',
      considerations: [
        { input: combat, curve: 'linear' },
        { input: near, curve: 'inverse-quadratic' },
        { input: sense.night ? 0.9 : 0.35, curve: 'linear' },
      ],
    },
    {
      id: 'stalk',
      considerations: [
        { input: sense.night ? 1 : 0.15, curve: 'linear' },
        { input: clamp01(sense.meter), curve: 'linear' },
        { input: 1 - heroFast * 0.5, curve: 'linear' },
      ],
      weight: sense.night ? 1.2 : 0.5,
    },
    {
      id: 'telegraph',
      considerations: [
        { input: combat, curve: 'logistic' },
        { input: clamp01(1 - sense.dist / 6), curve: 'quadratic' },
      ],
      weight: 1.3,
    },
    {
      id: 'flee',
      considerations: [
        { input: hurt, curve: 'quadratic' },
        { input: sense.cowardice, curve: 'linear' },
        { input: near, curve: 'linear' },
      ],
      weight: 1.25,
    },
    {
      id: 'call-pack',
      considerations: [
        { input: combat, curve: 'linear' },
        { input: hurt, curve: 'linear' },
        { input: clamp01(sense.packmates / 3), curve: 'linear' },
      ],
    },
  ], current);
}

// ------------------------------------------------------------------
// Companion intent
// ------------------------------------------------------------------

export type CompanionIntent =
  | 'follow' | 'warn' | 'hide' | 'demand-review' | 'rest'
  | 'celebrate' | 'hint' | 'fetch';

export interface CompanionSense {
  /** Distance from its loose follow anchor, metres. */
  anchorDist: number;
  /** Forgetting-field intensity 0..1 (overdue pressure). */
  forgetting: number;
  /** Vitality 0..1 (1 = awake; restored by review). */
  vitality: number;
  /** Enemy alert 0/1/2. */
  alert: number;
  /** Partner-skill charge 0..9. */
  charge: number;
  night: boolean;
  /** Just produced correctly (celebration window). */
  justProduced: boolean;
}

/**
 * Companion desires compete: follow loosely, warn/hide when danger
 * is near, demand review when forgetting fog rises, rest when
 * vitality is low, celebrate production, hint when charged.
 * It never produces the answer — hint means category nudge only.
 */
export function chooseCompanionIntent(
  sense: CompanionSense, current?: CompanionIntent | null,
): ScoredAction<CompanionIntent> {
  const far = clamp01(sense.anchorDist / 9);
  const danger = clamp01(sense.alert / 2);
  const tired = clamp01(1 - sense.vitality);
  return pickUtility<CompanionIntent>([
    {
      id: 'follow',
      considerations: [
        { input: far, curve: 'inverse-quadratic' },
        { input: 1 - danger * 0.6, curve: 'linear' },
      ],
      weight: 1.1,
    },
    {
      id: 'warn',
      considerations: [
        { input: danger, curve: 'logistic' },
        { input: sense.vitality, curve: 'linear' },
      ],
      weight: 1.35,
    },
    {
      id: 'hide',
      considerations: [
        { input: danger, curve: 'quadratic' },
        { input: tired, curve: 'linear' },
        { input: sense.night ? 0.85 : 0.4, curve: 'linear' },
      ],
    },
    {
      id: 'demand-review',
      considerations: [
        { input: sense.forgetting, curve: 'quadratic' },
        { input: 1 - danger, curve: 'linear' },
      ],
      weight: 1.2,
    },
    {
      id: 'rest',
      considerations: [
        { input: tired, curve: 'quadratic' },
        { input: 1 - far, curve: 'linear' },
        { input: 1 - danger, curve: 'linear' },
      ],
    },
    {
      id: 'celebrate',
      considerations: [
        { input: sense.justProduced ? 1 : 0, curve: 'step' },
        { input: sense.vitality, curve: 'linear' },
      ],
      weight: 1.4,
    },
    {
      id: 'hint',
      considerations: [
        { input: clamp01(sense.charge / 6), curve: 'linear' },
        { input: sense.forgetting, curve: 'linear' },
        { input: 1 - danger, curve: 'linear' },
      ],
    },
    {
      id: 'fetch',
      considerations: [
        { input: clamp01(sense.charge / 9), curve: 'linear' },
        { input: 1 - far, curve: 'linear' },
        { input: 1 - tired, curve: 'linear' },
      ],
      weight: 0.8,
    },
  ], current);
}

/** Clamp helper re-exported for agent/companion callers. */
export { clamp as clampRange };
