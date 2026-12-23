import { describe, expect, it } from 'vitest';
import {
  JOB_COUNTER, JOB_FINISHERS, SHIELD_FAMILY, bossPhaseFor,
  bossShielded, companionAutoResult, counterReport, finisherDamage,
  heroMeleeResult, hitsToKill, productionStrike, resonance,
  softLockGuard, switchCost, type EnemyKind,
} from '../summonCombat';

const KINDS = Object.keys(SHIELD_FAMILY) as EnemyKind[];
const HP: Record<EnemyKind, number> = {
  brute: 90, stalker: 45, thief: 35, splitter: 55, shielded: 70,
  mirror: 50, horror: 65, minion: 22, 'echo-mimic': 48,
  'asymptote-stalker': 60, 'denominator-spider': 52,
  'derivative-hound': 44,
};

describe('summon combat (v2.6)', () => {
  it('hero melee cannot finish shielded, can finish minions', () => {
    expect(heroMeleeResult(3, 'brute', 26)).toEqual(
      { hp: 1, finished: false, marked: true });
    expect(heroMeleeResult(3, 'minion', 26).finished).toBe(true);
    expect(companionAutoResult(2, 'shielded').hp).toBe(1);
    expect(companionAutoResult(2, 'minion').finished).toBe(true);
  });

  it('resonance matrix: same 1.5, hybrid 1.3, neutral 1, inverse 0.7', () => {
    expect(resonance(['trig'], 'trig')).toBe(1.5);
    expect(resonance(['trig', 'power'], 'trig')).toBe(1.3);
    expect(resonance(['trig'], 'power')).toBe(1.0);
    expect(resonance(['integral'], 'power')).toBe(0.7);
    expect(resonance(['power'], 'integral')).toBe(0.7);
  });

  it('production strike = chips x resonance x mastery x combo', () => {
    const base = productionStrike({
      chips: 14, companionFamilies: ['trig'], shield: 'power',
      mastery: 'producing', consecutiveCorrectTiles: 0,
    });
    expect(base).toBe(14);
    const strong = productionStrike({
      chips: 14, companionFamilies: ['trig'], shield: 'trig',
      mastery: 'understood', consecutiveCorrectTiles: 5,
      marked: true, jobCounter: true,
    });
    expect(strong).toBeGreaterThan(base * 2);
  });

  it('hits-to-kill: resonance production kills in sane counts', () => {
    for (const kind of KINDS) {
      const strike = productionStrike({
        chips: 14, companionFamilies: [SHIELD_FAMILY[kind]],
        shield: SHIELD_FAMILY[kind], mastery: 'producing',
        consecutiveCorrectTiles: 2,
      });
      const hits = hitsToKill(HP[kind], strike);
      expect(hits, kind).toBeGreaterThanOrEqual(1);
      expect(hits, kind).toBeLessThanOrEqual(5);
    }
    // brute 90 HP: 3-4 resonance productions, not sword spam
    const bruteStrike = productionStrike({
      chips: 14, companionFamilies: ['power'], shield: 'power',
      mastery: 'producing', consecutiveCorrectTiles: 2,
    });
    expect(hitsToKill(90, bruteStrike)).toBeLessThanOrEqual(4);
  });

  it('charge economy + soft-lock guard', () => {
    expect(switchCost(false)).toBe(1);
    expect(switchCost(true)).toBe(0);
    expect(softLockGuard(0, false)).toEqual({
      canRetreat: true, offerDesperateProduction: true,
    });
    expect(softLockGuard(0, true).offerDesperateProduction).toBe(false);
    expect(softLockGuard(3, false).offerDesperateProduction).toBe(false);
  });

  it('job finishers counter their behaviour kinds', () => {
    for (const kind of KINDS) {
      const job = JOB_COUNTER[kind];
      expect(JOB_FINISHERS[job].damage).toBeGreaterThan(0);
      expect(finisherDamage(job, kind))
        .toBeGreaterThanOrEqual(JOB_FINISHERS[job].damage);
    }
    expect(finisherDamage('craft', 'shielded'))
      .toBeGreaterThan(finisherDamage('craft', 'minion'));
  });

  it('boss phases rotate shield; shielded at <=30%', () => {
    expect(bossPhaseFor(0.9).shield).toBe('power');
    expect(bossPhaseFor(0.5).shield).toBe('trig');
    expect(bossPhaseFor(0.1).shield).toBe('structure');
    expect(bossShielded(30, 100)).toBe(true);
    expect(bossShielded(31, 100)).toBe(false);
    expect(bossShielded(0, 100)).toBe(false);
  });

  it('counter report is readable TR + AR', () => {
    expect(counterReport('stalker', 'tr')).toContain('trigonometri');
    expect(counterReport('stalker', 'ar')).toMatch(/[\u0600-\u06FF]/);
  });
});
