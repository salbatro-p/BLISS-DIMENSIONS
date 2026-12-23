import { describe, expect, it } from 'vitest';
import {
  BUILD_CATEGORY, bagCategoryForShop, captureReadout, centreBandWinner,
  hudFaded, slotState, sortUnlocks,
} from '../uiGrammar';
import { CAPTURE_THRESHOLD } from '../world';

const rules = [
  { id: 'a', fraction: 1, mastered: true },
  { id: 'b', fraction: 0.2, mastered: false },
  { id: 'c', fraction: 0, mastered: false },
  { id: 'd', fraction: 0.9, mastered: true },
];

describe('centre band queue (one element, never a stack)', () => {
  it('challenge beats toast beats objective (the old same-slot bug)', () => {
    expect(centreBandWinner({
      challenge: true, capture: true, toast: true, objective: true,
    })).toBe('challenge');
    expect(centreBandWinner({
      challenge: false, capture: false, toast: true, objective: true,
    })).toBe('toast');
    expect(centreBandWinner({
      challenge: false, capture: false, toast: false, objective: true,
    })).toBe('objective');
    expect(centreBandWinner({
      challenge: false, capture: false, toast: false, objective: false,
    })).toBe('none');
  });
  it('capture readout beats toast/objective but not a live challenge', () => {
    expect(centreBandWinner({
      challenge: false, capture: true, toast: true, objective: true,
    })).toBe('capture');
  });
});

describe('deterministic capture readout (honest mastery %, no RNG)', () => {
  it('0 mastery = 0%, threshold = exactly 100% and ready', () => {
    const zero = captureReadout({
      avg: 0, rules, teamSize: 1, teamSlots: 3,
    });
    expect(zero.pct).toBe(0);
    expect(zero.ready).toBe(false);
    expect(zero.route).toBeNull();
    const full = captureReadout({
      avg: CAPTURE_THRESHOLD, rules, teamSize: 1, teamSlots: 3,
    });
    expect(full.pct).toBe(100);
    expect(full.ready).toBe(true);
    expect(full.route).toBe(1); // joins team slot index 1
  });
  it('half the law earned shows ~50%, never a fake probability', () => {
    const half = captureReadout({
      avg: CAPTURE_THRESHOLD / 2, rules, teamSize: 0, teamSlots: 3,
    });
    expect(half.pct).toBe(50);
    expect(half.ready).toBe(false);
  });
  it('missing rules are weakest-first; shakes rehearse mastered only', () => {
    const r = captureReadout({
      avg: 0.05, rules, teamSize: 0, teamSlots: 3,
    });
    expect(r.missingRuleIds).toEqual(['c', 'b']);
    expect(r.shakeRuleIds).toEqual(['a', 'd']);
    expect(r.masteredCount).toBe(2);
    expect(r.totalRules).toBe(4);
  });
  it('full team routes to base, not a silent vanish', () => {
    const r = captureReadout({
      avg: 1, rules, teamSize: 3, teamSlots: 3,
    });
    expect(r.route).toBe('base');
    expect(r.pct).toBe(100);
  });
  it('avg beyond threshold never exceeds 100%', () => {
    expect(captureReadout({
      avg: 5, rules, teamSize: 0, teamSlots: 3,
    }).pct).toBe(100);
  });
});

describe('HUD auto-hide', () => {
  it('fades after 4s at rest in auto/minimal, never when always', () => {
    expect(hudFaded({
      mode: 'auto', msSinceChange: 3999, danger: false,
      overlayOpen: false,
    })).toBe(false);
    expect(hudFaded({
      mode: 'auto', msSinceChange: 4000, danger: false,
      overlayOpen: false,
    })).toBe(true);
    expect(hudFaded({
      mode: 'minimal', msSinceChange: 9000, danger: false,
      overlayOpen: false,
    })).toBe(true);
    expect(hudFaded({
      mode: 'always', msSinceChange: 9000, danger: false,
      overlayOpen: false,
    })).toBe(false);
  });
  it('danger and overlays always wake the HUD', () => {
    expect(hudFaded({
      mode: 'auto', msSinceChange: 9000, danger: true,
      overlayOpen: false,
    })).toBe(false);
    expect(hudFaded({
      mode: 'minimal', msSinceChange: 9000, danger: false,
      overlayOpen: true,
    })).toBe(false);
  });
});

describe('party slot state vocabulary', () => {
  const base = { summonedId: null, faintedId: null };
  it('empty / capsule / out / fainted / sleep / work', () => {
    expect(slotState({ ...base, id: null })).toBe('empty');
    expect(slotState({ ...base, id: 'x' })).toBe('capsule');
    expect(slotState({ ...base, id: 'x', summonedId: 'x' })).toBe('out');
    expect(slotState({
      ...base, id: 'x', summonedId: 'x', faintedId: 'x',
    })).toBe('fainted');
    expect(slotState({
      ...base, id: 'x', vitality: 'sleeping',
    })).toBe('sleep');
    expect(slotState({
      ...base, id: 'x', worldState: 'work',
    })).toBe('work');
  });
});

describe('bag + build categories', () => {
  it('shop kinds map to bag shelves', () => {
    expect(bagCategoryForShop('mount')).toBe('mount');
    expect(bagCategoryForShop('vehicle')).toBe('mount');
    expect(bagCategoryForShop('ship')).toBe('ship');
    expect(bagCategoryForShop('gear')).toBe('gear');
    expect(bagCategoryForShop('cosmetic')).toBe('cosmetic');
  });
  it('every building has a crafting category', () => {
    expect(Object.keys(BUILD_CATEGORY).sort()).toEqual(
      ['campfire', 'gate', 'house', 'museum', 'station']);
  });
  it('unlock ladder puts locked gates before done proof', () => {
    const sorted = sortUnlocks([
      { icon: 'a', nameTr: '', nameAr: '', gateTr: '', gateAr: '',
        done: true },
      { icon: 'b', nameTr: '', nameAr: '', gateTr: '', gateAr: '',
        done: false },
    ]);
    expect(sorted[0]?.icon).toBe('b');
  });
});
