/**
 * The Forgetting Field (v2.5): FSRS decay made spatial.
 *
 * Design donor: Vintage Story's temporal-stability zones (closed
 * source — pattern only, no code/assets/names). Translation: overdue
 * rules are not a number in a menu, they are weather. Each lesson
 * district whose rules are overdue grows a mist zone; at night the
 * field thickens; the companion warns and names the weakest rule;
 * reviewing (correct production) clears the fog instantly because
 * the due date moves forward.
 *
 * Hard law: NO punishment beyond the existing decay. Intensity here
 * drives only staging (fog density, vignette, HUD chip, companion
 * bark, horror pacing). XP decay stays exactly power.ts's
 * 25/overdue capped at DECAY_CAP, tokens are never touched, and
 * nothing is ever deleted. Review restores everything.
 *
 * Retrievability uses the FSRS forgetting-curve shape
 *   R(t, S) = (1 + t / (9S))^-1
 * with stability S from the FSRS card when present, else the rule's
 * scheduled interval as a proxy. R = 0.9 at t = S (the FSRS
 * definition of stability), which is exactly when the rule is due.
 */
import type { RuleProgress } from './chain';
import { RULES, RULE_BY_ID } from './rules';
import { dueQueue } from './world';
import { DECAY_CAP, DECAY_PER_OVERDUE } from './power';

const DAY_MS = 86_400_000;
const clamp01 = (v: number): number =>
  Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

export type ForgettingLevel = 'clear' | 'mist' | 'fog' | 'storm';

export interface ForgettingZone {
  districtId: string;
  /** 0..1 mist thickness over this lesson city. */
  intensity: number;
  overdueCount: number;
  maxOverdueDays: number;
  /** Weakest overdue rule in the zone (dueQueue order), if any. */
  weakestRuleId: string | null;
}

export interface ForgettingField {
  /** 0..1 global intensity (staging only, never extra punishment). */
  intensity: number;
  level: ForgettingLevel;
  overdueCount: number;
  maxOverdueDays: number;
  /** Weakest-first overdue rule ids (existing dueQueue order). */
  weakestRuleIds: string[];
  /** XP decay currently applied — mirrors power.ts exactly. */
  decayXp: number;
  zones: ForgettingZone[];
  /** Night thickens the field (staging multiplier already applied). */
  nightAmplified: boolean;
}

/** FSRS-shaped retrievability: 0.9 when elapsed == stability. */
export function retrievability(
  elapsedDays: number, stabilityDays: number,
): number {
  const s = Math.max(stabilityDays, 0.05);
  const t = Math.max(elapsedDays, 0);
  return Math.pow(1 + t / (9 * s), -1);
}

export interface FsrsCardLike {
  stability: number;
  lastReviewAt: number | null;
  dueAt: number;
}

/**
 * Per-rule forgetting pressure 0..1: 0 while comfortably remembered,
 * rising as retrievability falls below the 0.9 due threshold.
 */
export function rulePressure(
  progress: RuleProgress | undefined,
  card: FsrsCardLike | undefined,
  now: number,
): number {
  if (!progress && !card) return 0; // never learned: no fog, no blame
  const dueAt = card?.dueAt ?? progress?.dueAt ?? now;
  if (now < dueAt) {
    // Approaching due: a whisper of mist in the last 10% of interval.
    const stability = card?.stability
      ?? Math.max(progress?.intervalDays ?? 1, 0.05);
    const last = card?.lastReviewAt ?? (dueAt - stability * DAY_MS);
    const elapsed = (now - last) / DAY_MS;
    const r = retrievability(elapsed, stability);
    return clamp01((0.95 - r) / 0.05) * 0.15;
  }
  const overdueDays = (now - dueAt) / DAY_MS;
  const stability = card?.stability
    ?? Math.max(progress?.intervalDays ?? 1, 0.35);
  const r = retrievability(stability + overdueDays, stability);
  // r = 0.9 at due, ~0.5 after ~8 stability-lengths overdue.
  return clamp01((0.9 - r) / 0.45);
}

export function forgettingLevel(intensity: number): ForgettingLevel {
  if (intensity < 0.08) return 'clear';
  if (intensity < 0.32) return 'mist';
  if (intensity < 0.62) return 'fog';
  return 'storm';
}

/**
 * Compute the field from the existing due queue. `night` amplifies
 * staging intensity (x1.35, capped) — the same overdue rules simply
 * *manifest* harder after dark; decayXp is identical day and night.
 */
export function forgettingField(
  progress: Record<string, RuleProgress>,
  fsrs: Record<string, FsrsCardLike> = {},
  now = Date.now(),
  night = false,
): ForgettingField {
  const weakestRuleIds = dueQueue(progress, now);
  const overdueCount = weakestRuleIds.length;
  let maxOverdueDays = 0;
  const byDistrict = new Map<string, ForgettingZone & { sum: number }>();
  for (const rule of RULES) {
    const p = progress[rule.id];
    const pressure = rulePressure(p, fsrs[rule.id], now);
    if (pressure <= 0 && !(p && p.dueAt <= now)) continue;
    let zone = byDistrict.get(rule.district);
    if (!zone) {
      zone = {
        districtId: rule.district, intensity: 0, overdueCount: 0,
        maxOverdueDays: 0, weakestRuleId: null, sum: 0,
      };
      byDistrict.set(rule.district, zone);
    }
    zone.sum += pressure;
    if (p && p.dueAt <= now) {
      zone.overdueCount += 1;
      const od = (now - p.dueAt) / DAY_MS;
      zone.maxOverdueDays = Math.max(zone.maxOverdueDays, od);
      maxOverdueDays = Math.max(maxOverdueDays, od);
    }
  }
  // Weakest rule per zone follows the global dueQueue order.
  for (const id of weakestRuleIds) {
    const district = RULE_BY_ID[id]?.district;
    const zone = district ? byDistrict.get(district) : undefined;
    if (zone && zone.weakestRuleId === null) zone.weakestRuleId = id;
  }
  const zones: ForgettingZone[] = [...byDistrict.values()]
    .map(({ sum, ...zone }) => ({
      ...zone,
      // Saturating: first overdue rule mists the city, more deepen it.
      intensity: clamp01(1 - Math.exp(-sum * 0.9)),
    }))
    .filter((z) => z.intensity > 0.02)
    .sort((a, b) => b.intensity - a.intensity);

  // Global intensity: count pressure + depth pressure, saturating.
  const countPart = clamp01(overdueCount / 8);
  const depthPart = clamp01(maxOverdueDays / 6);
  let intensity = clamp01(countPart * 0.62 + depthPart * 0.38);
  if (overdueCount === 0) intensity = Math.min(intensity, 0.07);
  const nightAmplified = night && intensity > 0;
  if (night) intensity = clamp01(intensity * 1.35);

  return {
    intensity,
    level: forgettingLevel(intensity),
    overdueCount,
    maxOverdueDays,
    weakestRuleIds,
    decayXp: Math.min(DECAY_CAP, overdueCount * DECAY_PER_OVERDUE),
    zones,
    nightAmplified,
  };
}

/** HUD/companion copy for the field. Names the fix, never just "wrong". */
export function forgettingText(
  field: ForgettingField, lang: 'tr' | 'ar',
): { title: string; body: string } | null {
  if (field.level === 'clear' || field.overdueCount === 0) return null;
  const weakest = field.weakestRuleIds[0]
    ? RULE_BY_ID[field.weakestRuleIds[0]] : undefined;
  const ruleName = weakest
    ? (lang === 'tr' ? weakest.nameTr : weakest.nameAr) : '';
  if (lang === 'tr') {
    return {
      title: field.level === 'storm' ? 'Unutma Fırtınası'
        : field.level === 'fog' ? 'Unutma Sisi' : 'Unutma Pusu',
      body: `${field.overdueCount} kural tekrar bekliyor`
        + (ruleName ? ` — önce: ${ruleName}` : '')
        + `. Üret, sis dağılsın, gücün geri gelsin.`,
    };
  }
  return {
    title: field.level === 'storm' ? 'عاصفة النسيان'
      : field.level === 'fog' ? 'ضباب النسيان' : 'غشاوة النسيان',
    body: `${field.overdueCount} قاعدة تنتظر المراجعة`
      + (ruleName ? ` — أولا: ${ruleName}` : '')
      + `. اكتبها من ذاكرتك فيتبدد الضباب وتعود قوتك.`,
  };
}
