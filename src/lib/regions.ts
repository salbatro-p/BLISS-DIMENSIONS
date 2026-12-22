/**
 * The 15 Lesson City regions + the Gate (owner design law, sketch +
 * GATE concept image, 2026-12-22).
 *
 * Progression reads: main isle (start) -> regions 1..15 (MAT111
 * curriculum parts in logical order, grouped by the six Lesson
 * Cities, growing larger/harder southward) -> region 15 Final War
 * (big battle + timed final questions) -> exactly 8 black stones ->
 * socket them at the Gate in the southern sea -> Math 2 passage
 * opens (teaser only; Math 2 content is NOT built yet).
 *
 * Reconciliation with XP-power: XP/mastery powers the journey and
 * sea travel (seaReady = >=28/31 mastered + >=90% XP is required to
 * reach/survive the Gate waters and to enter the Final War); the 8
 * stones are the final key. BOTH are required to open the Gate.
 * East far-continent exam waves remain post-sea application training;
 * the Final War is the harder, timed, all-MAT111 final.
 */
import { PROBLEMS } from './bank';
import { rng, shuffle } from './chain';
import {
  ENEMY_KINDS, type EnemyKind, type ExamEnemy, type ExamWave,
} from './continent';
import type { HeroXp } from './power';
import type { Problem } from './types';

export interface LessonRegion {
  n: number;
  id: string;
  nameTr: string;
  nameAr: string;
  /** Bank topic id taught here ('final' for region 15). */
  topic: string;
  /** Lesson City (district id) grouping this region. */
  districtId: string;
  x: number;
  z: number;
  /** Zone radius in metres — grows southward with n. */
  radius: number;
  difficulty: 1 | 2 | 3;
}

export const MAIN_ISLE = { x: 0, z: 0, radius: 18 } as const;
/** Gate monument in the southern sea, beyond region 15. */
export const GATE_SITE = { x: -40, z: 318 } as const;
export const BLACK_STONES_REQUIRED = 8;

export const REGIONS: LessonRegion[] = [
  { n: 1, id: 'region-01-preliminaries', topic: 'preliminaries', districtId: 'structure-forge', x: -30, z: -170, radius: 14, difficulty: 1, nameTr: '1. Önbilgiler Bölgesi', nameAr: 'المنطقة 1: المعلومات الأولية' },
  { n: 2, id: 'region-02-functions', topic: 'functions', districtId: 'trig-district', x: 45, z: -155, radius: 15, difficulty: 1, nameTr: '2. Fonksiyonlar Bölgesi', nameAr: 'المنطقة 2: الدوال' },
  { n: 3, id: 'region-03-limits', topic: 'limits', districtId: 'limit-gate', x: 115, z: -140, radius: 16, difficulty: 1, nameTr: '3. Limit Bölgesi', nameAr: 'المنطقة 3: النهايات' },
  { n: 4, id: 'region-04-special-limits', topic: 'limits', districtId: 'limit-gate', x: 155, z: -110, radius: 17, difficulty: 2, nameTr: '4. Özel Limitler Bölgesi', nameAr: 'المنطقة 4: النهايات الخاصة' },
  { n: 5, id: 'region-05-continuity', topic: 'continuity', districtId: 'limit-gate', x: -125, z: -95, radius: 18, difficulty: 1, nameTr: '5. Süreklilik Bölgesi', nameAr: 'المنطقة 5: الاتصال' },
  { n: 6, id: 'region-06-derivative-definition', topic: 'derivative-definition', districtId: 'power-plains', x: -165, z: -70, radius: 19, difficulty: 2, nameTr: '6. Türev Tanımı Bölgesi', nameAr: 'المنطقة 6: تعريف المشتقة' },
  { n: 7, id: 'region-07-power-derivative', topic: 'derivative-rules', districtId: 'power-plains', x: -90, z: -50, radius: 20, difficulty: 1, nameTr: '7. Kuvvet Türevi Bölgesi', nameAr: 'المنطقة 7: مشتقة القوة' },
  { n: 8, id: 'region-08-trig-derivative', topic: 'derivative-rules', districtId: 'trig-district', x: 5, z: -35, radius: 21, difficulty: 2, nameTr: '8. Trigonometri Türevi Bölgesi', nameAr: 'المنطقة 8: مشتقات المثلثات' },
  { n: 9, id: 'region-09-explog-derivative', topic: 'derivative-rules', districtId: 'explog-tower', x: 95, z: -10, radius: 22, difficulty: 2, nameTr: '9. Üstel-Logaritma Bölgesi', nameAr: 'المنطقة 9: الأس واللوغاريتم' },
  { n: 10, id: 'region-10-derivative-structures', topic: 'derivative-rules', districtId: 'structure-forge', x: 155, z: 25, radius: 23, difficulty: 2, nameTr: '10. Türev Yapıları Bölgesi', nameAr: 'المنطقة 10: بنى الاشتقاق' },
  { n: 11, id: 'region-11-implicit-parametric', topic: 'implicit-parametric', districtId: 'structure-forge', x: -170, z: 60, radius: 24, difficulty: 3, nameTr: '11. Kapalı-Parametrik Bölgesi', nameAr: 'المنطقة 11: الاشتقاق الضمني والوسيطي' },
  { n: 12, id: 'region-12-lhopital', topic: 'lhopital', districtId: 'limit-gate', x: -100, z: 95, radius: 25, difficulty: 3, nameTr: '12. L\u2019Hôpital Bölgesi', nameAr: 'المنطقة 12: قاعدة لوبيتال' },
  { n: 13, id: 'region-13-extrema', topic: 'extrema-optimization', districtId: 'power-plains', x: -15, z: 135, radius: 27, difficulty: 3, nameTr: '13. Ekstremum Bölgesi', nameAr: 'المنطقة 13: القيم القصوى والأمثلية' },
  { n: 14, id: 'region-14-curve-sketching', topic: 'curve-sketching', districtId: 'trig-district', x: 75, z: 185, radius: 29, difficulty: 3, nameTr: '14. Eğri Çizimi Bölgesi', nameAr: 'المنطقة 14: رسم المنحنيات' },
  { n: 15, id: 'region-15-final-war', topic: 'final', districtId: 'integral-vault', x: -40, z: 262, radius: 34, difficulty: 3, nameTr: '15. Final Savaşı Bölgesi', nameAr: 'المنطقة 15: حرب النهائي' },
];

export const FINAL_REGION = REGIONS[14] as LessonRegion;

/** Region containing a point, or null (main isle / open land / sea). */
export function regionAt(x: number, z: number): LessonRegion | null {
  let best: LessonRegion | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const r of REGIONS) {
    const d = Math.hypot(x - r.x, z - r.z);
    if (d <= r.radius && d < bestDist) {
      best = r;
      bestDist = d;
    }
  }
  return best;
}

export type GateReason = 'ok' | 'power' | 'stones' | 'already-open';

/**
 * The Gate opens ONLY with both keys: seaReady power (to reach and
 * survive the Gate waters) AND exactly the 8 black stones from the
 * region-15 Final War victory. Stones alone never open it; power
 * alone never opens it.
 */
export function gateCheck(
  power: HeroXp, blackStones: number, alreadyOpen = false,
): { canOpen: boolean; reason: GateReason } {
  if (alreadyOpen) return { canOpen: false, reason: 'already-open' };
  if (!power.seaReady) return { canOpen: false, reason: 'power' };
  if (blackStones < BLACK_STONES_REQUIRED) {
    return { canOpen: false, reason: 'stones' };
  }
  return { canOpen: true, reason: 'ok' };
}

const WAR_KINDS: EnemyKind[] = [
  'zombie', 'zombie', 'predator', 'zombie', 'elf',
  'zombie', 'monster', 'predator', 'zombie', 'elf',
  'monster', 'zombie', 'predator', 'monster', 'giant',
];

/**
 * Region-15 Final War: three armies (15 enemies) of timed MAT111
 * final questions — production only, no MCQ, difficulty ramp,
 * giant closer. Deterministic seed; victory (grade >= CC) awards
 * the 8 black stones once (store.claimFinalWarVictory).
 */
export function buildFinalWar(seed = 150015): ExamWave {
  const rand = rng(seed);
  const pool = shuffle(
    PROBLEMS.filter((p) => p.course === 'mat1' && p.type !== 'mcq'),
    rand,
  ).sort((a, b) => a.difficulty - b.difficulty);
  const enemies: ExamEnemy[] = WAR_KINDS.map((kind, i) => {
    // Ramp: early enemies draw easier problems, late ones harder.
    const slice = pool.slice(
      Math.floor((i / WAR_KINDS.length) * pool.length * 0.7));
    const picked = kind === 'giant'
      ? slice.find((p) => p.difficulty === 3) ?? slice[0]
      : slice[i % Math.max(1, slice.length)];
    const problem = (picked ?? pool[0]) as Problem;
    const base = problem.difficulty === 3 ? 150
      : problem.difficulty === 2 ? 90 : 60;
    return {
      id: `final-war-e${i}`,
      kind,
      icon: ENEMY_KINDS[kind].icon,
      problemId: problem.id,
      topic: problem.topic,
      difficulty: problem.difficulty,
      timeSec: Math.max(
        20, Math.round((base * ENEMY_KINDS[kind].timeMul) / 5) * 5),
    };
  });
  return {
    id: 'final-war-region-15',
    index: 15,
    titleTr: '15. Bölge: Final Savaşı',
    titleAr: 'المنطقة 15: حرب النهائي',
    enemies,
    totalTimeSec: enemies.reduce((s, e) => s + e.timeSec, 0),
    passFraction: 0.6,
  };
}
