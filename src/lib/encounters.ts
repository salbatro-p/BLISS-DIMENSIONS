/**
 * Encounter director + memorization-encounter logic (pure TS).
 *
 * Owner design (2026-12-22): a very large first map built for
 * memorization encounters. His exact example — bandits ambush the
 * hero on the road, demand memorization: part of the answer FLASHES
 * visible then disappears, another part flashes then disappears,
 * repeatedly, until he must recite/produce the FULL answer so they
 * don't steal his XP/tokens. Stakes are forgiving and recoverable
 * (stolen tokens wait in a pool a later revenge encounter returns),
 * NO MCQ anywhere (production = assembling the answer tile by tile),
 * accuracy conditions intact, zero-knowledge safe (flashing teaches
 * before demanding; the first ambush is gentle).
 *
 * Eleven more encounter types route through the same flash->produce
 * core with distinct stakes and reveal mechanics (catalogue below).
 * Materials still come only from correct production via
 * recordChainCast; encounter rewards are insight + stolen recovery.
 */
import { rng, type RuleProgress } from './chain';
import { RULES, type Rule } from './rules';
import { dueQueue, hashSeed, weaknessScore, type MaterialId } from './world';

export type EncounterTypeId =
  | 'bandit-ambush' | 'merchant-caravan' | 'shrine-echoes'
  | 'storm-shelter' | 'herd-stampede' | 'ruins-guardian'
  | 'festival-lanterns' | 'rival-duel' | 'lost-traveler'
  | 'mimic-chest' | 'night-wolves' | 'wandering-sage';

export type FlashMode =
  | 'parts'      // each part flashes alone, repeatedly (bandits)
  | 'sequence'   // parts flash in order once per round (shrine)
  | 'rhythm'     // parts flash on a beat (festival)
  | 'full-then-parts' // whole answer, then parts (merchant/sage)
  | 'faded';     // worked example, then half pre-filled (traveler/sage)

export interface EncounterType {
  id: EncounterTypeId;
  icon: string;
  nameTr: string; nameAr: string;
  descTr: string; descAr: string;
  /** Speech-bubble demand shown by the figure(s). */
  demandTr: string; demandAr: string;
  flashMode: FlashMode;
  /** Flash rounds before production (zero-knowledge adds one). */
  flashRounds: number;
  /** Milliseconds each part stays visible. */
  flashMs: number;
  /** Rules to produce in a row. */
  ruleCount: number;
  /** Production timer seconds; 0 = untimed. */
  timerSec: number;
  /** Insight wagered: lost to the stolen pool on failure. */
  stakeInsight: number;
  /** Material tokens wagered (family material of the rule). */
  stakeMaterials: number;
  /** Insight reward on success (plus stolen recovery where noted). */
  rewardInsight: number;
  /** Success returns the stolen pool (revenge encounters). */
  recoversStolen: boolean;
  /** Fraction of answer tiles pre-filled (faded production). */
  prefilled: number;
  /** Answer must include its condition tile (+C / |x| / domain). */
  conditionTile: boolean;
  /** Bank is seeded with near-miss lookalike tiles. */
  nearMissBank: boolean;
  /** GLB manifest keys for the figures surrounding the hero. */
  figureKeys: string[];
}

export const ENCOUNTER_TYPES: EncounterType[] = [
  {
    id: 'bandit-ambush', icon: '🏴‍☠️',
    nameTr: 'Haydut Pusu', nameAr: 'كمين قطاع الطرق',
    descTr: 'Haydutlar cevabın parçalarını parlatıp saklar; tamamını ezberden söyle, jetonlarını kurtar!',
    descAr: 'يلمع قطاع الطرق أجزاء الجواب ثم يخفونها؛ ردده كاملا من الذاكرة لتنقذ رموزك!',
    demandTr: 'Dur! Kuralı ezberden söyle, yoksa jetonların bizim!',
    demandAr: 'قف! ردد القاعدة من الذاكرة وإلا أخذنا رموزك!',
    flashMode: 'parts', flashRounds: 2, flashMs: 950, ruleCount: 1,
    timerSec: 0, stakeInsight: 15, stakeMaterials: 1, rewardInsight: 10,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: false,
    figureKeys: ['creature-gate-keeper', 'creature-forge-phoenix', 'creature-mist-lynx'],
  },
  {
    id: 'merchant-caravan', icon: '🐪',
    nameTr: 'Tüccar Kervanı', nameAr: 'قافلة التاجر',
    descTr: 'Tüccar fiyat kuralını parlatır; doğru üret, pazarlıkta kazan.',
    descAr: 'يلمع التاجر قاعدة السعر؛ أنتجها صحيحة لتفوز في المساومة.',
    demandTr: 'Kuralı bilirsen yarı fiyat, bilmezsen tam fiyat!',
    demandAr: 'إن عرفت القاعدة فنصف السعر، وإلا فالسعر كامل!',
    flashMode: 'full-then-parts', flashRounds: 1, flashMs: 1100, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 18,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-amber-turtle'],
  },
  {
    id: 'shrine-echoes', icon: '⛩️',
    nameTr: 'Yankılar Tapınağı', nameAr: 'معبد الأصداء',
    descTr: 'Parçalar sırayla yankılanır; sırayı ezberleyip aynen üret.',
    descAr: 'تتردد الأجزاء بالترتيب؛ احفظ الترتيب وأنتجه كما هو.',
    demandTr: 'Yankıyı dinle… sırayı bozma.',
    demandAr: 'استمع إلى الصدى… لا تكسر الترتيب.',
    flashMode: 'sequence', flashRounds: 2, flashMs: 800, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 14,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-crystal-owl'],
  },
  {
    id: 'storm-shelter', icon: '⛈️',
    nameTr: 'Fırtına Sığınağı', nameAr: 'ملجأ العاصفة',
    descTr: 'Ateş sönmeden iki kural üret; her doğru üretim ateşi besler.',
    descAr: 'أنتج قاعدتين قبل أن تنطفئ النار؛ كل إنتاج صحيح يغذيها.',
    demandTr: 'Fırtına geliyor! Ateşi kurallarla canlı tut!',
    demandAr: 'العاصفة قادمة! أبق النار حية بالقواعد!',
    flashMode: 'parts', flashRounds: 1, flashMs: 900, ruleCount: 2,
    timerSec: 75, stakeInsight: 8, stakeMaterials: 0, rewardInsight: 16,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-storm-serpent'],
  },
  {
    id: 'herd-stampede', icon: '🦬',
    nameTr: 'Sürü Kaçışı', nameAr: 'اندفاع القطيع',
    descTr: 'Sürü üstüne geliyor: kapıdan geçmek için hızla üret!',
    descAr: 'القطيع قادم نحوك: أنتج بسرعة لتمر من البوابة!',
    demandTr: 'Kaç! Kapı yalnızca doğru kuralla açılır!',
    demandAr: 'اهرب! لا تفتح البوابة إلا بالقاعدة الصحيحة!',
    flashMode: 'parts', flashRounds: 1, flashMs: 750, ruleCount: 1,
    timerSec: 35, stakeInsight: 10, stakeMaterials: 0, rewardInsight: 12,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false,
    figureKeys: ['creature-forge-boar', 'creature-vault-leviathan'],
  },
  {
    id: 'ruins-guardian', icon: '🗿',
    nameTr: 'Harabe Bekçisi', nameAr: 'حارس الأطلال',
    descTr: 'Bekçi koşulu da ister: +C, mutlak değer, tanım kümesi unutulmaz.',
    descAr: 'الحارس يطلب الشرط أيضا: الثابت والقيمة المطلقة والمجال لا تنسى.',
    demandTr: 'Kuralı koşuluyla söyle, yoksa geçemezsin.',
    demandAr: 'قل القاعدة مع شرطها وإلا لن تمر.',
    flashMode: 'parts', flashRounds: 2, flashMs: 950, ruleCount: 1,
    timerSec: 0, stakeInsight: 12, stakeMaterials: 1, rewardInsight: 20,
    recoversStolen: true, prefilled: 0, conditionTile: true,
    nearMissBank: false, figureKeys: ['creature-gate-keeper'],
  },
  {
    id: 'festival-lanterns', icon: '🏮',
    nameTr: 'Festival Fenerleri', nameAr: 'فوانيس المهرجان',
    descTr: 'Fenerler ritimle parlar; vuruşu yakala, kuralı üret.',
    descAr: 'تلمع الفوانيس على الإيقاع؛ التقط النبضة وأنتج القاعدة.',
    demandTr: 'Ritmi tut: sin, cos, eksi sin, eksi cos!',
    demandAr: 'حافظ على الإيقاع: جيب، جيب تمام، سالب الجيب، سالب جيب التمام!',
    flashMode: 'rhythm', flashRounds: 2, flashMs: 620, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 14,
    recoversStolen: false, prefilled: 0, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-wild-mushnub'],
  },
  {
    id: 'rival-duel', icon: '⚔️',
    nameTr: 'Rakip Düellosu', nameAr: 'مبارزة المنافس',
    descTr: 'Rakip eğitmen senden hızlı üretmeye çalışır; bahsi kazan!',
    descAr: 'المدرب المنافس يحاول أن ينتج أسرع منك؛ اربح الرهان!',
    demandTr: 'Benimle yarış: önce doğru üreten kazanır!',
    demandAr: 'تسابق معي: من ينتج صحيحة أولا يفوز!',
    flashMode: 'parts', flashRounds: 1, flashMs: 850, ruleCount: 1,
    timerSec: 30, stakeInsight: 20, stakeMaterials: 0, rewardInsight: 30,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: true, figureKeys: ['creature-ember-cub'],
  },
  {
    id: 'lost-traveler', icon: '🧭',
    nameTr: 'Kayıp Yolcu', nameAr: 'المسافر التائه',
    descTr: 'Yolcuya kuralı öğret: örnek parlar, eksikleri sen tamamlarsın.',
    descAr: 'علم المسافر القاعدة: يلمع المثال وتكمل أنت الناقص.',
    demandTr: 'Yolumu kaybettim… bu kuralı bana öğretir misin?',
    demandAr: 'ضللت طريقي… هل تعلمني هذه القاعدة؟',
    flashMode: 'faded', flashRounds: 1, flashMs: 1300, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 12,
    recoversStolen: false, prefilled: 0.5, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-wild-blob'],
  },
  {
    id: 'mimic-chest', icon: '🧰',
    nameTr: 'Taklitçi Sandık', nameAr: 'الصندوق المقلد',
    descTr: 'Sandık canlandı! Benzer ikizleri ayırt et, hazineyi kap.',
    descAr: 'الصندوق حي! ميز بين التوائم المتشابهة واخطف الكنز.',
    demandTr: 'Hangisi gerçek kural? Yanlış ikiz jetonunu yer!',
    demandAr: 'أيها القاعدة الحقيقية؟ التوأم الخاطئ يأكل رمزك!',
    flashMode: 'parts', flashRounds: 2, flashMs: 900, ruleCount: 1,
    timerSec: 0, stakeInsight: 15, stakeMaterials: 1, rewardInsight: 22,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: true, figureKeys: ['creature-vault-leviathan'],
  },
  {
    id: 'night-wolves', icon: '🐺',
    nameTr: 'Gece Kurtları', nameAr: 'ذئاب الليل',
    descTr: 'Tekrarlarını yaptıysan kurtlar zayıf; yapmadıysan bahis büyük.',
    descAr: 'إن راجعت دروسك فالذئاب ضعيفة، وإلا فالرهان كبير.',
    demandTr: 'Gece bizim! Kuralı söyle de kampına dön!',
    demandAr: 'الليل لنا! قل القاعدة وعد إلى مخيمك!',
    flashMode: 'parts', flashRounds: 1, flashMs: 850, ruleCount: 1,
    timerSec: 40, stakeInsight: 18, stakeMaterials: 1, rewardInsight: 18,
    recoversStolen: true, prefilled: 0, conditionTile: false,
    nearMissBank: false,
    figureKeys: ['creature-ember-cub', 'creature-mist-lynx'],
  },
  {
    id: 'wandering-sage', icon: '🧙',
    nameTr: 'Gezgin Bilge', nameAr: 'الحكيم الجوال',
    descTr: 'Bilge çözümlü örneği gösterir, sonra desteği çekip üretmeni ister.',
    descAr: 'يعرض الحكيم مثالا محلولا ثم يسحب الدعم ويطلب منك الإنتاج.',
    demandTr: 'Örneğe bak, sonra aynısını ezberden yap.',
    demandAr: 'انظر إلى المثال ثم افعل مثله من الذاكرة.',
    flashMode: 'faded', flashRounds: 1, flashMs: 1500, ruleCount: 1,
    timerSec: 0, stakeInsight: 0, stakeMaterials: 0, rewardInsight: 16,
    recoversStolen: false, prefilled: 0.34, conditionTile: false,
    nearMissBank: false, figureKeys: ['creature-crystal-owl'],
  },
];
export const ENCOUNTER_BY_ID: Record<EncounterTypeId, EncounterType> =
  Object.fromEntries(ENCOUNTER_TYPES.map((e) => [e.id, e])) as
  Record<EncounterTypeId, EncounterType>;

// ---------------------------------------------------------------------------
// Flash sequence: partition the full answer into flashing parts.
// ---------------------------------------------------------------------------
export interface FlashPlan {
  ruleId: string;
  promptTex: string;
  /** Answer tiles/fragments in order; join('') === fullAnswer exactly. */
  parts: string[];
  fullAnswer: string;
  /** Production bank: parts + distractors, seeded shuffle. */
  bank: string[];
  /** Indices pre-filled for faded production. */
  prefilledIndices: number[];
  conditionTile: string | null;
}

/**
 * Split a single-tile answer into fragments whose concatenation is the
 * tile exactly (split after operators / before ^ _ { } boundaries),
 * so flashing still partitions the full answer with no loss.
 */
export function fragmentTile(tex: string): string[] {
  if (tex.length <= 4) return [tex];
  const cuts: number[] = [];
  for (let i = 2; i < tex.length - 1; i++) {
    const ch = tex[i] as string;
    if ('+-=^_'.includes(ch) || tex.startsWith('\\', i)) cuts.push(i);
  }
  if (cuts.length === 0) {
    const mid = Math.ceil(tex.length / 2);
    return [tex.slice(0, mid), tex.slice(mid)];
  }
  const parts: string[] = [];
  let prev = 0;
  for (const cut of cuts) {
    if (cut - prev >= 2 && parts.length < 3) {
      parts.push(tex.slice(prev, cut));
      prev = cut;
    }
  }
  parts.push(tex.slice(prev));
  return parts.filter((p) => p.length > 0);
}

const CONDITION_TILES: Record<string, string> = {
  integral: '+C',
  explog: 'x>0',
  limit: 'x\\to a',
  trig: '\\cos x\\ne 0',
  power: 'x\\in\\mathbb{R}',
  structure: 'u,v\\ \\text{diff.}',
};

/**
 * Build the flash plan for one rule instance. Parts partition the
 * full answer exactly (tiles, or fragments of a single tile, plus the
 * condition tile when the encounter demands it). The bank adds the
 * instance distractors (near-miss lookalikes) — assembling the exact
 * sequence is production, never a pick-one MCQ.
 */
export function buildFlashPlan(
  rule: Rule, instanceIndex: number, type: EncounterType, seedKey: string,
): FlashPlan {
  const inst = rule.instances[instanceIndex % rule.instances.length]
    ?? (rule.instances[0] as Rule['instances'][number]);
  let parts = inst.tiles.length >= 2
    ? [...inst.tiles]
    : fragmentTile(inst.tiles[0] ?? '');
  const conditionTile = type.conditionTile
    ? (CONDITION_TILES[rule.family] ?? '+C') : null;
  if (conditionTile && !parts.join('').includes(conditionTile)) {
    parts = [...parts, conditionTile];
  }
  const fullAnswer = parts.join('');
  const rand = rng(hashSeed(`${seedKey}|bank|${rule.id}`));
  const distractors = type.nearMissBank
    ? [...inst.distractors, ...inst.wrongAnswers]
    : [...inst.distractors];
  const bank = [...parts, ...distractors.filter((d) => !parts.includes(d))];
  for (let i = bank.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = bank[i] as string;
    bank[i] = bank[j] as string;
    bank[j] = tmp;
  }
  const prefilledCount = Math.floor(parts.length * type.prefilled);
  const prefilledIndices = Array.from(
    { length: prefilledCount }, (_, i) => i);
  return {
    ruleId: rule.id, promptTex: inst.promptTex, parts, fullAnswer,
    bank, prefilledIndices, conditionTile,
  };
}

/** Exact-sequence production check (order matters, no partial credit). */
export function checkProduction(plan: FlashPlan, assembled: string[]): boolean {
  return assembled.length === plan.parts.length
    && assembled.every((tile, i) => tile === plan.parts[i]);
}

// ---------------------------------------------------------------------------
// Rule selection: due + weakest first (director), zero-knowledge safe.
// ---------------------------------------------------------------------------
export function pickEncounterRules(
  progress: Record<string, RuleProgress>, count: number,
  seedKey: string, now = Date.now(),
): Rule[] {
  const due = dueQueue(progress, now)
    .map((id) => RULES.find((r) => r.id === id))
    .filter((r): r is Rule => r !== undefined);
  const rest = [...RULES]
    .filter((r) => !due.includes(r))
    .sort((a, b) => weaknessScore(progress[b.id]) - weaknessScore(progress[a.id])
      || (hashSeed(`${seedKey}|${a.id}`) % 997)
        - (hashSeed(`${seedKey}|${b.id}`) % 997));
  const ordered = [...due, ...rest];
  return ordered.slice(0, Math.max(1, count));
}

/** Extra flash round when the rule was never seen (teach before demand). */
export function flashRoundsFor(
  type: EncounterType, progress: Record<string, RuleProgress>,
  ruleId: string, firstEver: boolean,
): number {
  const unseen = !progress[ruleId] || progress[ruleId]?.casts === 0;
  return type.flashRounds + (unseen ? 1 : 0) + (firstEver ? 1 : 0);
}

// ---------------------------------------------------------------------------
// Stakes: forgiving loss into a recoverable stolen pool.
// ---------------------------------------------------------------------------
export interface EncounterLedger {
  stolenInsight: number;
  /** Tokens bandits/mimics/wolves stole — recoverable by revenge. */
  stolenTokens: number;
  stolenMaterials: Partial<Record<MaterialId, number>>;
  completed: Partial<Record<EncounterTypeId, number>>;
  /** epoch ms of last trigger per type (director cooldowns). */
  lastAt: Partial<Record<EncounterTypeId, number>>;
}
export const freshLedger = (): EncounterLedger => ({
  stolenInsight: 0, stolenTokens: 0, stolenMaterials: {},
  completed: {}, lastAt: {},
});

export interface EncounterOutcome {
  success: boolean;
  insightDelta: number;
  tokensDelta: number;
  materialsDelta: Partial<Record<MaterialId, number>>;
  recoveredInsight: number;
  ledger: EncounterLedger;
}

/**
 * Resolve stakes. Failure moves the wager into the stolen pool
 * (capped by what the player actually has — never negative, never
 * debt); the first-ever encounter of a staking type is gentle (no
 * loss). Success pays the reward and, for revenge types, returns the
 * whole stolen pool. Materials lost are the rule-family tokens.
 */
export function resolveEncounter(
  ledger: EncounterLedger, type: EncounterType, success: boolean,
  wallet: {
    insight: number; tokens?: number;
    materials: Partial<Record<MaterialId, number>>;
  },
  familyMaterial: MaterialId, now = Date.now(),
): EncounterOutcome {
  const next: EncounterLedger = {
    stolenInsight: ledger.stolenInsight,
    stolenTokens: ledger.stolenTokens ?? 0,
    stolenMaterials: { ...ledger.stolenMaterials },
    completed: { ...ledger.completed },
    lastAt: { ...ledger.lastAt, [type.id]: now },
  };
  const firstEver = (ledger.completed[type.id] ?? 0) === 0;
  let insightDelta = 0;
  let tokensDelta = 0;
  let recoveredInsight = 0;
  const materialsDelta: Partial<Record<MaterialId, number>> = {};
  if (success) {
    insightDelta += type.rewardInsight;
    tokensDelta += 10; // encounter win pays tokens (production-earned)
    if (type.recoversStolen && next.stolenTokens > 0) {
      tokensDelta += next.stolenTokens;
      next.stolenTokens = 0;
    }
    if (type.recoversStolen && next.stolenInsight > 0) {
      recoveredInsight = next.stolenInsight;
      insightDelta += recoveredInsight;
      next.stolenInsight = 0;
    }
    if (type.recoversStolen) {
      for (const [m, n] of Object.entries(next.stolenMaterials)) {
        if ((n ?? 0) > 0) materialsDelta[m as MaterialId] = n;
      }
      next.stolenMaterials = {};
    }
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
  } else if (!firstEver) {
    const lostInsight = Math.min(type.stakeInsight, Math.max(0, wallet.insight));
    insightDelta -= lostInsight;
    next.stolenInsight += lostInsight;
    // Bandits steal tokens too — into the same recoverable pool.
    if (type.stakeInsight > 0) {
      const lostTokens = Math.min(12, Math.max(0, wallet.tokens ?? 0));
      tokensDelta -= lostTokens;
      next.stolenTokens += lostTokens;
    }
    const have = wallet.materials[familyMaterial] ?? 0;
    const lostMat = Math.min(type.stakeMaterials, Math.max(0, have));
    if (lostMat > 0) {
      materialsDelta[familyMaterial] = -lostMat;
      next.stolenMaterials[familyMaterial] =
        (next.stolenMaterials[familyMaterial] ?? 0) + lostMat;
    }
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
  } else {
    // Gentle first encounter: no loss, but it counts as met.
    next.completed[type.id] = (next.completed[type.id] ?? 0) + 1;
  }
  return { success, insightDelta, tokensDelta, materialsDelta, recoveredInsight, ledger: next };
}

// ---------------------------------------------------------------------------
// Director: seeded sites on the roads + travel ambushes + cooldowns.
// ---------------------------------------------------------------------------
export interface EncounterSite {
  id: string;
  typeId: EncounterTypeId;
  x: number; z: number;
}

export const ENCOUNTER_COOLDOWN_MS = 90_000;
export const AMBUSH_TRAVEL_M = 55;

/**
 * 24 seeded sites: two rings on the roads between base and districts
 * (55-95m and 100-150m out), types rotating through the catalogue so
 * every type is placed. Deterministic for a seed.
 */
export function encounterSites(seed = 20261222): EncounterSite[] {
  const rand = rng(hashSeed(`encounter-sites|${seed}`));
  const sites: EncounterSite[] = [];
  for (let i = 0; i < 24; i++) {
    const ring = i < 12 ? 0 : 1;
    const angle = (i % 12) / 12 * Math.PI * 2 + rand() * 0.35;
    const dist = ring === 0 ? 52 + rand() * 42 : 102 + rand() * 48;
    const type = ENCOUNTER_TYPES[i % ENCOUNTER_TYPES.length] as EncounterType;
    sites.push({
      id: `site-${i}`, typeId: type.id,
      x: Math.cos(angle) * dist, z: Math.sin(angle) * dist,
    });
  }
  return sites;
}

export function nearestSite(
  sites: EncounterSite[], x: number, z: number, radius = 7,
): EncounterSite | null {
  let best: EncounterSite | null = null;
  let bestD = radius;
  for (const site of sites) {
    const d = Math.hypot(x - site.x, z - site.z);
    if (d < bestD) { bestD = d; best = site; }
  }
  return best;
}

/** Cooldown gate: a type cannot retrigger inside its cooldown. */
export function directorAllows(
  ledger: EncounterLedger, typeId: EncounterTypeId, now = Date.now(),
  cooldownMs = ENCOUNTER_COOLDOWN_MS,
): boolean {
  const last = ledger.lastAt[typeId];
  return last === undefined || now - last >= cooldownMs;
}

/**
 * Road ambush director: after AMBUSH_TRAVEL_M of travel since the
 * last encounter, a seeded roll decides the ambush type (bandits
 * weighted, night wolves at night). Deterministic per (seed, count).
 */
export function travelAmbush(
  travelledM: number, encounterCount: number, isNight: boolean,
  seed = 20261222,
): EncounterTypeId | null {
  if (travelledM < AMBUSH_TRAVEL_M) return null;
  const roll = hashSeed(`ambush|${seed}|${encounterCount}`) % 100;
  if (isNight && roll < 45) return 'night-wolves';
  if (roll < 55) return 'bandit-ambush';
  if (roll < 70) return 'mimic-chest';
  if (roll < 85) return 'rival-duel';
  return 'herd-stampede';
}
