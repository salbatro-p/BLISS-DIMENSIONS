/**
 * v2.6 summon combat (plan §5): pure combat math, no Three.js.
 * The hero is the trainer: melee chips/staggers/marks and cannot
 * finish a shielded enemy (1 HP floor). The summoned companion deals
 * the decisive damage, and its power is literally the produced rule:
 *   strike = chips x resonance x masteryFactor x comboFactor
 * Choice is readable on two axes: family resonance (offence) x job
 * counter (behaviour). Resonance is a game rule, never a math claim;
 * the math truth is the rule the player produces.
 */
import type { Family } from './rules';
import type { CreatureJob } from './world';

export type EnemyKind =
  | 'brute' | 'stalker' | 'thief' | 'splitter' | 'shielded' | 'mirror'
  | 'horror' | 'minion' | 'echo-mimic' | 'asymptote-stalker'
  | 'denominator-spider' | 'derivative-hound';

/** Shield family per enemy kind = its math identity (plan §5.3). */
export const SHIELD_FAMILY: Record<EnemyKind, Family> = {
  brute: 'power', stalker: 'trig', thief: 'explog',
  splitter: 'structure', shielded: 'structure', mirror: 'trig',
  horror: 'limit', minion: 'power', 'echo-mimic': 'trig',
  'asymptote-stalker': 'limit', 'denominator-spider': 'structure',
  'derivative-hound': 'power',
};

/** Minions are unshielded (melee may finish them); all else shielded. */
export function isShielded(kind: EnemyKind): boolean {
  return kind !== 'minion';
}

/** Job that counters each enemy behaviour (plan §5.3 axis 2). */
export const JOB_COUNTER: Record<EnemyKind, CreatureJob> = {
  brute: 'guard', stalker: 'scout', thief: 'gather',
  splitter: 'sing', shielded: 'craft', mirror: 'scout',
  horror: 'cook', minion: 'gather', 'echo-mimic': 'scout',
  'asymptote-stalker': 'guard', 'denominator-spider': 'craft',
  'derivative-hound': 'guard',
};

/** Derivative families vs integral: inverse resonance pair. */
const INVERSE: Partial<Record<Family, Family>> = {
  integral: 'power', power: 'integral',
};

export function resonance(
  companionFamilies: Family[], shield: Family,
): number {
  if (companionFamilies.length > 1
    && companionFamilies.includes(shield)) return 1.3; // hybrid
  if (companionFamilies.includes(shield)) return 1.5;
  if (companionFamilies.some((f) => INVERSE[f] === shield
    || INVERSE[shield] === f)) return 0.7;
  return 1.0;
}

export type MasteryTier =
  | 'introduced' | 'producing' | 'understood' | 'mastered';
export const MASTERY_FACTOR: Record<MasteryTier, number> = {
  introduced: 0.8, producing: 1.0, understood: 1.15, mastered: 1.3,
};

export function comboFactor(consecutiveCorrectTiles: number): number {
  return Math.min(1.5, 1 + 0.1 * Math.max(0, consecutiveCorrectTiles));
}

export interface StrikeInput {
  chips: number;
  companionFamilies: Family[];
  shield: Family;
  mastery: MasteryTier;
  consecutiveCorrectTiles: number;
  /** Scout weak-point mark: double shield break (damage x1.25 here). */
  marked?: boolean;
  /** Job counter match: partner-axis bonus. */
  jobCounter?: boolean;
}

export function productionStrike(input: StrikeInput): number {
  const raw = input.chips
    * resonance(input.companionFamilies, input.shield)
    * MASTERY_FACTOR[input.mastery]
    * comboFactor(input.consecutiveCorrectTiles)
    * (input.marked ? 1.25 : 1)
    * (input.jobCounter ? 1.15 : 1);
  return Math.max(1, Math.round(raw));
}

/** Hero melee: chip + stagger + mark. Cannot finish shielded (floor 1). */
export const HERO_MELEE_DMG = 4;
export function heroMeleeResult(
  hp: number, kind: EnemyKind, dmg = HERO_MELEE_DMG,
): { hp: number; finished: boolean; marked: boolean } {
  const next = isShielded(kind)
    ? Math.max(1, hp - dmg) : Math.max(0, hp - dmg);
  return { hp: next, finished: next <= 0, marked: true };
}

/**
 * Companion auto-combat (v3.7): the summoned companion is the primary
 * fighter from the first summon, not decoration. A starter hits for
 * 9 every 1.5s (6 DPS before counters) — enough to kill a 22 HP
 * minion in 3 hits and visibly chunk 35-55 HP early enemies — while
 * correct production remains the faster decisive strike. Shielded
 * enemies cannot be auto-finished until their shield pool breaks;
 * after the break the companion can finish them, so its work always
 * has a visible end instead of stopping forever at 1 HP.
 */
export const COMPANION_AUTO_DMG = 9;
export const COMPANION_AUTO_COOLDOWN = 1.5;
export const COMPANION_AUTO_RANGE = 28;
export const COMPANION_EMPOWER_EVERY = 4;

export interface CompanionCombatProfile {
  job: CreatureJob;
  /** Evolution stage 1..3 (wild starters are stage 1). */
  stage: number;
  /** Bond 0..100. */
  bond: number;
  /** Species family for resonance; null = neutral starter. */
  family?: Family | null;
  /** Hybrid families (resonance uses the best matching family). */
  families?: Family[];
  /** Per-creature combat multiplier; no summon is below usefulness. */
  damageMul?: number;
}

export interface SummonCombatRole {
  job: CreatureJob;
  families: Family[];
  damageMul: number;
  roleTr: string; roleAr: string;
}

/**
 * Every summonable creature has a real combat role (v3.7 owner order:
 * replace/repair any useless summon). Starters are no longer only
 * gather/sing helpers: the green drop is a front-line striker and
 * the mushroom is a slowing controller. Hybrids each own a distinct
 * job instead of silently defaulting to gather/guard.
 */
export const SUMMON_COMBAT_ROLES: Record<string, SummonCombatRole> = {
  'wild-blob': { job: 'guard', families: ['power'], damageMul: 1.15,
    roleTr: 'Ön hat vurucusu', roleAr: 'ضارب الخط الأمامي' },
  'wild-mushnub': { job: 'sing', families: ['trig'], damageMul: 1.1,
    roleTr: 'Yavaşlatan kontrolcü', roleAr: 'متحكم يبطئ الأعداء' },
  'ember-cub': { job: 'gather', families: ['power'], damageMul: 1.1,
    roleTr: 'Hızlı avcı', roleAr: 'صياد سريع' },
  'wave-serpent': { job: 'scout', families: ['trig'], damageMul: 1.05,
    roleTr: 'Zayıf nokta avcısı', roleAr: 'صياد نقاط الضعف' },
  'crystal-owl': { job: 'sing', families: ['explog'], damageMul: 1.05,
    roleTr: 'Rezonans kontrolcüsü', roleAr: 'متحكم الرنين' },
  'forge-boar': { job: 'craft', families: ['structure'], damageMul: 1.2,
    roleTr: 'Kalkan kırıcı', roleAr: 'محطم الدروع' },
  'mist-lynx': { job: 'guard', families: ['limit'], damageMul: 1.15,
    roleTr: 'Koruyucu düellocu', roleAr: 'مبارز حارس' },
  'amber-turtle': { job: 'cook', families: ['integral'], damageMul: 1.15,
    roleTr: 'Dayanıklı şifacı', roleAr: 'معالج صلب' },
  'storm-serpent': { job: 'scout', families: ['trig', 'structure'],
    damageMul: 1.25, roleTr: 'Fırtına işaretçisi',
    roleAr: 'معلّم العاصفة' },
  'forge-phoenix': { job: 'craft', families: ['structure', 'explog'],
    damageMul: 1.3, roleTr: 'Ağır kalkan kırıcı',
    roleAr: 'محطم دروع ثقيل' },
  'vault-leviathan': { job: 'cook', families: ['integral', 'trig'],
    damageMul: 1.2, roleTr: 'Derin su şifacısı',
    roleAr: 'معالج المياه العميقة' },
  'gate-keeper': { job: 'guard', families: ['limit', 'power'],
    damageMul: 1.3, roleTr: 'Kapı muhafızı', roleAr: 'حارس البوابة القتالي' },
};

export function summonCombatProfile(
  id: string, stage: number, bond: number,
): CompanionCombatProfile {
  const role = SUMMON_COMBAT_ROLES[id];
  return {
    job: role?.job ?? 'guard', stage, bond,
    family: role?.families[0] ?? null,
    families: role?.families ?? [],
    damageMul: role?.damageMul ?? 1,
  };
}

export function companionAutoDamage(
  profile: CompanionCombatProfile, kind: EnemyKind,
  empowered = false,
): number {
  const stage = Math.min(3, Math.max(1, Math.round(profile.stage)));
  const stageMul = [1, 1.45, 2][stage - 1] ?? 1;
  const bondMul = 1 + Math.min(100, Math.max(0, profile.bond)) / 250;
  const counterMul = JOB_COUNTER[kind] === profile.job ? 1.35 : 1;
  const families = profile.families?.length
    ? profile.families
    : profile.family ? [profile.family] : [];
  // Auto-combat floor: inverse family is weaker, never useless.
  const familyMul = families.length
    ? Math.max(0.9, resonance(families, SHIELD_FAMILY[kind])) : 1;
  return Math.max(1, Math.round(
    COMPANION_AUTO_DMG * stageMul * bondMul * counterMul * familyMul
      * (profile.damageMul ?? 1) * (empowered ? 1.8 : 1)));
}

export function companionAutoCooldown(
  profile: CompanionCombatProfile,
): number {
  const stage = Math.min(3, Math.max(1, Math.round(profile.stage)));
  return COMPANION_AUTO_COOLDOWN - (stage - 1) * 0.15;
}

/** Extra decisive damage correct production adds through companion. */
export function companionProductionBonus(
  profile: CompanionCombatProfile,
): number {
  const stage = Math.min(3, Math.max(1, Math.round(profile.stage)));
  return 6 + (stage - 1) * 4
    + Math.floor(Math.min(100, Math.max(0, profile.bond)) / 50);
}

export function companionAutoResult(
  hp: number, kind: EnemyKind, damage = COMPANION_AUTO_DMG,
  shieldBroken = false,
): { hp: number; finished: boolean } {
  const next = isShielded(kind) && !shieldBroken
    ? Math.max(1, hp - damage)
    : Math.max(0, hp - damage);
  return { hp: next, finished: next <= 0 };
}

/** Targeting score: threats first, then marked/stolen/low-HP/near. */
export function companionTargetScore(args: {
  dist: number; hpFraction: number; marked: boolean;
  attacking: boolean; stoleTile: boolean; alert: number;
}): number {
  return (args.attacking ? 1000 : 0)
    + (args.marked ? 500 : 0)
    + (args.stoleTile ? 350 : 0)
    + args.alert * 120
    + (1 - Math.min(1, Math.max(0, args.hpFraction))) * 90
    - args.dist * 4;
}

/** Correct-tile combo hit inside a production. */
export const TILE_HIT_DMG = 6;

/** Charge economy (plan §5.4): one currency, cap 9. */
export const CHARGE_CAP = 9;
export const SUMMON_COST = 1;
export const SWITCH_COST = 1;
export const PARTNER_SKILL_COST_COMBAT = 3;

export function switchCost(shieldBreakWindow: boolean): number {
  return shieldBreakWindow ? 0 : SWITCH_COST;
}

/**
 * Soft-lock guard: with 0 charge and nobody out, the player can
 * always retreat and is offered a desperate production (any due rule)
 * to earn the 1 charge to summon. Never charge debt.
 */
export function softLockGuard(charge: number, summoned: boolean): {
  canRetreat: boolean; offerDesperateProduction: boolean;
} {
  return {
    canRetreat: true,
    offerDesperateProduction: charge < SUMMON_COST && !summoned,
  };
}

/** Partner-skill finishers per job (plan §5.3): decisive damage. */
export interface JobFinisher {
  job: CreatureJob;
  nameTr: string; nameAr: string;
  damage: number;
  counters: EnemyKind[];
  descTr: string; descAr: string;
}
export const JOB_FINISHERS: Record<CreatureJob, JobFinisher> = {
  guard: {
    job: 'guard', nameTr: 'Siper Darbesi', nameAr: 'ضربة الحصن',
    damage: 30, counters: ['brute', 'derivative-hound'],
    descTr: 'Geri iter, kovalamayı kırar, işaretliye ağır vurur.',
    descAr: 'يدفع إلى الخلف ويكسر المطاردة ويضرب المعلّم بقوة.',
  },
  scout: {
    job: 'scout', nameTr: 'Zayıf Nokta İşareti', nameAr: 'علامة نقطة الضعف',
    damage: 18, counters: ['stalker', 'mirror', 'echo-mimic'],
    descTr: 'Kalkanı gösterir; sonraki üretim kalkanı iki kat kırar.',
    descAr: 'يكشف الدرع، وكتابة الجواب من الذاكرة التالي يكسر الدرع ضعفا.',
  },
  sing: {
    job: 'sing', nameTr: 'Rezonans Şarkısı', nameAr: 'أغنية الرنين',
    damage: 20, counters: ['splitter', 'denominator-spider'],
    descTr: 'Yavaşlatır; doğru karolar yankı vuruşu yapar.',
    descAr: 'يباطئ، والقطع الصحيحة تضرب صدى.',
  },
  gather: {
    job: 'gather', nameTr: 'Geri Kap', nameAr: 'استرجاع الخطف',
    damage: 22, counters: ['thief'],
    descTr: 'Çalınan karo/jetonu geri alır ve vurur.',
    descAr: 'يسترجع القطعة أو الرمز المسروق ويضرب.',
  },
  craft: {
    job: 'craft', nameTr: 'Demirci Kırığı', nameAr: 'كسر الحداد',
    damage: 34, counters: ['shielded', 'denominator-spider'],
    descTr: 'Koşul kalkanını parçalar, ağır vurur.',
    descAr: 'يحطم درع الشرط ويضرب بقوة.',
  },
  cook: {
    job: 'cook', nameTr: 'Kamp Ziyafeti', nameAr: 'وليمة المخيم',
    damage: 16, counters: ['horror', 'asymptote-stalker'],
    descTr: 'İyileştirir, sis baskısını temizler, vurur.',
    descAr: 'يشفي ويزيل ضغط الضباب ويضرب.',
  },
};

export function finisherDamage(
  job: CreatureJob, kind: EnemyKind,
): number {
  const f = JOB_FINISHERS[job];
  return Math.round(f.damage * (f.counters.includes(kind) ? 1.5 : 1));
}

/**
 * Boss shield phases (plan §5.6): phases rotate shield family; each
 * phase wants a production from that family + a partner-skill window
 * after the break. Switching between phases is the intended verb.
 */
export interface BossPhase {
  shield: Family;
  hpFraction: number; // phase ends at/below this boss HP fraction
  needsUnderstandingCheck: boolean;
}
export const BOSS_PHASES: BossPhase[] = [
  { shield: 'power', hpFraction: 0.66, needsUnderstandingCheck: false },
  { shield: 'trig', hpFraction: 0.33, needsUnderstandingCheck: true },
  { shield: 'structure', hpFraction: 0, needsUnderstandingCheck: true },
];
export function bossPhaseFor(hpFraction: number): BossPhase {
  for (const p of BOSS_PHASES) {
    if (hpFraction > p.hpFraction) return p;
  }
  return BOSS_PHASES[BOSS_PHASES.length - 1] as BossPhase;
}
/** At <=30% the boss shields: only summon finisher / typed production ends it. */
export function bossShielded(hp: number, maxHp: number): boolean {
  return hp > 0 && hp <= maxHp * 0.3;
}

/** Scout counter report, child-simple (plan §5.2 telegraph). */
export function counterReport(
  kind: EnemyKind, lang: 'tr' | 'ar',
): string {
  const shield = SHIELD_FAMILY[kind];
  const job = JOB_COUNTER[kind];
  const famTr: Record<Family, string> = {
    power: 'kuvvet', trig: 'trigonometri', explog: 'üstel-logaritma',
    structure: 'yapı', limit: 'limit', integral: 'integral',
  };
  const famAr: Record<Family, string> = {
    power: 'القوة', trig: 'المثلثات', explog: 'الأس واللوغاريتم',
    structure: 'البنية', limit: 'النهايات', integral: 'التكامل',
  };
  const jobTr: Record<CreatureJob, string> = {
    guard: 'Koruyucu', scout: 'İzci', sing: 'Şarkıcı',
    gather: 'Toplayıcı', craft: 'Usta', cook: 'Aşçı',
  };
  const jobAr: Record<CreatureJob, string> = {
    guard: 'الحارس', scout: 'الكشاف', sing: 'المغني',
    gather: 'الجامع', craft: 'الصانع', cook: 'الطباخ',
  };
  return lang === 'tr'
    ? `Kalkan: ${famTr[shield]}. Aynı aile güçlü vurur. ${jobTr[job]} durdurur. Kılıcın bitiremez; yoldaşını çağır, kuralı ezberden yaz!`
    : `الدرع: ${famAr[shield]}. العائلة نفسها تضرب بقوة. ${jobAr[job]} يوقفه. سيفك لا ينهيه، استدع رفيقك واكتب القاعدة من ذاكرتك!`;
}

/** Hits-to-kill table helper (QA gate, plan §6.3). */
export function hitsToKill(
  hp: number, strike: number,
): number {
  return Math.ceil(hp / Math.max(1, strike));
}
