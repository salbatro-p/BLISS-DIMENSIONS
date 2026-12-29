import { describe, expect, it } from 'vitest';
import { WorldPhysics } from '../physics';

describe('Rapier character controller (v2.2)', () => {
  it('blocks and slides against a static tree collider', async () => {
    const physics = new WorldPhysics();
    await physics.init();
    expect(physics.ready).toBe(true);
    // Tree trunk collider at origin.
    physics.addStaticColliders([
      { x: 0, y: 2.2, z: 0, r: 0.42, halfHeight: 2.2 },
    ]);
    // Walk straight into it from z=2: movement must be cut short.
    const into = physics.move({ x: 0, y: 0, z: 2 }, 0, -1.6, true);
    expect(into.hit).toBe(true);
    expect(Math.abs(into.z)).toBeLessThan(1.6);
    // Diagonal move slides: x component survives.
    const slide = physics.move({ x: 0, y: 0, z: 1.1 }, 0.8, -0.8, true);
    expect(slide.x).toBeGreaterThan(0.3);
    // Identity when caller disables collision (fallback path).
    const free = physics.move({ x: 0, y: 0, z: 2 }, 0, -1.6, false);
    expect(free).toEqual({ x: 0, y: 0, z: -1.6, hit: false, grounded: false });
    physics.dispose();
  }, 30_000);
});

import {
  LAYER, interactionGroups, pushOutOfCircles, segmentCircleHit,
} from '../physics';

describe('rigidbody v2.6 (profiles, fixed step, analytic agents)', () => {
  it('swim and boat capsules collide (no ghosting), radii differ', async () => {
    const physics = new WorldPhysics();
    await physics.init();
    physics.addStaticColliders([
      { x: 0, y: 2.2, z: 0, r: 0.42, halfHeight: 2.2 },
    ]);
    physics.setCapsuleProfile('swim');
    expect(physics.capsuleProfile).toBe('swim');
    const swim = physics.move({ x: 0, y: 0, z: 2 }, 0, -1.6, true);
    expect(swim.hit).toBe(true);
    expect(Math.abs(swim.z)).toBeLessThan(1.6);
    physics.setCapsuleProfile('boat-galleon');
    const boat = physics.move({ x: 0, y: 0, z: 4 }, 0, -2.2, true);
    expect(boat.hit).toBe(true);
    // Galleon radius 2.4 stops far earlier than foot 0.34.
    physics.setCapsuleProfile('foot');
    const foot = physics.move({ x: 0, y: 0, z: 4 }, 0, -2.2, true);
    expect(Math.abs(foot.z)).toBeGreaterThan(Math.abs(boat.z));
    physics.dispose();
  }, 30_000);
  it('fixed-step subdivision: dragon-speed move cannot tunnel', async () => {
    const physics = new WorldPhysics();
    await physics.init();
    physics.addStaticColliders([
      { x: 0, y: 2.2, z: 0, r: 0.42, halfHeight: 2.2 },
    ]);
    // 19 m/s at dt=0.05 => 0.95m in one frame, through the trunk
    // if unsubdivided.
    const r = physics.move({ x: 0, y: 0, z: 1.4 }, 0, -0.95, true,
      0, 0.05);
    expect(physics.lastSubsteps).toBeGreaterThanOrEqual(3);
    expect(r.hit).toBe(true);
    expect(1.4 + r.z).toBeGreaterThan(0.4); // stopped before trunk
    physics.dispose();
  }, 30_000);
  it('layers/groups pack membership+filter; sensors excluded', () => {
    const g = interactionGroups(LAYER.HERO, LAYER.WORLD_STATIC);
    expect(g >>> 16).toBe(LAYER.HERO); // membership high bits
    expect(g & 0xffff).toBe(LAYER.WORLD_STATIC); // filter low
  });
  it('analytic circles: agents/companions pushed out of buildings', () => {
    const circles = [{ x: 0, z: 0, r: 2, topY: 4 }];
    const out = pushOutOfCircles(1, 0, 0.45, circles);
    expect(Math.hypot(out.x, out.z)).toBeGreaterThanOrEqual(2.45 - 1e-6);
    const free = pushOutOfCircles(5, 0, 0.45, circles);
    expect(free).toEqual({ x: 5, z: 0 });
  });
  it('capture-sphere CCD: swept segment vs obstacle circle', () => {
    const circles = [{ x: 0, z: 0, r: 0.42, topY: 4.4 }];
    const hit = segmentCircleHit(-3, 0, 3, 0, 0.2, () => 1, circles);
    expect(hit).not.toBeNull();
    expect(hit!).toBeGreaterThan(0);
    expect(hit!).toBeLessThan(1);
    // Over the top: no hit. Beside: no hit.
    expect(segmentCircleHit(-3, 0, 3, 0, 0.2, () => 6, circles))
      .toBeNull();
    expect(segmentCircleHit(-3, 3, 3, 3, 0.2, () => 1, circles))
      .toBeNull();
  });
});
