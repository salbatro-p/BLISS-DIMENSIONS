import { describe, expect, it } from 'vitest';
import {
  ENCOUNTER_BY_ID, ENCOUNTER_TYPES, buildFlashPlan, checkProduction,
  directorAllows, encounterSites, flashRoundsFor, fragmentTile,
  nearestSite, pickEncounterRules, resolveEncounter, travelAmbush,
  freshLedger,
} from '../encounters';
import {
  SHOP_ITEMS, buyCheck, buyItem, equipItem, freshEconomy, ownsShip,
  shipSpeed,
} from '../economy';
import { RULES } from '../rules';
import { isProductionEvent } from '../world';

describe('encounter catalogue', () => {
  it('has 12 playable types with distinct mechanics and stakes', () => {
    expect(ENCOUNTER_TYPES).toHaveLength(12);
    const ids = ENCOUNTER_TYPES.map((e) => e.id);
    expect(new Set(ids).size).toBe(12);
    for (const id of [
      'bandit-ambush', 'merchant-caravan', 'shrine-echoes',
      'storm-shelter', 'herd-stampede', 'ruins-guardian',
      'festival-lanterns', 'rival-duel', 'lost-traveler',
      'mimic-chest', 'night-wolves', 'wandering-sage',
    ]) expect(ids).toContain(id);
    // Bandits: the owner's exact design — parts flash repeatedly,
    // stakes stolen, recoverable.
    const bandit = ENCOUNTER_BY_ID['bandit-ambush'];
    expect(bandit.flashMode).toBe('parts');
    expect(bandit.flashRounds).toBeGreaterThanOrEqual(2);
    expect(bandit.stakeInsight).toBeGreaterThan(0);
    expect(bandit.recoversStolen).toBe(true);
    expect(bandit.figureKeys.length).toBe(3);
    // Distinct mechanics across the catalogue.
    expect(new Set(ENCOUNTER_TYPES.map((e) => e.flashMode)).size)
      .toBeGreaterThanOrEqual(4);
    expect(ENCOUNTER_TYPES.some((e) => e.timerSec > 0)).toBe(true);
    expect(ENCOUNTER_TYPES.some((e) => e.conditionTile)).toBe(true);
    expect(ENCOUNTER_TYPES.some((e) => e.nearMissBank)).toBe(true);
    expect(ENCOUNTER_TYPES.some((e) => e.prefilled > 0)).toBe(true);
    expect(ENCOUNTER_TYPES.some((e) => e.ruleCount > 1)).toBe(true);
    for (const enc of ENCOUNTER_TYPES) {
      expect(enc.nameTr.length).toBeGreaterThan(2);
      expect(enc.nameAr.length).toBeGreaterThan(2);
      expect(enc.demandTr.length).toBeGreaterThan(5);
      expect(enc.demandAr.length).toBeGreaterThan(5);
    }
  });
});

describe('flash sequence partition', () => {
  it('parts partition the full answer exactly for every rule', () => {
    for (const type of ENCOUNTER_TYPES) {
      for (const rule of RULES) {
        for (let i = 0; i < rule.instances.length; i++) {
          const plan = buildFlashPlan(rule, i, type, 'test');
          expect(plan.parts.join('')).toBe(plan.fullAnswer);
          expect(plan.parts.length).toBeGreaterThanOrEqual(1);
          for (const part of plan.parts) {
            expect(plan.bank).toContain(part);
          }
          expect(checkProduction(plan, [...plan.parts])).toBe(true);
          expect(checkProduction(plan, [...plan.parts].reverse()))
            .toBe(plan.parts.length <= 1
              || plan.parts.join() === [...plan.parts].reverse().join());
        }
      }
    }
  });

  it('fragments a single tile with exact concatenation', () => {
    for (const tex of ['5x^4', '\\frac{1}{2\\sqrt{x}}', 'e^x', '-\\sin x']) {
      expect(fragmentTile(tex).join('')).toBe(tex);
    }
  });

  it('condition encounters append the condition tile', () => {
    const guardian = ENCOUNTER_BY_ID['ruins-guardian'];
    const integral = RULES.find((r) => r.family === 'integral');
    expect(integral).toBeDefined();
    if (!integral) return;
    const plan = buildFlashPlan(integral, 0, guardian, 'test');
    expect(plan.conditionTile).toBe('+C');
    expect(plan.fullAnswer).toContain('+C');
  });

  it('zero-knowledge and first-ever get extra flash rounds', () => {
    const bandit = ENCOUNTER_BY_ID['bandit-ambush'];
    expect(flashRoundsFor(bandit, {}, 'power', true))
      .toBe(bandit.flashRounds + 2);
    const seen = {
      power: {
        scaffold: 1 as const, correctSessions: [], dueAt: 0,
        intervalDays: 1, casts: 3, correctCasts: 2, lapses: 1,
        mechanics: [], nearMiss: false, condition: false, bestMs: 0,
      },
    };
    expect(flashRoundsFor(bandit, seen, 'power', false))
      .toBe(bandit.flashRounds);
  });

  it('director picks due/weakest rules first', () => {
    const now = Date.now();
    const progress = {
      sin: {
        scaffold: 1 as const, correctSessions: [], dueAt: now - 1000,
        intervalDays: 1, casts: 5, correctCasts: 1, lapses: 4,
        mechanics: [], nearMiss: false, condition: false, bestMs: 0,
      },
    };
    const picked = pickEncounterRules(progress, 2, 'seed', now);
    expect(picked[0]?.id).toBe('sin');
    expect(picked).toHaveLength(2);
  });
});

describe('stakes, loss and recovery', () => {
  const bandit = ENCOUNTER_BY_ID['bandit-ambush'];
  const wallet = { insight: 100, tokens: 50, materials: { ember: 3 } };

  it('first ambush is gentle: failure loses nothing', () => {
    const out = resolveEncounter(
      freshLedger(), bandit, false, wallet, 'ember', 1000);
    expect(out.insightDelta).toBe(0);
    expect(out.tokensDelta).toBe(0);
    expect(out.ledger.stolenInsight).toBe(0);
    expect(out.ledger.completed['bandit-ambush']).toBe(1);
  });

  it('later failure steals insight+tokens+materials into the pool', () => {
    const ledger = { ...freshLedger(), completed: { 'bandit-ambush': 1 } };
    const out = resolveEncounter(ledger, bandit, false, wallet, 'ember', 2000);
    expect(out.insightDelta).toBe(-bandit.stakeInsight);
    expect(out.tokensDelta).toBe(-12);
    expect(out.materialsDelta.ember).toBe(-1);
    expect(out.ledger.stolenInsight).toBe(bandit.stakeInsight);
    expect(out.ledger.stolenTokens).toBe(12);
    expect(out.ledger.stolenMaterials.ember).toBe(1);
  });

  it('loss is capped by the wallet — never negative, never debt', () => {
    const ledger = { ...freshLedger(), completed: { 'bandit-ambush': 2 } };
    const out = resolveEncounter(
      ledger, bandit, false,
      { insight: 4, tokens: 3, materials: {} }, 'ember', 3000);
    expect(out.insightDelta).toBe(-4);
    expect(out.tokensDelta).toBe(-3);
    expect(out.materialsDelta.ember).toBeUndefined();
  });

  it('revenge win returns the whole stolen pool plus reward', () => {
    const ledger = {
      ...freshLedger(),
      stolenInsight: 30, stolenTokens: 24,
      stolenMaterials: { ember: 2 },
      completed: { 'bandit-ambush': 2 },
    };
    const out = resolveEncounter(ledger, bandit, true, wallet, 'ember', 4000);
    expect(out.recoveredInsight).toBe(30);
    expect(out.insightDelta).toBe(bandit.rewardInsight + 30);
    expect(out.tokensDelta).toBe(10 + 24);
    expect(out.materialsDelta.ember).toBe(2);
    expect(out.ledger.stolenInsight).toBe(0);
    expect(out.ledger.stolenTokens).toBe(0);
  });
});

describe('director determinism and cooldowns', () => {
  it('sites are deterministic, cover all types, inside the big map', () => {
    const a = encounterSites();
    const b = encounterSites();
    expect(a).toEqual(b);
    expect(a).toHaveLength(24);
    expect(new Set(a.map((s) => s.typeId)).size).toBe(12);
    for (const site of a) {
      expect(Math.abs(site.x)).toBeLessThan(210);
      expect(Math.abs(site.z)).toBeLessThan(210);
      expect(Math.hypot(site.x, site.z)).toBeGreaterThan(45);
    }
    const first = a[0] as typeof a[number];
    expect(nearestSite(a, first.x, first.z)?.id).toBe(first.id);
    expect(nearestSite(a, 0, 0)).toBeNull();
  });

  it('cooldown blocks retrigger, then allows', () => {
    const ledger = {
      ...freshLedger(), lastAt: { 'bandit-ambush': 10_000 },
    };
    expect(directorAllows(ledger, 'bandit-ambush', 20_000)).toBe(false);
    expect(directorAllows(ledger, 'bandit-ambush', 200_000)).toBe(true);
    expect(directorAllows(ledger, 'mimic-chest', 20_000)).toBe(true);
  });

  it('travel ambush needs distance and is deterministic', () => {
    expect(travelAmbush(10, 0, false)).toBeNull();
    const a = travelAmbush(80, 3, false);
    expect(a).toBe(travelAmbush(80, 3, false));
    expect(a).not.toBeNull();
  });
});

describe('economy', () => {
  it('catalogue: mounts, ships, vehicles, cosmetics, gear, tiered prices', () => {
    const kinds = new Set(SHOP_ITEMS.map((i) => i.kind));
    expect(kinds).toEqual(new Set(
      ['mount', 'ship', 'vehicle', 'cosmetic', 'gear']));
    const ship = SHOP_ITEMS.find((i) => i.id === 'galleon');
    const pony = SHOP_ITEMS.find((i) => i.id === 'pony');
    expect(ship?.price ?? 0).toBeGreaterThan((pony?.price ?? 0) * 10);
    for (const item of SHOP_ITEMS) {
      expect(item.price).toBeGreaterThan(0);
      expect(item.nameTr.length).toBeGreaterThan(2);
      expect(item.nameAr.length).toBeGreaterThan(2);
    }
  });

  it('purchase validation: funds, level, gates, owned', () => {
    const poor = freshEconomy();
    expect(buyCheck(poor, 'pony', 5, 5)).toBe('tokens');
    const rich = { ...freshEconomy(), tokens: 5000 };
    expect(buyCheck(rich, 'dragon-mount', 1, 5)).toBe('level');
    expect(buyCheck(rich, 'dragon-mount', 9, 0)).toBe('gates');
    expect(buyCheck(rich, 'nope', 9, 9)).toBe('unknown');
    const bought = buyItem(rich, 'pony', 5, 5);
    expect(bought.ok).toBe(true);
    expect(bought.economy.tokens).toBe(5000 - 60);
    expect(bought.economy.owned).toContain('pony');
    expect(bought.economy.mountId).toBe('pony'); // auto-equip
    expect(buyCheck(bought.economy, 'pony', 5, 5)).toBe('owned');
    const failed = buyItem(poor, 'pony', 5, 5);
    expect(failed.ok).toBe(false);
    expect(failed.economy.tokens).toBe(0);
  });

  it('equip/unequip mounts and cosmetics; ship unlock state', () => {
    let eco = { ...freshEconomy(), tokens: 5000 };
    expect(ownsShip(eco)).toBe(false);
    expect(shipSpeed(eco)).toBe(0);
    eco = buyItem(eco, 'raft', 5, 5).economy;
    expect(ownsShip(eco)).toBe(true);
    expect(shipSpeed(eco)).toBeGreaterThan(1);
    eco = buyItem(eco, 'sailboat', 9, 9).economy;
    expect(shipSpeed(eco)).toBeGreaterThan(1.5);
    eco = buyItem(eco, 'hero-hat', 5, 5).economy;
    expect(eco.hat).toBe(true);
    eco = equipItem(eco, 'hero-hat');
    expect(eco.hat).toBe(false);
    eco = buyItem(eco, 'cape-red', 5, 5).economy;
    expect(eco.capeColor).toBe('#c0392b');
    eco = equipItem(eco, null);
    expect(eco.mountId).toBeNull();
    // Equipping something not owned is a no-op.
    expect(equipItem(eco, 'dragon-mount').mountId).toBeNull();
  });

  it('tokens earn only from production, never recognition', () => {
    expect(isProductionEvent(true, 0)).toBe(false); // recognition
    expect(isProductionEvent(true, 1)).toBe(true);
    expect(isProductionEvent(true, 3)).toBe(true);
    expect(isProductionEvent(false, 3)).toBe(false);
    expect(isProductionEvent(true, 2, 'campfire')).toBe(false);
    expect(isProductionEvent(true, 2, 'draft')).toBe(false);
  });
});
