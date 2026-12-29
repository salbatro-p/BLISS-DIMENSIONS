import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { z } from 'zod';
import type { Lang, TrapCategory } from './types';
import { newSm2, sm2Review, type Sm2State } from './sm2';
import { recordCast, type RuleProgress } from './chain';
import {
  applyProduction, claimQuest, collectCreatureWork, craftBuilding,
  ensureDailyQuests, freshWorld, placeBuilding, scheduleCast,
  setCreatureJob as setCreatureJobWorld, syncCreatures, syncStory,
  upgradeBuilding, worldFromProgress,
  type BuildingId, type CreatureJob, type Placement, type WorldEvent,
  type WorldState,
} from './world';
import {
  ENCOUNTER_BY_ID, resolveEncounter,
  type EncounterOutcome, type EncounterTypeId,
} from './encounters';
import { FAMILY_MATERIAL, isProductionEvent } from './world';
import { RULE_BY_ID } from './rules';
import {
  TOKEN_REWARDS, buyItem, equipItem, type BuyReason,
} from './economy';
import { districtStates } from './world';
import { heroXp } from './power';
import {
  advanceTutorial, ensureTutorial, skipTutorial,
} from './tutorial';
import { chargePartner, spendPartnerSkill } from './companions';
import {
  recordCheckResult, recordWhyView,
} from './understanding';
import type { CheckKind } from './why';
import { switchCost } from './summonCombat';
import { RINGS, derivedPassedFloor } from './rings';
import { LESSONS } from './lessons';
import { RULES } from './rules';

export type Screen = 'title' | 'home' | 'lessons' | 'storm' | 'boss' | 'grader' | 'nemesis' | 'ironman' | 'daily' | 'chain' | 'world';

const Sm2Schema = z.object({
  repetitions: z.number().int().nonnegative(),
  easiness: z.number().min(1.3),
  intervalDays: z.number().nonnegative(),
  dueAt: z.number(),
});

/** Persisted shape, versioned + validated. Unknown fields are
 * stripped (tolerant); corrupt known fields fall to backup recovery. */
const RuleProgressSchema = z.object({
  scaffold: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  correctSessions: z.array(z.string()),
  dueAt: z.number(),
  intervalDays: z.number().nonnegative(),
  casts: z.number().int().nonnegative(),
  correctCasts: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  mechanics: z.array(z.string()).default([]),
  nearMiss: z.boolean().default(false),
  condition: z.boolean().default(false),
  bestMs: z.number().nonnegative().default(0),
});
const ChainSchema = z.object({
  rules: z.record(z.string(), RuleProgressSchema),
  insight: z.number().int().nonnegative(),
  bestWave: z.number().int().nonnegative(),
  runs: z.number().int().nonnegative(),
  relics: z.array(z.string()),
  /** Orbit-chain position in the ordered rule sequence. */
  chainIndex: z.number().int().nonnegative(),
  decorations: z.array(z.string()).default([]),
  chainBest: z.number().int().nonnegative(),
  missions: z.object({
    date: z.string(),
    collected: z.number().int().nonnegative(),
    casts: z.number().int().nonnegative(),
    bestCombo: z.number().int().nonnegative(),
    claimed: z.array(z.string()),
  }),
});
export type ChainState = z.infer<typeof ChainSchema>;
export const FRESH_CHAIN: ChainState = {
  rules: {}, insight: 0, bestWave: 0, runs: 0, relics: [],
  chainIndex: 0, chainBest: 0, decorations: [],
  missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
};

const nnInt = z.number().int().nonnegative();
// v2.6 ring seal schema bounds: out-of-range save values are
// clamped/filtered, never a whole-save rejection (audit S1-3).
const clampNum = (lo: number, hi: number) =>
  z.number().transform((n) => Math.min(hi, Math.max(lo,
    Number.isFinite(n) ? n : lo)));
const WorldSchema = z.object({
  materials: z.object({
    ember: nnInt, pearl: nnInt, crystal: nnInt, iron: nnInt,
    rune: nnInt, amber: nnInt, star: nnInt,
  }),
  creatures: z.record(z.string(), z.object({
    speciesId: z.string(),
    capturedAt: z.number(),
    stage: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    job: z.enum(['gather', 'craft', 'cook', 'guard', 'scout', 'sing']),
    lastWorkDate: z.string(),
  })),
  hybrids: z.array(z.string()),
  buildings: z.partialRecord(
    z.enum(['campfire', 'station', 'house', 'museum', 'gate']),
    z.object({
      level: z.number().int().min(1).max(3),
      builtAt: z.number(),
      placement: z.object({
        x: z.number().int(), z: z.number().int(),
        rot: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
      }).nullable(),
    }),
  ),
  fsrs: z.record(z.string(), z.object({
    stability: z.number().nonnegative(),
    difficulty: z.number().nonnegative(),
    reps: nnInt, lapses: nnInt,
    state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    scheduledDays: z.number().nonnegative(),
    lastReviewAt: z.number().nullable(),
    dueAt: z.number(),
  })),
  quests: z.object({
    date: z.string(),
    list: z.array(z.object({
      id: z.string(), date: z.string(),
      kind: z.enum(['produce', 'expedition', 'review-due', 'near-miss', 'condition']),
      family: z.enum(['power', 'trig', 'explog', 'structure', 'limit', 'integral']).nullable(),
      districtId: z.string().nullable(),
      target: z.number().int().positive(), progress: nnInt,
      rewardInsight: nnInt,
      rarity: z.enum(['common', 'rare', 'epic']),
      titleTr: z.string(), titleAr: z.string(),
      descTr: z.string(), descAr: z.string(),
      claimed: z.boolean(), cliffhanger: z.string().nullable(),
    })),
  }),
  story: z.object({ unlockedChapters: z.array(z.string()) }),
  productionCount: nnInt,
  lastProductionDate: z.string(),
  encounters: z.object({
    stolenInsight: nnInt,
    stolenTokens: nnInt.default(0),
    stolenMaterials: z.partialRecord(
      z.enum(['ember', 'pearl', 'crystal', 'iron', 'rune', 'amber', 'star']),
      nnInt),
    completed: z.record(z.string(), nnInt),
    lastAt: z.record(z.string(), z.number()),
  }).default({
    stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
    completed: {}, lastAt: {},
  }),
  economy: z.object({
    tokens: nnInt,
    owned: z.array(z.string()),
    mountId: z.string().nullable(),
    hat: z.boolean(),
    capeColor: z.string().nullable(),
  }).default({
    tokens: 0, owned: [], mountId: null, hat: false, capeColor: null,
  }),
  // v2.1 far continent + POI claims. Defaulted so every pre-v2.1 v4
  // save parses unchanged (migration-safe, no version bump needed).
  continent: z.object({
    claimedWaves: z.array(z.string()),
    claimedPois: z.array(z.string()),
    blackStones: nnInt.default(0),
    finalWarWon: z.boolean().default(false),
    gateOpen: z.boolean().default(false),
    visitedRegions: z.array(z.number()).transform((a) => [...new Set(
      a.filter((n) => Number.isInteger(n) && n >= 1 && n <= 15))])
      .default([]),
    visitedPlaces: z.array(z.string()).transform((a): string[] => [...new Set(
      a.filter((v) => v === 'island' || v === 'continent'
        || v === 'gate'))]).default([]),
    waypoint: z.object({ x: clampNum(-340, 340), z: clampNum(-340, 340) })
      .nullable().default(null),
  }).default({
    claimedWaves: [], claimedPois: [],
    blackStones: 0, finalWarWon: false, gateOpen: false,
    visitedRegions: [], visitedPlaces: [], waypoint: null,
  }),
  tutorial: z.object({
    status: z.enum(['not-started', 'active', 'done', 'skipped']),
    step: z.enum(['move', 'look-gate', 'companion', 'blob-help', 'produce',
  'mushroom-help', 'bond',
      'campfire', 'ambush', 'map', 'wishlist', 'mayor', 'release']),
    guideId: z.string().nullable(),
  }).default({ status: 'not-started', step: 'move', guideId: null }),
  partner: z.object({
    activeId: z.string().nullable(),
    charge: nnInt,
    shieldNext: z.boolean().default(false),
    extraFlashNext: z.boolean().default(false),
    bond: nnInt.max(100).default(0),
    team: z.array(z.string()).max(3).default([]),
    summonedId: z.string().nullable().default(null),
    introduced: z.array(z.string()).default([]),
    faintedId: z.string().nullable().default(null),
  }).default({
    activeId: null, charge: 0, shieldNext: false, extraFlashNext: false,
    bond: 0, team: [], summonedId: null, introduced: [], faintedId: null,
  }),
  wishlist: z.array(z.string()).default([]),
  /** Concentric lesson rings passed (player level, v2.5). */
  ringsPassed: clampNum(0, RINGS.length)
    .transform((n) => Math.floor(n)).default(0),
  /** v2.6: grandfather migration ran (absent in pre-seal saves). */
  ringsMigrated: z.boolean().default(false),
});
export type { WorldState };

/** v2 persisted shape (pre-Chain-Reaction), accepted for migration. */
const PersistedV2Schema = z.object({
  version: z.literal(2),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.object({
    seen: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  })),
  bossesDefeated: z.array(z.string()),
  misconceptions: z.record(z.string(), z.number().int().nonnegative()),
  dailyBest: z.number().int().nonnegative(),
  dailyLastDate: z.string(),
  dailyLastScore: z.number().int().nonnegative(),
});

export const PersistedV3Schema = z.object({
  version: z.literal(3),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.object({
    seen: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  })),
  bossesDefeated: z.array(z.string()),
  misconceptions: z.record(z.string(), z.number().int().nonnegative()),
  dailyBest: z.number().int().nonnegative(),
  dailyLastDate: z.string(),
  dailyLastScore: z.number().int().nonnegative(),
  chain: ChainSchema,
});
export type PersistedV3 = z.infer<typeof PersistedV3Schema>;

/** Player settings (v2.3 title screen). Defaulted so pre-v2.3 v4
 * saves parse unchanged. Language lives in `lang` above. */
export const SettingsSchema = z.object({
  quality: z.enum(['auto', 'performance', 'quality']).default('auto'),
  soundOn: z.boolean().default(true),
  volume: z.number().min(0).max(1).default(0.8),
  /** Camera-drag sensitivity multiplier. */
  sensitivity: z.number().min(0.4).max(2.5).default(1),
  /** GTA grammar: side radar rotates with heading (v2.5 persisted). */
  minimapHeadingUp: z.boolean().default(true),
  /** Palworld HUD grammar: show on change, fade at rest (v2.6). */
  hudMode: z.enum(['auto', 'always', 'minimal']).default('auto'),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = {
  quality: 'auto', soundOn: true, volume: 0.8, sensitivity: 1,
  minimapHeadingUp: true, hudMode: 'auto',
};

/** Where Continue resumes: hero position/heading + last screen. */
export const PlayerSchema = z.object({
  x: clampNum(-340, 340).default(0),
  z: clampNum(-340, 340).default(9),
  heading: z.number().default(Math.PI),
  /** A game was started (New Game / Continue) at least once. */
  started: z.boolean().default(false),
  lastScreen: z.string().default('title'),
  updatedAt: z.number().default(0),
});
export type PlayerState = z.infer<typeof PlayerSchema>;
export const SPAWN: PlayerState = {
  x: 0, z: 9, heading: Math.PI, started: false,
  lastScreen: 'title', updatedAt: 0,
};

/** v4: v3 + survival-world state (creatures/base/quests/FSRS).
 * XP audit (v2.1): `xp` below is a LEGACY activity counter. It was
 * never spendable, but it used to drive the displayed level and shop
 * gates via levelFromXp(). XP is now hero POWER derived from verified
 * mastery (power.heroXp) and every display/gate reads that. The field
 * stays in the save (still incremented, never read for power) so old
 * saves migrate losslessly; tokens are the only currency. */
export const UnderstandingSchema = z.record(z.string(), z.object({
  seen: nnInt,
  checksPassed: z.array(z.string()).default([]),
  correctSessions: z.array(z.string()).default([]),
  lapses: nnInt.default(0),
  lastAt: z.number().default(0),
})).default({});

export const PersistedSchema = z.object({
  version: z.literal(4),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.object({
    seen: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  })),
  bossesDefeated: z.array(z.string()),
  misconceptions: z.record(z.string(), z.number().int().nonnegative()),
  dailyBest: z.number().int().nonnegative(),
  dailyLastDate: z.string(),
  dailyLastScore: z.number().int().nonnegative(),
  chain: ChainSchema,
  world: WorldSchema,
  settings: SettingsSchema.default(DEFAULT_SETTINGS),
  player: PlayerSchema.default(SPAWN),
  /** v2.6 understanding record, separate from mastery gate. */
  understanding: UnderstandingSchema,
});
export type Persisted = z.infer<typeof PersistedSchema>;

const FRESH: Persisted = {
  version: 4, lang: 'tr', xp: 0, elo: 1000, bestStreak: 0,
  answered: 0, correctCount: 0, nemesis: {}, mastery: {},
  bossesDefeated: [], misconceptions: {},
  dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
  chain: FRESH_CHAIN,
  world: freshWorld(),
  settings: DEFAULT_SETTINGS,
  player: SPAWN,
  understanding: {},
};

/**
 * v2.6 ring seal, one-time grandfather migration: a pre-seal save
 * keeps the territory its mastery/visited floor had already
 * granted — written ONCE into stored ringsPassed. After this,
 * visited regions never expand territory again (audit S0-2).
 */
function grandfatherRings(p: Persisted): Persisted {
  if (p.world.ringsMigrated) return p;
  const floor = derivedPassedFloor(
    p.chain.rules, p.world.continent.visitedRegions);
  return {
    ...p,
    world: {
      ...p.world,
      ringsPassed: Math.min(RINGS.length,
        Math.max(p.world.ringsPassed ?? 0, floor)),
      ringsMigrated: true,
    },
  };
}

/**
 * Migrate any historical save to v4, or return null if corrupt /
 * unknown (caller recovers from the backup slot — never a silent
 * wipe). v3 progress seeds FSRS cards and retro-
 * captures creatures/story already earned; materials start at 0.
 */
export function migratePersisted(
  state: unknown, now = Date.now(),
): Persisted | null {
  const v4 = PersistedSchema.safeParse(state);
  if (v4.success) return grandfatherRings(v4.data);
  const v3 = PersistedV3Schema.safeParse(state);
  if (v3.success) {
    return grandfatherRings({
      ...v3.data, version: 4,
      world: { ...worldFromProgress(v3.data.chain.rules, now),
        ringsMigrated: false },
      settings: DEFAULT_SETTINGS, player: SPAWN, understanding: {},
    });
  }
  const v2 = PersistedV2Schema.safeParse(state);
  if (v2.success) {
    return {
      ...v2.data, version: 4, chain: FRESH_CHAIN, world: freshWorld(),
      settings: DEFAULT_SETTINGS, player: SPAWN, understanding: {},
    };
  }
  return null;
}

export type SaveNotice = 'recovered-backup' | 'corrupt-quarantined' | null;

interface GameState extends Omit<Persisted, 'version'> {
  version: 4;
  screen: Screen;
  saveFailed: boolean;
  /** Set when the main save was corrupt and backup/quarantine ran. */
  saveNotice: SaveNotice;
  /** Transient world events from the last action (toasts/cinematics). */
  lastWorldEvents: WorldEvent[];
  setLang: (l: Lang) => void;
  go: (s: Screen) => void;
  setSettings: (patch: Partial<Settings>) => void;
  /** Persist hero position/heading for Continue (throttled by caller). */
  setPlayerPosition: (x: number, z: number, heading: number) => void;
  /** Fresh progress, keep language+settings, enter the world. */
  newGame: () => void;
  /** Resume the saved world at the persisted position. */
  continueGame: () => void;
  /** Fresh progress, keep language+settings, back to title. */
  resetSave: () => void;
  clearSaveNotice: () => void;
  recordAnswer: (problemId: string, topic: string, correct: boolean, xpGain: number) => void;
  recordMisconception: (category: TrapCategory) => void;
  reviewNemesis: (problemId: string, quality: number) => void;
  adjustElo: (delta: number) => void;
  defeatBoss: (topic: string) => void;
  noteStreak: (streak: number) => void;
  recordDaily: (score: number) => void;
  clearSaveFailed: () => void;
  recordChainCast: (
    ruleId: string, correct: boolean,
    ctx?: { mechanic?: string; nearMiss?: boolean; condition?: boolean; ms?: number },
  ) => void;
  recordChainRun: (wave: number, insight: number, relics: string[]) => void;
  recordOrbitPass: (combo: number, advance: boolean) => void;
  claimMission: (id: string, insight: number) => void;
  toggleDecoration: (id: string) => void;
  /** Ensure today's quests + creature/story sync (call on world entry). */
  refreshWorld: () => void;
  craftWorldBuilding: (id: BuildingId, placement?: Placement | null) => boolean;
  upgradeWorldBuilding: (id: BuildingId) => boolean;
  placeWorldBuilding: (id: BuildingId, placement: Placement) => boolean;
  claimWorldQuest: (id: string) => boolean;
  collectWorldWork: () => number;
  setCreatureJob: (speciesId: string, job: CreatureJob) => void;
  /** Resolve encounter stakes (insight/materials/stolen pool). */
  recordEncounter: (
    typeId: EncounterTypeId, success: boolean, ruleId: string,
    opts?: { training?: boolean; gentle?: boolean;
      bonus?: { insight: number; tokens: number } },
  ) => EncounterOutcome;
  buyShopItem: (itemId: string) => BuyReason;
  equipShopItem: (itemId: string | null) => void;
  /** Claim exam-wave tokens ONCE per wave id. Returns tokens granted. */
  claimExamWave: (waveId: string, tokens: number) => number;
  /** Claim a POI once. Returns tokens granted (0 if already claimed). */
  claimPoi: (poiId: string, tokens: number) => number;
  /** Final War victory: award exactly 8 black stones, once only. */
  claimFinalWarVictory: () => number;
  /** Socket stones at the Gate (caller checks gateCheck first). */
  socketGate: () => boolean;
  markRegionVisited: (n: number) => void;
  markPlaceVisited: (place: string) => void;
  setWaypoint: (p: { x: number; z: number } | null) => void;
  /** Tutorial chain (v2.3): ensure/advance/skip, persisted. */
  ensureTutorialState: (hasRealProgress: boolean) => void;
  advanceTutorialState: () => void;
  skipTutorialState: () => void;
  /** Active partner + skill charge spend (charged by production). */
  setActivePartner: (id: string | null) => void;
  spendPartnerCharge: () => boolean;
  setPartnerFlags: (patch: {
    shieldNext?: boolean; extraFlashNext?: boolean;
  }) => void;
  toggleWishlist: (itemId: string) => void;
  addPartnerCharge: (n: number) => void;
  /** Feed active partner 1 ember: bond +12. False if no ember/partner. */
  feedPartner: () => boolean;
  /** Put a companion into the 3-slot team (and throw it out). */
  setTeamMember: (id: string) => void;
  /** Summon active partner out of capsule (costs 1 production charge). */
  summonPartner: () => boolean;
  /** Recall into capsule (free, always allowed). */
  recallPartner: () => void;
  markIntroduced: (id: string) => void;
  /** Pass current ring gate test: territory expands one ring. */
  passRing: () => void;
  /**
   * TEMPORARY developer bypass (owner order 2026-12-29, remove when
   * development completes): mark every step up to the target ring
   * as done — tutorial, lesson rules mastered, territory, partner,
   * tokens/ship — exactly as if the player had done it, no exams.
   * `all` also grants Final War stones + open Gate.
   */
  devCompleteToRing: (ringsTarget: number, all?: boolean) => void;
  /** v2.6 why-layer: record a why-card view (first-contact teach). */
  recordWhyView: (id: string) => void;
  /** Record an understanding check; correct also charges partner +1. */
  recordUnderstandingCheck: (
    id: string, kind: CheckKind, correct: boolean) => void;
  /** Switch summoned companion: cost 1, free on shield break. */
  switchPartner: (id: string, shieldBreakWindow?: boolean) => boolean;
  /** Companion fainted to capsule (ethical failure, no bond loss). */
  faintPartner: () => void;
}

/** Minimal storage surface (localStorage in app, fake in tests). */
export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function parseSaveRaw(raw: string | null): Persisted | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return migratePersisted((parsed as { state?: unknown })?.state);
  } catch {
    return null;
  }
}

/** FNV-1a checksum of a raw save string (tamper/truncation guard). */
export function saveChecksum(raw: string): string {
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** All save slots (v2.5 staged/mirror hardening). */
export const SAVE_SLOT_SUFFIXES = [
  '', '-backup', '-quarantine', '-staged', '-mirror', '-checksum',
] as const;

/** Current BLISS DIMENSIONS save key (v3.0.1 rename). */
export const SAVE_NAME = 'bliss-dimensions-save';
/** Former Math Universes save key, read once for migration. */
export const LEGACY_SAVE_NAME = 'math-universes-save';

/**
 * One-way save migration for the rename: copy every legacy slot
 * verbatim only when the new main slot is absent, so a newer BLISS
 * DIMENSIONS save is never overwritten. Legacy slots stay as a
 * rollback copy until an explicit New Game/reset clears both.
 */
export function migrateSaveSlots(
  storage: StorageLike,
  name: string = SAVE_NAME,
  legacyName: string = LEGACY_SAVE_NAME,
): boolean {
  try {
    if (storage.getItem(name) !== null) return false;
    let copied = false;
    for (const suffix of SAVE_SLOT_SUFFIXES) {
      const raw = storage.getItem(`${legacyName}${suffix}`);
      if (raw !== null) {
        storage.setItem(`${name}${suffix}`, raw);
        copied = true;
      }
    }
    return copied;
  } catch {
    return false;
  }
}

function slotValid(
  storage: StorageLike, name: string, suffix: string,
): { raw: string; state: Persisted } | null {
  let raw: string | null = null;
  try { raw = storage.getItem(`${name}${suffix}`); } catch { return null; }
  if (!raw) return null;
  const state = parseSaveRaw(raw);
  if (!state) return null;
  // Checksum sidecar guards the main slot; legacy saves without a
  // sidecar are accepted on Zod validation alone (migration-safe).
  if (suffix === '') {
    let sum: string | null = null;
    try { sum = storage.getItem(`${name}-checksum`); } catch { /* ignore */ }
    if (sum !== null && sum !== saveChecksum(raw)) return null;
  }
  return { raw, state };
}

/**
 * Read the save with recovery (v2.3 REVIEW §16 + v2.5 hardening):
 * main -> staged (interrupted write) -> mirror -> backup. A corrupt
 * main slot is quarantined verbatim (never silently wiped) and the
 * first valid slot is promoted back to main. Only when nothing
 * parses does a fresh state start — with a notice the title shows.
 */
export function readSave(
  storage: StorageLike, name: string,
): { state: Persisted; notice: SaveNotice } {
  const main = slotValid(storage, name, '');
  if (main) return { state: main.state, notice: null };
  let raw: string | null = null;
  try { raw = storage.getItem(name); } catch { raw = null; }
  if (raw !== null) {
    try { storage.setItem(`${name}-quarantine`, raw); } catch { /* ignore */ }
  }
  for (const suffix of ['-staged', '-mirror', '-backup'] as const) {
    const candidate = slotValid(storage, name, suffix);
    if (candidate) {
      try {
        storage.setItem(name, candidate.raw);
        storage.setItem(`${name}-checksum`, saveChecksum(candidate.raw));
      } catch { /* recovery still returns the state */ }
      return { state: candidate.state, notice: 'recovered-backup' };
    }
  }
  if (raw !== null) return { state: FRESH, notice: 'corrupt-quarantined' };
  return { state: FRESH, notice: null };
}

/**
 * Staged write (v2.5): validate -> write staged -> read back and
 * verify checksum -> back up previous valid main -> promote to
 * main + checksum + mirror -> clear staged. Garbage is never
 * promoted; a crash mid-write leaves a recoverable staged slot.
 * Returns false when storage is unavailable/full/invalid.
 */
export function writeSave(
  storage: StorageLike, name: string, value: string,
): boolean {
  if (!parseSaveRaw(value)) return false; // never promote garbage
  try {
    storage.setItem(`${name}-staged`, value);
    const readBack = storage.getItem(`${name}-staged`);
    if (readBack !== value
      || saveChecksum(readBack) !== saveChecksum(value)) {
      return false; // staged copy unverifiable: main untouched
    }
    const prev = storage.getItem(name);
    if (prev && prev !== value && parseSaveRaw(prev)) {
      try { storage.setItem(`${name}-backup`, prev); } catch { /* keep going */ }
    }
    storage.setItem(name, value);
    try { storage.setItem(`${name}-checksum`, saveChecksum(value)); }
    catch { /* Zod validation still guards reads */ }
    try { storage.setItem(`${name}-mirror`, value); }
    catch { /* mirror is best-effort redundancy */ }
    try { storage.removeItem(`${name}-staged`); } catch { /* ignore */ }
    return true;
  } catch {
    return false;
  }
}

/** Explicit New Game / reset: no slot may resurrect the old save. */
export function clearSaveSlots(storage: StorageLike, name: string): void {
  for (const suffix of SAVE_SLOT_SUFFIXES) {
    try { storage.removeItem(`${name}${suffix}`); } catch { /* ignore */ }
  }
  // Explicit reset must also clear the legacy rollback copy, or the
  // migration above would resurrect the save the player just erased.
  if (name === SAVE_NAME) {
    for (const suffix of SAVE_SLOT_SUFFIXES) {
      try { storage.removeItem(`${LEGACY_SAVE_NAME}${suffix}`); }
      catch { /* ignore */ }
    }
  }
}

let pendingSaveNotice: SaveNotice = null;

/**
 * Storage adapter: validated read with backup recovery, backup-slot
 * write, failures surfaced via saveFailed instead of crashing.
 */
function validatedStorage() {
  return {
    getItem: (name: string): string | null => {
      try {
        if (name === SAVE_NAME) migrateSaveSlots(localStorage);
        const { state, notice } = readSave(localStorage, name);
        pendingSaveNotice = notice;
        return JSON.stringify({ state, version: 4 });
      } catch {
        return JSON.stringify({ state: FRESH, version: 4 });
      }
    },
    setItem: (name: string, value: string): void => {
      let ok = false;
      try { ok = writeSave(localStorage, name, value); } catch { ok = false; }
      if (!ok && !useGame.getState().saveFailed) {
        // Guard: setState re-triggers persist; without this a full /
        // unavailable storage loops forever re-setting the same flag.
        queueMicrotask(() => useGame.setState({ saveFailed: true }));
      }
    },
    removeItem: (name: string): void => {
      try { clearSaveSlots(localStorage, name); } catch { /* ignore */ }
    },
  };
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      ...FRESH,
      screen: 'title',
      saveFailed: false,
      saveNotice: null,
      lastWorldEvents: [],
      setLang: (lang) => set({ lang }),
      go: (screen) => set((s) => ({
        screen,
        player: { ...s.player, lastScreen: screen },
      })),
      setSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),
      setPlayerPosition: (x, z, heading) =>
        set((s) => ({
          player: {
            ...s.player,
            x: Math.min(340, Math.max(-340, x)),
            z: Math.min(340, Math.max(-340, z)),
            heading,
            started: true, updatedAt: Date.now(),
          },
        })),
      newGame: () => {
        const s = get();
        try { clearSaveSlots(localStorage, SAVE_NAME); }
        catch { /* storage unavailable: fresh state still applies */ }
        set({
          ...FRESH, lang: s.lang, settings: s.settings,
          player: {
            ...SPAWN, started: true, lastScreen: 'world',
            updatedAt: Date.now(),
          },
          screen: 'world', saveNotice: null, lastWorldEvents: [],
        });
      },
      continueGame: () =>
        set((s) => ({
          screen: 'world',
          player: { ...s.player, started: true, lastScreen: 'world' },
        })),
      resetSave: () => {
        const s = get();
        try { clearSaveSlots(localStorage, SAVE_NAME); }
        catch { /* storage unavailable: fresh state still applies */ }
        set({
          ...FRESH, lang: s.lang, settings: s.settings,
          player: { ...SPAWN }, screen: 'title',
          saveNotice: null, lastWorldEvents: [],
        });
      },
      clearSaveNotice: () => set({ saveNotice: null }),
      recordAnswer: (problemId, topic, correct, xpGain) =>
        set((s) => {
          const m = s.mastery[topic] ?? { seen: 0, correct: 0 };
          const nemesis = { ...s.nemesis };
          if (!correct && !nemesis[problemId]) nemesis[problemId] = newSm2();
          return {
            xp: s.xp + (correct ? xpGain : 0),
            answered: s.answered + 1,
            correctCount: s.correctCount + (correct ? 1 : 0),
            mastery: {
              ...s.mastery,
              [topic]: { seen: m.seen + 1, correct: m.correct + (correct ? 1 : 0) },
            },
            nemesis,
          };
        }),
      recordMisconception: (category) =>
        set((s) => ({
          misconceptions: {
            ...s.misconceptions,
            [category]: (s.misconceptions[category] ?? 0) + 1,
          },
        })),
      reviewNemesis: (problemId, quality) =>
        set((s) => {
          const cur: Sm2State | undefined = s.nemesis[problemId];
          if (!cur) return s;
          const next = sm2Review(cur, quality);
          const nemesis = { ...s.nemesis };
          if (next.repetitions >= 3) delete nemesis[problemId];
          else nemesis[problemId] = next;
          return { nemesis, xp: s.xp + (quality >= 3 ? 15 : 0) };
        }),
      adjustElo: (delta) => set((s) => ({ elo: Math.max(100, s.elo + delta) })),
      defeatBoss: (topic) =>
        set((s) => ({
          bossesDefeated: s.bossesDefeated.includes(topic)
            ? s.bossesDefeated
            : [...s.bossesDefeated, topic],
        })),
      noteStreak: (streak) => set((s) => ({ bestStreak: Math.max(s.bestStreak, streak) })),
      recordDaily: (score) =>
        set((s) => ({
          dailyBest: Math.max(s.dailyBest, score),
          dailyLastScore: score,
          dailyLastDate: new Date().toISOString().slice(0, 10),
        })),
      clearSaveFailed: () => set({ saveFailed: false }),
      recordChainCast: (ruleId, correct, ctx) =>
        set((s) => {
          const now = Date.now();
          const today = new Date(now).toISOString().slice(0, 10);
          const prev: RuleProgress | undefined = s.chain.rules[ruleId];
          const scaffoldBefore = prev?.scaffold ?? 0;
          const wasDue = prev !== undefined && prev.dueAt <= now;
          const m = s.chain.missions.date === today
            ? s.chain.missions
            : { date: today, collected: 0, casts: 0, bestCombo: 0, claimed: [] };
          // Mastery recording unchanged; FSRS only reschedules dueAt.
          const cast = recordCast(prev, correct, today, now, ctx);
          let world = ensureDailyQuests(s.world, today, s.chain.rules, now);
          const scheduled = scheduleCast(cast, world, {
            ruleId, correct, scaffoldBefore, ms: ctx?.ms, now,
            mechanic: ctx?.mechanic,
          });
          world = scheduled.world;
          const produced = applyProduction(world, {
            ruleId, correct, scaffoldBefore, today, now, wasDue,
            nearMiss: ctx?.nearMiss, condition: ctx?.condition,
            mechanic: ctx?.mechanic,
          });
          world = produced.world;
          const rules = { ...s.chain.rules, [ruleId]: scheduled.progress };
          const synced = syncCreatures(world, rules, now);
          world = synced.world;
          const storied = syncStory(world, rules);
          world = storied.world;
          // Tokens: ONLY correct production / capture / evolve.
          const producedTokens = isProductionEvent(
            correct, scaffoldBefore, ctx?.mechanic)
            ? (scaffoldBefore >= 3
              ? TOKEN_REWARDS.productionSpeed : TOKEN_REWARDS.production)
            : 0;
          const masteryTokens = synced.events.reduce(
            (sum, ev) => sum + (ev.type === 'captured'
              ? TOKEN_REWARDS.capture
              : ev.type === 'evolved' ? TOKEN_REWARDS.evolve : 0), 0);
          world = {
            ...world,
            partner: chargePartner(world.partner,
              isProductionEvent(correct, scaffoldBefore, ctx?.mechanic)),
            economy: {
              ...world.economy,
              tokens: world.economy.tokens + producedTokens + masteryTokens,
            },
          };
          return {
            chain: {
              ...s.chain,
              missions: correct ? { ...m, casts: m.casts + 1 } : m,
              rules,
            },
            world,
            lastWorldEvents: [
              ...produced.events, ...synced.events, ...storied.events,
            ],
            xp: s.xp + (correct ? 8 : 0),
          };
        }),
      recordOrbitPass: (combo, advance) =>
        set((s) => {
          const today = new Date().toISOString().slice(0, 10);
          const m = s.chain.missions.date === today
            ? s.chain.missions
            : { date: today, collected: 0, casts: 0, bestCombo: 0, claimed: [] };
          const idx = advance ? s.chain.chainIndex + 1 : s.chain.chainIndex;
          return {
            chain: {
              ...s.chain,
              chainIndex: idx,
              chainBest: Math.max(s.chain.chainBest, idx),
              missions: {
                ...m,
                collected: m.collected + 1,
                bestCombo: Math.max(m.bestCombo, combo),
              },
            },
          };
        }),
      claimMission: (id, insight) =>
        set((s) => s.chain.missions.claimed.includes(id) ? s : {
          chain: {
            ...s.chain,
            insight: s.chain.insight + insight,
            missions: {
              ...s.chain.missions,
              claimed: [...s.chain.missions.claimed, id],
            },
          },
        }),
      toggleDecoration: (id) =>
        set((s) => ({
          chain: {
            ...s.chain,
            decorations: s.chain.decorations.includes(id)
              ? s.chain.decorations.filter((d) => d !== id)
              : [...s.chain.decorations, id],
          },
        })),
      refreshWorld: () =>
        set((s) => {
          const now = Date.now();
          const today = new Date(now).toISOString().slice(0, 10);
          let world = ensureDailyQuests(s.world, today, s.chain.rules, now);
          const synced = syncCreatures(world, s.chain.rules, now);
          world = synced.world;
          const storied = syncStory(world, s.chain.rules);
          return {
            world: storied.world,
            lastWorldEvents: [...synced.events, ...storied.events],
          };
        }),
      craftWorldBuilding: (id, placement = null) => {
        const r = craftBuilding(get().world, id, Date.now(), placement);
        if (r.ok) set({ world: r.world, lastWorldEvents: r.events });
        return r.ok;
      },
      upgradeWorldBuilding: (id) => {
        const r = upgradeBuilding(get().world, id);
        if (r.ok) set({ world: r.world, lastWorldEvents: r.events });
        return r.ok;
      },
      placeWorldBuilding: (id, placement) => {
        const r = placeBuilding(get().world, id, placement);
        if (r.ok) set({ world: r.world });
        return r.ok;
      },
      claimWorldQuest: (id) => {
        const s = get();
        const r = claimQuest(s.world, id);
        if (r.ok) {
          set({
            world: {
              ...r.world,
              economy: {
                ...r.world.economy,
                tokens: r.world.economy.tokens + TOKEN_REWARDS.questClaim,
              },
            },
            chain: { ...s.chain, insight: s.chain.insight + r.insight },
          });
        }
        return r.ok;
      },
      collectWorldWork: () => {
        const s = get();
        const now = Date.now();
        const today = new Date(now).toISOString().slice(0, 10);
        const r = collectCreatureWork(
          s.world, s.chain.rules, today, now,
          s.world.economy.owned.includes('creature-collar') ? 1.25 : 1);
        if (r.insight > 0) {
          set({
            world: r.world,
            chain: { ...s.chain, insight: s.chain.insight + r.insight },
          });
        }
        return r.insight;
      },
      setCreatureJob: (speciesId, job) =>
        set((s) => ({ world: setCreatureJobWorld(s.world, speciesId, job) })),
      recordEncounter: (typeId, success, ruleId, opts) => {
        const s = get();
        const rule = RULE_BY_ID[ruleId];
        const familyMaterial = rule
          ? FAMILY_MATERIAL[rule.family] : 'ember';
        const outcome = resolveEncounter(
          s.world.encounters, ENCOUNTER_BY_ID[typeId], success,
          {
            insight: s.chain.insight, tokens: s.world.economy.tokens,
            materials: s.world.materials,
          },
          familyMaterial, Date.now(), opts);
        const materials = { ...s.world.materials };
        for (const [m, n] of Object.entries(outcome.materialsDelta)) {
          const key = m as keyof typeof materials;
          materials[key] = Math.max(0, materials[key] + (n ?? 0));
        }
        set({
          world: {
            ...s.world, materials, encounters: outcome.ledger,
            economy: {
              ...s.world.economy,
              tokens: Math.max(
                0, s.world.economy.tokens + outcome.tokensDelta),
            },
          },
          chain: {
            ...s.chain,
            insight: Math.max(0, s.chain.insight + outcome.insightDelta),
          },
          xp: Math.max(0, s.xp + (success ? 12 : 0)),
        });
        return outcome;
      },
      buyShopItem: (itemId) => {
        const s = get();
        const gatesOpen = districtStates(s.chain.rules)
          .filter((d) => d.gateOpen).length;
        // Shop level gates read POWER level (derived XP), never the
        // legacy xp counter and never tokens.
        const r = buyItem(
          s.world.economy, itemId,
          heroXp(s.chain.rules, s.world).level, gatesOpen);
        if (r.ok) {
          set({ world: { ...s.world, economy: r.economy } });
        }
        return r.reason;
      },
      equipShopItem: (itemId) => {
        const s = get();
        set({
          world: {
            ...s.world, economy: equipItem(s.world.economy, itemId),
          },
        });
      },
      claimExamWave: (waveId, tokens) => {
        const s = get();
        const claimed = s.world.continent?.claimedWaves ?? [];
        if (claimed.includes(waveId)) return 0;
        set({
          world: {
            ...s.world,
            continent: {
              ...s.world.continent,
              claimedWaves: [...claimed, waveId],
            },
            economy: {
              ...s.world.economy,
              tokens: s.world.economy.tokens + Math.max(0, tokens),
            },
          },
        });
        return Math.max(0, tokens);
      },
      claimPoi: (poiId, tokens) => {
        const s = get();
        const claimed = s.world.continent?.claimedPois ?? [];
        if (claimed.includes(poiId)) return 0;
        set({
          world: {
            ...s.world,
            continent: {
              ...s.world.continent,
              claimedPois: [...claimed, poiId],
            },
            economy: {
              ...s.world.economy,
              tokens: s.world.economy.tokens + Math.max(0, tokens),
            },
          },
        });
        return Math.max(0, tokens);
      },
      claimFinalWarVictory: () => {
        const s = get();
        if (s.world.continent.finalWarWon) return 0;
        set({
          world: {
            ...s.world,
            continent: {
              ...s.world.continent,
              finalWarWon: true, blackStones: 8,
            },
          },
        });
        return 8;
      },
      socketGate: () => {
        const s = get();
        if (s.world.continent.gateOpen
          || s.world.continent.blackStones < 8) return false;
        set({
          world: {
            ...s.world,
            continent: { ...s.world.continent, gateOpen: true },
          },
        });
        return true;
      },
      markRegionVisited: (n) => {
        const s = get();
        if (!Number.isInteger(n) || n < 1 || n > 15) return;
        if (s.world.continent.visitedRegions.includes(n)) return;
        set({ world: { ...s.world, continent: {
          ...s.world.continent,
          visitedRegions: [...s.world.continent.visitedRegions, n],
        } } });
      },
      markPlaceVisited: (place) => {
        const s = get();
        if (place !== 'island' && place !== 'continent'
          && place !== 'gate') return;
        if (s.world.continent.visitedPlaces.includes(place)) return;
        set({ world: { ...s.world, continent: {
          ...s.world.continent,
          visitedPlaces: [...s.world.continent.visitedPlaces, place],
        } } });
      },
      setWaypoint: (p) => {
        const s = get();
        set({ world: { ...s.world, continent: {
          ...s.world.continent, waypoint: p,
        } } });
      },
      ensureTutorialState: (hasRealProgress) =>
        set((s) => {
          const tutorial = ensureTutorial(s.world.tutorial, hasRealProgress);
          return tutorial === s.world.tutorial ? s
            : { world: { ...s.world, tutorial } };
        }),
      advanceTutorialState: () =>
        set((s) => ({
          world: { ...s.world, tutorial: advanceTutorial(s.world.tutorial) },
        })),
      skipTutorialState: () =>
        set((s) => ({
          world: { ...s.world, tutorial: skipTutorial(s.world.tutorial) },
        })),
      setActivePartner: (id) =>
        set((s) => ({
          world: {
            ...s.world,
            partner: {
              ...s.world.partner, activeId: id,
              team: id
                ? [...new Set([id, ...(s.world.partner.team ?? [])])]
                  .slice(0, 3)
                : (s.world.partner.team ?? []),
            },
            tutorial: id
              ? { ...s.world.tutorial, guideId: id } : s.world.tutorial,
          },
        })),
      spendPartnerCharge: () => {
        const spent = spendPartnerSkill(get().world.partner);
        if (!spent) return false;
        set((s) => ({ world: { ...s.world, partner: spent } }));
        return true;
      },
      setPartnerFlags: (patch) =>
        set((s) => ({
          world: {
            ...s.world,
            partner: { ...s.world.partner, ...patch },
          },
        })),
      toggleWishlist: (itemId) =>
        set((s) => ({
          world: {
            ...s.world,
            wishlist: s.world.wishlist.includes(itemId)
              ? s.world.wishlist.filter((i) => i !== itemId)
              : [...s.world.wishlist, itemId],
          },
        })),
      addPartnerCharge: (n) =>
        set((s) => ({
          world: {
            ...s.world,
            partner: {
              ...s.world.partner,
              charge: Math.min(9, s.world.partner.charge + n),
            },
          },
        })),
      feedPartner: () => {
        const s = get();
        if (!s.world.partner.activeId
          || s.world.materials.ember < 1
          || (s.world.partner.bond ?? 0) >= 100) return false;
        set((st) => ({
          world: {
            ...st.world,
            materials: {
              ...st.world.materials,
              ember: st.world.materials.ember - 1,
            },
            partner: {
              ...st.world.partner,
              bond: Math.min(100, (st.world.partner.bond ?? 0) + 12),
            },
          },
        }));
        return true;
      },
      setTeamMember: (id) =>
        set((s) => ({
          world: {
            ...s.world,
            partner: {
              ...s.world.partner, activeId: id,
              team: [...new Set([id, ...(s.world.partner.team ?? [])])]
                .slice(0, 3),
            },
          },
        })),
      summonPartner: () => {
        const s = get();
        const partner = s.world.partner;
        if (!partner.activeId || partner.charge < 1) return false;
        if (partner.summonedId === partner.activeId) return true;
        set((st) => ({
          world: {
            ...st.world,
            partner: {
              ...st.world.partner,
              charge: st.world.partner.charge - 1,
              summonedId: st.world.partner.activeId,
            },
          },
        }));
        return true;
      },
      recallPartner: () =>
        set((s) => ({
          world: {
            ...s.world,
            partner: { ...s.world.partner, summonedId: null },
          },
        })),
      markIntroduced: (id) =>
        set((s) => ({
          world: {
            ...s.world,
            partner: {
              ...s.world.partner,
              introduced: [...new Set(
                [...(s.world.partner.introduced ?? []), id])],
            },
          },
        })),
      recordWhyView: (id) =>
        set((s) => ({
          understanding: {
            ...s.understanding,
            [id]: recordWhyView(s.understanding[id]),
          },
        })),
      recordUnderstandingCheck: (id, kind, correct) =>
        set((s) => ({
          understanding: {
            ...s.understanding,
            [id]: recordCheckResult(s.understanding[id], kind, correct),
          },
          world: correct
            ? { ...s.world, partner: chargePartner(s.world.partner, true) }
            : s.world,
        })),
      switchPartner: (id, shieldBreakWindow = false) => {
        const s = get();
        const partner = s.world.partner;
        const cost = partner.summonedId && partner.summonedId !== id
          ? switchCost(shieldBreakWindow) : 1;
        if (partner.summonedId === id) return true;
        if (partner.charge < cost) return false;
        set((st) => ({
          world: {
            ...st.world,
            partner: {
              ...st.world.partner,
              activeId: id,
              charge: st.world.partner.charge - cost,
              summonedId: id,
              faintedId: st.world.partner.faintedId === id
                ? null : st.world.partner.faintedId,
              team: [...new Set([id,
                ...(st.world.partner.team ?? [])])].slice(0, 3),
            },
          },
        }));
        return true;
      },
      faintPartner: () =>
        set((s) => ({
          world: {
            ...s.world,
            partner: {
              ...s.world.partner,
              faintedId: s.world.partner.summonedId,
              summonedId: null,
            },
          },
        })),
      passRing: () =>
        set((s) => ({
          world: {
            ...s.world,
            ringsPassed: Math.min(RINGS.length,
              (s.world.ringsPassed ?? 0) + 1),
          },
        })),
      devCompleteToRing: (ringsTarget, all = false) =>
        set((s) => {
          const target = Math.max(s.world.ringsPassed ?? 0,
            Math.min(RINGS.length, ringsTarget));
          const lessonTo = all ? LESSONS.length
            : (RINGS[target - 1]?.lessonTo ?? 0);
          const ruleIds = all
            ? RULES.map((r) => r.id)
            : LESSONS.slice(0, lessonTo).flatMap((l) => l.ruleIds);
          const rules = { ...s.chain.rules };
          for (const id of ruleIds) {
            rules[id] = {
              scaffold: 3,
              correctSessions: ['dev-1', 'dev-2', 'dev-3'],
              dueAt: Date.now() + 30 * 86_400_000,
              intervalDays: 30, casts: 9, correctCasts: 9, lapses: 0,
              mechanics: ['dev-a', 'dev-b', 'dev-c'],
              nearMiss: true, condition: true, bestMs: 1000,
            };
          }
          const owned = [...new Set([...s.world.economy.owned,
            'pony', 'raft', ...(all ? ['sailboat', 'galleon'] : [])])];
          return {
            chain: { ...s.chain, rules,
              insight: Math.max(s.chain.insight, 999) },
            world: {
              ...s.world,
              ringsPassed: target,
              ringsMigrated: true,
              tutorial: { ...s.world.tutorial, status: 'done' as const },
              productionCount: Math.max(s.world.productionCount, 99),
              partner: {
                ...s.world.partner,
                activeId: s.world.partner.activeId ?? 'wild-blob',
                team: [...new Set([...(s.world.partner.team ?? []),
                  'wild-blob', 'wild-mushnub'])].slice(0, 3),
                introduced: [...new Set([...s.world.partner.introduced,
                  'wild-blob', 'wild-mushnub'])],
                charge: Math.max(s.world.partner.charge, 9),
                bond: 100, faintedId: null,
              },
              economy: { ...s.world.economy, owned,
                tokens: Math.max(s.world.economy.tokens, 9999) },
              continent: {
                ...s.world.continent,
                visitedRegions: [...new Set([
                  ...s.world.continent.visitedRegions,
                  ...Array.from({ length: all ? 15
                    : Math.min(15, Math.ceil(lessonTo / 6)) },
                    (_, i) => i + 1)])],
                ...(all ? { blackStones: 8, finalWarWon: true,
                  gateOpen: true,
                  visitedPlaces: [...new Set([
                    ...s.world.continent.visitedPlaces,
                    'island', 'continent', 'gate'])] } : {}),
              },
            },
          };
        }),
      recordChainRun: (wave, insight, relics) =>
        set((s) => ({
          chain: {
            ...s.chain,
            runs: s.chain.runs + 1,
            bestWave: Math.max(s.chain.bestWave, wave),
            insight: s.chain.insight + insight,
            relics: [...new Set([...s.chain.relics, ...relics])],
          },
        })),
    }),
    {
      name: SAVE_NAME,
      version: 4,
      storage: createJSONStorage(validatedStorage),
      partialize: (s): Persisted => ({
        version: 4, lang: s.lang, xp: s.xp, elo: s.elo,
        bestStreak: s.bestStreak, answered: s.answered,
        correctCount: s.correctCount, nemesis: s.nemesis,
        mastery: s.mastery, bossesDefeated: s.bossesDefeated,
        misconceptions: s.misconceptions, dailyBest: s.dailyBest,
        dailyLastDate: s.dailyLastDate, dailyLastScore: s.dailyLastScore,
        chain: s.chain, world: s.world,
        settings: s.settings, player: s.player,
        understanding: s.understanding,
      }),
    },
  ),
);

// Corruption recovery during rehydration surfaces on the title screen.
if (pendingSaveNotice) {
  useGame.setState({ saveNotice: pendingSaveNotice });
  pendingSaveNotice = null;
}

/** True when a save worth continuing exists (title Continue gate). */
export function hasProgress(
  s: Pick<Persisted, 'answered' | 'bossesDefeated' | 'chain' | 'world' | 'player'>,
): boolean {
  return s.player.started
    || s.answered > 0
    || s.bossesDefeated.length > 0
    || s.chain.runs > 0
    || Object.values(s.chain.rules).some((r) => r.casts > 0)
    || s.world.economy.tokens > 0
    || s.world.continent.visitedRegions.length > 0;
}

/** @deprecated Legacy counter level; power level is heroXp().level. */
export function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 100)) + 1;
}

/** Most frequent misconception category, if any. */
export function topMisconception(
  misconceptions: Record<string, number>,
): { category: string; count: number } | null {
  const entries = Object.entries(misconceptions);
  if (!entries.length) return null;
  const sorted = [...entries].sort((a, b) => b[1] - a[1]);
  const first = sorted[0];
  return first ? { category: first[0], count: first[1] } : null;
}
