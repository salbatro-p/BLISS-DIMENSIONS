/**
 * Concentric lesson rings on Island 1 (owner drawings 2026-12-23).
 *
 * Memorization is preserved by PLAYER LEVEL, not place: Main centre
 * -> 1.L ring -> 2.L -> review ring (1.L+2.L) -> 3.L -> 4.L ->
 * review (1..4) -> 5.L 6.L -> review (1..6) -> 7.L 8.L 9.L ->
 * review (1..9) -> same pattern (groups of 2,2,2,3) to the end of
 * the 77 lessons. Passing a zone's production test expands the
 * unlocked territory by one ring, and the WHOLE unlocked territory
 * takes the current zone's name — on the side map only. No lesson
 * or place name floats in the world while walking.
 */
import { LESSONS } from './lessons';
import { isMastered, type RuleProgress } from './chain';

export interface RingZone {
  /** 0-based position in the ring sequence. */
  index: number;
  kind: 'lesson' | 'review';
  /** Lesson zone: that lesson (1-based). Review: cumulative up to. */
  lessonTo: number;
  /** Outer boundary radius in metres from Main centre (0,0). */
  radius: number;
}

export const MAIN_RADIUS = 15;
const GROUP_PATTERN = [2, 2, 2, 3];

/** Radius grows with sqrt so early rings are generous, late rings
 *  still fit the island (outer ring ~290 m). */
export function ringRadius(index: number): number {
  return Math.round(MAIN_RADIUS + 26 * Math.sqrt(index + 1));
}

export function buildRings(totalLessons = LESSONS.length): RingZone[] {
  const rings: RingZone[] = [];
  let lesson = 0;
  let group = 0;
  while (lesson < totalLessons) {
    const size = GROUP_PATTERN[group % GROUP_PATTERN.length] as number;
    for (let i = 0; i < size && lesson < totalLessons; i++) {
      lesson += 1;
      rings.push({
        index: rings.length, kind: 'lesson', lessonTo: lesson,
        radius: ringRadius(rings.length),
      });
    }
    // Cumulative review ring after each group (1..lesson).
    rings.push({
      index: rings.length, kind: 'review', lessonTo: lesson,
      radius: ringRadius(rings.length),
    });
    group += 1;
  }
  return rings;
}
export const RINGS: RingZone[] = buildRings();

/** Current zone to pass (null = all rings passed). */
export function currentRing(passed: number): RingZone | null {
  return RINGS[passed] ?? null;
}
/** Unlocked territory radius: current zone's outer boundary. */
export function unlockedRadius(passed: number): number {
  const ring = currentRing(passed);
  return ring ? ring.radius
    : (RINGS[RINGS.length - 1]?.radius ?? MAIN_RADIUS) + 40;
}
export function distFromMain(x: number, z: number): number {
  return Math.hypot(x, z);
}
export function isBeyondUnlocked(
  x: number, z: number, passed: number,
): boolean {
  return distFromMain(x, z) > unlockedRadius(passed);
}
/** Clamp a point back inside the unlocked territory. */
export function clampToUnlocked(
  x: number, z: number, passed: number,
): { x: number; z: number } {
  const d = distFromMain(x, z);
  const r = unlockedRadius(passed) - 0.6;
  if (d <= r || d === 0) return { x, z };
  return { x: (x / d) * r, z: (z / d) * r };
}

/**
 * Territory name for the SIDE MAP only. The whole unlocked area
 * takes the current zone's name (passing 1.L renames it 2.L).
 */
export function territoryName(
  passed: number, lang: 'tr' | 'ar',
): string {
  const ring = currentRing(passed);
  if (!ring) {
    return lang === 'tr' ? 'Tüm halkalar açık' : 'كل الحلقات مفتوحة';
  }
  if (ring.kind === 'review') {
    return lang === 'tr'
      ? `Tekrar halkası 1.L–${ring.lessonTo}.L`
      : `حلقة مراجعة 1.L–${ring.lessonTo}.L`;
  }
  const lesson = LESSONS[ring.lessonTo - 1];
  const title = lesson
    ? (lang === 'tr' ? lesson.titleTr : lesson.titleAr) : '';
  return `${ring.lessonTo}.L · ${title}`;
}

/** Rule ids for a zone's gate production test. */
export function ringGateRuleIds(passed: number): string[] {
  const ring = currentRing(passed);
  if (!ring) return [];
  if (ring.kind === 'lesson') {
    const lesson = LESSONS[ring.lessonTo - 1];
    if (lesson && lesson.ruleIds.length > 0) {
      return lesson.ruleIds.slice(0, 2);
    }
    // Teach-only lesson: nearest earlier mapped rule keeps the test
    // a real production test of what was memorized so far.
    for (let i = ring.lessonTo - 2; i >= 0; i--) {
      const prev = LESSONS[i];
      if (prev && prev.ruleIds.length > 0) return [prev.ruleIds[0] as string];
    }
    return ['power'];
  }
  // Review ring: sample cumulative rules across 1..lessonTo.
  const ids: string[] = [];
  for (let i = 0; i < ring.lessonTo && ids.length < 3; i++) {
    const lesson = LESSONS[i];
    if (lesson && lesson.ruleIds.length > 0) {
      ids.push(lesson.ruleIds[0] as string);
    }
  }
  return ids.length > 0 ? ids : ['power'];
}

/**
 * Grandfather floor — ONE-TIME migration only (v2.6 ring seal).
 * Pre-seal saves honoured once: mastered lesson zones and far
 * visited regions imply broad territory, nobody loses earned land.
 * The store runs this exactly once (world.ringsMigrated), writes
 * the result into stored ringsPassed, then this derivation is
 * dead: visiting regions NEVER expands territory again (audit
 * S0-2 — the live floor rewarded escaping the ring).
 */
export function derivedPassedFloor(
  progress: Record<string, RuleProgress>,
  visitedRegions: number[],
): number {
  let floor = 0;
  for (const ring of RINGS) {
    if (ring.kind === 'review') {
      if (floor === ring.index) floor = ring.index + 1;
      continue;
    }
    const lesson = LESSONS[ring.lessonTo - 1];
    const mastered = lesson && lesson.ruleIds.length > 0
      && lesson.ruleIds.every((id) => isMastered(progress[id]));
    if (mastered && floor === ring.index) floor = ring.index + 1;
    else if (!mastered) break;
  }
  const uniqueVisited = new Set(
    visitedRegions.filter((n) => Number.isInteger(n) && n >= 1 && n <= 15));
  const visitedFloor = Math.min(
    RINGS.length, Math.max(0, uniqueVisited.size - 1) * 6);
  return Math.max(floor, visitedFloor);
}
/** Stored rings passed IS the territory level (v2.6: no live floor). */
export function effectivePassed(stored: number): number {
  return Math.min(RINGS.length, Math.max(0, Math.floor(stored) || 0));
}

// ---------------------------------------------------------------------------
// Territory law (v2.6 ring seal, docs/AUDIT_v26_ring_escape.md).
//
// One pure verdict decides whether a point may be occupied. Legal =
// inside the unlocked ring disc. Exempt = inside an AUTHORED zone
// whose unlock predicate is earned. Everything else — including ALL
// inland water (the NW lake highway, ponds, wade strips) — is
// denied territory. The verdict is medium-agnostic: swimming,
// wading, sailing, gliding, climbing and knockback all commit
// through it in the engine, every frame, at every heroPos writer.
// Terrain height / raw x NEVER feed the law (heroRegion is UI copy).
//
// Authored zone coordinates mirror terrain.ts (ISLAND, BAY,
// SEA_CHANNEL) and regions.ts (GATE_SITE, regions 14/15); a unit
// test pins them to those sources so they cannot drift silently.
// ---------------------------------------------------------------------------

export interface TerritoryCtx {
  /** Rings passed (stored, post-migration). */
  passed: number;
  /** Owns any ship: island + southern-bay water exemption. */
  hasShip: boolean;
  /** Sea gate open (ship + seaReady power): channel + continent. */
  seaGateOpen: boolean;
  /** Gate waters earned (seaReady power or black stones held). */
  gateEarned: boolean;
}
export type TerritoryVerdict = 'legal' | 'exempt' | 'denied';

export const EXEMPT_ZONES = {
  /** Mystery island disc (terrain ISLAND r15 + 6m water ring). */
  island: { x: 128, z: 238, radius: 21 },
  /**
   * Southern-bay WATER polygon: bay ellipse scaled to 0.92 so the
   * exempt area stays wet — the mainland shore (bayD ~1.0) is
   * denied, so a ship can never beach into unearned dry land.
   */
  bay: { x: 128, z: 258, rx: 98 * 0.92, rz: 88 * 0.92 },
  /** Sea channel strip (terrain SEA_CHANNEL) + continent east of it. */
  channel: { x0: 205, x1: 245 },
  /** Gate monument disc (regions GATE_SITE). */
  gate: { x: -40, z: 318, radius: 34 },
  /** Region 14 / 15 discs (regions REGIONS[13]/[14]). */
  region14: { x: 75, z: 185, radius: 29 },
  region15: { x: -40, z: 262, radius: 34 },
} as const;

/** Which authored exempt zone contains the point, if any. */
export function exemptZoneAt(
  x: number, z: number,
): 'island' | 'bay' | 'channel' | 'continent' | 'gate'
  | 'region14' | 'region15' | null {
  const e = EXEMPT_ZONES;
  if (Math.hypot(x - e.island.x, z - e.island.z) <= e.island.radius) {
    return 'island';
  }
  const bdx = (x - e.bay.x) / e.bay.rx;
  const bdz = (z - e.bay.z) / e.bay.rz;
  if (bdx * bdx + bdz * bdz <= 1) return 'bay';
  if (Math.hypot(x - e.gate.x, z - e.gate.z) <= e.gate.radius) return 'gate';
  if (Math.hypot(x - e.region14.x, z - e.region14.z) <= e.region14.radius) {
    return 'region14';
  }
  if (Math.hypot(x - e.region15.x, z - e.region15.z) <= e.region15.radius) {
    return 'region15';
  }
  if (x >= e.channel.x1) return 'continent';
  if (x >= e.channel.x0) return 'channel';
  return null;
}

function zoneEarned(
  zone: NonNullable<ReturnType<typeof exemptZoneAt>>, ctx: TerritoryCtx,
): boolean {
  switch (zone) {
    case 'island':
    case 'bay':
      return ctx.hasShip;
    case 'channel':
    case 'continent':
      return ctx.seaGateOpen;
    case 'gate':
    case 'region14':
    case 'region15':
      return ctx.gateEarned;
  }
}

/** The one territory verdict. Pure; no terrain, no medium. */
export function territoryVerdict(
  x: number, z: number, ctx: TerritoryCtx,
): TerritoryVerdict {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 'denied';
  if (distFromMain(x, z) <= unlockedRadius(ctx.passed)) return 'legal';
  const zone = exemptZoneAt(x, z);
  if (zone && zoneEarned(zone, ctx)) return 'exempt';
  return 'denied';
}

/** Single travel predicate for EVERY travel UI + teleport(). */
export function canTravelTo(
  x: number, z: number, ctx: TerritoryCtx,
): boolean {
  return territoryVerdict(x, z, ctx) !== 'denied';
}

/**
 * Clamp a guidance target (checkpoint / micro-beat / objective /
 * waypoint) into occupiable land: radial projection to R-0.6 for
 * ring territory. Targets inside an unearned exempt zone have no
 * honest clamp (projecting them to the ring would lie about the
 * destination) — returns null, caller suppresses the target.
 */
export function clampTargetToTerritory(
  x: number, z: number, ctx: TerritoryCtx,
): { x: number; z: number } | null {
  if (canTravelTo(x, z, ctx)) return { x, z };
  if (exemptZoneAt(x, z)) return null;
  return clampToUnlocked(x, z, ctx.passed);
}

/**
 * Legalise a saved spawn (audit S1-3): legal/exempt-earned spawns
 * stand; denied ring territory clamps radially to R-0.6; a spawn
 * inside an unearned exempt zone (island/continent/Gate without
 * the predicate — laundered or pre-seal) returns to base (0,9).
 */
export function legaliseSpawn(
  x: number, z: number, ctx: TerritoryCtx,
): { x: number; z: number } {
  if (canTravelTo(x, z, ctx)) return { x, z };
  if (exemptZoneAt(x, z)) return { x: 0, z: 9 };
  return clampToUnlocked(x, z, ctx.passed);
}

/**
 * Commit one proposed hero position through the wall (engine calls
 * this at EVERY heroPos writer). Returns the accepted point and
 * whether the wall denied the proposal. Behaviour by current
 * verdict:
 * - proposed occupiable: accept as-is.
 * - current legal, proposed denied: radial projection to R-0.6 —
 *   tangential motion survives (slide along the wall, no snap).
 * - current exempt, proposed denied: axis-separated slide, else
 *   stay (wall at the authored-zone edge; never a radial yank
 *   across the map).
 * - current denied (predicate lost mid-visit, e.g. sea gate
 *   re-closed by forgetting decay): movement that heads back
 *   toward occupiable land is allowed (radius shrinking, or
 *   westbound out of the channel/continent); anything deeper is
 *   refused in place. No free teleport in either direction.
 */
export function commitTerritory(
  curX: number, curZ: number, nextX: number, nextZ: number,
  ctx: TerritoryCtx,
): { x: number; z: number; denied: boolean } {
  if (canTravelTo(nextX, nextZ, ctx)) {
    return { x: nextX, z: nextZ, denied: false };
  }
  const cur = territoryVerdict(curX, curZ, ctx);
  if (cur === 'legal') {
    const c = clampToUnlocked(nextX, nextZ, ctx.passed);
    return { x: c.x, z: c.z, denied: true };
  }
  if (cur === 'exempt') {
    if (canTravelTo(nextX, curZ, ctx)) {
      return { x: nextX, z: curZ, denied: true };
    }
    if (canTravelTo(curX, nextZ, ctx)) {
      return { x: curX, z: nextZ, denied: true };
    }
    return { x: curX, z: curZ, denied: true };
  }
  // Current denied: only retreat toward occupiable land.
  const retreats = distFromMain(nextX, nextZ) < distFromMain(curX, curZ)
    || (curX >= EXEMPT_ZONES.channel.x0 && nextX < curX);
  if (retreats) return { x: nextX, z: nextZ, denied: true };
  return { x: curX, z: curZ, denied: true };
}
