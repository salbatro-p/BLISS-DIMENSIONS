/**
 * The far continent — exam application under pressure (pure logic).
 *
 * The home island teaches memorization (Chain Reaction rules); the
 * far continent tests whether those rules survive contact with real
 * MAT111/MAT112 exam exercises, against the clock. Every enemy IS
 * one production exercise from the verified bank: numeric,
 * expression, antiderivative, interval, scalar_or_dne. No MCQ —
 * recognition never counts as application, here or anywhere.
 *
 * Enemy kinds (composition is mostly zombies; each kind pressures a
 * different exam skill):
 * - zombie   🧟 the horde: one standard exercise each, honest time.
 * - predator 🐆 speed: easier exercise, 40% less time — fluency.
 * - monster  👹 depth: harder exercise, a little more time.
 * - elf      🧝 conditions: domain / |ln x| / interval / DNE traps,
 *   the points students lose without noticing.
 * - giant    🗿 boss: one difficulty-3 exercise closing later waves.
 *
 * Rewards are TOKENS only. XP is power (power.ts) and grows solely
 * through verified mastery; an exam wave can never mint power, it
 * can only prove it. Token claims must be once-per-wave in the
 * caller (like quest claims), since waves are seed-deterministic
 * and therefore replayable for practice.
 */
import { PROBLEMS } from './bank';
import { rng, shuffle } from './chain';
import { SEA_MASTERED_REQUIRED, SEA_XP_FRACTION } from './power';
import type { Problem } from './types';

/**
 * Unlock contract for the far continent, mirrored from power.ts so
 * UI copy and the gate can never disagree: a ship (tokens) plus
 * real power (>=28/31 verified rules, >=90% of max XP). The small
 * island hop stays open to any boat; only the great crossing is
 * gated. Enforce with power.seaGateCheck().
 */
export const CONTINENT_UNLOCK = {
  masteredRequired: SEA_MASTERED_REQUIRED,
  xpFraction: SEA_XP_FRACTION,
  noteTr: 'Büyük geçiş gemi + güç ister: 31 kuralın en az 28 i ustalaşılmalı. Küçük ada her tekneye açıktır.',
  noteAr: 'العبور الكبير يحتاج سفينة وقوة: إتقان 28 قاعدة من 31 على الأقل. الجزيرة الصغيرة مفتوحة لأي قارب.',
} as const;

export type EnemyKind = 'zombie' | 'predator' | 'monster' | 'giant' | 'elf';

export interface ExamEnemy {
  id: string;
  kind: EnemyKind;
  icon: string;
  /** Bank problem id — resolve prompt/answer via bank.byId(). */
  problemId: string;
  topic: string;
  difficulty: number;
  /** Seconds budgeted for this exercise under exam pressure. */
  timeSec: number;
}

export interface ExamWave {
  id: string;
  index: number;
  titleTr: string;
  titleAr: string;
  enemies: ExamEnemy[];
  totalTimeSec: number;
  /** Weighted fraction needed to pass (0.6). */
  passFraction: number;
}

export const EXAM_PASS_FRACTION = 0.6;

export const ENEMY_KINDS: Record<EnemyKind, {
  icon: string; nameTr: string; nameAr: string;
  descTr: string; descAr: string; timeMul: number;
}> = {
  zombie: {
    icon: '🧟', nameTr: 'Zombi', nameAr: 'زومبي', timeMul: 1,
    descTr: 'Her biri bir sınav sorusu. Sürü halinde gelirler.',
    descAr: 'كل واحد سؤال امتحان. يأتون في قطيع.',
  },
  predator: {
    icon: '🐆', nameTr: 'Avcı', nameAr: 'صياد', timeMul: 0.6,
    descTr: 'Kolay soru, çok az süre. Akıcılık sınavı.',
    descAr: 'سؤال سهل ووقت قليل جدا. امتحان الطلاقة.',
  },
  monster: {
    icon: '👹', nameTr: 'Canavar', nameAr: 'وحش', timeMul: 1.2,
    descTr: 'Zor soru, biraz daha süre. Derinlik sınavı.',
    descAr: 'سؤال صعب ووقت أطول قليلا. امتحان العمق.',
  },
  giant: {
    icon: '🗿', nameTr: 'Dev', nameAr: 'عملاق', timeMul: 1.5,
    descTr: 'Dalganın sonundaki en zor soru.',
    descAr: 'أصعب سؤال في نهاية الموجة.',
  },
  elf: {
    icon: '🧝', nameTr: 'Elf', nameAr: 'جان', timeMul: 1,
    descTr: 'Koşul ve tanım kümesi tuzakları: mutlak değer, aralık, yokluk.',
    descAr: 'فخاخ الشرط والمجال: القيمة المطلقة والفترة وعدم الوجود.',
  },
};

/** Production-only bank slice: recognition (mcq) never sails here. */
const PRODUCTION: Problem[] = PROBLEMS.filter((p) => p.type !== 'mcq');
/** Elf pool: condition/domain problems first, by construction. */
const isConditionProblem = (p: Problem): boolean =>
  p.answer?.requiresAbsLog === true
  || p.type === 'interval'
  || p.type === 'scalar_or_dne';

const WAVE_TITLES: { tr: string; ar: string }[] = [
  { tr: 'Zombi Kıyısı', ar: 'شاطئ الزومبي' },
  { tr: 'Avcı Ormanı', ar: 'غابة الصيادين' },
  { tr: 'Canavar Mağaraları', ar: 'كهوف الوحوش' },
  { tr: 'Elf Bahçeleri', ar: 'حدائق الجان' },
  { tr: 'Devler Vadisi', ar: 'وادي العمالقة' },
  { tr: 'Sınavın Kalbi', ar: 'قلب الامتحان' },
];

/** Base seconds per difficulty before the kind multiplier. */
const BASE_TIME_SEC: Record<number, number> = { 1: 60, 2: 90, 3: 150 };
function enemyTimeSec(kind: EnemyKind, difficulty: number): number {
  const raw = (BASE_TIME_SEC[difficulty] ?? 90) * ENEMY_KINDS[kind].timeMul;
  return Math.max(20, Math.round(raw / 5) * 5);
}

interface Slot { kind: EnemyKind; preferredDifficulty: number }

/**
 * Wave composition. Size grows 8 -> 13 across the default 6 waves;
 * zombies stay the majority/plurality, predators test speed from
 * wave 1, monsters deepen from wave 2, one elf always tests
 * conditions, and a difficulty-3 giant closes every wave from the
 * third onward. Difficulty preference ramps with the wave index.
 */
function waveSlots(index: number): Slot[] {
  const size = Math.min(8 + index, 13);
  const giants = index >= 2 ? 1 : 0;
  const elves = 1;
  const predators = Math.max(1, Math.floor(size / 5));
  const monsters = Math.floor(index / 2);
  const zombies = size - giants - elves - predators - monsters;
  const slots: Slot[] = [];
  for (let i = 0; i < zombies; i++) {
    // Early waves drill difficulty 1; late waves mix 1/2, then 2.
    const d = index < 2 ? 1 : index < 4 ? (i % 2 === 0 ? 2 : 1) : 2;
    slots.push({ kind: 'zombie', preferredDifficulty: d });
  }
  for (let i = 0; i < predators; i++) {
    slots.push({ kind: 'predator', preferredDifficulty: index < 3 ? 1 : 2 });
  }
  for (let i = 0; i < monsters; i++) {
    slots.push({ kind: 'monster', preferredDifficulty: index < 4 ? 2 : 3 });
  }
  slots.push({
    kind: 'elf',
    preferredDifficulty: index < 2 ? 1 : index < 4 ? 2 : 3,
  });
  // Giant is appended after shuffling the rest: always the closer.
  if (giants) slots.push({ kind: 'giant', preferredDifficulty: 3 });
  return slots;
}

/**
 * Build `count` deterministic exam waves from a seed. Same seed =>
 * identical waves (practice replays, reproducible tests). Problems
 * never repeat within a wave — and, pool permitting (126 production
 * problems vs 63 default enemies), never repeat across the set
 * either; reuse only happens if a caller asks for more waves than
 * the bank can fill. Selection prefers the slot's difficulty and,
 * for elves, condition/domain problems, relaxing gracefully rather
 * than ever falling back to MCQ.
 */
export function buildExamWaves(seed: number, count = 6): ExamWave[] {
  const rand = rng(seed);
  const used = new Set<string>();
  const waves: ExamWave[] = [];
  for (let index = 0; index < count; index++) {
    const slots = waveSlots(index);
    const giant = slots.filter((s) => s.kind === 'giant');
    const rest = shuffle(slots.filter((s) => s.kind !== 'giant'), rand);
    const ordered = [...rest, ...giant];
    const inWave = new Set<string>();
    const enemies: ExamEnemy[] = ordered.map((slot, j) => {
      const pool = slot.kind === 'elf'
        ? PRODUCTION.filter(isConditionProblem)
        : PRODUCTION;
      // Rank: unused-in-wave first, then unused overall, then
      // closest difficulty; seeded shuffle breaks ties. Giants are
      // difficulty 3 by definition, so their pool is pre-filtered.
      const candidates = shuffle(
        slot.kind === 'giant'
          ? pool.filter((p) => p.difficulty === 3)
          : pool,
        rand,
      ).sort((a, b) =>
        Number(inWave.has(a.id)) - Number(inWave.has(b.id))
        || Number(used.has(a.id)) - Number(used.has(b.id))
        || Math.abs(a.difficulty - slot.preferredDifficulty)
          - Math.abs(b.difficulty - slot.preferredDifficulty));
      const problem = candidates[0] as Problem;
      inWave.add(problem.id);
      used.add(problem.id);
      return {
        id: `exam-${seed}-${index}-e${j}`,
        kind: slot.kind,
        icon: ENEMY_KINDS[slot.kind].icon,
        problemId: problem.id,
        topic: problem.topic,
        difficulty: problem.difficulty,
        timeSec: enemyTimeSec(slot.kind, problem.difficulty),
      };
    });
    const title = WAVE_TITLES[index % WAVE_TITLES.length] as
      { tr: string; ar: string };
    waves.push({
      id: `exam-${seed}-${index}`,
      index,
      titleTr: `${index + 1}. Dalga: ${title.tr}`,
      titleAr: `الموجة ${index + 1}: ${title.ar}`,
      enemies,
      totalTimeSec: enemies.reduce((s, e) => s + e.timeSec, 0),
      passFraction: EXAM_PASS_FRACTION,
    });
  }
  return waves;
}

export type ExamGrade = 'AA' | 'BA' | 'BB' | 'CB' | 'CC' | 'FF';

/**
 * Grade one wave. Score is difficulty-weighted (a giant is worth
 * 3, a zombie 1-2): fraction = earned / available points, so the
 * monsters and the giant carry real weight in the result. Bands follow
 * Turkish university letters with CC at the 0.6 pass line.
 * Tokens: passed waves pay 25 + up to 50 by fraction + up to 15
 * speed bonus for finishing inside totalTimeSec; a failed wave
 * pays a small effort consolation (<=12). Overtime forfeits only
 * the speed bonus — the caller stops the clock at totalTimeSec.
 * No XP is minted here, ever: power grows via mastery (power.ts).
 */
export function gradeExamWave(
  wave: ExamWave,
  correctIds: Set<string> | string[],
  elapsedSec: number,
): {
  score: number; fraction: number; grade: ExamGrade;
  passed: boolean; tokensEarned: number;
} {
  const correct = correctIds instanceof Set
    ? correctIds
    : new Set(correctIds);
  const maxScore = wave.enemies.reduce((s, e) => s + e.difficulty, 0);
  const score = wave.enemies
    .filter((e) => correct.has(e.id))
    .reduce((s, e) => s + e.difficulty, 0);
  const fraction = maxScore > 0 ? score / maxScore : 0;
  const passed = fraction >= wave.passFraction;
  const grade: ExamGrade = fraction >= 0.9 ? 'AA'
    : fraction >= 0.8 ? 'BA'
    : fraction >= 0.7 ? 'BB'
    : fraction >= 0.65 ? 'CB'
    : fraction >= EXAM_PASS_FRACTION ? 'CC'
    : 'FF';
  const speedBonus = passed && elapsedSec < wave.totalTimeSec
    ? Math.round(15 * (1 - elapsedSec / wave.totalTimeSec))
    : 0;
  const tokensEarned = passed
    ? 25 + Math.round(50 * fraction) + speedBonus
    : Math.round(20 * fraction);
  return { score, fraction, grade, passed, tokensEarned };
}
