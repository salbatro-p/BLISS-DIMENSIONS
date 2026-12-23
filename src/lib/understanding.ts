/**
 * v2.6 understanding checks (plan §4): pure production-check logic.
 * Every kind is tile assembly in exact order — no MCQ anywhere.
 * Progress is recorded separately from the mastery gate (plan law 10):
 * understood = >=2 check kinds passed in >=2 spaced sessions.
 */
import type { CheckKind, UnderstandingCheck, WhyCard } from './why';
import type { TrapCategory } from './types';

export interface UnderstandingProgress {
  /** Why-card views (first-contact teach). */
  seen: number;
  /** Distinct check kinds passed. */
  checksPassed: string[];
  /** Session dates (yyyy-mm-dd) with a passed check. */
  correctSessions: string[];
  lapses: number;
  lastAt: number;
}
export const freshUnderstanding = (): UnderstandingProgress => ({
  seen: 0, checksPassed: [], correctSessions: [], lapses: 0, lastAt: 0,
});

export type UnderstandingState =
  | 'unseen' | 'introduced' | 'understood';

export function understandingState(
  p: UnderstandingProgress | undefined,
): UnderstandingState {
  if (!p || p.seen === 0) return 'unseen';
  if (p.checksPassed.length >= 2 && p.correctSessions.length >= 2) {
    return 'understood';
  }
  return 'introduced';
}

export function recordWhyView(
  p: UnderstandingProgress | undefined, now = Date.now(),
): UnderstandingProgress {
  const base = p ?? freshUnderstanding();
  return { ...base, seen: base.seen + 1, lastAt: now };
}

export function recordCheckResult(
  p: UnderstandingProgress | undefined,
  kind: CheckKind, correct: boolean, now = Date.now(),
): UnderstandingProgress {
  const base = p ?? freshUnderstanding();
  const day = new Date(now).toISOString().slice(0, 10);
  if (!correct) {
    return { ...base, seen: Math.max(1, base.seen),
      lapses: base.lapses + 1, lastAt: now };
  }
  return {
    ...base,
    seen: Math.max(1, base.seen),
    checksPassed: base.checksPassed.includes(kind)
      ? base.checksPassed : [...base.checksPassed, kind],
    correctSessions: base.correctSessions.includes(day)
      ? base.correctSessions : [...base.correctSessions, day],
    lastAt: now,
  };
}

/**
 * Pick the next check for a card: a kind not yet passed first
 * (understanding duel), else rotate by lapses so review varies.
 */
export function nextCheck(
  card: WhyCard, p: UnderstandingProgress | undefined,
): UnderstandingCheck {
  const passed = new Set(p?.checksPassed ?? []);
  const fresh = card.checks.find((c) => !passed.has(c.kind));
  if (fresh) return fresh;
  const i = (p?.lapses ?? 0) % card.checks.length;
  return card.checks[i] as UnderstandingCheck;
}

/** The error-repair check for a card (failure repair beat). */
export function repairCheck(card: WhyCard): UnderstandingCheck {
  return card.checks.find((c) => c.kind === 'error-repair')
    ?? (card.checks[0] as UnderstandingCheck);
}

export interface CheckPlan {
  check: UnderstandingCheck;
  /** Correct parts in exact order (language-resolved). */
  parts: string[];
  /** Shuffled tile bank: parts + near-miss distractors. */
  bank: string[];
  /** Prefilled prefix length from scaffold fading. */
  prefilled: number;
}

/** Deterministic shuffle (seeded) so tests/screenshots are stable. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return ((h >>> 0) % 100000) / 100000;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/**
 * Build a playable plan. Scaffold fading (plan §4.1): first contact
 * shows all but the last part prefilled (backward fading), later the
 * full production is demanded. `seen` drives the fade.
 */
export function buildCheckPlan(
  check: UnderstandingCheck, lang: 'tr' | 'ar',
  seen: number, seed = check.id,
): CheckPlan {
  const parts = lang === 'ar' && check.tiles.partsAr
    ? check.tiles.partsAr : check.tiles.parts;
  const prefilled = seen === 0 && parts.length > 1
    ? parts.length - 1 : 0;
  const bank = seededShuffle(
    [...parts.slice(prefilled), ...check.tiles.distractors], seed);
  return { check, parts, bank, prefilled };
}

/** Exact-order production check (encounter contract). */
export function checkProduction(
  plan: CheckPlan, assembled: string[],
): boolean {
  return assembled.length === plan.parts.length
    && assembled.every((t, i) => t === plan.parts[i]);
}

export function correctPrefix(
  plan: CheckPlan, assembled: string[],
): number {
  let n = 0;
  while (n < assembled.length && assembled[n] === plan.parts[n]) n++;
  return n;
}

/**
 * Diagnose wrong tiles against the card's misconception (plan §4.2
 * just-in-time repair): if a wrong tile is the authored wrong form or
 * a near-miss distractor, name the trap category for the repair card.
 */
export function diagnoseWrongTiles(
  card: WhyCard, assembled: string[], correctParts: string[],
): { category: TrapCategory; wrongTiles: string[] } | null {
  const wrongTiles = assembled.filter(
    (t, i) => t !== correctParts[i]);
  if (wrongTiles.length === 0) return null;
  return { category: card.misconception.category, wrongTiles };
}
