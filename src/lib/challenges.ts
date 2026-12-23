/**
 * World challenge variety (v2.3 Phase B): every encounter type is
 * preceded by a visible, spatial challenge with the hands — chase,
 * escape, climb, defend, race, clues, storm shelter, duel, escort,
 * gather/fishing — and only then the flash→produce overlay. The
 * spatial part never mints anything: tokens/materials/XP still
 * come only from correct production. Spatial success earns a
 * partner-skill charge bonus after a correct production.
 */
import type { EncounterTypeId } from './encounters';
import {
  clampTargetToTerritory, type TerritoryCtx,
} from './rings';

export type ChallengeKind =
  | 'bandit-chase' | 'predator-escape' | 'tower-climb'
  | 'shrine-defense' | 'race-checkpoints' | 'treasure-clues'
  | 'storm-shelter' | 'boss-duel' | 'escort' | 'gather-fishing';

export interface ChallengeDef {
  kind: ChallengeKind;
  icon: string;
  nameTr: string; nameAr: string;
  /** Telegraph line shown while the figure/event is visible. */
  telegraphTr: string; telegraphAr: string;
  /** Objective line during the spatial phase. */
  objectiveTr: string; objectiveAr: string;
  /** Base checkpoint count (difficulty adds more). */
  checkpoints: number;
  /** Seconds for the spatial phase at difficulty 1. */
  timerSec: number;
  /** Final checkpoint needs the action button (gather/climb). */
  actionAtFinal: boolean;
  /** Stay inside the final ring this many seconds (defense). */
  holdSec: number;
  color: string;
  /** v2.3 GLB prop planted at the checkpoint ring (manifest key). */
  propKey: string;
}

export const CHALLENGES: Record<ChallengeKind, ChallengeDef> = {
  'bandit-chase': {
    kind: 'bandit-chase', icon: '🏴‍☠️',
    nameTr: 'Haydut Kovalamacası', nameAr: 'مطاردة قطاع الطرق',
    telegraphTr: 'Haydutlar görünüyor! Kaçıyorlar, yakala!',
    objectiveTr: 'Haydudu yakala: halkaya koş!',
    telegraphAr: 'ظهر قطاع الطرق! يهربون، امسكهم!',
    objectiveAr: 'امسك قاطع الطريق: اركض إلى الحلقة!',
    checkpoints: 3, timerSec: 55, actionAtFinal: false, holdSec: 0,
    color: '#ff5d73',
    propKey: 'prop-coin-stack',
  },
  'predator-escape': {
    kind: 'predator-escape', icon: '🐺',
    nameTr: 'Avcıdan Kaçış', nameAr: 'الهرب من المفترس',
    telegraphTr: 'Bir avcı yaklaşıyor! Güvenli halkaya kaç!',
    objectiveTr: 'Güvenli halkaya kaç!',
    telegraphAr: 'مفترس يقترب! اهرب إلى الحلقة الآمنة!',
    objectiveAr: 'اهرب إلى الحلقة الآمنة!',
    checkpoints: 1, timerSec: 28, actionAtFinal: false, holdSec: 0,
    color: '#ff8fab',
    propKey: 'prop-flag-yellow',
  },
  'tower-climb': {
    kind: 'tower-climb', icon: '🗼',
    nameTr: 'Kule Tırmanışı', nameAr: 'تسلق البرج',
    telegraphTr: 'Bekçi kulede! Halkaları takip edip tırman.',
    objectiveTr: 'Halkaları takip et, sonda tırman!',
    telegraphAr: 'الحارس في البرج! اتبع الحلقات وتسلق.',
    objectiveAr: 'اتبع الحلقات وتسلق في النهاية!',
    checkpoints: 3, timerSec: 65, actionAtFinal: true, holdSec: 0,
    color: '#ffd166',
    propKey: 'decor-watchtower',
  },
  'shrine-defense': {
    kind: 'shrine-defense', icon: '⛩️',
    nameTr: 'Tapınak Savunması', nameAr: 'الدفاع عن المعبد',
    telegraphTr: 'Tapınak parlıyor! Halkada dur ve koru.',
    objectiveTr: 'Halkada kal, tapınağı koru!',
    telegraphAr: 'المعبد يلمع! قف في الحلقة واحمه.',
    objectiveAr: 'ابق في الحلقة واحم المعبد!',
    checkpoints: 1, timerSec: 40, actionAtFinal: false, holdSec: 6,
    color: '#2ee6a8',
    propKey: 'prop-banner-red',
  },
  'race-checkpoints': {
    kind: 'race-checkpoints', icon: '🏮',
    nameTr: 'Fener Yarışı', nameAr: 'سباق الفوانيس',
    telegraphTr: 'Festival fenerleri yandı! Yarış başlıyor.',
    objectiveTr: 'Fener halkalarından sırayla geç!',
    telegraphAr: 'اشتعلت فوانيس المهرجان! بدأ السباق.',
    objectiveAr: 'مر بحلقات الفوانيس بالترتيب!',
    checkpoints: 4, timerSec: 60, actionAtFinal: false, holdSec: 0,
    color: '#ffb703',
    propKey: 'prop-finish-sign',
  },
  'treasure-clues': {
    kind: 'treasure-clues', icon: '🧰',
    nameTr: 'Hazine İpuçları', nameAr: 'دلائل الكنز',
    telegraphTr: 'Bir iz var! İpuçlarını takip et.',
    objectiveTr: 'İpucu halkalarını takip et!',
    telegraphAr: 'هناك أثر! اتبع الدلائل.',
    objectiveAr: 'اتبع حلقات الدلائل!',
    checkpoints: 3, timerSec: 75, actionAtFinal: false, holdSec: 0,
    color: '#c77dff',
    propKey: 'prop-chest-gold',
  },
  'storm-shelter': {
    kind: 'storm-shelter', icon: '⛈️',
    nameTr: 'Fırtınadan Sığın', nameAr: 'الاحتماء من العاصفة',
    telegraphTr: 'Fırtına geliyor! Sığınak halkasına koş!',
    objectiveTr: 'Sığınak halkasına koş!',
    telegraphAr: 'العاصفة قادمة! اركض إلى حلقة الملجأ!',
    objectiveAr: 'اركض إلى حلقة الملجأ!',
    checkpoints: 1, timerSec: 32, actionAtFinal: false, holdSec: 0,
    color: '#4cc9f0',
    propKey: 'decor-lantern-post',
  },
  'boss-duel': {
    kind: 'boss-duel', icon: '⚔️',
    nameTr: 'Düello', nameAr: 'مبارزة',
    telegraphTr: 'Rakip seni bekliyor! Yaklaş ve meydan oku.',
    objectiveTr: 'Rakibe yaklaş!',
    telegraphAr: 'المنافس ينتظرك! اقترب وتحداه.',
    objectiveAr: 'اقترب من المنافس!',
    checkpoints: 1, timerSec: 45, actionAtFinal: false, holdSec: 0,
    color: '#ef476f',
    propKey: 'prop-sword-shield-gold',
  },
  escort: {
    kind: 'escort', icon: '🧭',
    nameTr: 'Eşlik Et', nameAr: 'المرافقة',
    telegraphTr: 'Bir yolcu yardım istiyor. Ona eşlik et.',
    objectiveTr: 'Yolcuyla halkaları takip et!',
    telegraphAr: 'مسافر يطلب المساعدة. رافقه.',
    objectiveAr: 'اتبع الحلقات مع المسافر!',
    checkpoints: 3, timerSec: 90, actionAtFinal: false, holdSec: 0,
    color: '#90e0a8',
    propKey: 'prop-map',
  },
  'gather-fishing': {
    kind: 'gather-fishing', icon: '🎣',
    nameTr: 'Topla ve Balık Tut', nameAr: 'الجمع والصيد',
    telegraphTr: 'Parıltılar ve balıklar! Topla, sonra olta at.',
    objectiveTr: 'Parıltıları topla, sonda olta at!',
    telegraphAr: 'بريق وأسماك! اجمع ثم ارم الصنارة.',
    objectiveAr: 'اجمع البريق وارم الصنارة في النهاية!',
    checkpoints: 3, timerSec: 75, actionAtFinal: true, holdSec: 0,
    color: '#06d6a0',
    propKey: 'prop-bucket-of-fish',
  },
};

/** Every encounter type routes through one spatial challenge. */
export const CHALLENGE_FOR_ENCOUNTER: Record<EncounterTypeId, ChallengeKind> = {
  'bandit-ambush': 'bandit-chase',
  'night-wolves': 'predator-escape',
  'herd-stampede': 'predator-escape',
  'ruins-guardian': 'tower-climb',
  'shrine-echoes': 'shrine-defense',
  'festival-lanterns': 'race-checkpoints',
  'mimic-chest': 'treasure-clues',
  'wandering-sage': 'treasure-clues',
  'storm-shelter': 'storm-shelter',
  'rival-duel': 'boss-duel',
  'lost-traveler': 'escort',
  'merchant-caravan': 'gather-fishing',
  'echo-mimic': 'boss-duel',
  'asymptote-stalker': 'predator-escape',
  'denominator-spider': 'tower-climb',
  'derivative-hound': 'race-checkpoints',
};

/** Difficulty 1..5 from verified progress (mastered + completions). */
export function challengeDifficulty(
  masteredCount: number, completedTotal: number,
): number {
  return Math.max(1, Math.min(5,
    1 + Math.floor(masteredCount / 7) + Math.floor(completedTotal / 12)));
}

export interface ChallengePlan {
  kind: ChallengeKind;
  difficulty: number;
  checkpoints: { x: number; z: number }[];
  timerSec: number;
  holdSec: number;
  actionAtFinal: boolean;
}

/**
 * Lay checkpoints ahead of the hero (heading-relative, gentle
 * zigzag). Escape/shelter rings sit off to the side so the player
 * turns and runs; chase/clue/race rings string forward.
 */
export function planChallenge(
  kind: ChallengeKind, heroX: number, heroZ: number, heading: number,
  difficulty: number, seedKey: string,
  territory?: TerritoryCtx,
): ChallengePlan {
  const def = CHALLENGES[kind];
  const count = def.checkpoints
    + (difficulty >= 3 && def.checkpoints > 1 ? 1 : 0);
  const fx = Math.sin(heading); const fz = Math.cos(heading);
  const rx = -fz; const rz = fx;
  let h = 0;
  for (const ch of seedKey) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const side = h % 2 === 0 ? 1 : -1;
  const checkpoints: { x: number; z: number }[] = [];
  for (let i = 0; i < count; i++) {
    const forward = kind === 'predator-escape' || kind === 'storm-shelter'
      ? 6 : 11 + i * 10;
    const lateral = count === 1
      ? side * 13
      : side * (i % 2 === 0 ? 4 : -5);
    const rawX = heroX + fx * forward + rx * lateral;
    const rawZ = heroZ + fz * forward + rz * lateral;
    // Checkpoint legality (v2.6): never guide beyond the wall.
    const legal = territory
      ? clampTargetToTerritory(rawX, rawZ, territory)
      : { x: rawX, z: rawZ };
    checkpoints.push(legal ?? { x: heroX, z: heroZ });
  }
  return {
    kind, difficulty, checkpoints,
    timerSec: Math.max(18, def.timerSec - (difficulty - 1) * 4),
    holdSec: def.holdSec + (difficulty - 1),
    actionAtFinal: def.actionAtFinal,
  };
}
