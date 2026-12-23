import { describe, expect, it } from 'vitest';
import {
  EXEMPT_ZONES, RINGS, canTravelTo, clampTargetToTerritory,
  clampToUnlocked, commitTerritory, currentRing, derivedPassedFloor,
  effectivePassed, exemptZoneAt, isBeyondUnlocked, legaliseSpawn,
  ringGateRuleIds, territoryName, territoryVerdict, unlockedRadius,
  type TerritoryCtx,
} from '../rings';
import { GATE_SITE, REGIONS } from '../regions';
import { ISLAND, SEA_CHANNEL } from '../../world/terrain';
import { LESSONS } from '../lessons';

describe('concentric lesson rings (owner drawings)', () => {
  it('sequence: 1,2,review2,3,4,review4,5,6,review6,7,8,9,review9', () => {
    const seq = RINGS.slice(0, 13).map(
      (r) => `${r.kind === 'review' ? 'R' : 'L'}${r.lessonTo}`);
    expect(seq).toEqual(['L1', 'L2', 'R2', 'L3', 'L4', 'R4', 'L5',
      'L6', 'R6', 'L7', 'L8', 'L9', 'R9']);
  });
  it('covers all 77 lessons, radii strictly expand', () => {
    const lessons = RINGS.filter((r) => r.kind === 'lesson');
    expect(lessons.length).toBe(LESSONS.length);
    expect(lessons[lessons.length - 1]?.lessonTo).toBe(77);
    for (let i = 1; i < RINGS.length; i++) {
      expect((RINGS[i] as never as { radius: number }).radius)
        .toBeGreaterThan((RINGS[i - 1] as never as { radius: number }).radius);
    }
  });
  it('passing 1.L expands territory and renames it 2.L', () => {
    expect(currentRing(0)?.lessonTo).toBe(1);
    expect(territoryName(0, 'tr')).toContain('1.L');
    expect(unlockedRadius(1)).toBeGreaterThan(unlockedRadius(0));
    expect(territoryName(1, 'tr')).toContain('2.L');
    expect(territoryName(2, 'tr')).toContain('Tekrar');
    expect(territoryName(2, 'ar')).toContain('مراجعة');
  });
  it('wall: beyond unlocked clamped back inside', () => {
    expect(isBeyondUnlocked(500, 0, 0)).toBe(true);
    expect(isBeyondUnlocked(5, 5, 0)).toBe(false);
    const c = clampToUnlocked(500, 0, 0);
    expect(Math.hypot(c.x, c.z)).toBeLessThan(unlockedRadius(0));
  });
  it('gate tests are production rules; review is cumulative', () => {
    expect(ringGateRuleIds(0).length).toBeGreaterThan(0);
    const review = ringGateRuleIds(2);
    expect(review.length).toBeGreaterThan(0);
    expect(effectivePassed(0)).toBe(0);
    // v2.6: visited/mastery NEVER expand territory live again.
    expect(effectivePassed(3)).toBe(3);
    expect(effectivePassed(999)).toBe(RINGS.length);
    expect(effectivePassed(-5)).toBe(0);
  });
});


const CTX0: TerritoryCtx = {
  passed: 0, hasShip: false, seaGateOpen: false, gateEarned: false,
};

describe('territory law v2.6 (ring seal regression per escape route)', () => {
  it('authored zones pinned to terrain/regions sources', () => {
    expect(EXEMPT_ZONES.island.x).toBe(ISLAND.x);
    expect(EXEMPT_ZONES.island.z).toBe(ISLAND.z);
    expect(EXEMPT_ZONES.channel.x0).toBe(SEA_CHANNEL.x0);
    expect(EXEMPT_ZONES.channel.x1).toBe(SEA_CHANNEL.x1);
    expect(EXEMPT_ZONES.gate.x).toBe(GATE_SITE.x);
    expect(EXEMPT_ZONES.gate.z).toBe(GATE_SITE.z);
    const r14 = REGIONS.find((r) => r.n === 14)!;
    const r15 = REGIONS.find((r) => r.n === 15)!;
    expect(EXEMPT_ZONES.region14).toEqual(
      { x: r14.x, z: r14.z, radius: r14.radius });
    expect(EXEMPT_ZONES.region15).toEqual(
      { x: r15.x, z: r15.z, radius: r15.radius });
  });
  it('NW lake highway denied in every medium (swim/wade/mount/raft)', () => {
    // Verdict has no medium input: lake points beyond R41 denied.
    for (const [x, z] of [[-30, -40], [-41.1, -44.9], [-60, -52]] as const) {
      expect(territoryVerdict(x, z, CTX0)).toBe('denied');
      expect(canTravelTo(x, z, CTX0)).toBe(false);
    }
    // Inside-ring water stays legal.
    expect(territoryVerdict(-18, -30, CTX0)).toBe('legal');
    // Even with a ship, inland lake is not an exempt zone.
    expect(territoryVerdict(-41.1, -44.9,
      { ...CTX0, hasShip: true })).toBe('denied');
  });
  it('outer sea denied even with ship; bay/island need ship', () => {
    expect(territoryVerdict(-200, 200, { ...CTX0, hasShip: true }))
      .toBe('denied');
    expect(territoryVerdict(128, 238, CTX0)).toBe('denied');
    expect(territoryVerdict(128, 238, { ...CTX0, hasShip: true }))
      .toBe('exempt');
    expect(exemptZoneAt(128, 300)).toBe('bay');
    expect(territoryVerdict(128, 300, { ...CTX0, hasShip: true }))
      .toBe('exempt');
    // Bay shore (ellipse ~1.0) is denied: no dry beachhead.
    expect(territoryVerdict(128, 258 + 86, { ...CTX0, hasShip: true }))
      .toBe('denied');
  });
  it('channel/continent need sea gate; gate/14/15 need gateEarned', () => {
    expect(territoryVerdict(225, 0, CTX0)).toBe('denied');
    expect(territoryVerdict(259, 0, CTX0)).toBe('denied');
    const sea = { ...CTX0, seaGateOpen: true };
    expect(territoryVerdict(225, 0, sea)).toBe('exempt');
    expect(territoryVerdict(259, 0, sea)).toBe('exempt');
    expect(territoryVerdict(-40, 318, CTX0)).toBe('denied');
    expect(territoryVerdict(75, 185, CTX0)).toBe('denied');
    expect(territoryVerdict(-40, 279, CTX0)).toBe('denied');
    const gate = { ...CTX0, gateEarned: true };
    expect(territoryVerdict(-40, 318, gate)).toBe('exempt');
    expect(territoryVerdict(75, 185, gate)).toBe('exempt');
    expect(territoryVerdict(-40, 279, gate)).toBe('exempt');
  });
  it('visited floor: dedupe, one-time only, duplicates never inflate', () => {
    expect(derivedPassedFloor({}, [8, 8])).toBe(0);
    expect(derivedPassedFloor({}, [8, 7])).toBe(6);
    expect(derivedPassedFloor({}, [99, -1, 8])).toBe(0);
  });
  it('spawn legalisation: laundered spawns clamp or return to base', () => {
    const c = legaliseSpawn(500, 0, CTX0);
    expect(Math.hypot(c.x, c.z)).toBeLessThanOrEqual(
      unlockedRadius(0));
    expect(legaliseSpawn(128, 238, CTX0)).toEqual({ x: 0, z: 9 });
    expect(legaliseSpawn(259, 0, CTX0)).toEqual({ x: 0, z: 9 });
    expect(legaliseSpawn(-40, 318, CTX0)).toEqual({ x: 0, z: 9 });
    expect(legaliseSpawn(0, 9, CTX0)).toEqual({ x: 0, z: 9 });
    expect(legaliseSpawn(128, 238, { ...CTX0, hasShip: true }))
      .toEqual({ x: 128, z: 238 });
  });
  it('commit: radial slide preserves tangential motion at wall', () => {
    const R = unlockedRadius(0);
    // At NW boundary, propose further NW + tangential NE slide.
    const cur = { x: -R * 0.7, z: -R * 0.7 };
    const r = commitTerritory(cur.x, cur.z,
      cur.x - 2 + 1.5, cur.z - 2 - 1.5, CTX0);
    expect(r.denied).toBe(true);
    expect(Math.hypot(r.x, r.z)).toBeLessThanOrEqual(R);
    // Tangential component survived: moved along the wall.
    expect(Math.hypot(r.x - cur.x, r.z - cur.z)).toBeGreaterThan(0.5);
  });
  it('commit: knockback/dodge/glide/climb/mantle proposals stay in', () => {
    const R = unlockedRadius(0);
    for (const [dx, dz] of [[-9, -9], [12, 0], [0, -14], [-6, 11]] as const) {
      const r = commitTerritory(0, 9, dx * 6, 9 + dz * 6, CTX0);
      expect(Math.hypot(r.x, r.z)).toBeLessThanOrEqual(R);
    }
    // Mantle target legality is the same predicate.
    expect(canTravelTo(-60, -52, CTX0)).toBe(false);
  });
  it('commit: exempt edge slides, never radial yank; retreat only', () => {
    const ship = { ...CTX0, hasShip: true };
    const r = commitTerritory(128, 238, 128, 170, ship);
    expect(r.denied).toBe(true);
    expect(Math.hypot(r.x - 128, r.z - 238)).toBeLessThan(40);
    // Continent, gate re-closed: westbound retreat allowed,
    // eastbound deeper refused in place, no x=199 teleport.
    const west = commitTerritory(259, 0, 250, 0, CTX0);
    expect(west.x).toBe(250);
    const east = commitTerritory(259, 0, 270, 0, CTX0);
    expect(east.x).toBe(259);
    const chanWest = commitTerritory(225, 0, 215, 0, CTX0);
    expect(chanWest.x).toBe(215);
  });
  it('guidance clamp: ring targets clamp, unearned exempt = null', () => {
    const c = clampTargetToTerritory(-60, -52, CTX0);
    expect(c).not.toBeNull();
    expect(Math.hypot(c!.x, c!.z)).toBeLessThanOrEqual(
      unlockedRadius(0));
    expect(clampTargetToTerritory(128, 238, CTX0)).toBeNull();
    expect(clampTargetToTerritory(259, 0, CTX0)).toBeNull();
    expect(clampTargetToTerritory(0, 9, CTX0)).toEqual({ x: 0, z: 9 });
  });
  it('fast-travel points share the one predicate', () => {
    expect(canTravelTo(0, 9, CTX0)).toBe(true); // base
    expect(canTravelTo(128, 246, CTX0)).toBe(false); // island no ship
    expect(canTravelTo(128, 246, { ...CTX0, hasShip: true }))
      .toBe(true);
    expect(canTravelTo(259, 0, { ...CTX0, seaGateOpen: true }))
      .toBe(true);
    expect(canTravelTo(-40, 294, CTX0)).toBe(false); // gate unearned
    expect(canTravelTo(-40, 294, { ...CTX0, gateEarned: true }))
      .toBe(true);
  });
});
