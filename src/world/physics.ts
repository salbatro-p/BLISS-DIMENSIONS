/**
 * Physics (v2.2 Rapier character controller; v2.6 rigidbody pass,
 * docs/PLAN_v26_ui_swim_physics.md §4).
 *
 * Engine choice (audited 2026-12-22): @dimforge/rapier3d-compat
 * 0.21.0, Apache-2.0. Compat build inlines WASM as base64 (~4.2 MB
 * chunk, code-split via dynamic import) — reliable in the Capacitor
 * WebView offline. If Rapier fails to initialise, movement degrades
 * to identity and the analytic terrain keeps the world playable.
 *
 * Body inventory (deliberate hybrid, M12 budget):
 *  - Hero: ONE kinematic position-based body, capsule profile swaps
 *    by state (foot / swim / mount / dragon / boat tiers). Shape-cast
 *    controller = no tunnelling; displacement is subdivided into
 *    fixed 1/60 steps (<=0.35 m each) so behaviour is frame-rate
 *    independent, then world.step() runs AFTER the compute (v2.6
 *    order fix; the old step-before-compute advanced last frame's
 *    position through a dynamics-free world).
 *  - Statics: ~500 cylinder/cuboid colliders (trees, rocks, POIs,
 *    district gates, placements). Friction 0.8, restitution 0 —
 *    meaningful only once dynamic props exist; set now so the first
 *    prop does not inherit Rapier defaults blindly.
 *  - Agents/companions: NO Rapier bodies (20 controllers is the
 *    wrong spend). The static list is mirrored as analytic obstacle
 *    circles in a spatial hash; steering push-out uses them.
 *  - Capture/summon sphere: scripted arc, no dynamic body (capture
 *    flow is a later slice). Its flight is CCD-checked analytically
 *    segment-vs-circle so it cannot pass through a trunk/roof.
 *  - Props/projectiles: none exist. Projectiles, if ever added, are
 *    shape casts, never simulated fast small bodies on M12.
 * Sleep/damping/mass: no dynamic bodies exist, so those knobs are
 * honestly absent rather than cargo-culted. World gravity -9.81 and
 * solver iterations 4 (default) are pinned for the first dynamic
 * body; hero gravity stays analytic (17.5, game feel) in the engine.
 * Layers are defined now (below) so the first sensor/prop cannot
 * collide with everything by accident.
 */

export interface ColliderSpec {
  x: number; y: number; z: number;
  /** Cylinder radius (trees/rocks) or half-extents when box=true. */
  r: number;
  halfHeight: number;
  box?: [number, number, number];
  rotationY?: number;
}

/** Analytic obstacle circle mirrored from a static collider. */
export interface ObstacleCircle {
  x: number; z: number; r: number;
  /** Collider top (world Y): sphere CCD + jump-over checks. */
  topY: number;
}

// Collision layers (plan §4.3): membership high 16 bits, filter low.
export const LAYER = {
  WORLD_STATIC: 1 << 0,
  HERO: 1 << 1,
  MOUNT_BOAT: 1 << 2,
  AGENT_SENSOR: 1 << 3,
  PROP_DYNAMIC: 1 << 4,
  SPHERE: 1 << 5,
  TRIGGER: 1 << 6,
} as const;
export function interactionGroups(
  membership: number, filter: number,
): number {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

/** Hero capsule profiles by locomotion state (plan §4.4). */
export type CapsuleProfile =
  | 'foot' | 'swim' | 'mount' | 'mount-dragon'
  | 'boat-raft' | 'boat-sailboat' | 'boat-galleon';
const PROFILES: Record<CapsuleProfile, {
  halfHeight: number; radius: number; offsetY: number; layer: number;
}> = {
  foot: { halfHeight: 0.685, radius: 0.34, offsetY: 1.025, layer: LAYER.HERO },
  // Lowered so surface obstacles still block while swimming but
  // seabed rocks do not snag the capsule.
  swim: { halfHeight: 0.35, radius: 0.34, offsetY: 0.45, layer: LAYER.HERO },
  mount: { halfHeight: 0.55, radius: 0.55, offsetY: 0.9, layer: LAYER.MOUNT_BOAT },
  'mount-dragon': { halfHeight: 0.55, radius: 0.8, offsetY: 0.9, layer: LAYER.MOUNT_BOAT },
  'boat-raft': { halfHeight: 0.5, radius: 1.4, offsetY: 0.7, layer: LAYER.MOUNT_BOAT },
  'boat-sailboat': { halfHeight: 0.5, radius: 1.8, offsetY: 0.7, layer: LAYER.MOUNT_BOAT },
  'boat-galleon': { halfHeight: 0.5, radius: 2.4, offsetY: 0.7, layer: LAYER.MOUNT_BOAT },
};

export const FIXED_STEP = 1 / 60;
/** Max displacement per physics substep (no tunnelling budget). */
export const MAX_SUBSTEP_M = 0.35;

type Rapier = typeof import('@dimforge/rapier3d-compat');

const HASH_CELL = 8;

export class WorldPhysics {
  ready = false;
  failed = false;
  private R: Rapier | null = null;
  private world: InstanceType<Rapier['World']> | null = null;
  private controller: InstanceType<Rapier['KinematicCharacterController']> | null = null;
  private body: InstanceType<Rapier['RigidBody']> | null = null;
  private collider: InstanceType<Rapier['Collider']> | null = null;
  private placementColliders: InstanceType<Rapier['Collider']>[] = [];
  private pendingStatic: ColliderSpec[] = [];
  private pendingPlacements: ColliderSpec[] = [];
  private profile: CapsuleProfile = 'foot';
  /** Substeps used by the last move() (QA/perf dataset). */
  lastSubsteps = 0;
  // Analytic obstacle circles (agents/companions/sphere), hashed.
  private staticCircles: ObstacleCircle[] = [];
  private placementCircles: ObstacleCircle[] = [];
  private hash = new Map<string, ObstacleCircle[]>();

  /** Kick off lazy WASM init; safe to call once at engine start. */
  async init(): Promise<void> {
    try {
      const R = await import('@dimforge/rapier3d-compat');
      await R.init();
      this.R = R;
      this.world = new R.World({ x: 0, y: -9.81, z: 0 });
      this.world.timestep = FIXED_STEP;
      this.world.numSolverIterations = 4;
      const bodyDesc = R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(0, 4, 9);
      this.body = this.world.createRigidBody(bodyDesc);
      this.collider = this.createHeroCollider();
      this.controller = this.world.createCharacterController(0.03);
      this.controller.setUp({ x: 0, y: 1, z: 0 });
      this.controller.setMaxSlopeClimbAngle(0.555);
      this.controller.setMinSlopeSlideAngle(0.65);
      this.controller.enableAutostep(0.35, 0.25, true);
      this.controller.enableSnapToGround(0.35);
      this.controller.setApplyImpulsesToDynamicBodies(false);
      for (const spec of this.pendingStatic) this.addStatic(spec);
      this.pendingStatic = [];
      this.ready = true;
      this.setPlacementColliders(this.pendingPlacements);
      this.pendingPlacements = [];
    } catch {
      this.failed = true; // analytic fallback: movement unchanged
    }
  }

  private createHeroCollider(): InstanceType<Rapier['Collider']> | null {
    if (!this.R || !this.world || !this.body) return null;
    const p = PROFILES[this.profile];
    const desc = this.R.ColliderDesc.capsule(p.halfHeight, p.radius)
      .setTranslation(0, p.offsetY, 0)
      .setFriction(0)
      .setRestitution(0)
      .setCollisionGroups(interactionGroups(
        p.layer, LAYER.WORLD_STATIC | LAYER.PROP_DYNAMIC));
    return this.world.createCollider(desc, this.body);
  }

  /**
   * Swap the hero capsule by locomotion state (mount/boat/swim).
   * No-op when unchanged; applied on init if called before ready.
   */
  setCapsuleProfile(profile: CapsuleProfile): void {
    if (profile === this.profile && this.collider) return;
    this.profile = profile;
    if (!this.ready || !this.world || !this.collider) return;
    this.world.removeCollider(this.collider, false);
    this.collider = this.createHeroCollider();
  }
  get capsuleProfile(): CapsuleProfile { return this.profile; }

  private addStatic(spec: ColliderSpec): InstanceType<Rapier['Collider']> | null {
    if (!this.R || !this.world) return null;
    const R = this.R;
    const desc = spec.box
      ? R.ColliderDesc.cuboid(spec.box[0], spec.box[1], spec.box[2])
      : R.ColliderDesc.cylinder(spec.halfHeight, spec.r);
    desc.setTranslation(spec.x, spec.y, spec.z)
      .setFriction(0.8)
      .setRestitution(0)
      .setCollisionGroups(interactionGroups(
        LAYER.WORLD_STATIC,
        LAYER.HERO | LAYER.MOUNT_BOAT | LAYER.SPHERE
          | LAYER.PROP_DYNAMIC));
    if (spec.rotationY) {
      const half = spec.rotationY / 2;
      desc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    return this.world.createCollider(desc);
  }

  private static circleOf(spec: ColliderSpec): ObstacleCircle {
    return {
      x: spec.x, z: spec.z,
      r: spec.box ? Math.max(spec.box[0], spec.box[2]) : spec.r,
      topY: spec.y + (spec.box ? spec.box[1] : spec.halfHeight),
    };
  }
  private rebuildHash(): void {
    this.hash.clear();
    for (const c of [...this.staticCircles, ...this.placementCircles]) {
      const key = `${Math.floor(c.x / HASH_CELL)},${Math.floor(c.z / HASH_CELL)}`;
      const cell = this.hash.get(key);
      if (cell) cell.push(c); else this.hash.set(key, [c]);
    }
  }
  /** Obstacle circles near a point (analytic agent/companion use). */
  queryCircles(x: number, z: number, radius: number): ObstacleCircle[] {
    const out: ObstacleCircle[] = [];
    const c0x = Math.floor((x - radius) / HASH_CELL);
    const c1x = Math.floor((x + radius) / HASH_CELL);
    const c0z = Math.floor((z - radius) / HASH_CELL);
    const c1z = Math.floor((z + radius) / HASH_CELL);
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        for (const c of this.hash.get(`${cx},${cz}`) ?? []) {
          if (Math.hypot(c.x - x, c.z - z) <= radius + c.r) out.push(c);
        }
      }
    }
    return out;
  }
  get obstacleCount(): number {
    return this.staticCircles.length + this.placementCircles.length;
  }

  /** Scatter/POI/district colliders (built once; queued pre-init). */
  addStaticColliders(specs: ColliderSpec[]): void {
    this.staticCircles.push(...specs.map(WorldPhysics.circleOf));
    this.rebuildHash();
    if (!this.ready) { this.pendingStatic.push(...specs); return; }
    for (const spec of specs) this.addStatic(spec);
  }

  /** Player-built structures: replaced wholesale on placement change.
   *  Count is small (<50); a guard comment, not a pool (plan §4.2.8). */
  setPlacementColliders(specs: ColliderSpec[]): void {
    this.placementCircles = specs.map(WorldPhysics.circleOf);
    this.rebuildHash();
    if (!this.ready) { this.pendingPlacements = specs; return; }
    if (!this.world) return;
    for (const c of this.placementColliders) this.world.removeCollider(c, true);
    this.placementColliders = specs
      .map((s) => this.addStatic(s))
      .filter((c): c is NonNullable<typeof c> => c !== null);
  }

  /**
   * Resolve a desired displacement against obstacles, sliding
   * included. The displacement is subdivided into fixed 1/60 steps
   * (each <= MAX_SUBSTEP_M) so a 20 fps dragon frame integrates
   * exactly like three 60 fps frames; per substep the controller
   * computes movement FIRST, then the kinematic body is advanced
   * and the world stepped once. Vertical displacement (jump/glide
   * fall) is fed through the controller so landing on a low rock /
   * placement top resolves instead of ghosting (plan §4.2.3/4);
   * analytic terrain remains the floor clamp in the engine.
   * Identity when physics is unavailable or collide=false.
   */
  move(
    pos: { x: number; y: number; z: number },
    dx: number, dz: number, collide: boolean, dy = 0, dt = FIXED_STEP,
  ): { x: number; y: number; z: number; hit: boolean; grounded: boolean } {
    if (!collide) {
      this.lastSubsteps = 0;
      return { x: dx, y: dy, z: dz, hit: false, grounded: false };
    }
    if (!this.ready || !this.controller || !this.collider
      || !this.body || !this.world || !this.R) {
      // Rapier still loading/failed: analytic obstacle push-out so
      // the hero never ghosts through trees/rocks in the meantime.
      this.lastSubsteps = 0;
      const r = PROFILES[this.profile].radius;
      const pushed = pushOutOfCircles(pos.x + dx, pos.z + dz, r,
        this.queryCircles(pos.x + dx, pos.z + dz, 4)
          .filter((c) => c.topY > pos.y + 0.35));
      return { x: pushed.x - pos.x, y: dy, z: pushed.z - pos.z,
        hit: Math.abs(pushed.x - pos.x - dx) > 0.001
          || Math.abs(pushed.z - pos.z - dz) > 0.001,
        grounded: false };
    }
    const dist = Math.hypot(dx, dy, dz);
    const steps = Math.min(12, Math.max(1,
      Math.ceil(dt / FIXED_STEP), Math.ceil(dist / MAX_SUBSTEP_M)));
    this.lastSubsteps = steps;
    let cx = pos.x; let cy = pos.y; let cz = pos.z;
    let hit = false;
    // Sync the kinematic body ONCE; later substeps advance through
    // setNextKinematicTranslation + world.step() so the body keeps
    // a real kinematic velocity instead of teleporting each substep.
    this.body.setTranslation({ x: cx, y: cy, z: cz }, false);
    for (let i = 0; i < steps; i++) {
      this.controller.computeColliderMovement(
        this.collider,
        { x: dx / steps, y: dy / steps, z: dz / steps },
        this.R.QueryFilterFlags.EXCLUDE_SENSORS);
      const m = this.controller.computedMovement();
      if (Math.abs(m.x - dx / steps) > 0.001
        || Math.abs(m.y - dy / steps) > 0.001
        || Math.abs(m.z - dz / steps) > 0.001) hit = true;
      cx += m.x; cy += m.y; cz += m.z;
      this.body.setNextKinematicTranslation({ x: cx, y: cy, z: cz });
      this.world.step();
    }
    return { x: cx - pos.x, y: cy - pos.y, z: cz - pos.z, hit,
      grounded: this.controller.computedGrounded() };
  }

  dispose(): void {
    try { this.world?.free(); } catch { /* already freed */ }
    this.world = null;
    this.ready = false;
  }
}

/**
 * Push a point out of nearby obstacle circles (agents/companions).
 * Position correction only — steering next frame slides along the
 * circle naturally. Returns the corrected point.
 */
export function pushOutOfCircles(
  x: number, z: number, radius: number,
  circles: readonly ObstacleCircle[],
): { x: number; z: number } {
  let px = x; let pz = z;
  for (const c of circles) {
    const dx = px - c.x; const dz = pz - c.z;
    const d = Math.hypot(dx, dz);
    const min = c.r + radius;
    if (d >= min) continue;
    if (d < 1e-4) { px = c.x + min; continue; }
    px = c.x + (dx / d) * min;
    pz = c.z + (dz / d) * min;
  }
  return { x: px, z: pz };
}

/**
 * Analytic CCD for the scripted summon sphere: earliest segment
 * parameter t in [0,1] where the segment (x0,z0)->(x1,z1), swept
 * with sphere radius, touches an obstacle circle whose top is
 * above the sphere's height at that point. Null = clear flight.
 */
export function segmentCircleHit(
  x0: number, z0: number, x1: number, z1: number,
  sphereR: number, yAt: (t: number) => number,
  circles: readonly ObstacleCircle[],
): number | null {
  const vx = x1 - x0; const vz = z1 - z0;
  const len2 = vx * vx + vz * vz;
  let best: number | null = null;
  for (const c of circles) {
    const rr = c.r + sphereR;
    const t = len2 < 1e-9 ? 0
      : Math.min(1, Math.max(0,
        ((c.x - x0) * vx + (c.z - z0) * vz) / len2));
    const px = x0 + vx * t; const pz = z0 + vz * t;
    if (Math.hypot(px - c.x, pz - c.z) > rr) continue;
    if (yAt(t) > c.topY + sphereR) continue; // flew over it
    if (best === null || t < best) best = t;
  }
  return best;
}
