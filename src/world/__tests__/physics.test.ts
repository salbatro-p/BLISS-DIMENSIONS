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
    // No collision when caller disables it (sailing).
    const free = physics.move({ x: 0, y: 0, z: 2 }, 0, -1.6, false);
    expect(free).toEqual({ x: 0, z: -1.6, hit: false });
    physics.dispose();
  }, 30_000);
});
