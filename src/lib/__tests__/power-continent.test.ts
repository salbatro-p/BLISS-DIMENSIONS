import { describe, expect, it } from 'vitest';
import { byId } from '../bank';
import { freshRuleProgress, isMastered, type RuleProgress } from '../chain';
import {
  CONTINENT_UNLOCK, buildExamWaves, gradeExamWave,
  type ExamEnemy, type ExamWave,
} from '../continent';
import {
  DECAY_CAP, SEA_MASTERED_REQUIRED, SEA_XP_FRACTION, heroXp,
  seaGateCheck, xpLossReimposes,
} from '../power';
import { RULES } from '../rules';
import {
  BUILDINGS, CREATURES, DAY_MS, freshWorld, type WorldState,
} from '../world';

const NOW = Date.parse('2026-12-22T12:00:00Z');

const prog = (over: Partial<RuleProgress> = {}): RuleProgress => ({
  ...freshRuleProgress(NOW), dueAt: NOW + DAY_MS, ...over,
});
/** Verified mastery: >=3 sessions, >=3 mechanics, near-miss + condition. */
const mastered = (over: Partial<RuleProgress> = {}): RuleProgress => prog({
  scaffold: 3, correctSessions: ['2026-12-20', '2026-12-21', '2026-12-22'],
  casts: 9, correctCasts: 9, mechanics: ['arena', 'rhythm', 'swipe'],
  nearMiss: true, condition: true, intervalDays: 6, ...over,
});
/** masteryFraction 0.867 but NOT mastered (2 sessions, 2 mechanics). */
const nearMastered = (): RuleProgress => prog({
  scaffold: 2, correctSessions: ['2026-12-21', '2026-12-22'],
  casts: 6, correctCasts: 6, mechanics: ['arena', 'rhythm'],
  nearMiss: true, condition: true, intervalDays: 3,
});
function mapOf(n: number, make: () => RuleProgress) {
  const out: Record<string, RuleProgress> = {};
  for (const r of RULES.slice(0, n)) out[r.id] = make();
  return out;
}
const allOf = (make: () => RuleProgress) => mapOf(RULES.length, make);
/** Maxed world: every creature stage 3, 4 hybrids, all buildings lvl 3. */
function maxedWorld(): WorldState {
  const w = freshWorld();
  for (const c of CREATURES) {
    w.creatures[c.id] = {
      speciesId: c.id, capturedAt: NOW, stage: 3,
      job: c.job, lastWorkDate: '',
    };
  }
  w.hybrids = ['storm-serpent', 'forge-phoenix', 'vault-leviathan', 'gate-keeper'];
  for (const b of BUILDINGS) {
    w.buildings[b.id] = { level: 3, builtAt: NOW, placement: null };
  }
  return w;
}

describe('heroXp: power scale', () => {
  it('is zero at the start, with the full 31k scale ahead', () => {
    const xp = heroXp({}, freshWorld(), NOW);
    expect(xp).toEqual({
      xp: 0, maxXp: 31_000, fraction: 0, level: 1,
      masteredCount: 0, totalRules: 31, overdueCount: 0, decay: 0,
      seaReady: false, seaXpRequired: 27_900, seaMasteredRequired: 28,
    });
    expect(SEA_MASTERED_REQUIRED).toBe(28);
    expect(SEA_XP_FRACTION).toBe(0.9);
  });

  it('is huge only near full verified mastery', () => {
    // Half the arsenal mastered, rest untouched: 15k of 31k.
    const half = heroXp(mapOf(15, () => mastered()), freshWorld(), NOW);
    expect(half.xp).toBe(15_000);
    expect(half.fraction).toBeCloseTo(15 / 31);
    expect(half.level).toBe(14);
    expect(half.seaReady).toBe(false);
    // EVERY rule near-mastered but none verified: progress caps at
    // 600/rule (520 at fraction 0.867), so power stalls at ~52%.
    const near = allOf(nearMastered);
    expect(RULES.every((r) => !isMastered(near[r.id]))).toBe(true);
    const nearXp = heroXp(near, freshWorld(), NOW);
    expect(nearXp.xp).toBe(31 * 520);
    expect(nearXp.xp).toBeLessThan(nearXp.seaXpRequired);
    expect(nearXp.seaReady).toBe(false);
    // All 31 verified: the only way to the top of the scale.
    const full = heroXp(allOf(() => mastered()), freshWorld(), NOW);
    expect(full.xp).toBe(31_000);
    expect(full.fraction).toBe(1);
    expect(full.level).toBe(20);
    expect(full.seaReady).toBe(true);
  });

  it('caps the companion/hybrid/building bonus at 5% of max', () => {
    // Raw bonus would be 720 + 400 + 450 = 1570; cap is 1550.
    const bonusOnly = heroXp({}, maxedWorld(), NOW);
    expect(bonusOnly.xp).toBe(1550);
    expect(bonusOnly.seaReady).toBe(false);
    const half = heroXp(mapOf(15, () => mastered()), maxedWorld(), NOW);
    expect(half.xp).toBe(15_000 + 1550);
    // Bonus never pushes power past maxXp.
    const full = heroXp(allOf(() => mastered()), maxedWorld(), NOW);
    expect(full.xp).toBe(31_000);
    expect(full.fraction).toBe(1);
  });

  it('decay subtracts per overdue rule and recovers instantly on review', () => {
    const reviewed = heroXp(mapOf(10, () => mastered()), freshWorld(), NOW);
    expect(reviewed.xp).toBe(10_000);
    expect(reviewed.decay).toBe(0);
    const overdueMap = mapOf(10, () => mastered({ dueAt: NOW - DAY_MS }));
    const foggy = heroXp(overdueMap, freshWorld(), NOW);
    expect(foggy.overdueCount).toBe(10);
    expect(foggy.decay).toBe(250);
    expect(foggy.xp).toBe(9_750);
    // Reviewing pushes dueAt forward: the same derivation restores
    // every lost point, nothing was deleted.
    for (const p of Object.values(overdueMap)) p.dueAt = NOW + 6 * DAY_MS;
    const recovered = heroXp(overdueMap, freshWorld(), NOW);
    expect(recovered.decay).toBe(0);
    expect(recovered.xp).toBe(10_000);
    // Decay is capped even if the whole arsenal is overdue.
    const allOverdue = heroXp(
      allOf(() => mastered({ dueAt: NOW - 30 * DAY_MS })), freshWorld(), NOW,
    );
    expect(allOverdue.decay).toBe(DECAY_CAP);
    expect(allOverdue.xp).toBe(31_000 - 775);
  });

  it('xpLossReimposes returns due rules weakest-first as revenge', () => {
    expect(xpLossReimposes({}, NOW)).toEqual({ dueRuleIds: [], revengeCount: 0 });
    const progress: Record<string, RuleProgress> = {};
    const [a, b, c] = [RULES[0], RULES[1], RULES[2]] as typeof RULES;
    progress[a!.id] = prog({ dueAt: NOW - DAY_MS, casts: 4, correctCasts: 4, lapses: 0 });
    progress[b!.id] = prog({ dueAt: NOW - DAY_MS, casts: 9, correctCasts: 4, lapses: 5 });
    progress[c!.id] = prog({ dueAt: NOW - DAY_MS, casts: 6, correctCasts: 4, lapses: 2 });
    const revenge = xpLossReimposes(progress, NOW);
    expect(revenge.revengeCount).toBe(3);
    expect(revenge.dueRuleIds).toEqual([b!.id, c!.id, a!.id]);
    // The revenge queue is exactly what decay is charging for.
    expect(heroXp(progress, freshWorld(), NOW).decay)
      .toBe(25 * revenge.revengeCount);
  });
});

describe('sea gate: ship alone is not enough', () => {
  it('needs 28 mastered AND 90% xp; 27 mastered never sails', () => {
    // 27 mastered + 4 near-mastered: xp clears 27_900, gate stays shut.
    const progress = mapOf(27, () => mastered());
    for (const r of RULES.slice(27)) progress[r.id] = nearMastered();
    const at27 = heroXp(progress, freshWorld(), NOW);
    expect(at27.masteredCount).toBe(27);
    expect(at27.xp).toBe(27_000 + 4 * 520);
    expect(at27.xp).toBeGreaterThanOrEqual(at27.seaXpRequired);
    expect(at27.seaReady).toBe(false);
    // 28 mastered, rest untouched: 28_000 >= 27_900, gate opens.
    const at28 = heroXp(mapOf(28, () => mastered()), freshWorld(), NOW);
    expect(at28.xp).toBe(28_000);
    expect(at28.seaReady).toBe(true);
    // 28 mastered but 5 overdue: decay drags xp under the line.
    const foggy28 = mapOf(28, () => mastered());
    for (const r of RULES.slice(0, 5)) foggy28[r.id]!.dueAt = NOW - DAY_MS;
    const foggy = heroXp(foggy28, freshWorld(), NOW);
    expect(foggy.xp).toBe(28_000 - 125);
    expect(foggy.seaReady).toBe(false);
  });

  it('distinguishes no-ship from power', () => {
    const ready = heroXp(mapOf(28, () => mastered()), freshWorld(), NOW);
    const weak = heroXp(mapOf(10, () => mastered()), freshWorld(), NOW);
    expect(seaGateCheck(ready, true)).toEqual({ canCross: true, reason: 'ok' });
    expect(seaGateCheck(ready, false))
      .toEqual({ canCross: false, reason: 'no-ship' });
    // A bought ship with weak power: the crossing still refuses.
    expect(seaGateCheck(weak, true))
      .toEqual({ canCross: false, reason: 'power' });
    // Both missing: power is named first (tokens can buy a hull,
    // nothing can buy 28 verified rules).
    expect(seaGateCheck(weak, false))
      .toEqual({ canCross: false, reason: 'power' });
    expect(CONTINENT_UNLOCK.masteredRequired).toBe(28);
    expect(CONTINENT_UNLOCK.xpFraction).toBe(0.9);
    expect(CONTINENT_UNLOCK.noteTr.length).toBeGreaterThan(0);
    expect(CONTINENT_UNLOCK.noteAr.length).toBeGreaterThan(0);
  });
});

describe('buildExamWaves: far continent composition', () => {
  const waves = buildExamWaves(42);

  it('is deterministic per seed, 6 waves by default', () => {
    expect(waves).toHaveLength(6);
    expect(buildExamWaves(42)).toEqual(waves);
    expect(buildExamWaves(42, 3)).toHaveLength(3);
    const otherIds = buildExamWaves(43)
      .flatMap((w) => w.enemies.map((e) => e.problemId));
    expect(otherIds).not.toEqual(
      waves.flatMap((w) => w.enemies.map((e) => e.problemId)),
    );
    for (const [i, w] of waves.entries()) {
      expect(w.index).toBe(i);
      expect(w.titleTr).toContain(`${i + 1}. Dalga:`);
      expect(w.titleAr.length).toBeGreaterThan(0);
      expect(w.passFraction).toBe(0.6);
      expect(w.totalTimeSec)
        .toBe(w.enemies.reduce((s, e) => s + e.timeSec, 0));
    }
    // Wave size ramps 8 -> 13.
    expect(waves.map((w) => w.enemies.length))
      .toEqual([8, 9, 10, 11, 12, 13]);
  });

  it('serves only production problems, never MCQ, never repeats', () => {
    const production = new Set([
      'numeric', 'expression', 'antiderivative', 'interval', 'scalar_or_dne',
    ]);
    const seenAcrossSet = new Set<string>();
    for (const w of waves) {
      const inWave = w.enemies.map((e) => e.problemId);
      expect(new Set(inWave).size).toBe(inWave.length);
      for (const e of w.enemies) {
        const problem = byId(e.problemId);
        expect(problem).toBeDefined();
        expect(production.has(problem!.type)).toBe(true);
        expect(e.topic).toBe(problem!.topic);
        expect(e.difficulty).toBe(problem!.difficulty);
        expect(seenAcrossSet.has(e.problemId)).toBe(false);
        seenAcrossSet.add(e.problemId);
      }
    }
  });

  it('mostly zombies, predators fast, elves conditional, giant closes late waves', () => {
    const baseTime: Record<number, number> = { 1: 60, 2: 90, 3: 150 };
    for (const w of waves) {
      const count = (kind: string) =>
        w.enemies.filter((e) => e.kind === kind).length;
      expect(count('zombie')).toBeGreaterThanOrEqual(w.enemies.length / 2);
      expect(count('predator')).toBeGreaterThanOrEqual(1);
      expect(count('elf')).toBe(1);
      for (const e of w.enemies) {
        expect(e.icon.length).toBeGreaterThan(0);
        if (e.kind === 'predator') {
          expect(e.timeSec).toBeLessThan(baseTime[e.difficulty]!);
        }
        if (e.kind === 'elf') {
          const p = byId(e.problemId)!;
          expect(
            p.answer?.requiresAbsLog === true
            || p.type === 'interval' || p.type === 'scalar_or_dne',
          ).toBe(true);
        }
      }
    }
    // No giant early; exactly one difficulty-3 giant, last, from wave 3.
    expect(waves[0]!.enemies.some((e) => e.kind === 'giant')).toBe(false);
    expect(waves[1]!.enemies.some((e) => e.kind === 'giant')).toBe(false);
    for (const w of waves.slice(2)) {
      const giants = w.enemies.filter((e) => e.kind === 'giant');
      expect(giants).toHaveLength(1);
      expect(w.enemies[w.enemies.length - 1]!.kind).toBe('giant');
      expect(giants[0]!.difficulty).toBe(3);
      expect(giants[0]!.timeSec).toBe(225);
    }
    // Monsters deepen the later waves.
    expect(waves[0]!.enemies.some((e) => e.kind === 'monster')).toBe(false);
    expect(waves[5]!.enemies.filter((e) => e.kind === 'monster'))
      .toHaveLength(2);
  });

  it('difficulty ramps by wave index', () => {
    const avg = (w: ExamWave) =>
      w.enemies.reduce((s, e) => s + e.difficulty, 0) / w.enemies.length;
    expect(avg(waves[0]!)).toBe(1);
    expect(avg(waves[5]!)).toBeGreaterThan(avg(waves[0]!));
    expect(avg(waves[5]!)).toBeGreaterThan(2);
  });
});

describe('gradeExamWave: bands, pass, tokens only', () => {
  const synthetic = (difficulties: number[]): ExamWave => ({
    id: 'synthetic', index: 0, titleTr: 'x', titleAr: 'x',
    totalTimeSec: 100, passFraction: 0.6,
    enemies: difficulties.map((difficulty, i): ExamEnemy => ({
      id: `e${i}`, kind: 'zombie', icon: '🧟',
      problemId: 'mat1-limits-01', topic: 'limits',
      difficulty, timeSec: 10,
    })),
  });
  const first = (n: number) =>
    Array.from({ length: n }, (_, i) => `e${i}`);

  it('grades AA..FF at the band edges, CC exactly at the pass line', () => {
    const ten = synthetic(Array(10).fill(1));
    expect(gradeExamWave(ten, first(9), 100).grade).toBe('AA');
    expect(gradeExamWave(ten, first(8), 100).grade).toBe('BA');
    expect(gradeExamWave(ten, first(7), 100).grade).toBe('BB');
    expect(gradeExamWave(synthetic(Array(20).fill(1)), first(13), 100).grade)
      .toBe('CB');
    const cc = gradeExamWave(ten, first(6), 100);
    expect(cc).toMatchObject({ fraction: 0.6, grade: 'CC', passed: true });
    const ff = gradeExamWave(ten, first(5), 100);
    expect(ff).toMatchObject({ fraction: 0.5, grade: 'FF', passed: false });
    expect(gradeExamWave(ten, [], 100))
      .toMatchObject({ score: 0, fraction: 0, grade: 'FF', tokensEarned: 0 });
  });

  it('weights score by difficulty; Set and array ids agree', () => {
    const wave = synthetic([3, 1, 1, 1, 1, 1, 1, 1]); // maxScore 10
    const giantOnly = gradeExamWave(wave, new Set(['e0']), 100);
    expect(giantOnly).toMatchObject({ score: 3, fraction: 0.3, passed: false });
    const hordeOnly = gradeExamWave(wave, first(8).slice(1), 100);
    expect(hordeOnly).toMatchObject({ score: 7, fraction: 0.7, grade: 'BB' });
    expect(gradeExamWave(wave, ['e0', 'e1'], 100))
      .toEqual(gradeExamWave(wave, new Set(['e0', 'e1']), 100));
  });

  it('pays tokens: pass base + fraction + speed, fail consolation', () => {
    const ten = synthetic(Array(10).fill(1));
    // Perfect, half the clock used: 25 + 50 + round(15 * 0.5) = 83.
    expect(gradeExamWave(ten, first(10), 50).tokensEarned).toBe(83);
    // Perfect but overtime: speed bonus forfeited, still passes.
    const slow = gradeExamWave(ten, first(10), 150);
    expect(slow).toMatchObject({ passed: true, tokensEarned: 75 });
    // Bare pass at the buzzer: 25 + 30 = 55.
    expect(gradeExamWave(ten, first(6), 100).tokensEarned).toBe(55);
    // Failed wave: small effort consolation only.
    expect(gradeExamWave(ten, first(5), 100).tokensEarned).toBe(10);
  });

  it('grades a real generated wave end to end', () => {
    const wave = buildExamWaves(7)[5]!;
    const all = gradeExamWave(
      wave, wave.enemies.map((e) => e.id), wave.totalTimeSec / 2,
    );
    expect(all).toMatchObject({ fraction: 1, grade: 'AA', passed: true });
    expect(all.tokensEarned).toBe(83);
    const none = gradeExamWave(wave, [], wave.totalTimeSec);
    expect(none).toMatchObject({ fraction: 0, grade: 'FF', passed: false });
  });
});
