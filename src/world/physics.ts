/**
 * Physics (v2.2): Rapier 3D character controller for obstacle
 * collision, loaded lazily so the WASM chunk never blocks first paint.
 *
 * Engine choice (audited 2026-12-22): @dimforge/rapier3d-compat
 * 0.21.0, Apache-2.0. The compat build inlines the WASM as base64
 * (~4.2 MB JS chunk, code-split via dynamic import) — heavy but
 * reliable inside the Capacitor WebView (no separate .wasm fetch,
 * works fully offline) and its KinematicCharacterController gives
 * proper sliding along walls/trees. cannon-es (MIT, ~120 kB gzip)
 * was the fallback candidate; it has no character controller, so
 * sliding/step/slope logic would be hand-rolled and buggier.
 * If Rapier fails to initialise (old WebView, OOM), every call here
 * degrades to identity movement — the world stays playable with the
 * analytic terrain heightfield, exactly as v2.1.
 *
 * Division of labour (hybrid, deliberate):
 *  - Terrain height / water / sea gate: analytic TerrainField in the
 *    engine (single height function, cannot fall through the world).
 *  - Obstacles (trees, rocks, structures, POIs, placements): Rapier
 *    static colliders + kinematic character controller, horizontal
 *    plane only. Gravity/jump vertical motion is integrated in the
 *    engine against the analytic ground; slope speed/slide there too.
 * Colliders are built once from scatter matrices (~700) plus a
 * rebuildable set for placements; Rapier's broadphase makes the
 * full set cheap, no spatial subsetting needed at this count.
 */

export interface ColliderSpec {
  x: number; y: number; z: number;
  /** Cylinder radius (trees/rocks) or half-extents when box=true. */
  r: number;
  halfHeight: number;
  box?: [number, number, number];
  rotationY?: number;
}

type Rapier = typeof import('@dimforge/rapier3d-compat');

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

  /** Kick off lazy WASM init; safe to call once at engine start. */
  async init(): Promise<void> {
    try {
      const R = await import('@dimforge/rapier3d-compat');
      await R.init();
      this.R = R;
      this.world = new R.World({ x: 0, y: -9.81, z: 0 });
      const bodyDesc = R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(0, 4, 9);
      this.body = this.world.createRigidBody(bodyDesc);
      const colDesc = R.ColliderDesc.capsule(0.55, 0.34)
        .setTranslation(0, 0.9, 0);
      this.collider = this.world.createCollider(colDesc, this.body);
      this.controller = this.world.createCharacterController(0.04);
      this.controller.setUp({ x: 0, y: 1, z: 0 });
      this.controller.setMaxSlopeClimbAngle(0.9);
      this.controller.setMinSlopeSlideAngle(1.05);
      this.controller.enableAutostep(0.45, 0.25, true);
      this.controller.enableSnapToGround(0.35);
      this.controller.setApplyImpulsesToDynamicBodies(false);
      for (const spec of this.pendingStatic) this.addStatic(spec);
      this.pendingStatic = [];
      this.setPlacementColliders(this.pendingPlacements);
      this.ready = true;
    } catch {
      this.failed = true; // analytic fallback: movement unchanged
    }
  }

  private addStatic(spec: ColliderSpec): InstanceType<Rapier['Collider']> | null {
    if (!this.R || !this.world) return null;
    const R = this.R;
    const desc = spec.box
      ? R.ColliderDesc.cuboid(spec.box[0], spec.box[1], spec.box[2])
      : R.ColliderDesc.cylinder(spec.halfHeight, spec.r);
    desc.setTranslation(spec.x, spec.y, spec.z);
    if (spec.rotationY) {
      const half = spec.rotationY / 2;
      desc.setRotation({ x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) });
    }
    return this.world.createCollider(desc);
  }

  /** Scatter/POI/district colliders (built once; queued pre-init). */
  addStaticColliders(specs: ColliderSpec[]): void {
    if (!this.ready) { this.pendingStatic.push(...specs); return; }
    for (const spec of specs) this.addStatic(spec);
  }

  /** Player-built structures: replaced wholesale on placement change. */
  setPlacementColliders(specs: ColliderSpec[]): void {
    if (!this.ready) { this.pendingPlacements = specs; return; }
    if (!this.world) return;
    for (const c of this.placementColliders) this.world.removeCollider(c, true);
    this.placementColliders = specs
      .map((s) => this.addStatic(s))
      .filter((c): c is NonNullable<typeof c> => c !== null);
  }

  /**
   * Resolve a desired horizontal displacement against obstacles.
   * Returns the corrected displacement (sliding included). Identity
   * when physics is unavailable or the hero is airborne/sailing
   * (caller decides via `collide`).
   */
  move(
    pos: { x: number; y: number; z: number },
    dx: number, dz: number, collide: boolean,
  ): { x: number; z: number; hit: boolean } {
    if (!collide || !this.ready || !this.controller || !this.collider
      || !this.body || !this.world) {
      return { x: dx, z: dz, hit: false };
    }
    this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
    this.world.step();
    this.controller.computeColliderMovement(
      this.collider, { x: dx, y: 0, z: dz });
    const m = this.controller.computedMovement();
    const hit = Math.abs(m.x - dx) > 0.001 || Math.abs(m.z - dz) > 0.001;
    return { x: m.x, z: m.z, hit };
  }

  dispose(): void {
    try { this.world?.free(); } catch { /* already freed */ }
    this.world = null;
    this.ready = false;
  }
}
