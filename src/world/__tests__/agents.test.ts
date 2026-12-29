import { describe, expect, it } from 'vitest';
import {
  EnemyAgents, MAX_AGENTS, alertFromMeter, canSeeHero,
  difficultyScaleAt, inAttackArc, isNight, noiseRadiusFor,
  shieldBlocksHit, visionRangeFor, type HeroSense,
} from '../agents';
import { CLIMB_GRADIENT, TerrainField } from '../terrain';

const heroAt = (x: number, z: number, over: Partial<HeroSense> = {}): HeroSense => ({
  x, y: 7.2, z, heading: Math.PI, speed: 0, crouching: false,
  state: 'idle', frozen: false, iframes: false, ...over,
});

function makeSystem() {
  const terrain = new TerrainField();
  const events: string[] = [];
  const damage: { amount: number; kind: string }[] = [];
  const thief: boolean[] = [];
  const sys = new EnemyAgents(terrain, {
    damageHero: (amount, kind) => {
      damage.push({ amount, kind });
      return true;
    },
    onEvent: (kind) => events.push(kind),
    onThief: (stole) => thief.push(stole),
  });
  return { terrain, sys, events, damage, thief };
}

function simulate(
  sys: EnemyAgents, hero: HeroSense, seconds: number, timeOfDay = 0.5,
) {
  const dt = 0.05;
  for (let t = 0; t < seconds; t += dt) sys.update(dt, hero, timeOfDay);
}

describe('terrain gradient (climb)', () => {
  it('points uphill and real cliffs exceed the climb gradient', () => {
    const t = new TerrainField();
    let cliffs = 0;
    let checked = 0;
    for (let x = -320; x <= 320; x += 7) {
      for (let z = -320; z <= 320; z += 7) {
        const g = t.gradientAt(x, z);
        if (g.magnitude > CLIMB_GRADIENT) cliffs++;
        if (g.magnitude > 0.25) {
          checked++;
          const ux = g.gx / g.magnitude;
          const uz = g.gz / g.magnitude;
          expect(t.heightAt(x + ux * 1.5, z + uz * 1.5))
            .toBeGreaterThan(t.heightAt(x - ux * 1.5, z - uz * 1.5));
        }
      }
    }
    expect(cliffs).toBeGreaterThan(10);
    expect(checked).toBeGreaterThan(50);
    // Base pad is walkable-flat.
    expect(t.gradientAt(0, 9).magnitude).toBeLessThan(0.2);
  });
});

describe('agent perception helpers', () => {
  it('crouch shrinks vision, night helps horror', () => {
    expect(visionRangeFor('stalker', true, false))
      .toBeLessThan(visionRangeFor('stalker', false, false) * 0.5);
    expect(visionRangeFor('horror', false, true))
      .toBeGreaterThan(visionRangeFor('horror', false, false));
    expect(visionRangeFor('brute', false, true))
      .toBeLessThan(visionRangeFor('brute', false, false));
  });

  it('vision cone: behind is invisible, crouch point-blank shrinks', () => {
    const base = {
      agentX: 0, agentZ: 0, agentHeading: 0, // facing +Z
      range: 25, crouching: false,
    };
    expect(canSeeHero({ ...base, heroX: 0, heroZ: 12 })).toBe(true);
    expect(canSeeHero({ ...base, heroX: 0, heroZ: -12 })).toBe(false);
    expect(canSeeHero({ ...base, heroX: 12, heroZ: 1 })).toBe(false);
    expect(canSeeHero({ ...base, heroX: 0, heroZ: 30 })).toBe(false);
    expect(canSeeHero({ ...base, heroX: 0, heroZ: -3 })).toBe(true);
    expect(canSeeHero({
      ...base, heroX: 0, heroZ: -3, crouching: true,
    })).toBe(false);
  });

  it('noise: sprint is loud, crouch is quiet', () => {
    expect(noiseRadiusFor('run', 8)).toBeGreaterThan(15);
    expect(noiseRadiusFor('crouch', 2)).toBeLessThan(4);
    expect(noiseRadiusFor('walk', 4)).toBeGreaterThan(noiseRadiusFor('crouch', 2));
    expect(noiseRadiusFor('swim', 3)).toBeGreaterThan(6);
  });

  it('alert levels, night, difficulty scaling', () => {
    expect(alertFromMeter(0)).toBe(0);
    expect(alertFromMeter(0.5)).toBe(1);
    expect(alertFromMeter(1)).toBe(2);
    expect(isNight(0)).toBe(true);
    expect(isNight(0.5)).toBe(false);
    expect(difficultyScaleAt(290, 0)).toBeGreaterThan(difficultyScaleAt(20, 0));
    expect(difficultyScaleAt(20, 0)).toBeGreaterThanOrEqual(1);
  });

  it('melee arc + shield rules', () => {
    expect(inAttackArc({
      fromX: 0, fromZ: 0, heading: 0, toX: 0, toZ: 2,
      range: 2.7, arcRad: 1.9,
    })).toBe(true);
    expect(inAttackArc({
      fromX: 0, fromZ: 0, heading: 0, toX: 0, toZ: -2,
      range: 2.7, arcRad: 1.9,
    })).toBe(false);
    const shield = {
      agentHeading: Math.PI, agentX: 0, agentZ: 14,
      shieldBroken: false, dodgeThrough: false,
    };
    // Hero in front (south of agent facing -Z): blocked.
    expect(shieldBlocksHit({ ...shield, heroX: 0, heroZ: 11 })).toBe(true);
    // Hero behind: not blocked. Dodge-through: not blocked.
    expect(shieldBlocksHit({ ...shield, heroX: 0, heroZ: 17 })).toBe(false);
    expect(shieldBlocksHit({
      ...shield, heroX: 0, heroZ: 11, dodgeThrough: true,
    })).toBe(false);
  });
});

describe('living agents (behaviour tree)', () => {
  it('sees, alerts, chases and lands a telegraphed attack', () => {
    const { sys, events, damage } = makeSystem();
    sys.spawnAt('brute', 0, 21);
    const hero = heroAt(0, 9);
    simulate(sys, hero, 6);
    expect(events).toContain('alert');
    expect(events).toContain('chase');
    expect(events).toContain('attack');
    expect(damage.length).toBeGreaterThan(0);
    expect(damage[0]?.kind).toBe('brute');
    expect(sys.alertLevel()).toBe(2);
    expect(sys.nearestDist(0, 9)).toBeLessThan(4);
    sys.dispose();
  });

  it('crouching hero behind a stalker stays unnoticed', () => {
    const { sys, events } = makeSystem();
    const a = sys.spawnAt('stalker', 0, 30);
    expect(a).not.toBeNull();
    // Face the agent away from the hero (north), hero crouches south.
    if (a) a.heading = 0;
    simulate(sys, heroAt(0, 21, {
      crouching: true, state: 'crouch', speed: 1.5,
    }), 3);
    expect(events).not.toContain('alert');
    expect(sys.alertLevel()).toBeLessThan(2);
    sys.dispose();
  });

  it('sprinting is heard even from behind', () => {
    const { sys } = makeSystem();
    const a = sys.spawnAt('stalker', 0, 30);
    if (a) a.heading = 0;
    simulate(sys, heroAt(0, 19, { state: 'run', speed: 8.4 }), 2.5);
    expect(sys.alertLevel()).toBeGreaterThanOrEqual(1);
    sys.dispose();
  });

  it('attack() staggers; low-hp stalker flees', () => {
    const { sys, events } = makeSystem();
    sys.spawnAt('stalker', 0, 12);
    // Hero at (0,9) facing +Z toward the agent.
    const hits = sys.hitArc(0, 9.5, 0, 2.7, 1.9, 40);
    expect(hits).toBe(1);
    expect(events).toContain('stagger');
    simulate(sys, heroAt(0, 9), 3);
    expect(events).toContain('flee');
    sys.dispose();
  });

  it('shielded blocks frontal hits, breaks from behind', () => {
    const { sys } = makeSystem();
    const a = sys.spawnAt('shielded', 0, 14);
    const hp0 = a?.hp ?? 0;
    expect(sys.hitArc(0, 11.5, 0, 2.7, 1.9, 26)).toBe(0);
    expect(a?.hp).toBe(hp0);
    expect(sys.hitArc(0, 16.5, Math.PI, 2.7, 1.9, 26)).toBe(1);
    expect(a?.hp).toBeLessThan(hp0);
    expect(a?.shieldBroken).toBe(true);
    sys.dispose();
  });

  it('splitter splits into two minions on stagger', () => {
    const { sys } = makeSystem();
    sys.spawnAt('splitter', 0, 12);
    expect(sys.count).toBe(1);
    sys.hitArc(0, 9.5, 0, 2.7, 1.9, 10);
    expect(sys.count).toBe(3);
    sys.dispose();
  });

  it('thief steals a tile, flees, drops it when caught', () => {
    const { sys, thief, damage } = makeSystem();
    const a = sys.spawnAt('thief', 0, 11.2);
    simulate(sys, heroAt(0, 9), 4);
    expect(thief).toContain(true);
    expect(damage).toHaveLength(0); // steals, never damages
    // Catch it: swing right at its current position.
    const hits = sys.hitArc((a?.x ?? 0), (a?.z ?? 0) - 1.2, 0, 2.7, 1.9, 5);
    expect(hits).toBe(1);
    expect(thief).toContain(false); // tile dropped
    sys.dispose();
  });

  it('summoned starter companion kills a minion unaided (v3.7)', () => {
    const { sys } = makeSystem();
    const a = sys.spawnAt('minion', 0, 15);
    if (a) a.meter = 1;
    const profile = { job: 'gather' as const, stage: 1, bond: 0 };
    let killed = false; let hits = 0;
    for (let i = 0; i < 8 && !killed; i++) {
      const hit = sys.companionAutoTick(1.6, profile, 0, 9, 2, 9);
      if (hit) { hits++; killed = hit.killed;
        expect(hit.damage).toBeGreaterThanOrEqual(9); }
    }
    expect(killed).toBe(true);
    expect(hits).toBeLessThanOrEqual(3);
    sys.dispose();
  });

  it('companion breaks shield then finishes shielded enemy', () => {
    const { sys } = makeSystem();
    const a = sys.spawnAt('thief', 0, 15);
    if (a) a.meter = 1;
    const profile = { job: 'gather' as const, stage: 1, bond: 0 };
    let broke = false; let killed = false;
    for (let i = 0; i < 8 && !killed; i++) {
      const hit = sys.companionAutoTick(1.6, profile, 0, 9, 2, 9);
      if (hit) { broke = broke || hit.shieldBroke; killed = hit.killed; }
    }
    expect(broke).toBe(true);
    expect(killed).toBe(true);
    sys.dispose();
  });

  it('caps active agents and horror stalks at night', () => {
    const { sys, events } = makeSystem();
    for (let i = 0; i < 16; i++) sys.spawnAt('minion', i * 3, 60);
    expect(sys.count).toBe(MAX_AGENTS);
    sys.clearAll();
    expect(sys.count).toBe(0);
    simulate(sys, heroAt(0, 9), 24, 0.0); // deep night
    expect(events).toContain('horror');
    sys.dispose();
  });
});
