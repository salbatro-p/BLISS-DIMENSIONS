import { describe, expect, it } from 'vitest';
import {
  ENCOUNTER_BY_ID, ENCOUNTER_MODIFIERS, MODIFIER_BY_ID,
  applyModifiersToPlan, buildFlashPlan, checkModifiedProduction,
  checkProduction, eligibleModifiers, mirrorDecoys, mirrorSignTile,
  modifierFlashMs, modifierFlashRounds, modifierRewardBonus,
  modifierTimerSec, pressureAfterTile, selectEncounterModifiers,
  selectModifiersForPlan, shieldedProductionOrder, splitProductionRounds,
  stolenTileIndexFor, type ModifierContext,
} from '../encounters';
import { RULES } from '../rules';

const ruleById = (id: string) => {
  const rule = RULES.find((r) => r.id === id);
  if (!rule) throw new Error(`missing rule ${id}`);
  return rule;
};

/** Context where every modifier is allowed to roll (night, hostile). */
const FULL_CONTEXT: ModifierContext = {
  typeId: 'bandit-ambush', isNight: true, hasConditionTile: true,
  partCount: 3, hasSignTile: true, timerSec: 40,
};

describe('modifier catalogue', () => {
  it('has the 8 creative modifiers, bilingual, with valid conflicts', () => {
    expect(ENCOUNTER_MODIFIERS).toHaveLength(8);
    const ids = ENCOUNTER_MODIFIERS.map((m) => m.id);
    expect(new Set(ids).size).toBe(8);
    for (const id of [
      'tile-thief', 'mirror-sign', 'splitter', 'shielded-condition',
      'timer-curse', 'terrain-hazard', 'horror-stalker', 'combo-chain',
    ] as const) expect(ids).toContain(id);
    for (const m of ENCOUNTER_MODIFIERS) {
      expect(MODIFIER_BY_ID[m.id]).toBe(m);
      expect(m.nameTr.length).toBeGreaterThan(2);
      expect(m.nameAr.length).toBeGreaterThan(2);
      expect(m.descTr.length).toBeGreaterThan(10);
      expect(m.descAr.length).toBeGreaterThan(10);
      expect(m.telegraphTr.length).toBeGreaterThan(5);
      expect(m.telegraphAr.length).toBeGreaterThan(5);
      expect(m.weight).toBeGreaterThan(0);
      // Bonus only: a modifier never stakes the player.
      expect(m.rewardBonusInsight).toBeGreaterThan(0);
      expect(m.rewardBonusTokens).toBeGreaterThan(0);
      for (const other of m.conflictsWith) {
        expect(ids).toContain(other);
        // Conflicts are symmetric so selection cannot stack pressure.
        expect(MODIFIER_BY_ID[other].conflictsWith).toContain(m.id);
      }
    }
    // Horror is the only night-only twist; curse/stalker are tier 3.
    expect(ENCOUNTER_MODIFIERS.filter((m) => m.nightOnly)
      .map((m) => m.id)).toEqual(['horror-stalker']);
    expect(MODIFIER_BY_ID['timer-curse'].minDifficulty).toBe(3);
    expect(MODIFIER_BY_ID['horror-stalker'].minDifficulty).toBe(3);
    expect(MODIFIER_BY_ID['combo-chain'].chainLength).toBe(3);
  });
});

describe('modifier selection: seeded, deterministic, by difficulty', () => {
  it('same seed + difficulty + context rolls the same twist', () => {
    for (const tier of [1, 2, 3]) {
      const a = selectEncounterModifiers('road-42', tier, FULL_CONTEXT);
      const b = selectEncounterModifiers('road-42', tier, FULL_CONTEXT);
      expect(a.map((m) => m.id)).toEqual(b.map((m) => m.id));
    }
    // Numeric seeds work too.
    expect(selectEncounterModifiers(7, 3, FULL_CONTEXT)
      .map((m) => m.id))
      .toEqual(selectEncounterModifiers(7, 3, FULL_CONTEXT)
        .map((m) => m.id));
  });

  it('difficulty contract: d1 gentle 0-1 playful, d2 one, d3 two', () => {
    let d1Empty = 0;
    let d1One = 0;
    for (let seed = 0; seed < 200; seed++) {
      const d1 = selectEncounterModifiers(seed, 1, FULL_CONTEXT);
      expect(d1.length).toBeLessThanOrEqual(1);
      for (const m of d1) expect(m.minDifficulty).toBe(1);
      if (d1.length === 0) d1Empty++; else d1One++;
      const d2 = selectEncounterModifiers(seed, 2, FULL_CONTEXT);
      expect(d2).toHaveLength(1);
      expect(d2[0]?.minDifficulty).toBeLessThanOrEqual(2);
      const d3 = selectEncounterModifiers(seed, 3, FULL_CONTEXT);
      expect(d3).toHaveLength(2);
      // Conflicting pressure mechanics never stack.
      const [first, second] = d3;
      expect(first?.conflictsWith).not.toContain(second?.id);
      expect(second?.conflictsWith).not.toContain(first?.id);
    }
    // Gentle tier really is occasional, not always/never.
    expect(d1Empty).toBeGreaterThan(0);
    expect(d1One).toBeGreaterThan(0);
  });

  it('covers the whole pool across seeds at tier 3 by night', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 500; seed++) {
      for (const m of selectEncounterModifiers(seed, 3, FULL_CONTEXT)) {
        seen.add(m.id);
      }
    }
    expect(seen.size).toBe(8);
  });

  it('gates: first-ever, training, night, condition, friendly, parts', () => {
    expect(selectEncounterModifiers('x', 3,
      { ...FULL_CONTEXT, firstEver: true })).toEqual([]);
    expect(selectEncounterModifiers('x', 3,
      { ...FULL_CONTEXT, training: true })).toEqual([]);
    expect(eligibleModifiers(3, { ...FULL_CONTEXT, firstEver: true }))
      .toEqual([]);

    // Stalker never rolls by day, and does roll at night.
    let stalkerAtNight = 0;
    for (let seed = 0; seed < 300; seed++) {
      const day = selectEncounterModifiers(seed, 3,
        { ...FULL_CONTEXT, isNight: false });
      expect(day.map((m) => m.id)).not.toContain('horror-stalker');
      const night = selectEncounterModifiers(seed, 3, FULL_CONTEXT);
      if (night.some((m) => m.id === 'horror-stalker')) stalkerAtNight++;
    }
    expect(stalkerAtNight).toBeGreaterThan(0);

    // Shielded needs a real condition tile.
    expect(eligibleModifiers(3, { ...FULL_CONTEXT, hasConditionTile: false })
      .map((m) => m.id)).not.toContain('shielded-condition');
    expect(eligibleModifiers(3, FULL_CONTEXT).map((m) => m.id))
      .toContain('shielded-condition');

    // Friendly figures only get playful twists.
    for (let seed = 0; seed < 100; seed++) {
      const mods = selectEncounterModifiers(seed, 3, {
        ...FULL_CONTEXT, typeId: 'wandering-sage',
      });
      for (const m of mods) expect(m.tone).toBe('any');
    }

    // One-part answers cannot be split or robbed; signless, no mirror.
    const tiny = eligibleModifiers(3,
      { ...FULL_CONTEXT, partCount: 1, hasSignTile: false })
      .map((m) => m.id);
    expect(tiny).not.toContain('splitter');
    expect(tiny).not.toContain('tile-thief');
    expect(tiny).not.toContain('mirror-sign');

    // Explicit count override + exclude list are honoured.
    expect(selectEncounterModifiers('x', 3,
      { ...FULL_CONTEXT, count: 0 })).toEqual([]);
    expect(selectEncounterModifiers('x', 3,
      { ...FULL_CONTEXT, count: 3 })).toHaveLength(3);
    for (let seed = 0; seed < 50; seed++) {
      const mods = selectEncounterModifiers(seed, 3, {
        ...FULL_CONTEXT, excludeIds: ['combo-chain', 'splitter'],
      });
      expect(mods.map((m) => m.id)).not.toContain('combo-chain');
      expect(mods.map((m) => m.id)).not.toContain('splitter');
    }
  });
});

describe('modifier staging on a flash plan (production only)', () => {
  const bandit = ENCOUNTER_BY_ID['bandit-ambush'];
  const guardian = ENCOUNTER_BY_ID['ruins-guardian'];

  it('plain buildFlashPlan is unchanged; modifiers attach optionally', () => {
    const plain = buildFlashPlan(ruleById('product'), 0, bandit, 'seed');
    expect(plain.modifiers).toBeUndefined();
    expect(plain.productionOrder).toBeUndefined();
    const twisted = buildFlashPlan(ruleById('product'), 0, bandit, 'seed',
      [MODIFIER_BY_ID['combo-chain']]);
    expect(twisted.modifiers?.map((m) => m.id)).toEqual(['combo-chain']);
    expect(twisted.parts).toEqual(plain.parts);
    expect(twisted.fullAnswer).toBe(plain.fullAnswer);
    expect(checkProduction(twisted, [...twisted.parts])).toBe(true);
    expect(twisted.modifierRewardBonus).toEqual({ insight: 10, tokens: 5 });
  });

  it('mirror adds sign-flipped decoys, never alters the answer', () => {
    expect(mirrorSignTile('-\\sin x')).toBe('+\\sin x');
    expect(mirrorSignTile('+C')).toBe('-C');
    expect(mirrorSignTile('5')).toBe('-5');
    expect(mirrorSignTile('\\cos')).toBe('-\\cos');
    expect(mirrorSignTile('-')).toBe('+');
    expect(mirrorSignTile(' x')).toBeNull();
    expect(mirrorSignTile(',\\quad x>0')).toBeNull();
    expect(mirrorSignTile('')).toBeNull();

    const plan = buildFlashPlan(ruleById('cos'), 0, bandit, 'mirror');
    const decoys = mirrorDecoys(plan);
    expect(decoys.length).toBeGreaterThan(0);
    const twisted = applyModifiersToPlan(
      plan, [MODIFIER_BY_ID['mirror-sign']], { seedKey: 'mirror' });
    expect(twisted.parts).toEqual(plan.parts);
    expect(twisted.fullAnswer).toBe(plan.fullAnswer);
    for (const part of plan.parts) expect(twisted.bank).toContain(part);
    for (const decoy of decoys) {
      expect(twisted.bank).toContain(decoy);
      expect(twisted.parts).not.toContain(decoy);
    }
    // Input plan untouched (pure attach).
    expect(plan.bank).not.toContain(decoys[0]);
    expect(plan.modifiers).toBeUndefined();
  });

  it('shielded demands the condition tile first, statement stays true', () => {
    const plan = buildFlashPlan(ruleById('tan'), 0, guardian, 'shield');
    expect(plan.conditionTile).toBe('\\cos x\\ne 0');
    const order = shieldedProductionOrder(plan);
    expect(order[0]).toBe(plan.parts.length - 1); // condition part first
    expect([...order].sort((a, b) => a - b))
      .toEqual(plan.parts.map((_, i) => i));
    const twisted = applyModifiersToPlan(
      plan, [MODIFIER_BY_ID['shielded-condition']], { seedKey: 'shield' });
    expect(twisted.productionOrder).toEqual(order);
    const shieldOrderTiles = order.map((i) => plan.parts[i] as string);
    expect(checkModifiedProduction(twisted, shieldOrderTiles)).toBe(true);
    // Canonical order is not the casting order under the shield.
    expect(checkModifiedProduction(twisted, [...plan.parts])).toBe(false);
    // But the written statement itself is unchanged and correct.
    expect(twisted.fullAnswer).toContain(',\\quad \\cos x\\ne 0');
    // Shielded on a condition-less plan is dropped, not faked.
    const noCondition = buildFlashPlan(ruleById('sin'), 0, bandit, 'x');
    const dropped = applyModifiersToPlan(
      noCondition, [MODIFIER_BY_ID['shielded-condition']]);
    expect(dropped.modifiers).toBeUndefined();
  });

  it('tile-thief steals a needed tile; splitter partitions production', () => {
    const plan = buildFlashPlan(ruleById('product'), 0, bandit, 'thief');
    expect(plan.parts.length).toBeGreaterThanOrEqual(2);
    const stolen = stolenTileIndexFor(plan, 'thief');
    expect(stolen).not.toBeNull();
    expect(stolen).toBe(stolenTileIndexFor(plan, 'thief'));
    expect(plan.prefilledIndices).not.toContain(stolen);
    const twisted = applyModifiersToPlan(
      plan, [MODIFIER_BY_ID['tile-thief'], MODIFIER_BY_ID.splitter],
      { seedKey: 'thief' });
    expect(twisted.stolenTileIndex).toBe(stolen);
    expect(twisted.splitRounds).toHaveLength(2);
    const flat = (twisted.splitRounds ?? []).flat();
    expect([...flat].sort((a, b) => a - b))
      .toEqual(plan.parts.map((_, i) => i));
    expect(splitProductionRounds(plan)).toEqual(twisted.splitRounds);
    // Final exact production still checks out once the tile returns.
    expect(checkModifiedProduction(twisted, [...plan.parts])).toBe(true);
  });

  it('timer curse, flash scaling, pressure and bonuses are exact', () => {
    const curse = MODIFIER_BY_ID['timer-curse'];
    expect(modifierTimerSec(40, [curse])).toBe(30);
    expect(modifierTimerSec(35, [curse])).toBe(27);
    expect(modifierTimerSec(0, [curse])).toBe(60);
    expect(modifierTimerSec(10, [curse])).toBe(15); // floor
    expect(modifierTimerSec(40, [])).toBe(40);
    expect(curse.secondsPerCorrectTile).toBe(3);

    const combo = MODIFIER_BY_ID['combo-chain'];
    expect(modifierFlashMs(1000, [combo], 0)).toBe(1000);
    expect(modifierFlashMs(1000, [combo], 1)).toBe(850);
    expect(modifierFlashMs(1000, [combo], 2)).toBe(723);
    expect(modifierFlashMs(500, [combo], 5)).toBe(450); // a11y floor
    expect(modifierFlashRounds(2, [MODIFIER_BY_ID.splitter])).toBe(3);
    expect(modifierFlashRounds(2, [combo])).toBe(2);

    // Hazard/stalker pressure: correct pushes back, wrong advances.
    expect(pressureAfterTile(2, true)).toBe(1);
    expect(pressureAfterTile(2, false)).toBe(3);
    expect(pressureAfterTile(0, true)).toBe(0);
    expect(pressureAfterTile(5, false)).toBe(5);

    expect(modifierRewardBonus([combo, curse]))
      .toEqual({ insight: 22, tokens: 11 });
    expect(modifierRewardBonus([])).toEqual({ insight: 0, tokens: 0 });
  });

  it('selectModifiersForPlan derives context from plan + type', () => {
    const plan = buildFlashPlan(ruleById('tan'), 0, guardian, 'plan-seed');
    const a = selectModifiersForPlan(plan, guardian, 'plan-seed', 3,
      { isNight: true });
    const b = selectModifiersForPlan(plan, guardian, 'plan-seed', 3,
      { isNight: true });
    expect(a.map((m) => m.id)).toEqual(b.map((m) => m.id));
    expect(a).toHaveLength(2);
    expect(selectModifiersForPlan(plan, guardian, 'plan-seed', 3,
      { firstEver: true })).toEqual([]);
    // Every selected modifier can actually stage on this plan.
    const twisted = applyModifiersToPlan(plan, a, { seedKey: 'plan-seed' });
    expect(twisted.modifiers?.map((m) => m.id))
      .toEqual(a.map((m) => m.id));
  });
});
