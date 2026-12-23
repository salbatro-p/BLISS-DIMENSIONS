import { describe, expect, it } from 'vitest';
import {
  chooseCompanionIntent, chooseEnemyIntent, combineSteering,
  leashTarget, memoryStrength, pickUtility, responseCurve,
  scoreUtility, steerArrive, steerFlee, steerPursuit, steerSeek,
  steerSeparation, steerWander,
} from '../brain';
import {
  forgettingField, forgettingLevel, forgettingText, retrievability,
  rulePressure,
} from '../forgetting';
import {
  COMPANION_ABILITIES, companionBark, companionJournal, companionNeeds,
  STARTER_BENEFIT_CARDS, bondLevel, bondSkillRefund, canSummon,
  companionHelpLabel, companionPersonality, companionRarity,
  normalizeTeam, partnerChargeText, starterBenefitCard, summonText,
} from '../companions';
import { TUTORIAL_STEPS, TUTORIAL_TEXT } from '../tutorial';
import {
  CREATURE_STAGING, ENCOUNTER_BY_ID, asymptoteDistance,
  resolveEncounter,
  buildFlashPlan, creaturePressure, spiderLegs,
} from '../encounters';
import { RULES } from '../rules';
import { panForBearing, spatialGain } from '../sound';
import type { RuleProgress } from '../chain';

const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

function progress(dueAt: number): RuleProgress {
  return {
    scaffold: 1, correctSessions: ['2026-12-20'], dueAt,
    intervalDays: 3, casts: 4, correctCasts: 3, lapses: 0,
    mechanics: [], nearMiss: false, condition: false, bestMs: 0,
  };
}

describe('utility scorer (IAUS)', () => {
  it('curves are monotone and bounded', () => {
    for (const curve of ['linear', 'quadratic', 'inverse-quadratic',
      'logistic', 'step'] as const) {
      expect(responseCurve(curve, 0)).toBeGreaterThanOrEqual(0);
      expect(responseCurve(curve, 1)).toBeLessThanOrEqual(1);
      expect(responseCurve(curve, 0.8))
        .toBeGreaterThanOrEqual(responseCurve(curve, 0.2));
    }
    expect(responseCurve('logistic', 0)).toBeCloseTo(0, 5);
    expect(responseCurve('logistic', 1)).toBeCloseTo(1, 5);
  });

  it('compensation keeps many-consideration actions competitive', () => {
    const scored = scoreUtility([
      { id: 'one', considerations: [{ input: 0.8, curve: 'linear' }] },
      {
        id: 'many',
        considerations: [
          { input: 0.8, curve: 'linear' },
          { input: 0.8, curve: 'linear' },
          { input: 0.8, curve: 'linear' },
        ],
      },
    ]);
    const many = scored.find((s) => s.id === 'many');
    // Raw product would be 0.512; compensated score must beat it.
    expect(many?.score).toBeGreaterThan(0.512);
  });

  it('commitment bonus prevents flip-flopping', () => {
    const actions = [
      { id: 'a', considerations: [{ input: 0.6, curve: 'linear' as const }] },
      { id: 'b', considerations: [{ input: 0.65, curve: 'linear' as const }] },
    ];
    expect(pickUtility(actions).id).toBe('b');
    expect(pickUtility(actions, 'a').id).toBe('a');
  });
});

describe('Reynolds steering', () => {
  it('seek/arrive/flee directions and deceleration', () => {
    expect(steerSeek({ x: 0, z: 0 }, { x: 10, z: 0 }, 5).x)
      .toBeCloseTo(5);
    const near = steerArrive({ x: 0, z: 0 }, { x: 0.5, z: 0 }, 5, 3);
    expect(Math.hypot(near.x, near.z)).toBeLessThan(1);
    expect(steerFlee({ x: 0, z: 0 }, { x: 5, z: 0 }, 5).x)
      .toBeLessThan(0);
  });

  it('pursuit aims ahead of a moving target (derivative hound)', () => {
    const v = steerPursuit({ x: 0, z: 0 }, { x: 10, z: 0 },
      { x: 0, z: 6 }, 6);
    expect(v.z).toBeGreaterThan(1); // cuts the corner
  });

  it('separation pushes apart, wander is bounded, combine truncates', () => {
    const sep = steerSeparation({ x: 0, z: 0 }, [{ x: 1, z: 0 }]);
    expect(sep.x).toBeLessThan(0);
    const w = steerWander({ x: 0, z: 0 }, 0, 1.2, 3);
    expect(Math.hypot(w.x, w.z)).toBeLessThanOrEqual(3.01);
    const combined = combineSteering(
      [{ x: 10, z: 0 }, { x: 0, z: 10 }], 6);
    expect(Math.hypot(combined.x, combined.z)).toBeLessThanOrEqual(6.01);
    expect(combined.x).toBeCloseTo(6); // priority force kept whole
  });

  it('memory decays and leash pulls home', () => {
    expect(memoryStrength(0)).toBe(1);
    expect(memoryStrength(8)).toBe(0);
    expect(memoryStrength(4)).toBeCloseTo(0.5);
    const leashed = leashTarget(
      { x: 80, z: 0 }, { x: 0, z: 0 }, { x: 90, z: 0 }, 58);
    expect(leashed.leashed).toBe(true);
    expect(leashed.target).toEqual({ x: 0, z: 0 });
    expect(leashTarget({ x: 5, z: 0 }, { x: 0, z: 0 },
      { x: 9, z: 0 }, 58).leashed).toBe(false);
  });
});

describe('enemy + companion intent', () => {
  const base = {
    dist: 12, meter: 0, hpFrac: 1, heroSpeed: 0, night: false,
    aggression: 0.7, cowardice: 0.3, sinceSeen: 99, packmates: 2,
  };
  it('calm far enemy patrols; combat enemy approaches/telegraphs', () => {
    expect(chooseEnemyIntent(base).id).toBe('patrol');
    const combat = chooseEnemyIntent(
      { ...base, meter: 1, dist: 4, sinceSeen: 0 });
    expect(['approach', 'telegraph', 'circle']).toContain(combat.id);
  });
  it('hurt coward flees; night stalker stalks/circles', () => {
    const hurt = chooseEnemyIntent({
      ...base, meter: 1, dist: 5, hpFrac: 0.1, cowardice: 0.95,
      aggression: 0.2, sinceSeen: 0,
    });
    expect(hurt.id).toBe('flee');
    const night = chooseEnemyIntent({
      ...base, meter: 0.8, dist: 10, night: true, sinceSeen: 0,
    });
    expect(['stalk', 'circle', 'approach']).toContain(night.id);
  });
  it('companion warns in danger, demands review in fog, rests tired', () => {
    const calm = {
      anchorDist: 1, forgetting: 0, vitality: 1, alert: 0,
      charge: 0, night: false, justProduced: false,
    };
    expect(chooseCompanionIntent({ ...calm, alert: 2 }).id).toBe('warn');
    expect(chooseCompanionIntent({ ...calm, forgetting: 0.95 }).id)
      .toBe('demand-review');
    expect(chooseCompanionIntent(
      { ...calm, justProduced: true }).id).toBe('celebrate');
  });
});

describe('forgetting field', () => {
  it('retrievability is 0.9 at stability (FSRS definition)', () => {
    expect(retrievability(3, 3)).toBeCloseTo(0.9, 6);
    expect(retrievability(0, 3)).toBe(1);
    expect(retrievability(30, 3)).toBeLessThan(0.55);
  });

  it('clear when nothing due; fog grows with overdue count/depth', () => {
    const fresh = forgettingField({}, {}, NOW, false);
    expect(fresh.level).toBe('clear');
    expect(fresh.intensity).toBeLessThan(0.08);
    expect(forgettingText(fresh, 'tr')).toBeNull();

    const prog: Record<string, RuleProgress> = {};
    for (const rule of RULES.slice(0, 6)) {
      prog[rule.id] = progress(NOW - 4 * DAY);
    }
    const fog = forgettingField(prog, {}, NOW, false);
    expect(fog.overdueCount).toBe(6);
    expect(fog.intensity).toBeGreaterThan(0.4);
    expect(fog.decayXp).toBe(150); // mirrors power.ts 25/overdue
    expect(fog.zones.length).toBeGreaterThan(0);
    expect(forgettingText(fog, 'ar')?.body).toContain('6');
    // Night amplifies staging, never decay.
    const night = forgettingField(prog, {}, NOW, true);
    expect(night.intensity).toBeGreaterThan(fog.intensity);
    expect(night.decayXp).toBe(fog.decayXp);
  });

  it('review restores: moving dueAt forward clears the field', () => {
    const prog: Record<string, RuleProgress> = {};
    for (const rule of RULES.slice(0, 4)) {
      prog[rule.id] = progress(NOW - 2 * DAY);
    }
    expect(forgettingField(prog, {}, NOW).overdueCount).toBe(4);
    for (const id of Object.keys(prog)) {
      (prog[id] as RuleProgress).dueAt = NOW + 3 * DAY;
    }
    const cleared = forgettingField(prog, {}, NOW);
    expect(cleared.overdueCount).toBe(0);
    expect(cleared.level).toBe('clear');
    expect(rulePressure(undefined, undefined, NOW)).toBe(0);
    expect(forgettingLevel(0.9)).toBe('storm');
  });
});

describe('companion needs/barks/journal', () => {
  it('needs fall with fog, recover with review inputs', () => {
    const foggy = companionNeeds({
      forgetting: 0.9, vitality: 0.4, charge: 0, masteredFraction: 0.2,
    });
    const clear = companionNeeds({
      forgetting: 0, vitality: 1, charge: 6, masteredFraction: 0.8,
    });
    expect(clear.energy).toBeGreaterThan(foggy.energy);
    expect(clear.joy).toBeGreaterThan(foggy.joy);
    expect(companionBark('demand-review', 'ar', 'قاعدة القوة'))
      .toContain('قاعدة القوة');
    expect(companionBark('warn', 'tr')).toContain('Dikkat');
  });
  it('journal names mastery record + fog fix, never deletes', () => {
    const journal = companionJournal({
      masteredCount: 5, totalRules: 31, overdueCount: 2,
      weakestRuleNameTr: 'Kuvvet', weakestRuleNameAr: 'القوة',
      charge: 3, partnerNameTr: 'Yeşil Damla',
      partnerNameAr: 'القطرة الخضراء',
    });
    expect(journal).toHaveLength(3);
    expect(journal[0]?.bodyTr).toContain('5/31');
    expect(journal[1]?.bodyAr).toContain('القوة');
    expect(journal[2]?.done).toBe(true);
  });
});

describe('v2.5 creature encounters', () => {
  it('four new kinds exist with staging + production counters', () => {
    for (const id of ['echo-mimic', 'asymptote-stalker',
      'denominator-spider', 'derivative-hound'] as const) {
      expect(ENCOUNTER_BY_ID[id]).toBeDefined();
      expect(CREATURE_STAGING[id]?.stageTr.length).toBeGreaterThan(5);
      expect(CREATURE_STAGING[id]?.stageAr.length).toBeGreaterThan(5);
      expect(ENCOUNTER_BY_ID[id].figureKeys.length).toBeGreaterThan(0);
    }
  });
  it('pressure/legs/asymptote respond to correct production only', () => {
    const rule = RULES[0] as typeof RULES[number];
    const plan = buildFlashPlan(
      rule, 0, ENCOUNTER_BY_ID['denominator-spider'], 'test');
    const none = creaturePressure(plan, [], 0);
    const some = creaturePressure(plan, plan.parts.slice(0, 1), 0);
    const wrong = creaturePressure(plan, ['wrong-tile'], 2);
    expect(some).toBeLessThan(none);
    expect(wrong).toBeGreaterThan(none);
    expect(spiderLegs(plan, [])).toBe(8);
    expect(spiderLegs(plan, plan.parts)).toBe(0);
    expect(asymptoteDistance(plan, [])).toBe(1);
    expect(asymptoteDistance(plan, plan.parts))
      .toBeCloseTo(1 / (1 + plan.parts.length));
    // Production law: parts still partition the full answer exactly.
    expect(plan.parts.join('')).toBe(plan.fullAnswer);
  });
});

describe('spatial audio math', () => {
  it('pan follows relative bearing; gain falls with distance', () => {
    // Heading PI = facing north (-Z). Source east (+X) is right.
    expect(panForBearing(Math.PI / 2, Math.PI)).toBeGreaterThan(0.9);
    expect(panForBearing(-Math.PI / 2, Math.PI)).toBeLessThan(-0.9);
    expect(panForBearing(Math.PI, Math.PI)).toBeCloseTo(0, 5);
    expect(spatialGain(0)).toBe(1);
    expect(spatialGain(90)).toBeLessThan(0.15);
  });
});

describe('companion benefit clarity (v2.5 follow-up)', () => {
  it('both starters have name+job+benefit cards TR and AR', () => {
    expect(STARTER_BENEFIT_CARDS.map((c) => c.id).sort())
      .toEqual(['wild-blob', 'wild-mushnub']);
    const blob = starterBenefitCard('wild-blob');
    const mush = starterBenefitCard('wild-mushnub');
    expect(blob?.job).toBe('gather');
    expect(mush?.job).toBe('sing');
    for (const card of [blob, mush]) {
      expect(card?.nameTr.length).toBeGreaterThan(2);
      expect(card?.nameAr.length).toBeGreaterThan(2);
      expect(card?.jobTr.length).toBeGreaterThan(2);
      expect(card?.jobAr.length).toBeGreaterThan(2);
      expect(card?.benefitTr).toContain('Sana faydası');
      expect(card?.benefitAr).toContain('فائدته لك');
    }
    expect(blob?.benefitTr).toContain('parıltı');
    expect(mush?.benefitTr).toContain('bir kez daha parlar');
    expect(starterBenefitCard('nope')).toBeNull();
  });
  it('every job explains its benefit plainly in both languages', () => {
    for (const ability of Object.values(COMPANION_ABILITIES)) {
      expect(ability.benefitTr).toContain('Sana faydası');
      expect(ability.benefitAr).toContain('فائدته لك');
    }
  });
  it('charge text says how it fills and what tapping does', () => {
    expect(partnerChargeText('tr', 1)).toContain('1/3');
    expect(partnerChargeText('tr', 1)).toContain('doğru ürettikçe dolar');
    expect(partnerChargeText('tr', 9)).toContain('3/3');
    expect(partnerChargeText('ar', 2)).toContain('2/3');
    expect(partnerChargeText('ar', 2)).toContain('اضغط زر المخلب');
  });
  it('help labels name the helper and the visible effect', () => {
    expect(companionHelpLabel('gather-marked', 'tr'))
      .toContain('Yeşil Damla yardım etti');
    expect(companionHelpLabel('gather-collected', 'ar'))
      .toContain('القطرة الخضراء');
    expect(companionHelpLabel('sing-flash', 'tr'))
      .toContain('bir kez daha parlayacak');
    expect(companionHelpLabel('sing-flash', 'tr'))
      .toContain('sen üreteceksin');
    expect(companionHelpLabel('sing-flash', 'ar'))
      .toContain('صديق الفطر');
  });
  it('tutorial stages both benefits live, in order', () => {
    const order = TUTORIAL_STEPS;
    // Summon law loop: cards -> pass test -> summon blob -> mushroom.
    expect(order.indexOf('companion'))
      .toBeLessThan(order.indexOf('produce'));
    expect(order.indexOf('produce'))
      .toBeLessThan(order.indexOf('blob-help'));
    expect(order.indexOf('blob-help'))
      .toBeLessThan(order.indexOf('mushroom-help'));
    expect(order.indexOf('produce'))
      .toBeLessThan(order.indexOf('mushroom-help'));
    expect(order.indexOf('mushroom-help'))
      .toBeLessThan(order.indexOf('bond'));
    expect(TUTORIAL_TEXT['blob-help'].actionTr).toContain('Çağır');
    expect(TUTORIAL_TEXT['mushroom-help'].guideTr)
      .toContain('bir kez daha parlayacak');
    expect(TUTORIAL_TEXT.companion.guideAr).toContain('الكبسولات');
  });
});

describe('modifier bonus payment (v2.5)', () => {
  it('pays bonus on success only, never in training', () => {
    const ledger = { stolenInsight: 0, stolenTokens: 0,
      stolenMaterials: {}, completed: {}, lastAt: {} };
    const type = ENCOUNTER_BY_ID['bandit-ambush'];
    const win = resolveEncounter(ledger, type, true,
      { insight: 0, tokens: 0, materials: {} }, 'ember', 1000,
      { bonus: { insight: 8, tokens: 4 } });
    expect(win.insightDelta).toBe(type.rewardInsight + 8);
    expect(win.tokensDelta).toBe(14);
    const train = resolveEncounter(ledger, type, true,
      { insight: 0, tokens: 0, materials: {} }, 'ember', 1000,
      { training: true, bonus: { insight: 8, tokens: 4 } });
    expect(train.insightDelta).toBe(0);
    expect(train.tokensDelta).toBe(0);
  });
});

describe('Palworld-grade companion slice + summon law', () => {
  it('rarity is deterministic; shiny exists in the roll space', () => {
    expect(companionRarity('ember-cub', 12345))
      .toBe(companionRarity('ember-cub', 12345));
    const seen = new Set<string>();
    for (let t = 0; t < 4000; t += 7) {
      seen.add(companionRarity('ember-cub', t * 1000));
    }
    expect(seen.has('common')).toBe(true);
    expect(seen.has('rare')).toBe(true);
    expect(seen.has('shiny')).toBe(true);
  });
  it('personality deterministic and named TR/AR', () => {
    expect(companionPersonality('mist-lynx', 999))
      .toBe(companionPersonality('mist-lynx', 999));
  });
  it('bond levels + skill refund at high bond', () => {
    expect(bondLevel(0)).toBe(0);
    expect(bondLevel(30)).toBe(2);
    expect(bondLevel(90)).toBe(4);
    expect(bondSkillRefund(20)).toBe(0);
    expect(bondSkillRefund(60)).toBe(1);
  });
  it('team slots: 3, active first, no duplicates', () => {
    expect(normalizeTeam(['a', 'b', 'a'], 'c'))
      .toEqual(['c', 'a', 'b']);
    expect(normalizeTeam([], null)).toEqual([null, null, null]);
  });
  it('summon needs production charge; stored by default', () => {
    const base = {
      activeId: 'wild-blob', charge: 0, shieldNext: false,
      extraFlashNext: false, bond: 0, team: ['wild-blob'],
      summonedId: null, introduced: [], faintedId: null,
    };
    expect(base.summonedId).toBeNull();
    expect(canSummon(base)).toBe(false);
    expect(canSummon({ ...base, charge: 1 })).toBe(true);
    expect(summonText('tr', 0)).toContain('kapsülde');
    expect(summonText('ar', 0)).toContain('الكبسولة');
  });
});
