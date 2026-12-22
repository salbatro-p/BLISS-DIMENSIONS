import { describe, expect, it } from 'vitest';
import { DISTRICTS, EVOLUTIONS, LOOKALIKES, RULES, RULE_BY_ID } from '../rules';
import { TOPICS } from '../types';
import {
  CHAIN_SEQUENCE, RHYTHM_SEQUENCE, bossPhases, castScore, districtMastery,
  draftOptions, freshMissions, freshRuleProgress, isMastered,
  masteryFraction, missionProgress, nextChainNode, orbitAngle, orbitBall, orbitComboMult,
  orbitHit, orbitTolerance, planWave, pursuerStep, recordCast, rng,
  swipeDirection, teachQuestion, unlockedEvolutions, waveType,
  type RuleProgress,
} from '../chain';
import { PersistedSchema } from '../store';
import { freshWorld } from '../world';

const mastered = (): RuleProgress => ({
  scaffold: 3, correctSessions: ['2026-12-20', '2026-12-21', '2026-12-22'],
  dueAt: 0, intervalDays: 4, casts: 9, correctCasts: 9, lapses: 0,
  mechanics: ['arena', 'rhythm', 'swipe'], nearMiss: true, condition: true, bestMs: 900,
});

describe('rule dataset integrity', () => {
  it('has 28-32 primitive rules, each with 2 instances and TR+AR', () => {
    expect(RULES.length).toBeGreaterThanOrEqual(28);
    expect(RULES.length).toBeLessThanOrEqual(32);
    const topicIds = new Set(TOPICS.map((x) => x.id));
    const districtIds = new Set(DISTRICTS.map((d) => d.id));
    for (const r of RULES) {
      expect(topicIds.has(r.topic)).toBe(true);
      expect(districtIds.has(r.district)).toBe(true);
      expect(r.nameTr.length).toBeGreaterThan(0);
      expect(r.nameAr.length).toBeGreaterThan(0);
      expect(r.whyTr.length).toBeGreaterThan(0);
      expect(r.whyAr.length).toBeGreaterThan(0);
      expect(r.instances).toHaveLength(2);
      for (const inst of r.instances) {
        expect(inst.tiles.length).toBeGreaterThanOrEqual(1);
        expect(inst.distractors.length).toBeGreaterThanOrEqual(2);
        expect(inst.wrongAnswers).toHaveLength(2);
        // wrong answers must actually differ from the correct cast
        expect(inst.wrongAnswers).not.toContain(inst.tiles.join(' '));
      }
    }
  });
  it('integral rules only on mat2 topics; ids unique', () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES.filter((x) => x.family === 'integral')) {
      expect(TOPICS.find((x) => x.id === r.topic)?.course).toBe('mat2');
    }
  });
  it('lookalikes and evolutions reference real rules', () => {
    for (const [id, looks] of Object.entries(LOOKALIKES)) {
      expect(RULE_BY_ID[id]).toBeDefined();
      for (const l of looks) expect(RULE_BY_ID[l]).toBeDefined();
    }
    for (const e of EVOLUTIONS) {
      for (const req of e.requires) expect(RULE_BY_ID[req]).toBeDefined();
    }
  });
});

describe('scaffold fading + successive relearning', () => {
  it('promotes recognition→completion→production→speed on correct casts', () => {
    let p = freshRuleProgress(0);
    p = recordCast(p, true, '2026-12-22', 0);
    expect(p.scaffold).toBe(1);
    p = recordCast(p, true, '2026-12-22', 0);
    expect(p.scaffold).toBe(2);
    p = recordCast(p, true, '2026-12-23', 0);
    expect(p.scaffold).toBe(3);
    p = recordCast(p, true, '2026-12-24', 0);
    expect(p.scaffold).toBe(3); // capped
  });
  it('mastery needs correct production in ≥3 spaced sessions', () => {
    let p = freshRuleProgress(0);
    // recognition correct does not count as a production session
    p = recordCast(p, true, '2026-12-22', 0);
    expect(p.correctSessions).toHaveLength(0);
    p = recordCast(p, true, '2026-12-22', 0);
    p = recordCast(p, true, '2026-12-22', 0); // same day: still 1 session
    expect(p.correctSessions).toHaveLength(1);
    expect(isMastered(p)).toBe(false);
    p = recordCast(p, true, '2026-12-23', 0, { mechanic: 'rhythm', nearMiss: true });
    p = recordCast(p, true, '2026-12-25', 0, { mechanic: 'swipe', condition: true });
    p = recordCast(p, true, '2026-12-27', 0, { mechanic: 'orbit-gate' });
    expect(isMastered(p)).toBe(true);
  });
  it('lapse demotes one level and makes the rule due immediately', () => {
    let p = mastered();
    p = recordCast(p, false, '2026-12-26', 1000);
    expect(p.scaffold).toBe(2);
    expect(p.dueAt).toBe(1000);
    expect(p.lapses).toBe(1);
  });
  it('interval stretches on success', () => {
    let p = freshRuleProgress(0);
    p = recordCast(p, true, '2026-12-22', 0);
    expect(p.intervalDays).toBe(1);
    p = recordCast(p, true, '2026-12-23', 0);
    expect(p.intervalDays).toBe(2);
    p = recordCast(p, true, '2026-12-25', 0);
    expect(p.intervalDays).toBe(4);
  });
});

describe('spawn director', () => {
  it('serves due rules before fresh ones', () => {
    const now = 1_000_000;
    const progress: Record<string, RuleProgress> = {
      cos: { ...freshRuleProgress(0), dueAt: now - 5000, scaffold: 2 },
    };
    const wave = planWave(progress, 1, 4, rng(42), now);
    expect(wave[0]?.ruleId).toBe('cos');
  });
  it('interleaves a lookalike after its confusable twin', () => {
    const now = 1_000_000;
    const progress: Record<string, RuleProgress> = {
      sin: { ...freshRuleProgress(0), dueAt: now - 5000, scaffold: 2 },
    };
    // try several seeds: lookalike should appear in most waves
    let hits = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const wave = planWave(progress, 1, 4, rng(seed), now);
      if (wave.some((w) => w.ruleId === 'cos')) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(10);
  });
  it('elite is last enemy of every 3rd wave only', () => {
    const w3 = planWave({}, 4, 4, rng(7), 0); // wave 4 = elite-arena
    expect(w3[3]?.elite).toBe(true);
    expect(w3.slice(0, 3).every((w) => !w.elite)).toBe(true);
    const w2 = planWave({}, 2, 4, rng(7), 0);
    expect(w2.every((w) => !w.elite)).toBe(true);
  });
  it('is deterministic for a fixed seed and fills the wave', () => {
    const a = planWave({}, 1, 4, rng(99), 0);
    const b = planWave({}, 1, 4, rng(99), 0);
    expect(a).toEqual(b);
    expect(a).toHaveLength(4);
  });
});

describe('scoring, draft, evolutions, boss, teach, districts', () => {
  it('chips × mult explodes with combo and speed', () => {
    expect(castScore(10, 0, false)).toBe(10);
    expect(castScore(10, 10, false)).toBe(60);
    expect(castScore(10, 10, true)).toBe(90);
    expect(castScore(10, 100, false)).toBe(110); // mult capped
  });
  it('draft offers 3 options incl. heal and a weapon/relic', () => {
    const opts = draftOptions({}, [], rng(5));
    expect(opts).toHaveLength(3);
    expect(opts.some((o) => o.kind === 'heal')).toBe(true);
    expect(opts.some((o) => o.kind === 'weapon' || o.kind === 'relic')).toBe(true);
  });
  it('evolution unlocks only when all components mastered', () => {
    expect(unlockedEvolutions({})).toEqual([]);
    const progress = { chain: mastered(), sin: mastered(), power: mastered() };
    expect(unlockedEvolutions(progress)).toContain('chain-lightning');
    const partial = { chain: mastered(), sin: mastered() };
    expect(unlockedEvolutions(partial)).not.toContain('chain-lightning');
  });
  it('boss phases interleave structure/integral rules, 3-5 phases', () => {
    const phases = bossPhases(5, rng(3));
    expect(phases.length).toBeGreaterThanOrEqual(3);
    expect(phases.length).toBeLessThanOrEqual(5);
    for (const ph of phases) {
      const rule = RULE_BY_ID[ph.ruleId];
      expect(['structure', 'integral']).toContain(rule?.family);
    }
  });
  it('teach question has the correct why among 3 options', () => {
    const q = teachQuestion({ sin: mastered() }, rng(11));
    expect(q.optionRuleIds).toHaveLength(3);
    expect(q.optionRuleIds).toContain(q.ruleId);
    expect(new Set(q.optionRuleIds).size).toBe(3);
  });
  it('district gate opens after every rule cast correctly once', () => {
    const before = districtMastery('power-plains', {});
    expect(before.gateOpen).toBe(false);
    const progress: Record<string, RuleProgress> = {};
    for (const r of RULES.filter((x) => x.district === 'power-plains')) {
      progress[r.id] = { ...freshRuleProgress(0), correctCasts: 1 };
    }
    expect(districtMastery('power-plains', progress).gateOpen).toBe(true);
  });
});

describe('persistence v4', () => {
  it('accepts v4 with chain+world state, rejects corrupt chain', () => {
    const base = {
      version: 4, lang: 'tr', xp: 0, elo: 1000, bestStreak: 0,
      answered: 0, correctCount: 0, nemesis: {}, mastery: {},
      bossesDefeated: [], misconceptions: {}, dailyBest: 0,
      dailyLastDate: '', dailyLastScore: 0,
      chain: {
        rules: {}, insight: 0, bestWave: 0, runs: 0, relics: [],
        chainIndex: 0, chainBest: 0, decorations: [],
        missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
      },
      world: freshWorld(),
    };
    expect(PersistedSchema.safeParse(base).success).toBe(true);
    expect(PersistedSchema.safeParse({
      ...base,
      chain: {
        rules: { sin: { scaffold: 9 } }, insight: 0, bestWave: 0, runs: 0,
        relics: [], chainIndex: 0, chainBest: 0, decorations: [],
        missions: { date: '', collected: 0, casts: 0, bestCombo: 0, claimed: [] },
      },
    }).success).toBe(false);
    // v2 shape no longer parses as current (migration path handles it)
    const { chain: _chain, world: _world, ...v2 } = base;
    expect(PersistedSchema.safeParse({ ...v2, version: 2 }).success).toBe(false);
  });
});

describe('wydad orbit fusion + wave registry', () => {
  it('rotates 7 wave types with no repeats back-to-back except orbit spacing', () => {
    const types = [1, 2, 3, 4, 5, 6, 7, 8].map(waveType);
    expect(types).toEqual(
      ['orbit', 'arena', 'rhythm', 'elite-arena', 'swipe', 'orbit', 'boss', 'orbit']);
  });
  it('tangent release hits only when aimed at the next node', () => {
    const center = { x: 30, y: 50 };
    const target = { x: 75, y: 50 };
    // ball at bottom of circle (angle pi/2): tangent points +x direction
    // in screen coords tangent angle = pi/2+pi/2 = pi (left) -> miss;
    // ball at top (angle -pi/2): tangent points right -> hit.
    const bottom = orbitBall(center.x, center.y, 13, Math.PI / 2);
    const top = orbitBall(center.x, center.y, 13, -Math.PI / 2);
    expect(orbitHit(Math.PI / 2, bottom, target)).toBe(false);
    expect(orbitHit(-Math.PI / 2, top, target)).toBe(true);
    expect(orbitAngle(2300)).toBeCloseTo(0);
    expect(orbitTolerance(0)).toBeGreaterThan(orbitTolerance(8));
  });
  it('combo climbs x1..x8 and pursuer punishes lingering only', () => {
    expect(orbitComboMult(0)).toBe(1);
    expect(orbitComboMult(7)).toBe(8);
    expect(orbitComboMult(99)).toBe(8);
    expect(pursuerStep(0, 14, false)).toBe(1);
    expect(pursuerStep(0.9, 0, true)).toBeCloseTo(0.45);
  });
  it('chain sequence is curriculum order; gate every 5th; revenge for due lapses', () => {
    expect(CHAIN_SEQUENCE[0]).toBe('power');
    expect(nextChainNode(4, {}).gate).toBe(true);
    expect(nextChainNode(0, {}).gate).toBe(false);
    const progress = {
      cos: { ...freshRuleProgress(0), dueAt: 0, lapses: 2 },
    };
    const node = nextChainNode(0, progress, 1000);
    expect(node.revenge).toBe(true);
    expect(node.ruleId).toBe('cos');
    expect(node.gate).toBe(true);
  });
  it('rhythm sequence is the trig derivative cycle x3', () => {
    expect(RHYTHM_SEQUENCE).toEqual([0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3]);
  });
  it('swipe direction needs a real gesture', () => {
    expect(swipeDirection(5, 5)).toBeNull();
    expect(swipeDirection(60, 10)).toBe('right');
    expect(swipeDirection(-60, 10)).toBe('left');
    expect(swipeDirection(10, -60)).toBe('up');
    expect(swipeDirection(10, 60)).toBe('down');
  });
  it('daily missions track and claim without punishment state', () => {
    const m = { ...freshMissions('2026-12-22'), collected: 10, casts: 3 };
    const prog = missionProgress(m);
    expect(prog.find((x) => x.id === 'collect-10')?.done).toBe(true);
    expect(prog.find((x) => x.id === 'cast-5')?.done).toBe(false);
  });
  it('weakest rules are over-sampled first by the director', () => {
    const now = 1_000_000;
    const progress: Record<string, RuleProgress> = {
      sin: { ...freshRuleProgress(0), dueAt: now - 1000, casts: 10, correctCasts: 9, lapses: 0 },
      cos: { ...freshRuleProgress(0), dueAt: now - 1000, casts: 10, correctCasts: 2, lapses: 5 },
    };
    expect(planWave(progress, 2, 4, rng(1), now)[0]?.ruleId).toBe('cos');
  });
});

describe('verified mastery gate (repetition until sure)', () => {
  it('one success is never learned; needs sessions+mechanics+near-miss+condition', () => {
    let p = freshRuleProgress(0);
    p = recordCast(p, true, '2026-12-22', 0, { mechanic: 'arena' });
    expect(isMastered(p)).toBe(false);
    p = recordCast(p, true, '2026-12-23', 0, { mechanic: 'rhythm', nearMiss: true });
    p = recordCast(p, true, '2026-12-24', 0, { mechanic: 'swipe', condition: true });
    expect(isMastered(p)).toBe(false); // scaffold-0 demo day does not count
    p = recordCast(p, true, '2026-12-25', 0, { mechanic: 'orbit-gate' });
    expect(isMastered(p)).toBe(true);
    expect(masteryFraction(p)).toBe(1);
  });
  it('same mechanic repeated does not fake multi-game mastery', () => {
    let p = freshRuleProgress(0);
    for (const d of ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25']) {
      p = recordCast(p, true, d, 0, { mechanic: 'arena', nearMiss: true, condition: true });
    }
    expect(isMastered(p)).toBe(false);
    expect(masteryFraction(p)).toBeLessThan(1);
  });
  it('lapse keeps the rule returning immediately', () => {
    let p = freshRuleProgress(0);
    p = recordCast(p, true, '2026-12-22', 0, { mechanic: 'arena' });
    p = recordCast(p, false, '2026-12-22', 5000);
    expect(p.dueAt).toBe(5000);
    expect(p.lapses).toBe(1);
  });
});
