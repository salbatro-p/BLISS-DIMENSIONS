import { describe, expect, it } from 'vitest';
import {
  RINGS, clampToUnlocked, currentRing, effectivePassed,
  isBeyondUnlocked, ringGateRuleIds, territoryName, unlockedRadius,
} from '../rings';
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
    expect(effectivePassed(0, {}, [])).toBe(0);
    expect(effectivePassed(0, {}, [1, 2, 3])).toBeGreaterThan(0);
  });
});
