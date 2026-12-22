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

export type Screen = 'home' | 'storm' | 'boss' | 'grader' | 'nemesis' | 'ironman' | 'daily' | 'chain' | 'world';

const Sm2Schema = z.strictObject({
  repetitions: z.number().int().nonnegative(),
  easiness: z.number().min(1.3),
  intervalDays: z.number().nonnegative(),
  dueAt: z.number(),
});

/** Persisted shape, versioned + validated. Corrupt/unknown data resets. */
const RuleProgressSchema = z.strictObject({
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
const ChainSchema = z.strictObject({
  rules: z.record(z.string(), RuleProgressSchema),
  insight: z.number().int().nonnegative(),
  bestWave: z.number().int().nonnegative(),
  runs: z.number().int().nonnegative(),
  relics: z.array(z.string()),
  /** Orbit-chain position in the ordered rule sequence. */
  chainIndex: z.number().int().nonnegative(),
  decorations: z.array(z.string()).default([]),
  chainBest: z.number().int().nonnegative(),
  missions: z.strictObject({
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
const WorldSchema = z.strictObject({
  materials: z.strictObject({
    ember: nnInt, pearl: nnInt, crystal: nnInt, iron: nnInt,
    rune: nnInt, amber: nnInt, star: nnInt,
  }),
  creatures: z.record(z.string(), z.strictObject({
    speciesId: z.string(),
    capturedAt: z.number(),
    stage: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    job: z.enum(['gather', 'craft', 'cook', 'guard', 'scout', 'sing']),
    lastWorkDate: z.string(),
  })),
  hybrids: z.array(z.string()),
  buildings: z.partialRecord(
    z.enum(['campfire', 'station', 'house', 'museum', 'gate']),
    z.strictObject({
      level: z.number().int().min(1).max(3),
      builtAt: z.number(),
      placement: z.strictObject({
        x: z.number().int(), z: z.number().int(),
        rot: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
      }).nullable(),
    }),
  ),
  fsrs: z.record(z.string(), z.strictObject({
    stability: z.number().nonnegative(),
    difficulty: z.number().nonnegative(),
    reps: nnInt, lapses: nnInt,
    state: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    scheduledDays: z.number().nonnegative(),
    lastReviewAt: z.number().nullable(),
    dueAt: z.number(),
  })),
  quests: z.strictObject({
    date: z.string(),
    list: z.array(z.strictObject({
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
  story: z.strictObject({ unlockedChapters: z.array(z.string()) }),
  productionCount: nnInt,
  lastProductionDate: z.string(),
  encounters: z.strictObject({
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
  economy: z.strictObject({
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
  continent: z.strictObject({
    claimedWaves: z.array(z.string()),
    claimedPois: z.array(z.string()),
    blackStones: nnInt.default(0),
    finalWarWon: z.boolean().default(false),
    gateOpen: z.boolean().default(false),
    visitedRegions: z.array(nnInt).default([]),
    waypoint: z.strictObject({ x: z.number(), z: z.number() })
      .nullable().default(null),
  }).default({
    claimedWaves: [], claimedPois: [],
    blackStones: 0, finalWarWon: false, gateOpen: false,
    visitedRegions: [], waypoint: null,
  }),
});
export type { WorldState };

/** v2 persisted shape (pre-Chain-Reaction), accepted for migration. */
const PersistedV2Schema = z.strictObject({
  version: z.literal(2),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.strictObject({
    seen: z.number().int().nonnegative(),
    correct: z.number().int().nonnegative(),
  })),
  bossesDefeated: z.array(z.string()),
  misconceptions: z.record(z.string(), z.number().int().nonnegative()),
  dailyBest: z.number().int().nonnegative(),
  dailyLastDate: z.string(),
  dailyLastScore: z.number().int().nonnegative(),
});

export const PersistedV3Schema = z.strictObject({
  version: z.literal(3),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.strictObject({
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

/** v4: v3 + survival-world state (creatures/base/quests/FSRS).
 * XP audit (v2.1): `xp` below is a LEGACY activity counter. It was
 * never spendable, but it used to drive the displayed level and shop
 * gates via levelFromXp(). XP is now hero POWER derived from verified
 * mastery (power.heroXp) and every display/gate reads that. The field
 * stays in the save (still incremented, never read for power) so old
 * saves migrate losslessly; tokens are the only currency. */
export const PersistedSchema = z.strictObject({
  version: z.literal(4),
  lang: z.enum(['tr', 'ar']),
  xp: z.number().nonnegative(),
  elo: z.number().min(100),
  bestStreak: z.number().int().nonnegative(),
  answered: z.number().int().nonnegative(),
  correctCount: z.number().int().nonnegative(),
  nemesis: z.record(z.string(), Sm2Schema),
  mastery: z.record(z.string(), z.strictObject({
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
});
export type Persisted = z.infer<typeof PersistedSchema>;

const FRESH: Persisted = {
  version: 4, lang: 'tr', xp: 0, elo: 1000, bestStreak: 0,
  answered: 0, correctCount: 0, nemesis: {}, mastery: {},
  bossesDefeated: [], misconceptions: {},
  dailyBest: 0, dailyLastDate: '', dailyLastScore: 0,
  chain: FRESH_CHAIN,
  world: freshWorld(),
};

/**
 * Migrate any historical save to v4, or return null if corrupt /
 * unknown (caller falls back to a fresh state — same corruption-
 * proof contract as v3). v3 progress seeds FSRS cards and retro-
 * captures creatures/story already earned; materials start at 0.
 */
export function migratePersisted(
  state: unknown, now = Date.now(),
): Persisted | null {
  const v4 = PersistedSchema.safeParse(state);
  if (v4.success) return v4.data;
  const v3 = PersistedV3Schema.safeParse(state);
  if (v3.success) {
    return {
      ...v3.data, version: 4,
      world: worldFromProgress(v3.data.chain.rules, now),
    };
  }
  const v2 = PersistedV2Schema.safeParse(state);
  if (v2.success) {
    return { ...v2.data, version: 4, chain: FRESH_CHAIN, world: freshWorld() };
  }
  return null;
}

interface GameState extends Omit<Persisted, 'version'> {
  version: 4;
  screen: Screen;
  saveFailed: boolean;
  /** Transient world events from the last action (toasts/cinematics). */
  lastWorldEvents: WorldEvent[];
  setLang: (l: Lang) => void;
  go: (s: Screen) => void;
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
  setWaypoint: (p: { x: number; z: number } | null) => void;
}

/**
 * Storage adapter: validates on read (corrupt => fresh state), and
 * surfaces write failures via saveFailed instead of crashing.
 */
function validatedStorage() {
  return {
    getItem: (name: string): string | null => {
      try {
        const raw = localStorage.getItem(name);
        if (!raw) return null;
        const parsed: unknown = JSON.parse(raw);
        const state = (parsed as { state?: unknown })?.state;
        const migrated = migratePersisted(state);
        if (migrated) {
          return JSON.stringify({ state: migrated, version: 4 });
        }
        return JSON.stringify({ state: FRESH, version: 4 });
      } catch {
        return JSON.stringify({ state: FRESH, version: 4 });
      }
    },
    setItem: (name: string, value: string): void => {
      try {
        localStorage.setItem(name, value);
      } catch {
        // Guard: setState re-triggers persist; without this a full /
        // unavailable storage loops forever re-setting the same flag.
        if (!useGame.getState().saveFailed) {
          queueMicrotask(() => useGame.setState({ saveFailed: true }));
        }
      }
    },
    removeItem: (name: string): void => {
      try { localStorage.removeItem(name); } catch { /* ignore */ }
    },
  };
}

export const useGame = create<GameState>()(
  persist(
    (set, get) => ({
      ...FRESH,
      screen: 'home',
      saveFailed: false,
      lastWorldEvents: [],
      setLang: (lang) => set({ lang }),
      go: (screen) => set({ screen }),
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
      recordEncounter: (typeId, success, ruleId) => {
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
          familyMaterial);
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
        if (s.world.continent.visitedRegions.includes(n)) return;
        set({ world: { ...s.world, continent: {
          ...s.world.continent,
          visitedRegions: [...s.world.continent.visitedRegions, n],
        } } });
      },
      setWaypoint: (p) => {
        const s = get();
        set({ world: { ...s.world, continent: {
          ...s.world.continent, waypoint: p,
        } } });
      },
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
      name: 'math-universes-save',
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
      }),
    },
  ),
);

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
