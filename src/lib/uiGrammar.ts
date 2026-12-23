/**
 * v2.6 UI grammar — pure selectors behind the Palworld-shaped
 * interface (layout/flow grammar only; every noun, number and rule
 * is ours). No React, no store: World3D/MapHud render these verdicts,
 * unit tests pin them.
 *
 * Laws encoded here:
 * - Centre band is a QUEUE, never a stack: challenge > capture
 *   readout > toast > objective. Exactly one centre element renders.
 * - Capture % is deterministic mastery, never RNG: it is the exact
 *   fraction of the real capture law already earned
 *   (mean family masteryFraction / CAPTURE_THRESHOLD, capped 100).
 *   The three "shakes" rehearse already-mastered rule formulas;
 *   below 100% the third shake fails BY DESIGN and names the exact
 *   rule to go recall. Failure is a study pointer, never luck.
 * - Tokens (spendable) and XP (unspent hero power) never share a
 *   cluster; bag entries keep that split visible.
 */
import { CAPTURE_THRESHOLD, type BuildingId, type MaterialId } from './world';
import type { ShopKind } from './economy';

// ------------------------------------------------------------------
// Centre-band queue
// ------------------------------------------------------------------
export type CentreBand = 'challenge' | 'capture' | 'toast' | 'objective'
  | 'none';

export function centreBandWinner(flags: {
  challenge: boolean; capture: boolean; toast: boolean;
  objective: boolean;
}): CentreBand {
  if (flags.challenge) return 'challenge';
  if (flags.capture) return 'capture';
  if (flags.toast) return 'toast';
  if (flags.objective) return 'objective';
  return 'none';
}

// ------------------------------------------------------------------
// HUD auto-hide (show on change, fade at rest; danger always wakes)
// ------------------------------------------------------------------
export type HudMode = 'auto' | 'always' | 'minimal';

export function hudFaded(args: {
  mode: HudMode; msSinceChange: number; danger: boolean;
  overlayOpen: boolean;
}): boolean {
  if (args.overlayOpen || args.danger) return false;
  if (args.mode === 'always') return false;
  return args.msSinceChange >= 4000;
}

// ------------------------------------------------------------------
// Deterministic capture readout
// ------------------------------------------------------------------
export interface CaptureRuleFact {
  id: string;
  /** masteryFraction 0..1 for this rule. */
  fraction: number;
  mastered: boolean;
}

export interface CaptureReadout {
  /** Exact % of the capture law earned, 0..100 (integer). */
  pct: number;
  /** True when the law is met (creature joins / has joined). */
  ready: boolean;
  masteredCount: number;
  totalRules: number;
  /** Weakest unmastered rule ids first — the study pointer. */
  missingRuleIds: string[];
  /** Up to 3 mastered rule ids the shake beats rehearse. */
  shakeRuleIds: string[];
  /** Routing when ready: free team slot index, or 'base'. */
  route: number | 'base' | null;
}

export function captureReadout(args: {
  /** Mean masteryFraction of the species' family (album.avg). */
  avg: number;
  rules: CaptureRuleFact[];
  teamSize: number;
  teamSlots: number;
}): CaptureReadout {
  const avg = Math.max(0, Math.min(1, args.avg));
  const pct = Math.min(100, Math.floor((avg / CAPTURE_THRESHOLD) * 100));
  const ready = avg >= CAPTURE_THRESHOLD;
  const missing = args.rules
    .filter((r) => !r.mastered)
    .sort((a, b) => a.fraction - b.fraction)
    .map((r) => r.id);
  const mastered = args.rules.filter((r) => r.mastered);
  return {
    pct: ready ? 100 : pct,
    ready,
    masteredCount: mastered.length,
    totalRules: args.rules.length,
    missingRuleIds: missing,
    shakeRuleIds: mastered.slice(0, 3).map((r) => r.id),
    route: ready
      ? (args.teamSize < args.teamSlots ? args.teamSize : 'base')
      : null,
  };
}

// ------------------------------------------------------------------
// Party slot state (capsule bar / box / detail share one vocabulary)
// ------------------------------------------------------------------
export type SlotState = 'out' | 'capsule' | 'work' | 'sleep' | 'fainted'
  | 'empty';

export function slotState(args: {
  id: string | null;
  summonedId: string | null;
  faintedId: string | null;
  /** Vitality state for captured species, if known. */
  vitality?: 'awake' | 'drowsy' | 'sleeping' | 'weakened';
  /** Job state in the world: follow jobs never "work". */
  worldState?: 'follow' | 'work' | 'sleep';
}): SlotState {
  if (!args.id) return 'empty';
  if (args.faintedId === args.id) return 'fainted';
  if (args.summonedId === args.id) return 'out';
  if (args.vitality === 'sleeping' || args.vitality === 'weakened'
    || args.worldState === 'sleep') return 'sleep';
  if (args.worldState === 'work') return 'work';
  return 'capsule';
}

// ------------------------------------------------------------------
// Bag (inventory grid) entries
// ------------------------------------------------------------------
export type BagCategory = 'material' | 'mount' | 'ship' | 'gear'
  | 'cosmetic' | 'building';

export interface BagEntry {
  key: string;
  category: BagCategory;
  icon: string;
  nameTr: string;
  nameAr: string;
  descTr: string;
  descAr: string;
  count: number | null;
  owned: boolean;
  equipped: boolean;
  /** Shop item id when equippable from the bag. */
  equipId: string | null;
}

export function bagCategoryForShop(kind: ShopKind): BagCategory {
  if (kind === 'mount' || kind === 'vehicle') return 'mount';
  if (kind === 'ship') return 'ship';
  if (kind === 'cosmetic') return 'cosmetic';
  return 'gear';
}

// ------------------------------------------------------------------
// Build menu categories (crafting grammar: category -> recipe -> detail)
// ------------------------------------------------------------------
export type BuildCategory = 'base' | 'work' | 'decor' | 'travel';

export const BUILD_CATEGORY: Record<BuildingId, BuildCategory> = {
  campfire: 'base',
  house: 'base',
  station: 'work',
  museum: 'decor',
  gate: 'travel',
};

export const BUILD_CATEGORY_TEXT: Record<BuildCategory, {
  icon: string; tr: string; ar: string;
}> = {
  base: { icon: '🏠', tr: 'Üs', ar: 'القاعدة' },
  work: { icon: '🔨', tr: 'Çalışma', ar: 'العمل' },
  decor: { icon: '🏛️', tr: 'Koleksiyon', ar: 'المجموعة' },
  travel: { icon: '⛩️', tr: 'Yolculuk', ar: 'السفر' },
};

/** Material ids in bag order (stable grid, empties stay visible). */
export const BAG_MATERIAL_ORDER: MaterialId[] = [
  'ember', 'pearl', 'crystal', 'iron', 'rune', 'amber', 'star',
];

// ------------------------------------------------------------------
// Next-unlocks ladder (technology-tree grammar, memorization gates)
// ------------------------------------------------------------------
export interface UnlockFact {
  icon: string;
  nameTr: string;
  nameAr: string;
  /** Exact gate in plain words, both languages. */
  gateTr: string;
  gateAr: string;
  done: boolean;
}

export function sortUnlocks(facts: UnlockFact[]): UnlockFact[] {
  // Locked first (the ladder you climb), done last (the proof).
  return [...facts].sort((a, b) => Number(a.done) - Number(b.done));
}
