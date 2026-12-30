/**
 * BLISS DIMENSIONS (formerly Math Universes v2.0) — survival-world systems logic (pure TS, no
 * Three.js / React; the 3D engine renders this state, never owns it).
 *
 * Design contract (user spec 2026-12-22, research
 * open-source-survival-game-transfers-20261222-1553):
 * - Creatures = rule families. Capture / evolve at mastery-progress
 *   thresholds; gentle, fully recoverable sleep when family reviews
 *   are overdue (forgetting = fog, never deleted progress).
 * - Crafting materials are earned ONLY from correct rule *production*
 *   events (scaffold >= 1, the same evidence recordCast counts as a
 *   correct session). Recognition (scaffold 0) and wrong casts earn
 *   nothing. Creature work-at-base yields insight, never materials.
 * - No MCQ anywhere in these systems: every objective is production,
 *   near-miss discrimination, or condition recall.
 * - Scheduling: ts-fsrs 5.4.2 (MIT, exact pin) drives due dates;
 *   the verified-mastery gate in chain.ts is UNCHANGED, and the
 *   spawn director stays weakest-first (planWave untouched).
 * - Quests/story are deterministic seeded (Tracery-style templates,
 *   TR+AR): same date + same progress snapshot => same quests.
 */
import {
  createEmptyCard, fsrs, generatorParameters, Rating,
  type Card, type Grade,
} from 'ts-fsrs';
import {
  districtMastery, isMastered, masteryFraction, rng,
  type RuleProgress,
} from './chain';
import { DISTRICTS, RULES, RULE_BY_ID, type Family } from './rules';
import type { EncounterLedger } from './encounters';
import type { EconomyState } from './economy';
import {
  freshTutorial, type TutorialState,
} from './tutorial';
import {
  freshPartner, type PartnerState,
} from './companions';

export const DAY_MS = 86_400_000;
export const FAMILIES: Family[] = [
  'power', 'trig', 'explog', 'structure', 'limit', 'integral',
];
/** District that hosts each family (1:1 with DISTRICTS order). */
export const FAMILY_DISTRICT: Record<Family, string> = {
  power: 'power-plains', trig: 'trig-district', explog: 'explog-tower',
  structure: 'structure-forge', limit: 'limit-gate',
  integral: 'integral-vault',
};

/** Deterministic string hash (FNV-1a) for seeds / variable rewards. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------------
// Materials — earned ONLY from correct production events.
// ------------------------------------------------------------------
export type MaterialId =
  | 'ember' | 'pearl' | 'crystal' | 'iron' | 'rune' | 'amber' | 'star';
export const MATERIAL_IDS: MaterialId[] = [
  'ember', 'pearl', 'crystal', 'iron', 'rune', 'amber', 'star',
];
export interface MaterialDef {
  id: MaterialId; nameTr: string; nameAr: string; icon: string;
  family: Family | null; // null = rare bonus drop (star)
}
export const MATERIALS: Record<MaterialId, MaterialDef> = {
  ember: { id: 'ember', nameTr: 'Köz', nameAr: 'جمرة', icon: '🔥', family: 'power' },
  pearl: { id: 'pearl', nameTr: 'İnci', nameAr: 'لؤلؤة', icon: '🦪', family: 'trig' },
  crystal: { id: 'crystal', nameTr: 'Kristal', nameAr: 'بلورة', icon: '🔮', family: 'explog' },
  iron: { id: 'iron', nameTr: 'Demir', nameAr: 'حديد', icon: '⚙️', family: 'structure' },
  rune: { id: 'rune', nameTr: 'Rün Taşı', nameAr: 'حجر الرون', icon: '🪨', family: 'limit' },
  amber: { id: 'amber', nameTr: 'Kehribar', nameAr: 'كهرمان', icon: '🟠', family: 'integral' },
  star: { id: 'star', nameTr: 'Yıldız Parçası', nameAr: 'شظية نجمة', icon: '⭐', family: null },
};
export const FAMILY_MATERIAL: Record<Family, MaterialId> = {
  power: 'ember', trig: 'pearl', explog: 'crystal',
  structure: 'iron', limit: 'rune', integral: 'amber',
};
export type MaterialBag = Record<MaterialId, number>;
export const emptyBag = (): MaterialBag => ({
  ember: 0, pearl: 0, crystal: 0, iron: 0, rune: 0, amber: 0, star: 0,
});

// ------------------------------------------------------------------
// Creatures — one species per rule family + hybrid fusions.
// ------------------------------------------------------------------
export type CreatureJob = 'gather' | 'craft' | 'cook' | 'guard' | 'scout' | 'sing';
export interface CreatureSpecies {
  id: string; family: Family; icon: string; job: CreatureJob;
  stageNamesTr: [string, string, string];
  stageNamesAr: [string, string, string];
  descTr: string; descAr: string;
}
export const CREATURES: CreatureSpecies[] = [
  {
    id: 'ember-cub', family: 'power', icon: '🦊', job: 'gather',
    stageNamesTr: ['Köz Yavrusu', 'Köz Kurdu', 'Köz Efendisi'],
    stageNamesAr: ['شبل الجمر', 'ذئب الجمر', 'سيد الجمر'],
    descTr: 'Kuvvet kurallarıyla beslenir; üs indikçe büyür.',
    descAr: 'يتغذى على قواعد القوة ويكبر كلما نزل الأس.',
  },
  {
    id: 'wave-serpent', family: 'trig', icon: '🐍', job: 'scout',
    stageNamesTr: ['Dalga Yavrusu', 'Dalga Yılanı', 'Dalga Ejderi'],
    stageNamesAr: ['صغير الموج', 'ثعبان الموج', 'تنين الموج'],
    descTr: 'Sinüs dalgasında yüzer; işaret hatasında ürker.',
    descAr: 'يسبح على موجة الجيب ويفزع من خطأ الإشارة.',
  },
  {
    id: 'crystal-owl', family: 'explog', icon: '🦉', job: 'sing',
    stageNamesTr: ['Kristal Baykuşçuk', 'Kristal Baykuş', 'Kule Bilgesi'],
    stageNamesAr: ['فرخ البلور', 'بومة البلور', 'حكيم البرج'],
    descTr: 'e ve ln aynalarını ezbere bilir.',
    descAr: 'يحفظ مرآتي الأس واللوغاريتم عن ظهر قلب.',
  },
  {
    id: 'forge-boar', family: 'structure', icon: '🐗', job: 'craft',
    stageNamesTr: ['Ocak Yavrusu', 'Ocak Domuzu', 'Yapı Ustası'],
    stageNamesAr: ['صغير المسبك', 'خنزير المسبك', 'أستاذ البنى'],
    descTr: 'Çarpım ve zinciri demir gibi döver.',
    descAr: 'يطرق حاصل الضرب والسلسلة كالحديد.',
  },
  {
    id: 'mist-lynx', family: 'limit', icon: '🐆', job: 'guard',
    stageNamesTr: ['Sis Yavrusu', 'Sis Vaşağı', 'Kapı Gözcüsü'],
    stageNamesAr: ['صغير الضباب', 'وشق الضباب', 'رقيب البوابة'],
    descTr: 'Sise yaklaşır ama asla dokunmaz; limit budur.',
    descAr: 'يقترب من الضباب ولا يلمسه أبدا، تلك هي النهاية.',
  },
  {
    id: 'amber-turtle', family: 'integral', icon: '🐢', job: 'cook',
    stageNamesTr: ['Kehribar Yavrusu', 'Kehribar Kaplumbağası', 'Kasa Bilgesi'],
    stageNamesAr: ['صغير الكهرمان', 'سلحفاة الكهرمان', 'حكيم الخزنة'],
    descTr: 'Alan biriktirir; +C yi hiç unutmaz.',
    descAr: 'يجمع المساحات ولا ينسى الثابت أبدا.',
  },
];
export const CREATURE_BY_ID: Record<string, CreatureSpecies> =
  Object.fromEntries(CREATURES.map((c) => [c.id, c]));
export const CREATURE_BY_FAMILY: Record<Family, CreatureSpecies> =
  Object.fromEntries(CREATURES.map((c) => [c.family, c])) as
  Record<Family, CreatureSpecies>;

/** Breeding/fusion: mastering a rule pair hatches a hybrid creature. */
export interface HybridDef {
  id: string; icon: string; families: [Family, Family];
  requiresRules: [string, string];
  nameTr: string; nameAr: string; descTr: string; descAr: string;
}
export const HYBRIDS: HybridDef[] = [
  {
    id: 'storm-serpent', icon: '🐉', families: ['trig', 'structure'],
    requiresRules: ['sin', 'chain'],
    nameTr: 'Fırtına Yılanı', nameAr: 'ثعبان العاصفة',
    descTr: 'Zincir kuralı sinüs dalgasını fırtınaya çevirir.',
    descAr: 'قاعدة السلسلة تحول موجة الجيب إلى عاصفة.',
  },
  {
    id: 'forge-phoenix', icon: '🦅', families: ['structure', 'explog'],
    requiresRules: ['product', 'exp'],
    nameTr: 'Ocak Ankası', nameAr: 'عنقاء المسبك',
    descTr: 'Çarpım kuralıyla eˣ küllerinden doğar.',
    descAr: 'يولد من رماد الأس الطبيعي بقاعدة حاصل الضرب.',
  },
  {
    id: 'vault-leviathan', icon: '🐋', families: ['integral', 'trig'],
    requiresRules: ['int-substitution', 'cos'],
    nameTr: 'Kasa Leviathanı', nameAr: 'لوياثان الخزنة',
    descTr: 'Değişken değiştirme derin sularında yüzer.',
    descAr: 'يسبح في مياه التعويض العميقة.',
  },
  {
    id: 'gate-keeper', icon: '🗿', families: ['limit', 'power'],
    requiresRules: ['lhopital', 'power'],
    nameTr: 'Kapı Bekçisi', nameAr: 'حارس البوابة',
    descTr: 'Belirsizlik kapısında kuvvetle nöbet tutar.',
    descAr: 'يحرس بوابة عدم التعيين بقوة الأس.',
  },
];

export interface CreatureState {
  speciesId: string;
  capturedAt: number;
  /** 1..3, never decreases (decay sleeps, it does not devolve). */
  stage: 1 | 2 | 3;
  job: CreatureJob;
  /** yyyy-mm-dd of last collected work (once per day per creature). */
  lastWorkDate: string;
}

/** Capture/evolve thresholds on mean family masteryFraction. */
export const CAPTURE_THRESHOLD = 0.15;
export const STAGE2_THRESHOLD = 0.4;
export const STAGE3_THRESHOLD = 0.7;

export interface FamilyProgress {
  family: Family; total: number; seen: number; mastered: number;
  /** Mean masteryFraction across the family's rules, 0..1. */
  avg: number;
  overdueCount: number; maxOverdueDays: number;
}
export function familyProgress(
  progress: Record<string, RuleProgress>, family: Family, now = Date.now(),
): FamilyProgress {
  const rules = RULES.filter((r) => r.family === family);
  let seen = 0; let mastered = 0; let sum = 0;
  let overdueCount = 0; let maxOverdueDays = 0;
  for (const r of rules) {
    const p = progress[r.id];
    sum += masteryFraction(p);
    if (p) {
      seen += 1;
      if (isMastered(p)) mastered += 1;
      if (p.dueAt < now) {
        overdueCount += 1;
        maxOverdueDays = Math.max(maxOverdueDays, (now - p.dueAt) / DAY_MS);
      }
    }
  }
  return {
    family, total: rules.length, seen, mastered,
    avg: rules.length ? sum / rules.length : 0,
    overdueCount, maxOverdueDays,
  };
}

/** 0 = not yet capturable, 1..3 = evolution stage the progress earns. */
export function earnedStage(fp: FamilyProgress): 0 | 1 | 2 | 3 {
  if (fp.avg < CAPTURE_THRESHOLD) return 0;
  if (fp.avg >= STAGE3_THRESHOLD
    && fp.mastered >= Math.ceil(fp.total / 2)) return 3;
  if (fp.avg >= STAGE2_THRESHOLD) return 2;
  return 1;
}
/** Display level 1..10 derived from family progress (never stored). */
export function creatureLevel(fp: FamilyProgress): number {
  return clamp(1 + Math.floor(fp.avg * 9), 1, 10);
}

export type VitalityState = 'awake' | 'drowsy' | 'sleeping' | 'weakened';
export interface Vitality {
  state: VitalityState;
  /** 0..1, derived from overdue reviews; recovers the moment fed. */
  vitality: number;
  /** Base-work output multiplier (0 while sleeping/weakened). */
  workMultiplier: number;
  overdueCount: number; maxOverdueDays: number;
}
/**
 * Gentle decay: overdue family reviews make the creature drowsy,
 * then sleeping, then weakened. Nothing is lost — stage, capture
 * and level persist; reviewing the due rules wakes it instantly.
 */
export function creatureVitality(
  progress: Record<string, RuleProgress>, family: Family, now = Date.now(),
): Vitality {
  const fp = familyProgress(progress, family, now);
  const base = { overdueCount: fp.overdueCount, maxOverdueDays: fp.maxOverdueDays };
  if (fp.overdueCount === 0) {
    return { state: 'awake', vitality: 1, workMultiplier: 1, ...base };
  }
  if (fp.maxOverdueDays >= 5) {
    return { state: 'weakened', vitality: 0.25, workMultiplier: 0, ...base };
  }
  if (fp.maxOverdueDays >= 2 || fp.overdueCount >= Math.ceil(fp.total / 2)) {
    return { state: 'sleeping', vitality: 0.45, workMultiplier: 0, ...base };
  }
  return { state: 'drowsy', vitality: 0.75, workMultiplier: 0.5, ...base };
}

// ------------------------------------------------------------------
// Crafting / base building tree: campfire -> station -> house ->
// museum -> gate. Costs use only production-earned materials.
// ------------------------------------------------------------------
export type BuildingId = 'campfire' | 'station' | 'house' | 'museum' | 'gate';
export interface BuildingDef {
  id: BuildingId; icon: string; requires: BuildingId | null;
  cost: Partial<Record<MaterialId, number>>;
  nameTr: string; nameAr: string; descTr: string; descAr: string;
}
export const BUILDINGS: BuildingDef[] = [
  {
    id: 'campfire', icon: '🏕️', requires: null, cost: { ember: 3 },
    nameTr: 'Kamp Ateşi', nameAr: 'نار المخيم',
    descTr: 'İlk yuva. Çırağa kural öğretme yeri.',
    descAr: 'المأوى الأول ومكان تعليم التلميذ القواعد.',
  },
  {
    id: 'station', icon: '🛠️', requires: 'campfire',
    cost: { ember: 3, pearl: 3 },
    nameTr: 'Atölye İstasyonu', nameAr: 'محطة الورشة',
    descTr: 'Yaratıklar burada çalışır, aletler dövülür.',
    descAr: 'تعمل المخلوقات هنا وتطرق الأدوات.',
  },
  {
    id: 'house', icon: '🏠', requires: 'station',
    cost: { ember: 6, pearl: 6, crystal: 4 },
    nameTr: 'Ev', nameAr: 'البيت',
    descTr: 'Yaratıkların uyuduğu sıcak yuva.',
    descAr: 'المأوى الدافئ الذي تنام فيه المخلوقات.',
  },
  {
    id: 'museum', icon: '🏛️', requires: 'house',
    cost: { crystal: 6, iron: 6, rune: 2 },
    nameTr: 'Kurallar Müzesi', nameAr: 'متحف القواعد',
    descTr: 'Ustalaşılan her kural burada sergilenir.',
    descAr: 'تعرض هنا كل قاعدة أتقنتها.',
  },
  {
    id: 'gate', icon: '🚪', requires: 'museum',
    cost: { rune: 6, amber: 6 },
    nameTr: 'Bilgi Kapısı', nameAr: 'بوابة المعرفة',
    descTr: 'Büyük Finalin kapısı; yalnızca ustalık açar.',
    descAr: 'بوابة النهائي الكبير ولا يفتحها إلا الإتقان.',
  },
];
export const BUILDING_BY_ID: Record<BuildingId, BuildingDef> =
  Object.fromEntries(BUILDINGS.map((b) => [b.id, b])) as
  Record<BuildingId, BuildingDef>;
export const MAX_BUILDING_LEVEL = 3;
/** Base plot grid: placements live in [-GRID_HALF, GRID_HALF]^2. */
export const GRID_HALF = 6;
export interface Placement { x: number; z: number; rot: 0 | 1 | 2 | 3 }
export interface BuildingState {
  level: number; builtAt: number; placement: Placement | null;
}
/** Upgrade cost: base cost scaled by current level (ceil per material). */
export function upgradeCost(
  id: BuildingId, currentLevel: number,
): Partial<Record<MaterialId, number>> {
  const out: Partial<Record<MaterialId, number>> = {};
  for (const [m, n] of Object.entries(BUILDING_BY_ID[id].cost)) {
    out[m as MaterialId] = Math.ceil((n ?? 0) * currentLevel * 1.5);
  }
  return out;
}
export function canAfford(
  bag: MaterialBag, cost: Partial<Record<MaterialId, number>>,
): boolean {
  return Object.entries(cost).every(
    ([m, n]) => bag[m as MaterialId] >= (n ?? 0),
  );
}
function spend(
  bag: MaterialBag, cost: Partial<Record<MaterialId, number>>,
): MaterialBag {
  const out = { ...bag };
  for (const [m, n] of Object.entries(cost)) {
    out[m as MaterialId] -= n ?? 0;
  }
  return out;
}

// ------------------------------------------------------------------
// FSRS scheduling (ts-fsrs 5.4.2, MIT). Desired retention 0.95:
// exam automaticity wants shorter intervals than the 0.90 default
// (measured Good sequence 3/6/15/30d vs 3/14/31d). Fuzz off and
// short-term steps off => deterministic, day-granular due dates.
// Mastery gate + weakest-first director are untouched.
// ------------------------------------------------------------------
export interface FsrsState {
  stability: number; difficulty: number;
  reps: number; lapses: number;
  /** ts-fsrs State: 0 New, 1 Learning, 2 Review, 3 Relearning. */
  state: 0 | 1 | 2 | 3;
  scheduledDays: number;
  lastReviewAt: number | null;
  dueAt: number;
}
const scheduler = fsrs(generatorParameters({
  enable_fuzz: false,
  enable_short_term: false,
  request_retention: 0.95,
  maximum_interval: 30,
}));
export type CastGrade = 1 | 2 | 3 | 4; // Again/Hard/Good/Easy
/**
 * Grade from cast evidence. Recognition success is weak evidence
 * (Hard); completion Hard; free production Good; fast speed-scaffold
 * production Easy. Wrong is always Again.
 */
export function gradeForCast(
  correct: boolean, scaffoldBefore: number, ms?: number, mechanic?: string,
): CastGrade {
  if (!correct) return Rating.Again as CastGrade;
  // Teach/draft choices are recognition evidence, never production.
  if (mechanic === 'campfire' || mechanic === 'draft') {
    return Rating.Hard as CastGrade;
  }
  if (scaffoldBefore >= 3 && ms !== undefined && ms > 0 && ms <= 4000) {
    return Rating.Easy as CastGrade;
  }
  if (scaffoldBefore >= 2) return Rating.Good as CastGrade;
  return Rating.Hard as CastGrade;
}
export function reviewFsrs(
  prev: FsrsState | undefined, grade: CastGrade, now = Date.now(),
): FsrsState {
  // ts-fsrs throws on negative delta_t; a skewed phone clock (or a
  // seeded card) must never crash a cast — review at lastReviewAt.
  if (prev?.lastReviewAt !== null && prev?.lastReviewAt !== undefined) {
    now = Math.max(now, prev.lastReviewAt);
  }
  const card: Card = prev
    ? {
      due: new Date(prev.dueAt), stability: prev.stability,
      difficulty: prev.difficulty,
      elapsed_days: prev.lastReviewAt === null
        ? 0 : Math.max(0, (now - prev.lastReviewAt) / DAY_MS),
      scheduled_days: prev.scheduledDays, reps: prev.reps,
      lapses: prev.lapses, learning_steps: 0, state: prev.state,
      ...(prev.lastReviewAt === null
        ? {} : { last_review: new Date(prev.lastReviewAt) }),
    }
    : createEmptyCard(new Date(now));
  const next = scheduler.next(card, new Date(now), grade as Grade).card;
  return {
    stability: next.stability, difficulty: next.difficulty,
    reps: next.reps, lapses: next.lapses,
    state: next.state as FsrsState['state'],
    // ts-fsrs can overshoot maximum_interval by a day; clamp to the
    // game's existing 30d cap and never schedule a success < 1d out.
    scheduledDays: grade === Rating.Again
      ? clamp(next.scheduled_days, 0, 30)
      : clamp(next.scheduled_days, 1, 30),
    lastReviewAt: now,
    dueAt: now + clamp(next.scheduled_days, grade === Rating.Again ? 0 : 1, 30) * DAY_MS,
  };
}
/** Seed an FSRS card from pre-v4 progress (migration; no fake history). */
export function seedFsrs(p: RuleProgress): FsrsState {
  return {
    stability: Math.max(0.5, p.intervalDays || p.correctSessions.length || 0.5),
    difficulty: clamp(5 + p.lapses - p.correctSessions.length * 0.3, 1, 10),
    reps: p.correctCasts, lapses: p.lapses,
    state: p.correctCasts > 0 ? 2 : 0,
    scheduledDays: p.intervalDays, lastReviewAt: null, dueAt: p.dueAt,
  };
}
/**
 * Retrievability R(t) = (1 + 19/81 * t/S)^-1/2 (FSRS forgetting
 * curve; R = 0.9 at t = stability). Never-reviewed rules report 1
 * (unknown, not forgotten) so fog only covers seen rules.
 */
export function retrievability(
  s: FsrsState | undefined, now = Date.now(),
): number {
  if (!s || s.lastReviewAt === null || s.stability <= 0) return 1;
  const t = Math.max(0, (now - s.lastReviewAt) / DAY_MS);
  return Math.pow(1 + (19 / 81) * (t / s.stability), -0.5);
}
/** Weakness score — identical formula to chain.planWave (parity). */
export function weaknessScore(p: RuleProgress | undefined): number {
  if (!p) return 0;
  const acc = p.casts ? p.correctCasts / p.casts : 1;
  return p.lapses * 2 + (1 - acc) * 3;
}
/** Due rule ids, weakest first, then most overdue (director order). */
export function dueQueue(
  progress: Record<string, RuleProgress>, now = Date.now(),
): string[] {
  return RULES
    .filter((r) => progress[r.id] && (progress[r.id]?.dueAt ?? 0) <= now)
    .sort((a, b) => weaknessScore(progress[b.id]) - weaknessScore(progress[a.id])
      || (progress[a.id]?.dueAt ?? 0) - (progress[b.id]?.dueAt ?? 0))
    .map((r) => r.id);
}

// ------------------------------------------------------------------
// Weekly events / seasons-lite (deterministic ISO-week rotation).
// ------------------------------------------------------------------
export interface WeeklyEvent {
  id: string; nameTr: string; nameAr: string;
  descTr: string; descAr: string;
  bonusFamily: Family | null; starChanceBonus: number;
}
export const WEEKLY_EVENTS: WeeklyEvent[] = [
  {
    id: 'ember-festival', bonusFamily: 'power', starChanceBonus: 0,
    nameTr: 'Köz Şenliği', nameAr: 'مهرجان الجمر',
    descTr: 'Kuvvet kuralları bu hafta daha çok köz düşürür.',
    descAr: 'قواعد القوة تسقط جمرا أكثر هذا الأسبوع.',
  },
  {
    id: 'wave-market', bonusFamily: 'trig', starChanceBonus: 0,
    nameTr: 'Dalga Pazarı', nameAr: 'سوق الموج',
    descTr: 'Trigonometri kuralları bu hafta daha çok inci düşürür.',
    descAr: 'قواعد المثلثات تسقط لؤلؤا أكثر هذا الأسبوع.',
  },
  {
    id: 'starfall', bonusFamily: null, starChanceBonus: 10,
    nameTr: 'Yıldız Yağmuru', nameAr: 'مطر النجوم',
    descTr: 'Yıldız parçaları bu hafta daha sık düşer.',
    descAr: 'شظايا النجوم تسقط أكثر هذا الأسبوع.',
  },
  {
    id: 'mist-week', bonusFamily: 'limit', starChanceBonus: 0,
    nameTr: 'Sis Haftası', nameAr: 'أسبوع الضباب',
    descTr: 'Limit kuralları bu hafta daha çok rün düşürür.',
    descAr: 'قواعد النهايات تسقط أحجار رون أكثر هذا الأسبوع.',
  },
];
/** ISO week number for a yyyy-mm-dd date (UTC, deterministic). */
export function isoWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // Mon=0
  d.setUTCDate(d.getUTCDate() - day + 3); // Thursday of this week
  const firstThu = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const fday = (firstThu.getUTCDay() + 6) % 7;
  firstThu.setUTCDate(firstThu.getUTCDate() - fday + 3);
  return 1 + Math.round((d.getTime() - firstThu.getTime()) / (7 * DAY_MS));
}
export function weeklyEvent(date: string): WeeklyEvent {
  const ev = WEEKLY_EVENTS[isoWeek(date) % WEEKLY_EVENTS.length];
  return ev ?? (WEEKLY_EVENTS[0] as WeeklyEvent);
}

// ------------------------------------------------------------------
// Quests — deterministic seeded generation, Tracery-style templates.
// Objectives are production only (no MCQ): produce rules of a
// family, expedition into a district, clear due reviews, near-miss
// discrimination. Rewards are insight (materials stay production-
// only) with seeded variable rarity.
// ------------------------------------------------------------------
export type QuestKind = 'produce' | 'expedition' | 'review-due' | 'near-miss' | 'condition';
export type QuestRarity = 'common' | 'rare' | 'epic';
export interface Quest {
  id: string; date: string; kind: QuestKind;
  family: Family | null; districtId: string | null;
  target: number; progress: number;
  rewardInsight: number; rarity: QuestRarity;
  titleTr: string; titleAr: string; descTr: string; descAr: string;
  claimed: boolean;
  /** Chapter id this quest's completion teases (cliffhanger), if any. */
  cliffhanger: string | null;
}

/** Tracery-style grammar: #slot# expansion, seeded, per language. */
const GRAMMAR: Record<'tr' | 'ar', Record<string, string[]>> = {
  tr: {
    keeper: ['Kamp bekçisi', 'Yaşlı çırak', 'Sis gözcüsü', 'Kule bilgesi'],
    omen: ['sis çekilmeden', 'gece çökmeden', 'yıldızlar sönmeden', 'dalga dönmeden'],
    place: ['eski taşların yanında', 'kamp ateşinin başında', 'kapının gölgesinde', 'kule merdiveninde'],
  },
  ar: {
    keeper: ['حارس المخيم', 'التلميذ العجوز', 'رقيب الضباب', 'حكيم البرج'],
    omen: ['قبل أن ينقشع الضباب', 'قبل أن يحل الليل', 'قبل أن تنطفئ النجوم', 'قبل أن تعود الموجة'],
    place: ['بجانب الحجارة القديمة', 'عند نار المخيم', 'في ظل البوابة', 'على درج البرج'],
  },
};
export function expandGrammar(
  template: string, lang: 'tr' | 'ar', rand: () => number,
): string {
  return template.replace(/#(\w+)#/g, (_m, slot: string) => {
    const options = GRAMMAR[lang][slot];
    if (!options || options.length === 0) return slot;
    return options[Math.floor(rand() * options.length)] ?? slot;
  });
}
const FAMILY_NAME: Record<Family, { tr: string; ar: string }> = {
  power: { tr: 'Kuvvet', ar: 'القوة' },
  trig: { tr: 'Trigonometri', ar: 'المثلثات' },
  explog: { tr: 'Üstel-Log', ar: 'الأس واللوغاريتم' },
  structure: { tr: 'Yapı', ar: 'البنى' },
  limit: { tr: 'Limit', ar: 'النهايات' },
  integral: { tr: 'İntegral', ar: 'التكامل' },
};
function questText(
  kind: QuestKind, family: Family | null, districtId: string | null,
  target: number, seedKey: string,
): Pick<Quest, 'titleTr' | 'titleAr' | 'descTr' | 'descAr'> {
  const district = DISTRICTS.find((d) => d.id === districtId);
  const famTr = family ? FAMILY_NAME[family].tr : '';
  const famAr = family ? FAMILY_NAME[family].ar : '';
  const tpl: Record<QuestKind, { tr: string; ar: string; dtr: string; dar: string }> = {
    produce: {
      tr: `#keeper# ${famTr} kurallarını istiyor`,
      ar: `#keeper# يطلب قواعد ${famAr}`,
      dtr: `#omen# ${target} ${famTr} kuralını ezberden doğru üret. #place# buluşalım.`,
      dar: `اكتب من ذاكرتك ${target} من قواعد ${famAr} صحيحة من الذاكرة #omen#. نلتقي #place#.`,
    },
    expedition: {
      tr: `${district?.nameTr ?? ''} seferi`,
      ar: `مهمة إلى ${district?.nameAr ?? ''}`,
      dtr: `#omen# bu Ders Şehrinde ${target} kuralları ezberden yaz; sis aralanacak.`,
      dar: `اكتب من ذاكرتك ${target} قواعد في مدينة الدرس هذه #omen# وسينقشع الضباب.`,
    },
    'review-due': {
      tr: 'Gece öncesi nöbet',
      ar: 'حراسة ما قبل الليل',
      dtr: `Vadesi gelen ${target} kuralı #omen# tekrar et; gece güvenli geçsin.`,
      dar: `راجع ${target} قواعد حان وقتها #omen# لتمر الليلة بأمان.`,
    },
    'near-miss': {
      tr: 'Benzerleri ayırt et',
      ar: 'ميز بين المتشابهات',
      dtr: `Karışan ikizlerden ${target} tanesini doğru ayırt ederek üret.`,
      dar: `اكتب من ذاكرتك ${target} من التوائم المتشابهة مميزا بينها بدقة.`,
    },
    condition: {
      tr: 'Koşulu hatırla',
      ar: 'تذكر الشرط',
      dtr: `${target} kuralı koşuluyla birlikte doğru üret (+C, mutlak değer, tanım kümesi).`,
      dar: `اكتب من ذاكرتك ${target} قواعد صحيحة مع شرطها: الثابت والقيمة المطلقة والمجال.`,
    },
  };
  const t = tpl[kind];
  return {
    titleTr: expandGrammar(t.tr, 'tr', rng(hashSeed(`${seedKey}|tr|title`))),
    titleAr: expandGrammar(t.ar, 'ar', rng(hashSeed(`${seedKey}|ar|title`))),
    descTr: expandGrammar(t.dtr, 'tr', rng(hashSeed(`${seedKey}|tr|desc`))),
    descAr: expandGrammar(t.dar, 'ar', rng(hashSeed(`${seedKey}|ar|desc`))),
  };
}
const RARITY_MULT: Record<QuestRarity, number> = { common: 1, rare: 2, epic: 4 };
function rollRarity(seedKey: string): QuestRarity {
  const roll = hashSeed(seedKey) % 100;
  if (roll < 8) return 'epic';
  if (roll < 30) return 'rare';
  return 'common';
}
/**
 * The day's 3 quests: weakest family production, expedition into
 * the least-progressed reachable district, and due-clearing (or
 * near-miss when nothing is due). Pure: same (date, progress)
 * always yields identical quests, titles included.
 */
export function generateDailyQuests(
  date: string, progress: Record<string, RuleProgress>, now = Date.now(),
): Quest[] {
  const famRank = [...FAMILIES].sort((a, b) =>
    familyProgress(progress, a, now).avg - familyProgress(progress, b, now).avg);
  const weakest = famRank[0] ?? 'power';
  const due = dueQueue(progress, now);
  const districtRank = [...DISTRICTS].sort((a, b) => {
    const fa = RULES.find((r) => r.district === a.id)?.family ?? 'power';
    const fb = RULES.find((r) => r.district === b.id)?.family ?? 'power';
    return familyProgress(progress, fa, now).avg
      - familyProgress(progress, fb, now).avg;
  });
  const expeditionDistrict = districtRank[0] ?? DISTRICTS[0];
  const expeditionFamily = RULES.find(
    (r) => r.district === expeditionDistrict?.id,
  )?.family ?? weakest;
  const specs: {
    kind: QuestKind; family: Family | null; districtId: string | null;
    target: number; baseReward: number;
  }[] = [
    { kind: 'produce', family: weakest, districtId: null, target: 5, baseReward: 20 },
    {
      kind: 'expedition', family: expeditionFamily,
      districtId: expeditionDistrict?.id ?? null, target: 4, baseReward: 30,
    },
    due.length > 0
      ? { kind: 'review-due', family: null, districtId: null, target: Math.min(5, due.length), baseReward: 25 }
      : { kind: 'near-miss', family: null, districtId: null, target: 3, baseReward: 25 },
  ];
  return specs.map((s, i) => {
    const seedKey = `${date}|quest|${i}|${s.kind}`;
    const rarity = rollRarity(seedKey);
    return {
      id: `${date}-q${i}`, date, kind: s.kind, family: s.family,
      districtId: s.districtId, target: s.target, progress: 0,
      rewardInsight: s.baseReward * RARITY_MULT[rarity], rarity,
      ...questText(s.kind, s.family, s.districtId, s.target, seedKey),
      claimed: false,
      cliffhanger: rarity === 'epic' ? 'next-chapter' : null,
    };
  });
}

// ------------------------------------------------------------------
// Story chapters + cliffhangers (sequential unlock, mystery teaser).
// ------------------------------------------------------------------
export type ChapterCondition =
  | { kind: 'start' }
  | { kind: 'creature-any' }
  | { kind: 'building'; building: BuildingId }
  | { kind: 'district-gate-any' }
  | { kind: 'hybrid-any' }
  | { kind: 'mastered-count'; count: number };
export interface ChapterDef {
  id: string; condition: ChapterCondition;
  titleTr: string; titleAr: string; bodyTr: string; bodyAr: string;
  /** Teaser shown while locked — the cliffhanger silhouette. */
  teaserTr: string; teaserAr: string;
}
export const CHAPTERS: ChapterDef[] = [
  {
    id: 'awakening', condition: { kind: 'start' },
    titleTr: 'Uyanış', titleAr: 'اليقظة',
    bodyTr: 'Sisli bir ovada uyandın. Kurallar bu dünyada canlı; onları ürettikçe dünya büyür.',
    bodyAr: 'استيقظت في سهل ضبابي. القواعد حية في هذا العالم، وكلما كتبت من ذاكرتكها كبر العالم.',
    teaserTr: 'Siste bir şey kıpırdıyor…', teaserAr: 'شيء يتحرك في الضباب…',
  },
  {
    id: 'first-companion', condition: { kind: 'creature-any' },
    titleTr: 'İlk Yoldaş', titleAr: 'الرفيق الأول',
    bodyTr: 'İlk yaratık sana güvendi. Onu beslemek, kuralları zamanında tekrar etmek demek.',
    bodyAr: 'وثق بك أول مخلوق. إطعامه يعني مراجعة القواعد في وقتها.',
    teaserTr: 'Bir çift göz seni izliyor…', teaserAr: 'عينان تراقبانك…',
  },
  {
    id: 'first-home', condition: { kind: 'building', building: 'house' },
    titleTr: 'İlk Yuva', titleAr: 'المأوى الأول',
    bodyTr: 'Evin yükseldi. Yaratıklar artık burada uyuyup çalışacak.',
    bodyAr: 'ارتفع بيتك. ستنام المخلوقات وتعمل هنا الآن.',
    teaserTr: 'Uzakta bir kapı gıcırdıyor…', teaserAr: 'باب يصر في البعيد…',
  },
  {
    id: 'gate-whisper', condition: { kind: 'district-gate-any' },
    titleTr: 'Kapının Fısıltısı', titleAr: 'همس البوابة',
    bodyTr: 'Bir Ders Şehrinin bilgi kapısı açıldı. Ardında ne var, kimse bilmiyor.',
    bodyAr: 'فتحت بوابة معرفة في إحدى مدن الدروس. لا أحد يعرف ما وراءها.',
    teaserTr: 'Kapının ardında bir nefes…', teaserAr: 'أنفاس خلف الباب…',
  },
  {
    id: 'hybrid-born', condition: { kind: 'hybrid-any' },
    titleTr: 'Melez Doğumu', titleAr: 'ولادة الهجين',
    bodyTr: 'İki kural birleşti ve yeni bir yaratık doğdu. Kombinasyonlar sonsuz.',
    bodyAr: 'اجتمعت قاعدتان وولد مخلوق جديد. التركيبات لا تنتهي.',
    teaserTr: 'İki gölge birleşiyor…', teaserAr: 'ظلان يندمجان…',
  },
  {
    id: 'museum-of-rules', condition: { kind: 'building', building: 'museum' },
    titleTr: 'Kurallar Müzesi', titleAr: 'متحف القواعد',
    bodyTr: 'Ustalığın sergileniyor. Büyük Final kapısı artık görünüyor.',
    bodyAr: 'يعرض إتقانك الآن. بوابة النهائي الكبير صارت مرئية.',
    teaserTr: 'Boş bir kaide seni bekliyor…', teaserAr: 'قاعدة فارغة تنتظرك…',
  },
];

// ------------------------------------------------------------------
// Districts: knowledge gates + mystery states.
// ------------------------------------------------------------------
export type MysteryState = 'unknown' | 'silhouette' | 'revealed';
export interface DistrictState {
  districtId: string; family: Family; mystery: MysteryState;
  /** Enterable: first district, or previous district's gate open. */
  unlocked: boolean; gateOpen: boolean;
  total: number; seen: number; mastered: number; avg: number;
}
export function districtStates(
  progress: Record<string, RuleProgress>, now = Date.now(),
): DistrictState[] {
  const out: DistrictState[] = [];
  let prevGateOpen = true; // first district always enterable
  for (const d of DISTRICTS) {
    const family = RULES.find((r) => r.district === d.id)?.family ?? 'power';
    const dm = districtMastery(d.id, progress);
    const fp = familyProgress(progress, family, now);
    const mystery: MysteryState = dm.gateOpen
      ? 'revealed'
      : (dm.seen > 0 || prevGateOpen ? 'silhouette' : 'unknown');
    out.push({
      districtId: d.id, family, mystery,
      unlocked: prevGateOpen, gateOpen: dm.gateOpen,
      total: dm.total, seen: dm.seen, mastered: dm.mastered, avg: fp.avg,
    });
    prevGateOpen = dm.gateOpen;
  }
  return out;
}

// ------------------------------------------------------------------
// World state (persisted inside store v4) + events for the engine.
// ------------------------------------------------------------------
export interface WorldState {
  materials: MaterialBag;
  creatures: Record<string, CreatureState>;
  hybrids: string[];
  buildings: Partial<Record<BuildingId, BuildingState>>;
  fsrs: Record<string, FsrsState>;
  quests: { date: string; list: Quest[] };
  story: { unlockedChapters: string[] };
  productionCount: number;
  lastProductionDate: string;
  /** Encounter stakes ledger: stolen pool + completions + cooldowns. */
  encounters: EncounterLedger;
  /** Tokens + shop ownership (mounts/ships/cosmetics/gear). */
  economy: EconomyState;
  /**
   * Far-continent + POI claims (v2.1). The persisted schema defaults
   * it for pre-v2.1 saves (migration-safe); freshWorld provides it.
   * Exam-wave token claims are once-per-wave-id; POI claims once
   * per poi id.
   */
  continent: {
    claimedWaves: string[]; claimedPois: string[];
    /** 8 black stones from the region-15 Final War (0 or 8). */
    blackStones: number;
    finalWarWon: boolean;
    /** Stones socketed at the Gate; Math 2 passage open (teaser). */
    gateOpen: boolean;
    visitedRegions: number[];
    /** Named places reached on foot/ship (island/continent/gate):
     * fast travel unlocks only after actually going there. */
    visitedPlaces: string[];
    waypoint: { x: number; z: number } | null;
  };
  /** First-10-minutes chain (v2.3); defaulted for older saves. */
  tutorial: TutorialState;
  /** Active companion + partner-skill charge (v2.3). */
  partner: PartnerState;
  /** Shop wishlist item ids (tutorial + long-term goal pin). */
  wishlist: string[];
  /** Concentric lesson rings passed (player level). */
  ringsPassed: number;
  /** v2.6 ring seal: one-time grandfather migration already ran.
   *  Fresh worlds start migrated (nothing to grandfather). */
  ringsMigrated: boolean;
}
export const freshWorld = (): WorldState => ({
  materials: emptyBag(), creatures: {}, hybrids: [], buildings: {},
  fsrs: {}, quests: { date: '', list: [] },
  story: { unlockedChapters: [] }, productionCount: 0,
  lastProductionDate: '',
  encounters: {
    stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
    completed: {}, lastAt: {},
  },
  economy: { tokens: 0, owned: [], mountId: null, hat: false, capeColor: null },
  continent: {
    claimedWaves: [], claimedPois: [],
    blackStones: 0, finalWarWon: false, gateOpen: false,
    visitedRegions: [], visitedPlaces: [], waypoint: null,
  },
  tutorial: freshTutorial(),
  partner: freshPartner(),
  wishlist: [],
  ringsPassed: 0,
  ringsMigrated: true,
});
export type WorldEvent =
  | { type: 'captured'; speciesId: string }
  | { type: 'evolved'; speciesId: string; stage: number }
  | { type: 'hybrid'; hybridId: string }
  | { type: 'materials'; gained: Partial<Record<MaterialId, number>> }
  | { type: 'built'; buildingId: BuildingId; level: number }
  | { type: 'quest-complete'; questId: string }
  | { type: 'chapter'; chapterId: string };

const cloneWorld = (w: WorldState): WorldState => ({
  ...w,
  materials: { ...w.materials },
  creatures: { ...w.creatures },
  hybrids: [...w.hybrids],
  buildings: { ...w.buildings },
  fsrs: { ...w.fsrs },
  quests: { date: w.quests.date, list: w.quests.list.map((q) => ({ ...q })) },
  story: { unlockedChapters: [...w.story.unlockedChapters] },
  tutorial: { ...(w.tutorial ?? freshTutorial()) },
  partner: { ...(w.partner ?? freshPartner()) },
  wishlist: [...(w.wishlist ?? [])],
  ringsPassed: w.ringsPassed ?? 0,
  ringsMigrated: w.ringsMigrated ?? false,
  continent: {
    claimedWaves: [...(w.continent?.claimedWaves ?? [])],
    claimedPois: [...(w.continent?.claimedPois ?? [])],
    blackStones: w.continent?.blackStones ?? 0,
    finalWarWon: w.continent?.finalWarWon ?? false,
    gateOpen: w.continent?.gateOpen ?? false,
    visitedRegions: [...(w.continent?.visitedRegions ?? [])],
    visitedPlaces: [...(w.continent?.visitedPlaces ?? [])],
    waypoint: w.continent?.waypoint ?? null,
  },
  encounters: w.encounters
    ? {
      stolenInsight: w.encounters.stolenInsight,
      stolenTokens: w.encounters.stolenTokens ?? 0,
      stolenMaterials: { ...w.encounters.stolenMaterials },
      completed: { ...w.encounters.completed },
      lastAt: { ...w.encounters.lastAt },
    }
    : {
      stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
      completed: {}, lastAt: {},
    },
  economy: w.economy
    ? { ...w.economy, owned: [...w.economy.owned] }
    : { tokens: 0, owned: [], mountId: null, hat: false, capeColor: null },
});

/** Hybrid unlock: both rules verified-mastered + both parents captured. */
export function hybridUnlocked(
  def: HybridDef, world: WorldState,
  progress: Record<string, RuleProgress>,
): boolean {
  return def.requiresRules.every((id) => isMastered(progress[id]))
    && def.families.every(
      (f) => world.creatures[CREATURE_BY_FAMILY[f].id] !== undefined,
    );
}
/**
 * Capture/evolve/hybrid sync from current progress. Idempotent;
 * stage never decreases. Returns events for toasts/cinematics.
 */
export function syncCreatures(
  world: WorldState, progress: Record<string, RuleProgress>,
  now = Date.now(),
): { world: WorldState; events: WorldEvent[] } {
  const w = cloneWorld(world);
  const events: WorldEvent[] = [];
  for (const species of CREATURES) {
    const fp = familyProgress(progress, species.family, now);
    const earned = earnedStage(fp);
    const existing = w.creatures[species.id];
    if (!existing && earned >= 1) {
      w.creatures[species.id] = {
        speciesId: species.id, capturedAt: now,
        stage: earned as 1 | 2 | 3, job: species.job, lastWorkDate: '',
      };
      events.push({ type: 'captured', speciesId: species.id });
    } else if (existing && earned > existing.stage) {
      w.creatures[species.id] = { ...existing, stage: earned as 1 | 2 | 3 };
      events.push({ type: 'evolved', speciesId: species.id, stage: earned });
    }
  }
  for (const def of HYBRIDS) {
    if (!w.hybrids.includes(def.id) && hybridUnlocked(def, w, progress)) {
      w.hybrids.push(def.id);
      events.push({ type: 'hybrid', hybridId: def.id });
    }
  }
  return { world: w, events };
}

function chapterConditionMet(
  c: ChapterCondition, world: WorldState,
  progress: Record<string, RuleProgress>,
): boolean {
  switch (c.kind) {
    case 'start': return true;
    case 'creature-any': return Object.keys(world.creatures).length > 0;
    case 'building': return world.buildings[c.building] !== undefined;
    case 'district-gate-any':
      return DISTRICTS.some((d) => districtMastery(d.id, progress).gateOpen);
    case 'hybrid-any': return world.hybrids.length > 0;
    case 'mastered-count':
      return RULES.filter((r) => isMastered(progress[r.id])).length >= c.count;
  }
}
export interface StoryState {
  unlocked: ChapterDef[]; current: ChapterDef | null;
  /** Next locked chapter — render its teaser as the cliffhanger. */
  cliffhanger: ChapterDef | null;
}
export function storyState(
  world: WorldState, progress: Record<string, RuleProgress>,
): StoryState {
  const unlocked: ChapterDef[] = [];
  let cliffhanger: ChapterDef | null = null;
  for (const ch of CHAPTERS) {
    if (cliffhanger) break;
    if (world.story.unlockedChapters.includes(ch.id)
      || chapterConditionMet(ch.condition, world, progress)) {
      unlocked.push(ch);
    } else {
      cliffhanger = ch;
    }
  }
  return {
    unlocked,
    current: unlocked[unlocked.length - 1] ?? null,
    cliffhanger,
  };
}
export function syncStory(
  world: WorldState, progress: Record<string, RuleProgress>,
): { world: WorldState; events: WorldEvent[] } {
  const w = cloneWorld(world);
  const events: WorldEvent[] = [];
  for (const ch of storyState(w, progress).unlocked) {
    if (!w.story.unlockedChapters.includes(ch.id)) {
      w.story.unlockedChapters.push(ch.id);
      events.push({ type: 'chapter', chapterId: ch.id });
    }
  }
  return { world: w, events };
}

// ------------------------------------------------------------------
// Production hook — the ONLY source of crafting materials.
// ------------------------------------------------------------------
/**
 * A production event = correct cast at scaffold >= 1 (completion /
 * production / speed), exactly the evidence recordCast counts
 * toward correctSessions. Recognition (0) never earns materials.
 */
export function isProductionEvent(
  correct: boolean, scaffoldBefore: number, mechanic?: string,
): boolean {
  if (mechanic === 'campfire' || mechanic === 'draft') return false;
  // Catalogue training mints nothing: no materials, no quest progress.
  if (mechanic?.startsWith('training')) return false;
  return correct && scaffoldBefore >= 1;
}
/**
 * Deterministic variable yield: base 1 family material; seeded roll
 * gives +1 same material (15%) or a rare star shard (5%, weekly
 * event can raise both). Same inputs => same yield, no Math.random.
 */
export function materialYield(
  ruleId: string, date: string, productionCount: number,
): Partial<Record<MaterialId, number>> {
  const rule = RULE_BY_ID[ruleId];
  if (!rule) return {};
  const mat = FAMILY_MATERIAL[rule.family];
  const ev = weeklyEvent(date);
  const roll = hashSeed(`${ruleId}|${date}|${productionCount}`) % 100;
  const gained: Partial<Record<MaterialId, number>> = { [mat]: 1 };
  const starChance = 5 + ev.starChanceBonus;
  const bonusChance = 15 + (ev.bonusFamily === rule.family ? 15 : 0);
  if (roll < starChance) gained.star = 1;
  else if (roll < starChance + bonusChance) gained[mat] = 2;
  return gained;
}
export interface ProductionContext {
  ruleId: string; correct: boolean; scaffoldBefore: number;
  today: string; now?: number;
  wasDue?: boolean; nearMiss?: boolean; condition?: boolean;
  mechanic?: string;
}
/**
 * Apply one cast to the world: materials + quest progress on
 * production events only; wrong/recognition casts change nothing.
 * Creature/story sync is separate (needs post-cast progress).
 */
export function applyProduction(
  world: WorldState, ctx: ProductionContext,
): { world: WorldState; events: WorldEvent[]; gained: Partial<Record<MaterialId, number>> } {
  if (!isProductionEvent(ctx.correct, ctx.scaffoldBefore, ctx.mechanic)) {
    return { world, events: [], gained: {} };
  }
  const rule = RULE_BY_ID[ctx.ruleId];
  if (!rule) return { world, events: [], gained: {} };
  const w = cloneWorld(world);
  const events: WorldEvent[] = [];
  const gained = materialYield(ctx.ruleId, ctx.today, w.productionCount);
  for (const [m, n] of Object.entries(gained)) {
    w.materials[m as MaterialId] += n ?? 0;
  }
  w.productionCount += 1;
  w.lastProductionDate = ctx.today;
  events.push({ type: 'materials', gained });
  if (w.quests.date === ctx.today) {
    for (const q of w.quests.list) {
      if (q.claimed || q.progress >= q.target) continue;
      const matches =
        (q.kind === 'produce' && q.family === rule.family)
        || (q.kind === 'expedition' && q.districtId === rule.district)
        || (q.kind === 'review-due' && ctx.wasDue === true)
        || (q.kind === 'near-miss' && ctx.nearMiss === true)
        || (q.kind === 'condition' && ctx.condition === true);
      if (matches) {
        q.progress = Math.min(q.target, q.progress + 1);
        if (q.progress >= q.target) {
          events.push({ type: 'quest-complete', questId: q.id });
        }
      }
    }
  }
  return { world: w, events, gained };
}

/**
 * FSRS scheduling for one cast. Overrides ONLY dueAt/intervalDays
 * on the post-recordCast progress; every mastery field (sessions,
 * mechanics, near-miss, condition, scaffold) is preserved verbatim.
 * A lapse stays due immediately (same-day revenge node, as before);
 * a success is scheduled by FSRS, clamped to [1, 30] days.
 */
export function scheduleCast(
  progressAfterCast: RuleProgress, world: WorldState,
  ctx: { ruleId: string; correct: boolean; scaffoldBefore: number; ms?: number; now?: number; mechanic?: string },
): { progress: RuleProgress; world: WorldState } {
  const now = ctx.now ?? Date.now();
  const grade = gradeForCast(ctx.correct, ctx.scaffoldBefore, ctx.ms, ctx.mechanic);
  const fsrsState = reviewFsrs(world.fsrs[ctx.ruleId], grade, now);
  const w = cloneWorld(world);
  w.fsrs[ctx.ruleId] = fsrsState;
  const progress: RuleProgress = ctx.correct
    ? {
      ...progressAfterCast,
      intervalDays: fsrsState.scheduledDays,
      dueAt: now + fsrsState.scheduledDays * DAY_MS,
    }
    : { ...progressAfterCast, intervalDays: 0, dueAt: now };
  return { progress, world: w };
}

// ------------------------------------------------------------------
// Base operations: craft / upgrade / place / creature work / quests.
// ------------------------------------------------------------------
export function canCraft(world: WorldState, id: BuildingId): boolean {
  const def = BUILDING_BY_ID[id];
  return world.buildings[id] === undefined
    && (def.requires === null || world.buildings[def.requires] !== undefined)
    && canAfford(world.materials, def.cost);
}
export function craftBuilding(
  world: WorldState, id: BuildingId, now = Date.now(),
  placement: Placement | null = null,
): { world: WorldState; events: WorldEvent[]; ok: boolean } {
  if (!canCraft(world, id)) return { world, events: [], ok: false };
  if (placement && !placementValid(world, id, placement)) {
    return { world, events: [], ok: false };
  }
  const w = cloneWorld(world);
  w.materials = spend(w.materials, BUILDING_BY_ID[id].cost);
  w.buildings[id] = { level: 1, builtAt: now, placement };
  return { world: w, events: [{ type: 'built', buildingId: id, level: 1 }], ok: true };
}
export function upgradeBuilding(
  world: WorldState, id: BuildingId,
): { world: WorldState; events: WorldEvent[]; ok: boolean } {
  const cur = world.buildings[id];
  if (!cur || cur.level >= MAX_BUILDING_LEVEL) {
    return { world, events: [], ok: false };
  }
  const cost = upgradeCost(id, cur.level);
  if (!canAfford(world.materials, cost)) return { world, events: [], ok: false };
  const w = cloneWorld(world);
  w.materials = spend(w.materials, cost);
  const level = cur.level + 1;
  w.buildings[id] = { ...cur, level };
  return { world: w, events: [{ type: 'built', buildingId: id, level }], ok: true };
}
export function placementValid(
  world: WorldState, id: BuildingId, p: Placement,
): boolean {
  if (!Number.isInteger(p.x) || !Number.isInteger(p.z)) return false;
  if (Math.abs(p.x) > GRID_HALF || Math.abs(p.z) > GRID_HALF) return false;
  if (![0, 1, 2, 3].includes(p.rot)) return false;
  return Object.entries(world.buildings).every(([bid, b]) =>
    bid === id || !b?.placement
    || b.placement.x !== p.x || b.placement.z !== p.z);
}
export function placeBuilding(
  world: WorldState, id: BuildingId, placement: Placement,
): { world: WorldState; ok: boolean } {
  const cur = world.buildings[id];
  if (!cur || !placementValid(world, id, placement)) {
    return { world, ok: false };
  }
  const w = cloneWorld(world);
  w.buildings[id] = { ...cur, placement };
  return { world: w, ok: true };
}
export function setCreatureJob(
  world: WorldState, speciesId: string, job: CreatureJob,
): WorldState {
  const cur = world.creatures[speciesId];
  if (!cur) return world;
  const w = cloneWorld(world);
  w.creatures[speciesId] = { ...cur, job };
  return w;
}
/**
 * Work-at-base: captured creatures produce insight once per day,
 * scaled by stage and vitality — only while their family reviews
 * are fed (awake/drowsy). Sleeping creatures produce nothing until
 * reviewed. Never produces crafting materials.
 */
export function collectCreatureWork(
  world: WorldState, progress: Record<string, RuleProgress>,
  today: string, now = Date.now(), bonusMul = 1,
): { world: WorldState; insight: number } {
  const w = cloneWorld(world);
  let insight = 0;
  for (const c of Object.values(w.creatures)) {
    if (c.lastWorkDate === today) continue;
    const species = CREATURE_BY_ID[c.speciesId];
    if (!species) continue;
    const vit = creatureVitality(progress, species.family, now);
    const gain = Math.round(c.stage * 4 * vit.workMultiplier * bonusMul);
    if (gain > 0) {
      insight += gain;
      w.creatures[c.speciesId] = { ...c, lastWorkDate: today };
    }
  }
  return { world: w, insight };
}
/** Generate today's quests once; later calls keep progress intact. */
export function ensureDailyQuests(
  world: WorldState, today: string,
  progress: Record<string, RuleProgress>, now = Date.now(),
): WorldState {
  if (world.quests.date === today && world.quests.list.length > 0) {
    return world;
  }
  const w = cloneWorld(world);
  w.quests = { date: today, list: generateDailyQuests(today, progress, now) };
  return w;
}
export function claimQuest(
  world: WorldState, questId: string,
): { world: WorldState; insight: number; ok: boolean } {
  const q = world.quests.list.find((x) => x.id === questId);
  if (!q || q.claimed || q.progress < q.target) {
    return { world, insight: 0, ok: false };
  }
  const w = cloneWorld(world);
  const target = w.quests.list.find((x) => x.id === questId);
  if (target) target.claimed = true;
  return { world: w, insight: q.rewardInsight, ok: true };
}

// ------------------------------------------------------------------
// Night threat: due rules reviewed before night = safe camp.
// ------------------------------------------------------------------
export interface NightCheck {
  safe: boolean;
  threat: 'safe' | 'uneasy' | 'danger';
  /** Due-by-tonight rules not yet reviewed today, weakest first. */
  unreviewedDue: string[];
  reviewedToday: string[];
}
export function nightCheck(
  progress: Record<string, RuleProgress>, world: WorldState,
  today: string, now = Date.now(),
): NightCheck {
  const startTomorrow = Date.parse(`${today}T00:00:00Z`) + DAY_MS;
  const reviewedToday: string[] = [];
  const unreviewedDue: string[] = [];
  for (const r of RULES) {
    const p = progress[r.id];
    if (!p) continue;
    const last = world.fsrs[r.id]?.lastReviewAt;
    const reviewed = p.correctSessions.includes(today)
      || (last !== null && last !== undefined
        && new Date(last).toISOString().slice(0, 10) === today);
    if (reviewed) reviewedToday.push(r.id);
    else if (p.dueAt < startTomorrow) unreviewedDue.push(r.id);
  }
  unreviewedDue.sort((a, b) =>
    weaknessScore(progress[b]) - weaknessScore(progress[a])
    || (progress[a]?.dueAt ?? 0) - (progress[b]?.dueAt ?? 0));
  const maxOverdueDays = unreviewedDue.reduce(
    (m, id) => Math.max(m, (now - (progress[id]?.dueAt ?? now)) / DAY_MS), 0,
  );
  const threat: NightCheck['threat'] = unreviewedDue.length === 0
    ? 'safe'
    : (unreviewedDue.length >= 3 || maxOverdueDays >= 2 ? 'danger' : 'uneasy');
  return { safe: threat === 'safe', threat, unreviewedDue, reviewedToday };
}

// ------------------------------------------------------------------
// Engine-facing aggregates.
// ------------------------------------------------------------------
/** Hero power: mastery + companions + base, minus overdue fog. */
export function heroPower(
  progress: Record<string, RuleProgress>, world: WorldState,
  now = Date.now(),
): number {
  const mastered = RULES.filter((r) => isMastered(progress[r.id])).length;
  const companion = Object.values(world.creatures)
    .reduce((s, c) => s + c.stage * 5, 0)
    + world.hybrids.length * 15;
  const base = Object.values(world.buildings)
    .reduce((s, b) => s + (b?.level ?? 0) * 3, 0);
  const overdue = dueQueue(progress, now).length;
  return Math.max(0, mastered * 10 + companion + base - overdue * 2);
}
export interface AlbumEntry {
  species: CreatureSpecies; captured: boolean; stage: number;
  level: number; avg: number; vitality: Vitality;
  mystery: MysteryState;
}
export function creatureAlbum(
  world: WorldState, progress: Record<string, RuleProgress>,
  now = Date.now(),
): AlbumEntry[] {
  return CREATURES.map((species) => {
    const fp = familyProgress(progress, species.family, now);
    const c = world.creatures[species.id];
    return {
      species, captured: c !== undefined, stage: c?.stage ?? 0,
      level: creatureLevel(fp), avg: fp.avg,
      vitality: creatureVitality(progress, species.family, now),
      mystery: c ? 'revealed' : (fp.seen > 0 ? 'silhouette' : 'unknown'),
    };
  });
}
/**
 * Build a world from pre-v4 chain progress (migration): seed FSRS
 * cards, retro-capture creatures/story the progress already earns.
 * No retroactive materials — those start at zero, honestly.
 */
export function worldFromProgress(
  progress: Record<string, RuleProgress>, now = Date.now(),
): WorldState {
  let w = freshWorld();
  for (const [id, p] of Object.entries(progress)) {
    if (RULE_BY_ID[id]) w.fsrs[id] = seedFsrs(p);
  }
  w = syncCreatures(w, progress, now).world;
  w = syncStory(w, progress).world;
  return w;
}