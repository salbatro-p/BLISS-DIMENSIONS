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

/** Companion auto-attack: chip damage, never finishes shielded. */
export const COMPANION_AUTO_DMG = 3;
export const COMPANION_AUTO_COOLDOWN = 2.5;
export function companionAutoResult(
  hp: number, kind: EnemyKind,
): { hp: number; finished: boolean } {
  const next = isShielded(kind)
    ? Math.max(1, hp - COMPANION_AUTO_DMG)
    : Math.max(0, hp - COMPANION_AUTO_DMG);
  return { hp: next, finished: next <= 0 };
}

/** Correct-tile combo hit inside a production. */
export const TILE_HIT_DMG = 2;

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
    descAr: 'يكشف الدرع، والإنتاج التالي يكسر الدرع ضعفا.',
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
    ? `Kalkan: ${famTr[shield]}. Aynı aile güçlü vurur. ${jobTr[job]} durdurur. Kılıcın bitiremez; yoldaşını çağır, kuralı üret!`
    : `الدرع: ${famAr[shield]}. العائلة نفسها تضرب بقوة. ${jobAr[job]} يوقفه. سيفك لا ينهيه، استدع رفيقك وأنتج القاعدة!`;
}

/** Hits-to-kill table helper (QA gate, plan §6.3). */
export function hitsToKill(
  hp: number, strike: number,
): number {
  return Math.ceil(hp / Math.max(1, strike));
}
