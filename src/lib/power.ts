/**
 * Hero POWER (XP) — pure logic, derived, never stored.
 *
 * User correction (2026-12-22): XP is POWER, never currency. It is
 * never spent, never deducted by a shop, never "earned" as a payout.
 * Tokens (economy.ts) buy things; XP only measures how strong the
 * hero's memorized rule arsenal actually is right now. Because it is
 * derived from live progress, forgetting genuinely weakens the hero
 * (overdue decay) and reviewing genuinely restores power instantly.
 *
 * Scale (better-logic notes):
 * - Each of the 31 primitive rules is worth up to 1000 XP, so
 *   maxXp = 31_000. A huge number is therefore only reachable near
 *   full mastery — there is no grinding shortcut.
 * - Partial progress earns at most 600 of a rule's 1000 XP
 *   (600 * masteryFraction). The last 400 XP is a verification
 *   bonus paid only by isMastered() — correct production across
 *   >=3 spaced sessions, >=3 mechanics, near-miss + condition.
 *   Seeing a rule, or even almost mastering every rule, cannot
 *   fake the top of the scale: 31 near-mastered rules cap at
 *   ~18_600 XP (60%), far below the sea gate.
 * - Companions / hybrids / buildings add a small bonus, hard-capped
 *   at 5% of maxXp (1_550). The world you built amplifies power;
 *   it can never substitute for memorization.
 * - Decay: every overdue due rule subtracts 25 XP (capped at 775).
 *   Gentle, fully recoverable: review the rule, its due date moves
 *   forward, the XP returns in the same instant. Nothing is deleted.
 *
 * The great sea crossing (far continent = exam application under
 * pressure, see continent.ts): a ship alone is NOT enough. Buying a
 * boat with tokens opens the small island hop (any boat, no power
 * check — that stays as economy.ownsShip already allows), but the
 * great crossing additionally demands real power: >=28 of 31 rules
 * verified-mastered AND xp >= 90% of maxXp. A rich but forgetful
 * hero stays home; a strong hero still needs a hull.
 *
 * Compatibility: world.heroPower() is the old small aggregate the
 * 3D HUD reads (mastered*10 + companions + base - overdue*2). It is
 * left untouched; heroXp() is the canonical power scale going
 * forward and the HUD can migrate to xp/level/fraction when ready.
 */
import { isMastered, masteryFraction, type RuleProgress } from './chain';
import { RULES } from './rules';
import { dueQueue, type WorldState } from './world';

/** XP value of one fully verified-mastered rule. */
export const XP_PER_RULE = 1000;
/** Partial progress caps here; the rest is verification-only. */
export const UNMASTERED_XP_CAP = 600;
/** Companions/hybrids/buildings bonus cap, as a fraction of maxXp. */
export const BONUS_CAP_FRACTION = 0.05;
/** Gentle forgetting penalty per overdue due rule. */
export const DECAY_PER_OVERDUE = 25;
/** Decay never exceeds this (25 * 31 rules), however long the fog. */
export const DECAY_CAP = DECAY_PER_OVERDUE * RULES.length;
/** Verified-mastered rules required for the great sea crossing. */
export const SEA_MASTERED_REQUIRED = 28;
/** Fraction of maxXp required for the great sea crossing. */
export const SEA_XP_FRACTION = 0.9;
export const MAX_LEVEL = 20;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

export interface HeroXp {
  /** Current power, 0..maxXp. Derived; never stored, never spent. */
  xp: number;
  /** 31 rules * 1000 = 31_000. */
  maxXp: number;
  /** xp / maxXp, clamped 0..1 (HUD bar). */
  fraction: number;
  /** 1..20, sqrt curve over fraction (fast early, earned late). */
  level: number;
  masteredCount: number;
  totalRules: number;
  /** Rules currently due/overdue (weakest-first queue length). */
  overdueCount: number;
  /** XP currently subtracted by overdue decay (0 when all reviewed). */
  decay: number;
  /** Power side of the sea gate: mastered + xp thresholds met. */
  seaReady: boolean;
  /** round(0.9 * maxXp) = 27_900. */
  seaXpRequired: number;
  seaMasteredRequired: number;
}

/** One rule's XP: progress up to 600, verified mastery the full 1000. */
function ruleXp(p: RuleProgress | undefined): number {
  if (!p) return 0;
  if (isMastered(p)) return XP_PER_RULE;
  return Math.round(UNMASTERED_XP_CAP * masteryFraction(p));
}

/**
 * World bonus: companions 40 XP per evolution stage, hybrids 100,
 * buildings 30 per level — hard-capped at 5% of maxXp so the base
 * can amplify memorization but never replace it.
 */
function worldBonus(world: WorldState, maxXp: number): number {
  const companions = Object.values(world.creatures)
    .reduce((s, c) => s + c.stage * 40, 0);
  const hybrids = world.hybrids.length * 100;
  const buildings = Object.values(world.buildings)
    .reduce((s, b) => s + (b?.level ?? 0) * 30, 0);
  return Math.min(
    Math.round(maxXp * BONUS_CAP_FRACTION),
    companions + hybrids + buildings,
  );
}

/**
 * The hero's current power. Pure derivation from (progress, world,
 * now): call it whenever the HUD or a gate needs the truth; there
 * is no stored XP balance anywhere to drift out of sync.
 */
export function heroXp(
  progress: Record<string, RuleProgress>,
  world: WorldState,
  now = Date.now(),
): HeroXp {
  const totalRules = RULES.length;
  const maxXp = totalRules * XP_PER_RULE;
  const masteredCount = RULES
    .filter((r) => isMastered(progress[r.id])).length;
  const base = RULES.reduce((s, r) => s + ruleXp(progress[r.id]), 0);
  const overdueCount = dueQueue(progress, now).length;
  const decay = Math.min(DECAY_CAP, overdueCount * DECAY_PER_OVERDUE);
  const xp = clamp(base + worldBonus(world, maxXp) - decay, 0, maxXp);
  const fraction = clamp(xp / maxXp, 0, 1);
  const seaXpRequired = Math.round(SEA_XP_FRACTION * maxXp);
  return {
    xp,
    maxXp,
    fraction,
    // Sqrt curve: level 10 at 25% power, 14 at 50%, 19 at the sea
    // gate (~90%), 20 only at a perfect, fully-reviewed arsenal.
    level: clamp(1 + Math.floor((MAX_LEVEL - 1) * Math.sqrt(fraction)), 1, MAX_LEVEL),
    masteredCount,
    totalRules,
    overdueCount,
    decay,
    seaReady: masteredCount >= SEA_MASTERED_REQUIRED && xp >= seaXpRequired,
    seaXpRequired,
    seaMasteredRequired: SEA_MASTERED_REQUIRED,
  };
}

/**
 * Losing XP re-imposes memorization: every rule whose decay is
 * currently subtracting power returns as a revenge encounter,
 * weakest first (the spawn director's dueQueue order). Clearing
 * the queue is exactly how the lost XP is won back — there is no
 * other way, by design.
 */
export function xpLossReimposes(
  progress: Record<string, RuleProgress>,
  now = Date.now(),
): { dueRuleIds: string[]; revengeCount: number } {
  const dueRuleIds = dueQueue(progress, now);
  return { dueRuleIds, revengeCount: dueRuleIds.length };
}

/**
 * The great-crossing gate. `ownsShip` is the caller's hull check
 * (economy.ownsShip(world.economy)); the small island hop does NOT
 * use this gate — any boat sails there regardless of power.
 * Power is reported before the ship: tokens can buy a hull in an
 * afternoon, but 28 verified rules cannot be bought at all, so the
 * honest long-term blocker is named first.
 */
export function seaGateCheck(
  xp: HeroXp,
  ownsShip: boolean,
): { canCross: boolean; reason: 'ok' | 'no-ship' | 'power' } {
  if (!xp.seaReady) return { canCross: false, reason: 'power' };
  if (!ownsShip) return { canCross: false, reason: 'no-ship' };
  return { canCross: true, reason: 'ok' };
}
