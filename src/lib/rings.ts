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
 * Grandfather floor for existing saves: zones whose lesson rules
 * are already mastered count as passed, and far visited regions
 * imply broad territory — nobody gets locked out of earned land.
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
  const visitedFloor = Math.min(
    RINGS.length, Math.max(0, visitedRegions.length - 1) * 6);
  return Math.max(floor, visitedFloor);
}
export function effectivePassed(
  stored: number,
  progress: Record<string, RuleProgress>,
  visitedRegions: number[],
): number {
  return Math.min(RINGS.length, Math.max(
    stored, derivedPassedFloor(progress, visitedRegions)));
}
