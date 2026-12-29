import { describe, expect, it } from 'vitest';
import {
  COMPANION_AUTO_COOLDOWN, JOB_COUNTER, JOB_FINISHERS, SHIELD_FAMILY,
  bossPhaseFor, bossShielded, companionAutoCooldown,
  companionAutoDamage, companionAutoResult,
  companionProductionBonus, companionTargetScore, counterReport,
  finisherDamage, heroMeleeResult, hitsToKill, productionStrike,
  resonance, softLockGuard, summonCombatProfile,
  SUMMON_COMBAT_ROLES, switchCost, type EnemyKind,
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
    expect(companionAutoResult(2, 'shielded', 9, true).finished)
      .toBe(true); // after shield break companion can finish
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


describe('companion primary combat (v3.7)', () => {
  const starter = { job: 'gather' as const, stage: 1, bond: 0 };

  it('starter companion is genuinely useful from first summon', () => {
    const dmg = companionAutoDamage(starter, 'thief');
    expect(dmg).toBeGreaterThanOrEqual(12); // gather counters thief
    expect(companionAutoDamage(starter, 'minion')).toBe(12);
    expect(COMPANION_AUTO_COOLDOWN).toBe(1.5);
    // 22 HP minion dies in 3 auto hits (~3 seconds), not 8 hits/20s.
    let hp = HP.minion; let hits = 0;
    while (hp > 0 && hits < 10) {
      hp = companionAutoResult(hp, 'minion', 9).hp; hits++;
    }
    expect(hits).toBeLessThanOrEqual(3);
    // Early 35 HP thief: counter damage kills in 3 hits after break.
    expect(Math.ceil(HP.thief / dmg)).toBeLessThanOrEqual(3);
  });

  it('progression scales damage/cooldown/production bonus', () => {
    const grown = { job: 'guard' as const, stage: 3, bond: 100,
      family: 'power' as const };
    expect(companionAutoDamage(grown, 'brute'))
      .toBeGreaterThan(companionAutoDamage(starter, 'brute') * 3);
    expect(companionAutoCooldown(grown))
      .toBeLessThan(companionAutoCooldown(starter));
    expect(companionProductionBonus(starter)).toBe(6);
    expect(companionProductionBonus(grown)).toBe(16);
    expect(companionAutoDamage(starter, 'brute', true))
      .toBeGreaterThan(companionAutoDamage(starter, 'brute'));
  });

  it('targeting prioritises attacker, marked and tile thief', () => {
    const base = { dist: 10, hpFraction: 1, marked: false,
      attacking: false, stoleTile: false, alert: 1 };
    expect(companionTargetScore({ ...base, attacking: true }))
      .toBeGreaterThan(companionTargetScore({ ...base, dist: 2 }));
    expect(companionTargetScore({ ...base, marked: true }))
      .toBeGreaterThan(companionTargetScore(base));
    expect(companionTargetScore({ ...base, stoleTile: true }))
      .toBeGreaterThan(companionTargetScore(base));
    expect(companionTargetScore({ ...base, hpFraction: 0.1 }))
      .toBeGreaterThan(companionTargetScore(base));
  });
});


describe('no useless summon creature (v3.7)', () => {
  it('all 12 summonables have a named combat role and real damage', () => {
    expect(Object.keys(SUMMON_COMBAT_ROLES)).toHaveLength(12);
    for (const [id, role] of Object.entries(SUMMON_COMBAT_ROLES)) {
      expect(role.roleAr.length, id).toBeGreaterThan(3);
      expect(role.families.length, id).toBeGreaterThan(0);
      const profile = summonCombatProfile(id, 1, 0);
      const kinds = Object.keys(SHIELD_FAMILY) as EnemyKind[];
      const best = Math.max(...kinds.map((kind) =>
        companionAutoDamage(profile, kind)));
      expect(best, id).toBeGreaterThanOrEqual(14);
      expect(companionAutoDamage(profile, 'minion'), id)
        .toBeGreaterThanOrEqual(9);
    }
  });

  it('starters and hybrids no longer default to helper-only roles', () => {
    expect(SUMMON_COMBAT_ROLES['wild-blob']?.job).toBe('guard');
    expect(SUMMON_COMBAT_ROLES['wild-mushnub']?.job).toBe('sing');
    const hybridJobs = ['storm-serpent', 'forge-phoenix',
      'vault-leviathan', 'gate-keeper'].map(
      (id) => SUMMON_COMBAT_ROLES[id]?.job);
    expect(new Set(hybridJobs).size).toBe(4);
  });
});
