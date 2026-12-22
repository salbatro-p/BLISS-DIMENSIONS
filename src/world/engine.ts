/**
 * Math Universes 3D world engine (Three.js, WebGL2).
 *
 * Budget for Galaxy-M12-class hardware (research 2026-12-22): instanced
 * scatter, blob shadows instead of a shadow map, one height function,
 * fog, dynamic resolution scale, no post-processing. Target ≤~150 draw
 * calls and a stable 30 fps; stats are emitted so the HUD can prove it.
 * v2.1 map is 680x680m (~2.6x area) + sea channel + far continent, but
 * per-frame cost stays ~flat: terrain 116->148 segments (1 draw call,
 * ~44k tris), scatter instances 1810->2490 (+38%, density lower far
 * out, still ~9 instanced draw calls), POIs distance-culled past fog,
 * fog far unchanged at 190m. Honest limit: no M12 device proof yet.
 * HARD RULE: visible models are downloaded GLB assets (manifest decor
 * aliases, see POI_ASSET_KEYS / DRESSING_ASSET_KEYS in types.ts);
 * primitives below are ONLY the asset-less runtime fallback.
 *
 * The engine knows geography and entities only. Learning/game logic
 * (what a district means, what a chest grants) lives in React and is
 * reached through callbacks.
 */
import * as THREE from 'three';
import {
  BIOME_COLORS, TerrainField, WATER_LEVEL, WORLD_HALF, WORLD_SEED,
  classifyBiome, type PoiSite,
} from './terrain';
import { clamp, lerp, mulberry32 } from './noise';
import {
  blobShadow, buildBoat, buildCreature, buildGate, buildHero,
  buildHorse, buildRuin, buildStructure, disposeObject, labelSprite,
  lambert, textSprite, type HeroRig,
} from './primitives';
import { cloneModel, fetchManifest, loadModel, pickClip } from './assets';
import {
  CITY_DRESSING_KEYS, DRESSING_ASSET_KEYS, POI_ASSET_KEYS,
  type AssetManifest, type CompanionSpec, type Placement, type PoiKind,
  type Proximity, type StructureKind, type WorldOptions, type WorldRegion,
} from './types';

interface Palette {
  t: number; top: string; bottom: string; fog: string;
  sun: string; sunI: number; hemiI: number; stars: number;
}
const PALETTES: Palette[] = [
  { t: 0.0, top: '#0b1026', bottom: '#1c2447', fog: '#141a33', sun: '#8fb7ff', sunI: 0.25, hemiI: 0.35, stars: 1 },
  { t: 0.22, top: '#2c3e70', bottom: '#e8a06a', fog: '#8d7d8f', sun: '#ffb37a', sunI: 0.9, hemiI: 0.55, stars: 0.25 },
  { t: 0.32, top: '#4a90d9', bottom: '#cfe8f7', fog: '#b8d4e8', sun: '#fff2d9', sunI: 1.9, hemiI: 0.95, stars: 0 },
  { t: 0.5, top: '#3d8fd1', bottom: '#d9f0fb', fog: '#c4e2f2', sun: '#ffffff', sunI: 2.2, hemiI: 1.05, stars: 0 },
  { t: 0.68, top: '#4a86c8', bottom: '#f7dcb0', fog: '#d8c8a8', sun: '#ffe3b3', sunI: 1.7, hemiI: 0.9, stars: 0 },
  { t: 0.78, top: '#3a3f7d', bottom: '#f08a4b', fog: '#9a7d8a', sun: '#ff9a5c', sunI: 0.8, hemiI: 0.55, stars: 0.3 },
  { t: 0.88, top: '#101736', bottom: '#2a2f57', fog: '#1a2040', sun: '#8fb7ff', sunI: 0.25, hemiI: 0.35, stars: 1 },
  { t: 1.0, top: '#0b1026', bottom: '#1c2447', fog: '#141a33', sun: '#8fb7ff', sunI: 0.25, hemiI: 0.35, stars: 1 },
];

interface CompanionEntity {
  spec: CompanionSpec;
  group: THREE.Group;
  phase: number;
  sleepSprite: THREE.Sprite;
  mixer: THREE.AnimationMixer | null;
  actions: { idle?: THREE.AnimationAction; walk?: THREE.AnimationAction };
  workAngle: number;
}

const DISTRICT_ENTER_R = 15;
/** Per-kind POI marker / interact radius / GLB scale multiplier. */
const POI_STYLE: Record<PoiKind, {
  icon: string; color: string; ringR: number; interactR: number; scale: number;
}> = {
  chest: { icon: '🎁', color: '#ffd166', ringR: 1.7, interactR: 5.5, scale: 1.35 },
  ruin: { icon: '🏛️', color: '#c3a6ff', ringR: 3.0, interactR: 6, scale: 1.2 },
  shrine: { icon: '⛩️', color: '#2ee6a8', ringR: 2.6, interactR: 6, scale: 1.2 },
  tower: { icon: '🗼', color: '#8ec5ff', ringR: 3.4, interactR: 7, scale: 1.4 },
  camp: { icon: '⛺', color: '#f4845f', ringR: 4.2, interactR: 7.5, scale: 1.3 },
  risk: { icon: '⚔️', color: '#ff5252', ringR: 3.6, interactR: 7, scale: 1.15 },
};

export class WorldEngine {
  private readonly container: HTMLElement;
  private readonly opts: WorldOptions;
  private readonly terrain: TerrainField;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly disposers: (() => void)[] = [];
  private disposed = false;
  private raf = 0;
  private lastTs = 0;
  private elapsed = 0;

  // Hero / camera state
  private heroPos = new THREE.Vector3(0, 0, 9);
  private heading = Math.PI; // facing -Z, toward the base
  private speed = 0;
  private walkPhase = 0;
  private camYaw = 0;
  private camPitch = 0.42;
  private camDist = 12.5;
  private readonly heroGroup = new THREE.Group();
  private heroRig: HeroRig;
  private heroMixer: THREE.AnimationMixer | null = null;
  private heroActions: { idle?: THREE.AnimationAction; walk?: THREE.AnimationAction; run?: THREE.AnimationAction } = {};
  private heroGlbActive = false;
  private moveInput = { x: 0, y: 0 };
  private readonly keys = new Set<string>();
  private readonly trail: { x: number; z: number }[] = [];

  // World dressing handles
  private sun!: THREE.DirectionalLight;
  private hemi!: THREE.HemisphereLight;
  private skyMat!: THREE.ShaderMaterial;
  private water!: THREE.Mesh;
  private stars!: THREE.Points;
  private sunBall!: THREE.Mesh;
  private moonBall!: THREE.Mesh;
  private clouds!: THREE.InstancedMesh;
  private cloudTransforms: { x: number; y: number; z: number; s: number }[] = [];
  private rain!: THREE.Points;
  private rainVel!: Float32Array;
  private weather: 'clear' | 'rain';
  private timeOfDay: number;
  private readonly dayLengthSec: number;
  private campfireLight: THREE.PointLight | null = null;
  private flames: THREE.Object3D[] = [];
  private bobbers: { obj: THREE.Object3D; baseY: number; phase: number }[] = [];
  private gateRings: THREE.Mesh[] = [];
  private mysteryFogs: THREE.Object3D[] = [];

  private districtGroup = new THREE.Group();
  private poiGroup = new THREE.Group();
  private placementGroup = new THREE.Group();
  private companionGroup = new THREE.Group();
  private companions: CompanionEntity[] = [];
  private locked = new Set<string>();
  private cityLabels: Record<string, string> = {};
  private regionGroup = new THREE.Group();
  private gateGroup = new THREE.Group();
  private gateStones: THREE.Object3D[] = [];
  private gateSocketRings: THREE.Mesh[] = [];
  private portalMat: THREE.ShaderMaterial | null = null;
  private gateOpenVisual = false;
  private ghost: THREE.Group | null = null;
  private ghostKind: StructureKind | null = null;

  private nearDistrict: string | null = null;
  private nearPoi: PoiSite | null = null;
  private seaGateOpen: boolean;
  private lastSeaGateDeniedAt = -99;
  private gateMarkers: THREE.Sprite[] = [];

  private manifest: AssetManifest = {};
  private scatterMatrices: Record<string, THREE.Matrix4[]> = {};
  private decorGroup = new THREE.Group();
  private figureGroup = new THREE.Group();
  private frozen = false;
  private glbModels = 0;
  private scatterMeshes: Record<string, THREE.InstancedMesh[]> = {};

  // Perf
  private fpsEma = 60;
  private frameCount = 0;
  private resolutionScale = 0.85;
  private readonly basePixelRatio: number;
  private statsTimer = 0;
  private paused = false;

  constructor(container: HTMLElement, opts: WorldOptions = {}) {
    this.container = container;
    this.opts = opts;
    this.terrain = new TerrainField(opts.seed ?? WORLD_SEED);
    this.timeOfDay = opts.timeOfDay ?? 0.36;
    this.dayLengthSec = opts.dayLengthSec ?? 480;
    this.weather = opts.weather ?? 'clear';
    this.locked = new Set(opts.lockedDistricts ?? []);
    this.seaGateOpen = opts.seaGateOpen ?? false;
    this.cityLabels = opts.cityLabels ?? {};

    this.renderer = new THREE.WebGLRenderer({
      antialias: true, powerPreference: 'high-performance',
    });
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    this.renderer.setPixelRatio(this.basePixelRatio * this.resolutionScale);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    const canvas = this.renderer.domElement;
    canvas.dataset.testid = 'world-canvas';
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
    container.appendChild(canvas);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 900);
    this.scene.fog = new THREE.Fog('#b8d4e8', 55, 190);

    this.buildSkyAndLights();
    this.buildTerrainMesh();
    this.buildWater();
    this.buildScatter();
    this.buildBase();
    this.buildIsland();
    this.buildSeaGateMarkers();
    this.buildRegionsAndGate();
    this.rebuildDistricts();
    this.buildPois();
    this.scene.add(this.districtGroup, this.poiGroup,
      this.placementGroup, this.companionGroup, this.decorGroup, this.figureGroup, this.mountGroup, this.regionGroup, this.gateGroup);
    this.setPlacements(opts.placements ?? []);
    this.setCompanions(opts.companions ?? []);

    this.heroRig = buildHero();
    this.heroGroup.add(this.heroRig.group);
    this.heroPos.y = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    this.scene.add(this.heroGroup);

    this.buildRain();
    this.bindInput(canvas);
    this.bindLifecycle();
    this.resize();
    this.applyPalette();
    this.updateCamera(1);
    void this.loadAssets();

    this.lastTs = performance.now();
    const loop = (ts: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      if (!this.paused && dt > 0) this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------- public API
  setMoveInput(x: number, y: number): void {
    this.moveInput = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }
  setWeather(w: 'clear' | 'rain'): void {
    this.weather = w;
    if (this.rain) this.rain.visible = w === 'rain';
  }
  setTimeOfDay(t: number): void {
    this.timeOfDay = ((t % 1) + 1) % 1;
    this.applyPalette();
  }
  /** Localized Lesson City gate signs (rebuilds district dressing). */
  setCityLabels(labels: Record<string, string>): void {
    if (JSON.stringify(labels) === JSON.stringify(this.cityLabels)) return;
    this.cityLabels = labels;
    this.rebuildDistricts();
  }
  setLockedDistricts(ids: readonly string[]): void {
    const next = new Set(ids);
    if ([...next].join() === [...this.locked].join()) return;
    this.locked = next;
    this.rebuildDistricts();
  }
  setCompanions(specs: readonly CompanionSpec[]): void {
    const prevPos = new Map(this.companions.map(
      (c) => [c.spec.id, c.group.position.clone()]));
    for (const c of this.companions) {
      this.companionGroup.remove(c.group);
      if (!c.group.userData.shared) disposeObject(c.group);
    }
    this.companions = specs.map((spec, i) => {
      const group = new THREE.Group();
      const creature = buildCreature(spec.color);
      creature.name = 'primitive';
      group.add(creature);
      const sleepSprite = textSprite('💤', 0.85);
      sleepSprite.position.y = 1.55;
      sleepSprite.visible = spec.state === 'sleep';
      group.add(sleepSprite);
      if (spec.badge) {
        const badge = textSprite(spec.badge, 0.62);
        badge.position.y = 1.95;
        badge.name = 'badge';
        group.add(badge);
        this.bobbers.push({ obj: badge, baseY: 1.95, phase: i * 1.3 });
      }
      const s = spec.scale ?? 1;
      group.scale.setScalar(s);
      const start = prevPos.get(spec.id)
        ?? new THREE.Vector3(
          this.heroPos.x + Math.sin(i * 2.1) * 2.4, 0,
          this.heroPos.z + Math.cos(i * 2.1) * 2.4);
      start.y = this.terrain.heightAt(start.x, start.z);
      group.position.copy(start);
      this.companionGroup.add(group);
      const entity: CompanionEntity = {
        spec, group, phase: i * 1.7, sleepSprite, mixer: null, actions: {},
        workAngle: (i / Math.max(1, specs.length)) * Math.PI * 2,
      };
      const key = spec.assetKey ?? `creature-${spec.id}`;
      const entry = this.manifest[key] ?? this.manifest.creature;
      if (entry) void this.swapCompanionModel(entity, entry);
      return entity;
    });
  }
  setPlacements(placements: readonly Placement[]): void {
    for (const child of [...this.placementGroup.children]) {
      this.placementGroup.remove(child);
      if (!child.userData.shared) disposeObject(child);
    }
    this.flames = [];
    this.bobbers = this.bobbers.filter((b) => b.obj.parent !== null);
    for (const p of placements) {
      const holder = new THREE.Group();
      holder.userData.kind = p.kind;
      holder.userData.placementId = p.id;
      holder.userData.assetKey = p.assetKey;
      const prim = buildStructure(p.kind);
      prim.name = 'primitive';
      holder.add(prim);
      holder.position.set(p.x, this.terrain.heightAt(p.x, p.z), p.z);
      holder.rotation.y = p.rotationY ?? 0;
      holder.scale.setScalar(p.scale ?? 1);
      this.placementGroup.add(holder);
      // Holder-level flame/rune survive the GLB swap (primitive hides).
      prim.traverse((o) => {
        if (o.name.startsWith('flame') || o.name === 'rune') o.visible = false;
      });
      if (p.kind === 'campfire') {
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 1.15, 8),
          new THREE.MeshLambertMaterial({
            color: '#fb8500', emissive: new THREE.Color('#cc5500'),
          }));
        flame.position.y = 0.85;
        flame.name = 'flame';
        const core = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 0.8, 8), lambert('#ffd166'));
        core.position.y = 0.78;
        core.name = 'flame-core';
        holder.add(flame, core);
        this.flames.push(flame, core);
      }
      if (p.kind === 'station' || p.kind === 'museum') {
        const rune = textSprite(p.kind === 'museum' ? '∑' : '∫', 0.9);
        rune.name = 'rune';
        rune.position.y = p.kind === 'museum' ? 3.4 : 2.2;
        holder.add(rune);
        this.bobbers.push({ obj: rune, baseY: rune.position.y, phase: p.x });
      }
      const entry = (p.assetKey ? this.manifest[p.assetKey] : undefined)
        ?? this.manifest[`structure-${p.kind}`] ?? this.manifest[p.kind];
      if (entry) void this.swapHolderModel(holder, entry);
    }
    // One warm point light at the first campfire (night anchor).
    const fire = placements.find((p) => p.kind === 'campfire');
    if (fire && !this.campfireLight) {
      this.campfireLight = new THREE.PointLight('#ff9a3c', 0, 16, 1.6);
      this.scene.add(this.campfireLight);
    }
    if (fire && this.campfireLight) {
      this.campfireLight.position.set(
        fire.x, this.terrain.heightAt(fire.x, fire.z) + 1.4, fire.z);
    }
  }
  /** Build-mode ghost that follows a spot in front of the hero. */
  setGhost(kind: StructureKind | null): void {
    if (kind === this.ghostKind) return;
    this.ghostKind = kind;
    if (this.ghost) {
      this.scene.remove(this.ghost);
      disposeObject(this.ghost);
      this.ghost = null;
    }
    if (!kind) return;
    // GLB-first ghost (audit §2 row 5): clone the real structure model
    // with a translucent override; primitive only asset-less.
    const entry = this.manifest[`structure-${kind}`] ?? this.manifest[kind];
    if (entry) {
      void loadModel(entry).then((model) => {
        if (!model || this.disposed || this.ghostKind !== kind) return;
        const ghost = cloneModel(model);
        ghost.userData.shared = true;
        this.finishGhost(ghost);
      });
      return;
    }
    const ghost = buildStructure(kind);
    this.finishGhost(ghost);
  }
  private finishGhost(ghost: THREE.Group): void {
    ghost.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const src = mesh.material as THREE.Material;
        const copy = src.clone();
        copy.transparent = true;
        copy.opacity = 0.55;
        copy.depthWrite = false;
        mesh.material = copy;
      }
      if (o.name === 'rune') o.visible = false;
    });
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.75, 28),
      new THREE.MeshBasicMaterial({
        color: '#2ee6a8', transparent: true, opacity: 0.85,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    ghost.add(ring);
    this.ghost = ghost;
    this.scene.add(ghost);
  }
  /** Where the ghost currently stands (for committing a placement). */
  ghostPlacement(id: string): Placement | null {
    if (!this.ghost || !this.ghostKind) return null;
    return {
      id, kind: this.ghostKind,
      x: this.ghost.position.x, z: this.ghost.position.z,
      rotationY: this.heading,
    };
  }
  interact(): void {
    if (this.nearPoi) {
      this.opts.onInteractPOI?.(
        this.nearPoi.id, this.nearPoi.kind, this.nearPoi.districtId);
    } else if (this.nearDistrict) {
      this.opts.onInteractDistrict?.(this.nearDistrict);
    }
  }
  /** Face a heading (0 = south/+Z toward the Gate, PI = north). */
  setCamera(pitch: number, dist: number): void {
    this.camPitch = clamp(pitch, 0.05, 1.15);
    this.camDist = clamp(dist, 7, 22);
    this.updateCamera(1);
  }
  setHeading(heading: number): void {
    this.heading = heading;
    this.camYaw = heading + Math.PI;
    this.updateCamera(1);
  }
  /** Fast travel (district gates / companion): jump, keep heading. */
  teleport(x: number, z: number): void {
    this.heroPos.set(
      clamp(x, -WORLD_HALF, WORLD_HALF), 0,
      clamp(z, -WORLD_HALF, WORLD_HALF));
    this.heroPos.y = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    this.trail.length = 0;
    this.speed = 0;
    this.updateCamera(1);
  }
  /**
   * Sea gate: while closed, sailing east across the channel (x beyond
   * seaChannel.x0) is denied — the ship turns back to the west shore
   * and onSeaGateDenied fires (throttled). First-map waters and the
   * southern island hop are always sailable with any ship. Open it
   * when the UI's unlock condition (exam readiness) is met.
   */
  setSeaGate(open: boolean): void {
    this.seaGateOpen = open;
    for (const m of this.gateMarkers) m.visible = !open;
  }
  get seaGateIsOpen(): boolean { return this.seaGateOpen; }
  /** Current hero region (also emitted in WorldStats). */
  heroRegion(): WorldRegion {
    const { island, seaChannel } = this.terrain.layout;
    const { x, z } = this.heroPos;
    if (Math.hypot(x - island.x, z - island.z) <= island.radius + 6) {
      return 'island';
    }
    if (x >= seaChannel.x1) return 'continent';
    if (x >= seaChannel.x0
      || this.terrain.heightAt(x, z) < WATER_LEVEL - 0.25) return 'sea';
    return 'first-map';
  }
  /** Freeze hero movement while an encounter overlay is open. */
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
    if (frozen) this.moveInput = { x: 0, y: 0 };
  }
  /**
   * Encounter figures: GLB creatures surround the hero facing him
   * (bandits!), primitive stand-ins if a model is missing.
   */
  async showFigures(assetKeys: string[]): Promise<void> {
    this.clearFigures();
    const n = Math.max(1, assetKeys.length);
    for (let i = 0; i < assetKeys.length; i++) {
      const angle = this.heading + Math.PI
        + (i - (n - 1) / 2) * 0.85;
      const x = this.heroPos.x + Math.sin(angle) * 4.2;
      const z = this.heroPos.z + Math.cos(angle) * 4.2;
      const holder = new THREE.Group();
      holder.position.set(x, this.terrain.heightAt(x, z), z);
      holder.rotation.y = Math.atan2(
        this.heroPos.x - x, this.heroPos.z - z);
      const entry = this.manifest[assetKeys[i] as string];
      const model = entry ? await loadModel(entry) : null;
      if (this.disposed) return;
      if (model) {
        const clone = cloneModel(model);
        clone.userData.shared = true;
        holder.add(clone);
        this.glbModels++;
        if (model.animations.length) {
          const mixer = new THREE.AnimationMixer(clone);
          const clip = pickClip(model.animations,
            ['idle', 'flying_idle', 'walk']);
          if (clip) mixer.clipAction(clip).play();
          this.figureMixers.push(mixer);
        }
      } else {
        holder.add(buildCreature('#8d3b3b'));
      }
      const bubble = textSprite('💬', 0.9);
      bubble.position.y = 2.5;
      holder.add(bubble);
      this.figureGroup.add(holder);
    }
  }
  clearFigures(): void {
    for (const child of [...this.figureGroup.children]) {
      this.figureGroup.remove(child);
      if (!child.userData.shared) disposeObject(child);
    }
    this.figureMixers = [];
  }
  private figureMixers: THREE.AnimationMixer[] = [];
  // Mount / ship / cosmetics (economy)
  private mountGroup = new THREE.Group();
  private mountKind: string | null = null;
  private mountSpeedMul = 1;
  private horseRig: ReturnType<typeof buildHorse> | null = null;
  private mountMixer: THREE.AnimationMixer | null = null;
  private stamina = 1;
  private shipSpeedMul = 0;
  private boatGroup: THREE.Group | null = null;
  private sailing = false;
  private hatMesh: THREE.Group | null = null;
  /**
   * Equip a mount/vehicle: visible riding (hero raised on the mount).
   * kind is a manifest assetKey (mount-horse, vehicle-glider,
   * decor-cart, creature-*); legacy 'pony'/'glider' map to the GLBs.
   * The primitive horse is ONLY the asset-less fallback (audit §7.4).
   */
  async setMount(kind: string | null, speedMul = 1): Promise<void> {
    const resolved = kind === 'pony' ? 'mount-horse'
      : kind === 'glider' ? 'vehicle-glider' : kind;
    this.mountKind = resolved;
    this.mountSpeedMul = kind ? speedMul : 1;
    for (const child of [...this.mountGroup.children]) {
      this.mountGroup.remove(child);
      if (!child.userData.shared) disposeObject(child);
    }
    this.horseRig = null;
    this.mountMixer = null;
    if (!resolved) return;
    const entry = this.manifest[resolved];
    const model = entry ? await loadModel(entry) : null;
    if (this.disposed || this.mountKind !== resolved) return;
    if (model) {
      const clone = cloneModel(model);
      clone.userData.shared = true;
      // Horse/glider are bbox-normalized to ride size already; cart and
      // creature mounts keep their v2.0 presentation scale.
      clone.scale.multiplyScalar(
        resolved === 'decor-cart' ? 1.5
          : resolved.startsWith('creature-') ? 1.9 : 1);
      if (resolved === 'vehicle-glider') clone.position.y = 1.85;
      this.mountGroup.add(clone);
      this.glbModels++;
      if (model.animations.length) {
        this.mountMixer = new THREE.AnimationMixer(clone);
        const clip = pickClip(model.animations,
          ['gallop', 'walk', 'fast_flying', 'idle']);
        if (clip) this.mountMixer.clipAction(clip).play();
      }
    } else {
      this.horseRig = buildHorse();
      this.mountGroup.add(this.horseRig.group);
    }
  }
  private shipAssetKey: string | null = null;
  private cosmeticsState = { hat: false, capeColor: null as string | null };
  /**
   * Ship ownership: deep water becomes sailable, boat renders.
   * assetKey selects the tier GLB (vehicle-raft/sailboat/ship);
   * primitive boat only when the pack/model is missing.
   */
  setShip(speedMul: number, assetKey?: string): void {
    this.shipSpeedMul = speedMul;
    const key = assetKey ?? (speedMul >= 1.9 ? 'vehicle-ship'
      : speedMul >= 1.5 ? 'vehicle-sailboat' : 'vehicle-raft');
    if (speedMul <= 0) {
      if (this.boatGroup) this.boatGroup.visible = false;
      return;
    }
    if (this.boatGroup && this.shipAssetKey === key) return;
    this.shipAssetKey = key;
    if (this.boatGroup) {
      this.scene.remove(this.boatGroup);
      if (!this.boatGroup.userData.shared) disposeObject(this.boatGroup);
      this.boatGroup = null;
    }
    const entry = this.manifest[key];
    if (!entry) {
      this.boatGroup = buildBoat(speedMul >= 1.5, speedMul >= 1.9);
      this.boatGroup.visible = false;
      this.scene.add(this.boatGroup);
      return;
    }
    void loadModel(entry).then((model) => {
      if (this.disposed || this.shipAssetKey !== key) return;
      if (model) {
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.visible = false;
        this.boatGroup = clone;
        this.glbModels++;
      } else {
        this.boatGroup = buildBoat(speedMul >= 1.5, speedMul >= 1.9);
        this.boatGroup.visible = false;
      }
      this.scene.add(this.boatGroup);
    });
  }
  /**
   * Cosmetics: wizard hat is the downloaded GLB (CC-BY, credited);
   * primitive hat only asset-less. Cape: NO redistributable model
   * exists (audit §5 gap) — the primitive plane is removed and cape
   * rendering is disabled until a real asset is found; the shop
   * description says so honestly.
   */
  setCosmetics(hat: boolean, capeColor: string | null): void {
    this.cosmeticsState = { hat, capeColor };
    if (!hat) {
      if (this.hatMesh) this.hatMesh.visible = false;
      return;
    }
    if (this.hatMesh) {
      this.hatMesh.visible = true;
      return;
    }
    const entry = this.manifest['cosmetic-hat']
      ?? this.manifest['cosmetic-wizard-hat'];
    if (!entry) {
      this.hatMesh = this.primitiveHat();
      this.heroGroup.add(this.hatMesh);
      return;
    }
    void loadModel(entry).then((model) => {
      if (this.disposed || !this.cosmeticsState.hat || this.hatMesh) return;
      if (model) {
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.position.y = 1.78;
        this.hatMesh = clone;
        this.glbModels++;
      } else {
        this.hatMesh = this.primitiveHat();
      }
      this.heroGroup.add(this.hatMesh);
    });
  }
  private primitiveHat(): THREE.Group {
    const group = new THREE.Group();
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.52, 0.56, 0.07, 14), lambert('#5b3a8a'));
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.72, 12), lambert('#7b2d8b'));
    top.position.y = 0.38;
    top.rotation.z = 0.12;
    group.add(brim, top);
    group.position.y = 2.02;
    return group;
  }
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    for (const d of this.disposers) d();
    this.scene.traverse((o) => disposeObject(o));
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /**
   * Gate state visual: 8 black stones socketed + portal opens.
   * Stones are downloaded env-resource-stone GLBs tinted black;
   * portal disc + glowing circuit lines are shader/line EFFECTS
   * (documented, not hand-made models).
   */
  setGateState(socketed: boolean, open: boolean): void {
    this.gateOpenVisual = open;
    for (const stone of this.gateStones) stone.visible = socketed;
    for (const ring of this.gateSocketRings) {
      (ring.material as THREE.MeshBasicMaterial).color.set(
        socketed ? '#ffd166' : '#5a5a66');
    }
    if (this.portalMat) {
      (this.portalMat.uniforms.open as { value: number }).value = open ? 1 : 0;
    }
  }

  // ------------------------------------------------------------- building
  private buildRegionsAndGate(): void {
    // Numbered region zones: ground ring + label (UI markers).
    for (const r of this.opts.regionMarkers ?? []) {
      const y = Math.max(
        this.terrain.heightAt(r.x, r.z), WATER_LEVEL) + 0.12;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(r.radius - 0.7, r.radius, 48),
        new THREE.MeshBasicMaterial({
          color: r.color, transparent: true, opacity: 0.55,
          side: THREE.DoubleSide, depthWrite: false,
        }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(r.x, y, r.z);
      this.regionGroup.add(ring);
      const label = labelSprite(r.label, r.color);
      label.position.set(r.x, y + 8.5, r.z);
      label.scale.set(13, 3.25, 1);
      this.regionGroup.add(label);
      this.bobbers.push({ obj: label, baseY: y + 8.5, phase: r.n });
    }
    const gate = this.opts.gateSite;
    if (!gate) return;
    this.gateGroup.position.set(gate.x, WATER_LEVEL, gate.z);
    // Cosmic portal disc (shader effect): dark starfield, gold rim;
    // `open` brightens/swirls it when the stones are socketed.
    this.portalMat = new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, depthWrite: false,
      uniforms: { time: { value: 0 }, open: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec2 vUv; uniform float time; uniform float open;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        void main(){
          vec2 c = vUv - 0.5;
          float d = length(c) * 2.0;
          if (d > 1.0) discard;
          float ang = atan(c.y, c.x) + time * (0.05 + open * 0.35) * (1.2 - d);
          vec2 sp = vec2(cos(ang), sin(ang)) * d;
          float stars = step(0.997, hash(floor(sp * 90.0)));
          float nebula = 0.25 + 0.35 * sin(sp.x * 6.0 + sp.y * 4.0 + time * 0.2);
          vec3 col = mix(vec3(0.02,0.01,0.06), vec3(0.16,0.08,0.30), nebula);
          col += vec3(1.0,0.85,0.45) * smoothstep(0.88, 1.0, d) * (0.8 + open);
          col += vec3(1.0) * stars * (0.6 + open * 0.8);
          col += vec3(0.35,0.65,1.0) * open * smoothstep(0.7, 0.0, d) * 0.35;
          gl_FragColor = vec4(col, 0.96);
        }`,
    });
    const portal = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 48), this.portalMat);
    portal.position.set(0, 9.5, -1.5);
    portal.renderOrder = 5;
    portal.rotation.y = Math.PI;
    this.gateGroup.add(portal);
    const sign = labelSprite('GATE', '#ffd166');
    sign.position.set(-7.5, 16.5, 0);
    sign.scale.set(11, 2.75, 1);
    this.gateGroup.add(sign);
    // Glowing circuit lines (effect) from portal to 8 sockets.
    const linePts: number[] = [];
    for (let i = 0; i < 8; i++) {
      const sy = 2.6 + i * 1.9;
      const sx = 11.5;
      linePts.push(5.4, 9.5 + (sy - 9.5) * 0.35, 0.4, 8.6, sy, 0.4);
      linePts.push(8.6, sy, 0.4, sx - 0.9, sy, 0.4);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.85, 1.05, 24),
        new THREE.MeshBasicMaterial({
          color: '#5a5a66', transparent: true, opacity: 0.9,
          side: THREE.DoubleSide, depthWrite: false,
        }));
      ring.position.set(sx, sy, -1.2);
      ring.rotation.y = Math.PI;
      this.gateGroup.add(ring);
      this.gateSocketRings.push(ring);
    }
    linePts.push(8.6, 2.6, 0.4, 8.6, 2.6 + 7 * 1.9, 0.4);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position',
      new THREE.Float32BufferAttribute(linePts, 3));
    const lines = new THREE.LineSegments(lineGeo,
      new THREE.LineBasicMaterial({
        color: '#ffd166', transparent: true, opacity: 0.85,
      }));
    this.gateGroup.add(lines);
  }

  /** Gate monument from downloaded GLBs (castle gate wall, temple,
   *  arch, columns, banners, torches, dock/bridge staircase, stones). */
  private async loadGateAssets(): Promise<void> {
    const gate = this.opts.gateSite;
    if (!gate) return;
    const parts: {
      key: string; x: number; y: number; z: number;
      rot?: number; scale?: number;
    }[] = [
      { key: 'decor-castle-gate', x: 0, y: 0, z: 3.5, rot: Math.PI, scale: 4.2 },
      { key: 'decor-temple', x: -17, y: 0, z: 6, rot: 0.4, scale: 1.6 },
      { key: 'decor-temple', x: 19, y: 0, z: 6, rot: -0.4, scale: 1.6 },
      { key: 'decor-ruin-arch', x: 0, y: 0, z: 1.5, rot: Math.PI, scale: 2.6 },
      { key: 'decor-ruin-column', x: -13, y: 0, z: 0, scale: 3.4 },
      { key: 'decor-ruin-column', x: 15.5, y: 0, z: 0, scale: 3.4 },
      { key: 'decor-banner', x: -9, y: 0, z: -2, scale: 1.8 },
      { key: 'decor-banner', x: 9, y: 0, z: -2, scale: 1.8 },
      { key: 'decor-torch', x: -5.5, y: 0, z: -6, scale: 1.6 },
      { key: 'decor-torch', x: 5.5, y: 0, z: -6, scale: 1.6 },
      { key: 'decor-bridge', x: 0, y: 1.2, z: -11, rot: Math.PI / 2, scale: 1.7 },
      { key: 'decor-dock', x: 0, y: -0.4, z: -20, rot: Math.PI / 2, scale: 1.3 },
    ];
    for (const part of parts) {
      const entry = this.manifest[part.key];
      if (!entry || this.disposed) continue;
      const model = await loadModel(entry);
      if (!model || this.disposed) continue;
      const clone = cloneModel(model);
      clone.userData.shared = true;
      clone.position.set(part.x, part.y, part.z);
      clone.rotation.y = part.rot ?? 0;
      if (part.scale) clone.scale.multiplyScalar(part.scale);
      this.gateGroup.add(clone);
      this.glbModels++;
    }
    // 8 black stones: downloaded stone GLB, tinted near-black.
    const stoneEntry = this.manifest['decor-resource-stone'];
    if (stoneEntry) {
      const model = await loadModel(stoneEntry);
      if (model && !this.disposed) {
        for (let i = 0; i < 8; i++) {
          const clone = cloneModel(model);
          clone.userData.shared = true;
          clone.traverse((o) => {
            const mesh = o as THREE.Mesh;
            if (mesh.isMesh) {
              const mat = (mesh.material as THREE.Material).clone();
              const lam = mat as THREE.MeshLambertMaterial;
              if (lam.color) lam.color.set('#14141c');
              mesh.material = mat;
            }
          });
          clone.scale.multiplyScalar(3.2);
          clone.position.set(11.5, 2.6 + i * 1.9 - 0.8, -1.2);
          clone.visible = this.gateOpenVisual;
          this.gateGroup.add(clone);
          this.gateStones.push(clone);
          this.glbModels++;
        }
      }
    }
  }

  private buildSkyAndLights(): void {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color('#4a90d9') },
        bottom: { value: new THREE.Color('#cfe8f7') },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
        void main(){ float h = clamp(normalize(vP).y * 1.6 + 0.25, 0.0, 1.0);
        gl_FragColor = vec4(mix(bottom, top, pow(h, 0.8)), 1.0); }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(620, 24, 14), this.skyMat);
    sky.name = 'sky';
    this.scene.add(sky);

    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#4a7c59', 0.95);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2);
    this.scene.add(this.sun, this.sun.target);

    this.sunBall = new THREE.Mesh(
      new THREE.SphereGeometry(14, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#fff3b0', fog: false }));
    this.moonBall = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 12),
      new THREE.MeshBasicMaterial({ color: '#e8ecf7', fog: false }));
    this.scene.add(this.sunBall, this.moonBall);

    const starGeo = new THREE.BufferGeometry();
    const rand = mulberry32(777);
    const pos = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      const a = rand() * Math.PI * 2;
      const y = 0.12 + rand() * 0.88;
      const r = Math.sqrt(1 - y * y) * 410;
      pos.set([Math.cos(a) * r, y * 410, Math.sin(a) * r], i * 3);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: '#ffffff', size: 2.2, sizeAttenuation: false,
      transparent: true, opacity: 0, fog: false, depthWrite: false,
    }));
    this.scene.add(this.stars);

    // Instanced clouds: flattened spheres drifting as one group.
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    this.clouds = new THREE.InstancedMesh(cloudGeo,
      new THREE.MeshLambertMaterial({
        color: '#ffffff', transparent: true, opacity: 0.82,
      }), 22);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    for (let i = 0; i < 22; i++) {
      const a = rand() * Math.PI * 2;
      const r = 60 + rand() * 300;
      const cx = Math.cos(a) * r;
      const cy = 58 + rand() * 26;
      const cz = Math.sin(a) * r;
      this.cloudTransforms.push({ x: cx, y: cy, z: cz, s: 0.8 + rand() * 0.9 });
      m.compose(
        new THREE.Vector3(cx, cy, cz),
        q, new THREE.Vector3(14 + rand() * 16, 2.6 + rand() * 1.6, 7 + rand() * 7));
      this.clouds.setMatrixAt(i, m);
    }
    this.scene.add(this.clouds);
  }

  private buildTerrainMesh(): void {
    const size = WORLD_HALF * 2 + 70;
    const seg = 148; // 680m map, ~44k tris, still 1 draw call
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const tint = new THREE.Color();
    const rand = mulberry32(this.terrain.layout.seed ^ 0xbeef);
    const jitter: number[] = [];
    for (let i = 0; i < pos.count; i++) jitter.push(0.92 + rand() * 0.16);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.terrain.heightAt(x, z);
      pos.setY(i, h);
      const biome = classifyBiome(
        h, this.terrain.moistureAt(x, z), this.terrain.slopeAt(x, z));
      c.set(BIOME_COLORS[biome]);
      // Blend a hint of district colour inside each plaza.
      for (const d of this.terrain.layout.districts) {
        const dist = Math.hypot(x - d.x, z - d.z);
        if (dist < d.radius) {
          tint.set(d.color);
          c.lerp(tint, 0.22 * (1 - dist / d.radius));
        }
      }
      // Far continent warm tint (drier land reads distinct from afar).
      if (x > this.terrain.layout.seaChannel.x1) {
        tint.set('#d9a05b');
        c.lerp(tint, 0.2);
      }
      const j = jitter[i] as number;
      colors.set([c.r * j, c.g * j, c.b * j], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({
      vertexColors: true, flatShading: true,
    }));
    mesh.name = 'terrain';
    this.scene.add(mesh);
  }

  private buildWater(): void {
    this.water = new THREE.Mesh(
      new THREE.CircleGeometry(WORLD_HALF * 1.45, 48),
      new THREE.MeshPhongMaterial({
        color: '#2e86ab', transparent: true, opacity: 0.78,
        shininess: 90, specular: '#bfe8ff',
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_LEVEL;
    this.scene.add(this.water);
  }

  private buildScatter(): void {
    const rand = mulberry32(this.terrain.layout.seed ^ 0x5eed);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const place = (count: number, test: (x: number, z: number, h: number) => boolean) => {
      const mats: THREE.Matrix4[] = [];
      let guard = count * 30;
      while (mats.length < count && guard-- > 0) {
        const x = (rand() * 2 - 1) * (WORLD_HALF - 4);
        const z = (rand() * 2 - 1) * (WORLD_HALF - 4);
        const h = this.terrain.heightAt(x, z);
        if (!test(x, z, h)) continue;
        dummy.position.set(x, h, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        const s = 0.75 + rand() * 0.7;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
      return mats;
    };
    const clearOfPads = (x: number, z: number) =>
      !this.terrain.insidePad(x, z, 1.5);

    // Scatter counts grow sub-linearly vs the 2.6x area (1810 -> 2490
    // instances, density lower far out); draw calls unchanged.
    // Trees: trunk + two canopy layers, 4 draw calls for ~640 trees.
    const treeMats = place(640, (x, z, h) =>
      h > WATER_LEVEL + 0.7 && h < 11 && clearOfPads(x, z)
      && this.terrain.slopeAt(x, z) < 0.55
      && this.terrain.moistureAt(x, z) > 0.3);
    this.scatterMatrices.tree = treeMats;
    const trunk = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.26, 1.6, 7), lambert('#7c4a21'),
      treeMats.length);
    const canopyGeo = new THREE.ConeGeometry(1.5, 3.1, 8);
    canopyGeo.translate(0, 2.9, 0);
    const canopy = new THREE.InstancedMesh(
      canopyGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }),
      treeMats.length);
    const canopy2Geo = new THREE.ConeGeometry(1.0, 2.2, 8);
    canopy2Geo.translate(0, 4.4, 0);
    const canopy2 = new THREE.InstancedMesh(
      canopy2Geo, new THREE.MeshLambertMaterial({ color: '#ffffff' }),
      treeMats.length);
    const treeBlob = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1.35, 14),
      new THREE.MeshBasicMaterial({
        color: '#10240f', transparent: true, opacity: 0.26, depthWrite: false,
      }), treeMats.length);
    const blobM = new THREE.Matrix4();
    treeMats.forEach((mat, i) => {
      trunk.setMatrixAt(i, mat);
      canopy.setMatrixAt(i, mat);
      canopy2.setMatrixAt(i, mat);
      color.setHSL(0.33 + rand() * 0.06, 0.5, 0.26 + rand() * 0.14);
      canopy.setColorAt(i, color);
      color.offsetHSL(0, 0, 0.05);
      canopy2.setColorAt(i, color);
      const p = new THREE.Vector3().setFromMatrixPosition(mat);
      blobM.makeRotationX(-Math.PI / 2).setPosition(p.x, p.y + 0.05, p.z);
      treeBlob.setMatrixAt(i, blobM);
    });
    trunk.geometry.translate(0, 0.8, 0);
    treeBlob.renderOrder = 1;
    this.scatterMeshes.tree = [trunk, canopy, canopy2, treeBlob];
    this.scene.add(trunk, canopy, canopy2, treeBlob);

    // Rocks.
    const rockMats = place(330, (x, z, h) =>
      h > WATER_LEVEL + 0.2 && clearOfPads(x, z));
    this.scatterMatrices.rock = rockMats;
    const rocks = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(0.75, 0),
      new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }),
      rockMats.length);
    rockMats.forEach((mat, i) => {
      rocks.setMatrixAt(i, mat);
      color.setHSL(0.65, 0.05, 0.42 + rand() * 0.22);
      rocks.setColorAt(i, color);
    });
    this.scatterMeshes.rock = [rocks];
    this.scene.add(rocks);

    // Grass tufts + flowers near the meadows.
    const tuftMats = place(760, (x, z, h) =>
      h > WATER_LEVEL + 0.55 && h < 10.5 && this.terrain.slopeAt(x, z) < 0.5);
    const tufts = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.3, 0.75, 6),
      new THREE.MeshLambertMaterial({ color: '#ffffff' }), tuftMats.length);
    tuftMats.forEach((mat, i) => {
      tufts.setMatrixAt(i, mat);
      color.setHSL(0.3 + rand() * 0.08, 0.55, 0.3 + rand() * 0.16);
      tufts.setColorAt(i, color);
    });
    this.scatterMatrices.grass = tuftMats;
    this.scatterMeshes.grass = [tufts];
    this.scene.add(tufts);

    const flowerMats = place(300, (x, z, h) =>
      h > WATER_LEVEL + 0.6 && h < 9 && clearOfPads(x, z));
    const flowers = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.17, 8, 6),
      new THREE.MeshLambertMaterial({ color: '#ffffff' }), flowerMats.length);
    const petal = ['#ff8fab', '#ffd166', '#c3a6ff', '#ffffff', '#ff6b6b'];
    flowerMats.forEach((mat, i) => {
      const m2 = mat.clone();
      const p = new THREE.Vector3().setFromMatrixPosition(m2);
      m2.setPosition(p.x, p.y + 0.42, p.z);
      flowers.setMatrixAt(i, m2);
      color.set(petal[Math.floor(rand() * petal.length)] as string);
      flowers.setColorAt(i, color);
    });
    this.scatterMatrices.flower = flowerMats;
    this.scatterMeshes.flower = [flowers];
    this.scene.add(flowers);

    // Bushes + mushroom groups (primitive first, GLB instancing swaps in).
    const bushMats = place(280, (x, z, h) =>
      h > WATER_LEVEL + 0.6 && h < 10 && clearOfPads(x, z)
      && this.terrain.moistureAt(x, z) > 0.35);
    this.scatterMatrices.bush = bushMats;
    const bushGeo = new THREE.SphereGeometry(0.55, 9, 7);
    bushGeo.scale(1, 0.72, 1);
    bushGeo.translate(0, 0.4, 0);
    const bushes = new THREE.InstancedMesh(
      bushGeo, new THREE.MeshLambertMaterial({ color: '#ffffff' }),
      bushMats.length);
    bushMats.forEach((mat, i) => {
      bushes.setMatrixAt(i, mat);
      color.setHSL(0.34 + rand() * 0.05, 0.5, 0.24 + rand() * 0.12);
      bushes.setColorAt(i, color);
    });
    this.scatterMeshes.bush = [bushes];
    this.scene.add(bushes);

    const mushMats = place(180, (x, z, h) =>
      h > WATER_LEVEL + 0.6 && h < 10 && clearOfPads(x, z)
      && this.terrain.moistureAt(x, z) > 0.45);
    this.scatterMatrices.mushroom = mushMats;
    const mushGeo = new THREE.ConeGeometry(0.42, 0.65, 9);
    mushGeo.translate(0, 0.36, 0);
    const mushrooms = new THREE.InstancedMesh(
      mushGeo, lambert('#c94f4f'), mushMats.length);
    mushMats.forEach((mat, i) => mushrooms.setMatrixAt(i, mat));
    this.scatterMeshes.mushroom = [mushrooms];
    this.scene.add(mushrooms);
  }

  private buildBase(): void {
    const { base } = this.terrain.layout;
    const y = this.terrain.heightAt(base.x, base.z);
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(base.radius * 0.58, 36),
      new THREE.MeshLambertMaterial({ color: '#d9c9a3' }),
    );
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(base.x, y + 0.05, base.z);
    this.scene.add(plaza);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(base.radius * 0.58, base.radius * 0.64, 40),
      new THREE.MeshBasicMaterial({
        color: '#ffd166', transparent: true, opacity: 0.8,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(base.x, y + 0.08, base.z);
    this.scene.add(ring);
    // Signpost with a home sprite.
    const post = new THREE.Group();
    post.name = 'primitive-signpost';
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.11, 2.4, 7), lambert('#7c4a21'));
    pole.position.y = 1.2;
    post.add(pole);
    const sign = textSprite('🏠', 1.15, '#ffd166');
    sign.position.y = 2.7;
    post.add(sign);
    post.position.set(3.4, this.terrain.heightAt(3.4, 6.5), 6.5);
    this.scene.add(post);
    this.bobbers.push({ obj: sign, baseY: 2.7, phase: 0 });
  }

  /** Mystery island dressing: GLB ruin/chest via POI aliases (primitive
   *  fallback inside holders until the manifest swaps real models in). */
  private buildIsland(): void {
    const isl = this.terrain.layout.island;
    const y = this.terrain.heightAt(isl.x, isl.z);
    const ruin = new THREE.Group();
    ruin.userData.poiKind = 'ruin';
    ruin.add(buildRuin('#ffd166'));
    ruin.position.set(isl.x, y, isl.z - 4);
    this.poiGroup.add(ruin);
    const chest = new THREE.Group();
    chest.userData.poiKind = 'chest';
    chest.add(buildStructure('chest'));
    chest.position.set(isl.x + 4, y, isl.z + 3);
    chest.scale.setScalar(1.4);
    this.poiGroup.add(chest);
    const sign = textSprite('🏝️', 2.2, '#ffd166');
    sign.position.set(isl.x, y + 6.5, isl.z);
    this.scene.add(sign);
    this.bobbers.push({ obj: sign, baseY: y + 6.5, phase: 1 });
  }

  /** Floating ⛔ markers along the channel while the sea gate is shut,
   *  plus a ⚔️ sign over the far continent (markers, not models). */
  private buildSeaGateMarkers(): void {
    const { seaChannel, continent } = this.terrain.layout;
    const template = textSprite('⛔', 2.6, '#ff5252');
    for (let z = -240; z <= 240; z += 80) {
      const m = template.clone();
      m.position.set(seaChannel.x0, WATER_LEVEL + 3.2, z);
      m.visible = !this.seaGateOpen;
      this.scene.add(m);
      this.gateMarkers.push(m);
      this.bobbers.push({ obj: m, baseY: WATER_LEVEL + 3.2, phase: z * 0.05 });
    }
    const sign = textSprite('⚔️', 3.2, '#ff5252');
    const cy = this.terrain.heightAt(continent.x, continent.z);
    sign.position.set(continent.x, cy + 9, continent.z);
    this.scene.add(sign);
    this.bobbers.push({ obj: sign, baseY: cy + 9, phase: 2 });
  }

  private rebuildDistricts(): void {
    for (const child of [...this.districtGroup.children]) {
      this.districtGroup.remove(child);
      disposeObject(child);
    }
    this.gateRings = [];
    this.mysteryFogs = [];
    this.bobbers = this.bobbers.filter((b) => b.obj.parent !== null);
    for (const d of this.terrain.layout.districts) {
      const locked = this.locked.has(d.id);
      const y = this.terrain.heightAt(d.x, d.z);
      const site = new THREE.Group();
      site.position.set(d.x, y, d.z);
      const plaza = new THREE.Mesh(
        new THREE.CircleGeometry(d.radius * 0.8, 32),
        new THREE.MeshLambertMaterial({
          color: locked ? '#5a5a66' : d.color, transparent: true, opacity: 0.32,
        }),
      );
      plaza.rotation.x = -Math.PI / 2;
      plaza.position.y = 0.05;
      site.add(plaza);
      const gate = buildGate(d.color, d.icon, locked);
      gate.userData.dressing = 'gate';
      gate.rotation.y = Math.atan2(-d.x, -d.z); // face the base
      site.add(gate);
      // Lesson City gate sign: localized name on a banner-coloured
      // pill over the gate (district colour = city banner colour).
      const sign = labelSprite(
        `${d.icon} ${this.cityLabels[d.id] ?? d.id}`, d.color);
      sign.name = 'city-sign';
      sign.position.set(0, 7.6, 0);
      site.add(sign);
      this.bobbers.push({ obj: sign, baseY: 7.6, phase: d.x + d.z });
      gate.traverse((o) => {
        if (o.name === 'gate-ring') this.gateRings.push(o as THREE.Mesh);
        if (o.name === 'gate-icon') {
          this.bobbers.push({ obj: o, baseY: o.position.y, phase: d.x });
        }
        if (o.name === 'mystery-fog') this.mysteryFogs.push(o);
      });
      // Two huts + a crystal give each district a skyline silhouette.
      const rand = mulberry32(d.x * 1000 + d.z);
      for (let i = 0; i < 2; i++) {
        const a = rand() * Math.PI * 2;
        const hut = new THREE.Group();
        const wall = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 1.7, 2.1),
          lambert(locked ? '#55555f' : '#e8dcc3'));
        wall.position.y = 0.85;
        hut.add(wall);
        const roof = new THREE.Mesh(
          new THREE.ConeGeometry(2.1, 1.4, 4),
          lambert(locked ? '#44444e' : d.color));
        roof.position.y = 2.4;
        roof.rotation.y = Math.PI / 4;
        hut.add(roof);
        hut.userData.dressing = 'hut';
        hut.position.set(Math.cos(a) * 8.5, 0, Math.sin(a) * 8.5);
        hut.rotation.y = rand() * Math.PI;
        site.add(hut);
      }
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.15, 0),
        new THREE.MeshLambertMaterial({
          color: locked ? '#3d3d4d' : d.color,
          emissive: new THREE.Color(locked ? '#000000' : d.color),
          emissiveIntensity: 0.45,
        }),
      );
      crystal.scale.y = 1.9;
      crystal.position.set(0, 3.4, -6.5);
      crystal.name = 'crystal';
      crystal.userData.dressing = 'crystal';
      site.add(crystal);
      this.bobbers.push({ obj: crystal, baseY: 3.4, phase: d.z });
      this.districtGroup.add(site);
    }
    if (Object.keys(this.manifest).length > 0) {
      void this.swapDistrictDressing();
    }
  }

  /**
   * POIs (49: 40 first map + island shrine + 8 continent). Each kind
   * renders via its manifest GLB alias chain (POI_ASSET_KEYS) once the
   * manifest loads; the primitive inside each holder is ONLY the
   * asset-less fallback. Marker sprite + ground ring are shared per
   * kind (6 textures / 6 materials / 1 geometry), holders are
   * distance-culled past the fog, so draw calls stay bounded.
   */
  private buildPois(): void {
    const ringGeo = new THREE.RingGeometry(0.86, 1, 28);
    const ringMats = new Map<PoiKind, THREE.MeshBasicMaterial>();
    const markers = new Map<PoiKind, THREE.Sprite>();
    for (const poi of this.terrain.layout.pois) {
      const style = POI_STYLE[poi.kind];
      const district = this.terrain.layout.districts.find(
        (d) => d.id === poi.districtId);
      const color = poi.districtId === 'continent' ? '#ff5252'
        : district?.color ?? style.color;
      const obj = new THREE.Group();
      obj.userData.poiKind = poi.kind;
      obj.userData.poiId = poi.id;
      // Asset-less fallback only (existing primitives, no new models):
      const fallback = poi.kind === 'chest' ? buildStructure('chest')
        : poi.kind === 'camp' ? buildStructure('campfire')
        : poi.kind === 'tower' ? buildGate(color, style.icon, false)
        : poi.kind === 'risk' ? buildCreature('#8d3b3b')
        : buildRuin(color); // ruin + shrine
      fallback.name = 'primitive';
      if (poi.kind === 'shrine') fallback.scale.setScalar(0.8);
      if (poi.kind === 'risk') fallback.scale.setScalar(1.35);
      obj.add(fallback);
      let ringMat = ringMats.get(poi.kind);
      if (!ringMat) {
        ringMat = new THREE.MeshBasicMaterial({
          color: style.color, transparent: true, opacity: 0.75,
          side: THREE.DoubleSide, depthWrite: false,
        });
        ringMats.set(poi.kind, ringMat);
      }
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.name = 'poi-ring';
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.07;
      ring.scale.setScalar(style.ringR);
      obj.add(ring);
      let template = markers.get(poi.kind);
      if (!template) {
        template = textSprite(style.icon, 1.5, style.color);
        markers.set(poi.kind, template);
      }
      const marker = template.clone();
      marker.name = 'poi-marker';
      marker.position.y = poi.kind === 'tower' ? 8.6 : 3.4;
      obj.add(marker);
      this.bobbers.push({
        obj: marker, baseY: marker.position.y, phase: poi.x * 0.1 + poi.z,
      });
      obj.position.set(poi.x, this.terrain.heightAt(poi.x, poi.z), poi.z);
      obj.rotation.y = Math.atan2(-poi.x, -poi.z);
      this.poiGroup.add(obj);
    }
  }

  private buildRain(): void {
    const count = 900;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    this.rainVel = new Float32Array(count);
    const rand = mulberry32(4242);
    for (let i = 0; i < count; i++) {
      pos.set([(rand() * 2 - 1) * 26, rand() * 26, (rand() * 2 - 1) * 26], i * 3);
      this.rainVel[i] = 17 + rand() * 8;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#a9cdea', size: 0.16, transparent: true, opacity: 0.75,
      depthWrite: false,
    }));
    this.rain.visible = this.weather === 'rain';
    this.scene.add(this.rain);
  }

  // ------------------------------------------------------------ assets
  private async loadAssets(): Promise<void> {
    const url = this.opts.manifestUrl
      ?? `${import.meta.env.BASE_URL}assets3d/manifest.json`;
    this.manifest = await fetchManifest(url);
    if (this.disposed || Object.keys(this.manifest).length === 0) return;
    const heroEntry = this.manifest.hero;
    if (heroEntry) {
      const model = await loadModel(heroEntry);
      if (model && !this.disposed) {
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.name = 'hero-glb';
        this.heroGroup.add(clone);
        this.heroRig.group.visible = false;
        this.heroGlbActive = true;
        this.glbModels++;
        if (model.animations.length) {
          this.heroMixer = new THREE.AnimationMixer(clone);
          const idle = pickClip(model.animations, ['idle']);
          const walk = pickClip(model.animations, ['walk']);
          const run = pickClip(model.animations, ['run']);
          if (idle) this.heroActions.idle = this.heroMixer.clipAction(idle);
          if (walk) this.heroActions.walk = this.heroMixer.clipAction(walk);
          if (run) this.heroActions.run = this.heroMixer.clipAction(run);
          (this.heroActions.idle ?? this.heroActions.walk)?.play();
        }
      }
    }
    // Re-run entity builders so manifest entries swap in.
    if (!this.disposed) {
      this.setCompanions(this.companions.map((c) => c.spec));
      this.setPlacements(this.currentPlacements());
      await this.buildDecor();
      await this.swapPoiModels();
      await this.swapDistrictDressing();
      await this.swapScatter('tree', ['tree-0', 'tree-0', 'tree-1', 'tree-2', 'tree-3'],
        [...DRESSING_ASSET_KEYS.continentTree]);
      await this.swapScatter('rock', ['rock-0', 'rock-0', 'rock-1'],
        [...DRESSING_ASSET_KEYS.continentRock]);
      await this.swapScatter('bush', ['bush']);
      await this.swapScatter('mushroom', ['mushroom']);
      await this.swapScatter('grass', ['grass']);
      await this.swapScatter('flower', ['flower']);
      await this.swapClouds();
      await this.loadGateAssets();
      // Mount/ship/hat may have been equipped before the manifest
      // arrived (primitive fallback) — re-apply so GLBs take over.
      if (this.mountKind) {
        const kind = this.mountKind;
        this.mountKind = null;
        void this.setMount(kind, this.mountSpeedMul);
      }
      if (this.shipSpeedMul > 0 && this.shipAssetKey) {
        const key = this.shipAssetKey;
        this.shipAssetKey = null;
        this.setShip(this.shipSpeedMul, key);
      }
      if (this.cosmeticsState.hat && !this.hatMesh?.userData.shared) {
        if (this.hatMesh) {
          this.heroGroup.remove(this.hatMesh);
          disposeObject(this.hatMesh);
          this.hatMesh = null;
        }
        this.setCosmetics(true, this.cosmeticsState.capeColor);
      }
    }
  }

  /**
   * Base-camp dressing from the CC0 env pack (tent, cart, barrels,
   * lanterns, fence line...). Decor only — store buildings are the
   * placements; these make day one feel inhabited before crafting.
   */
  private async buildDecor(): Promise<void> {
    const decor: { key: string; x: number; z: number; rot?: number; scale?: number }[] = [
      { key: 'decor-tent', x: -8.6, z: 2.6, rot: 0.7 },
      { key: 'decor-cart', x: 9.0, z: -1.6, rot: -0.7 },
      { key: 'decor-barrel', x: 3.3, z: 4.9 },
      { key: 'decor-crate', x: 4.25, z: 4.25, rot: 0.4 },
      { key: 'decor-crate', x: 4.15, z: 5.35, rot: -0.2, scale: 0.8 },
      { key: 'decor-lantern', x: -3.4, z: 6.9 },
      { key: 'decor-lantern', x: 6.9, z: -6.4 },
      { key: 'decor-signpost', x: 3.4, z: 6.5, rot: 0.3 },
      { key: 'decor-chest', x: 2.9, z: -4.7, rot: 0.35 },
      { key: 'decor-resource-stone', x: -7.6, z: -3.2 },
      { key: 'decor-resource-wood', x: 7.2, z: -5.6, rot: 0.5 },
      { key: 'decor-bush', x: -6.4, z: 6.2, scale: 1.5 },
      { key: 'decor-mushroom-group', x: 6.3, z: 6.6, scale: 1.6 },
      // Fence line around the base, open to the south (hero spawn).
      { key: 'decor-fence', x: -10.6, z: 1.5, rot: Math.PI / 2, scale: 1.7 },
      { key: 'decor-fence', x: -10.6, z: -1.2, rot: Math.PI / 2, scale: 1.7 },
      { key: 'decor-fence', x: 10.6, z: 1.5, rot: Math.PI / 2, scale: 1.7 },
      { key: 'decor-fence', x: 10.6, z: -1.2, rot: Math.PI / 2, scale: 1.7 },
      { key: 'decor-fence-doorway', x: -6.2, z: -10.4, rot: 0.25, scale: 1.7 },
      { key: 'decor-fence', x: 6.2, z: -10.4, rot: -0.25, scale: 1.7 },
      // v2.1 dressing (all downloaded GLBs): sea-gate docks both
      // shores, island shipwreck, continent temple/graves/banners,
      // meadow windmill, mountain backdrop, snow pines north.
      { key: 'decor-dock', x: 199, z: 0, rot: Math.PI / 2 },
      { key: 'decor-dock', x: 251, z: 0, rot: -Math.PI / 2 },
      { key: 'decor-banner', x: 196, z: -7, rot: 0.4 },
      { key: 'decor-banner', x: 254, z: 7, rot: -0.4 },
      { key: 'decor-shipwreck', x: 116, z: 252, rot: 0.8, scale: 0.8 },
      { key: 'decor-temple', x: 312, z: -64, rot: -0.5 },
      { key: 'decor-grave', x: 282, z: 42, rot: 0.3 },
      { key: 'decor-grave', x: 286, z: 46, rot: -0.2, scale: 0.85 },
      { key: 'decor-torch', x: 262, z: -18 },
      { key: 'decor-torch', x: 262, z: 18 },
      { key: 'decor-windmill', x: -64, z: 84, rot: 0.6 },
      { key: 'decor-mountain', x: -298, z: -282, rot: 0.4, scale: 2.2 },
      { key: 'decor-mountain', x: 120, z: -300, rot: -0.3, scale: 1.8 },
      { key: 'decor-tree-pine-snow', x: -120, z: -262 },
      { key: 'decor-tree-pine-snow', x: -108, z: -270, scale: 1.25 },
      { key: 'decor-bridge', x: 60, z: 196, rot: 0.9 },
    ];
    // Lesson City themed architecture (real GLBs per city theme).
    for (const site of this.terrain.layout.districts) {
      const keys = CITY_DRESSING_KEYS[site.id] ?? [];
      keys.forEach((key, i) => {
        const a = (i / Math.max(1, keys.length)) * Math.PI * 2 + 0.7;
        decor.push({
          key,
          x: site.x + Math.cos(a) * 11,
          z: site.z + Math.sin(a) * 11,
          rot: -a,
          scale: key === 'decor-temple' || key === 'decor-windmill'
            || key === 'decor-tower-guard' ? 0.75 : 1,
        });
      });
    }
    for (const d of decor) {
      const entry = this.manifest[d.key];
      if (!entry || this.disposed) continue;
      const model = await loadModel(entry);
      if (!model || this.disposed) continue;
      const clone = cloneModel(model);
      clone.userData.shared = true;
      const holder = new THREE.Group();
      holder.add(clone);
      holder.position.set(d.x, this.terrain.heightAt(d.x, d.z), d.z);
      holder.rotation.y = d.rot ?? 0;
      holder.scale.setScalar(d.scale ?? 1);
      this.decorGroup.add(holder);
      this.glbModels++;
      if (d.key === 'decor-signpost') {
        const prim = this.scene.getObjectByName('primitive-signpost');
        if (prim) prim.visible = false;
      }
    }
  }

  /**
   * Swap every POI holder's fallback for its real GLB: first manifest
   * entry found in the kind's alias chain (POI_ASSET_KEYS), loaded once
   * per kind, cloned per site (shared geometry/materials). Markers and
   * rings survive. A kind with no asset keeps its primitive fallback —
   * that means the pack is missing that model (flagged in the report,
   * never silently intended).
   */
  private async swapPoiModels(): Promise<void> {
    const byKind = new Map<PoiKind, THREE.Object3D[]>();
    for (const obj of this.poiGroup.children) {
      const kind = obj.userData.poiKind as PoiKind | undefined;
      if (!kind || obj.userData.glbSwapped || obj.userData.swapPending) continue;
      byKind.set(kind, [...(byKind.get(kind) ?? []), obj]);
    }
    for (const [kind, holders] of byKind) {
      for (const h of holders) h.userData.swapPending = true;
      const entry = POI_ASSET_KEYS[kind]
        .map((key) => this.manifest[key]).find((e) => e !== undefined);
      if (!entry) continue;
      const model = await loadModel(entry);
      if (!model || this.disposed) continue;
      for (const obj of holders) {
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.scale.multiplyScalar(POI_STYLE[kind].scale);
        for (const child of obj.children) {
          if (child.name === 'primitive') child.visible = false;
        }
        obj.add(clone);
        obj.userData.glbSwapped = true;
        this.glbModels++;
      }
    }
  }

  /**
   * District dressing (huts, crystal, gate) swaps to decor GLBs the
   * same way; gate ring/icon/mystery-fog markers survive the swap.
   */
  private async swapDistrictDressing(): Promise<void> {
    const tagged: THREE.Object3D[] = [];
    this.districtGroup.traverse((o) => {
      if (o.userData.dressing && !o.userData.glbSwapped && !o.userData.swapPending) tagged.push(o);
    });
    for (const obj of tagged) {
      obj.userData.swapPending = true;
      const keys = DRESSING_ASSET_KEYS[
        obj.userData.dressing as keyof typeof DRESSING_ASSET_KEYS];
      const entry = keys
        .map((key) => this.manifest[key]).find((e) => e !== undefined);
      if (!entry) continue;
      const model = await loadModel(entry);
      if (!model || this.disposed || !obj.parent) continue;
      const clone = cloneModel(model);
      clone.userData.shared = true;
      if (obj.userData.dressing === 'crystal') {
        // Crystal primitive is a bare mesh: hide it, stand GLB in place.
        (obj as THREE.Mesh).visible = false;
        clone.position.copy(obj.position);
        clone.position.y = 0.12;
        obj.parent.add(clone);
        const bob = this.bobbers.find((b) => b.obj === obj);
        if (bob) { bob.obj = clone; bob.baseY = 0.12; }
      } else {
        for (const child of obj.children) {
          const keep = child.name === 'gate-ring'
            || child.name === 'gate-icon' || child.name === 'mystery-fog';
          if (!keep) child.visible = false;
        }
        obj.add(clone);
      }
      obj.userData.glbSwapped = true;
      this.glbModels++;
    }
  }

  private currentPlacements(): Placement[] {
    // Placements are re-derivable from holder transforms (kind in name).
    return this.placementGroup.children.map((h, i) => ({
      id: (h.userData.placementId as string) ?? `p${i}`,
      kind: (h.userData.kind as StructureKind) ?? 'chest',
      x: h.position.x, z: h.position.z,
      rotationY: h.rotation.y, scale: h.scale.x,
      ...(h.userData.assetKey
        ? { assetKey: h.userData.assetKey as string } : {}),
    }));
  }

  private async swapHolderModel(
    holder: THREE.Group, entry: AssetManifest[string],
  ): Promise<void> {
    const model = await loadModel(entry);
    if (!model || this.disposed || !holder.parent) return;
    const clone = cloneModel(model);
    clone.userData.shared = true;
    holder.add(clone);
    holder.userData.shared = true;
    this.glbModels++;
    const prim = holder.getObjectByName('primitive');
    if (prim) prim.visible = false;
  }

  private async swapCompanionModel(
    entity: CompanionEntity, entry: AssetManifest[string],
  ): Promise<void> {
    const model = await loadModel(entry);
    if (!model || this.disposed || !entity.group.parent) return;
    const clone = cloneModel(model);
    clone.userData.shared = true;
    entity.group.add(clone);
    entity.group.userData.shared = true;
    this.glbModels++;
    const prim = entity.group.getObjectByName('primitive');
    if (prim) prim.visible = false;
    if (model.animations.length) {
      entity.mixer = new THREE.AnimationMixer(clone);
      const idle = pickClip(model.animations, ['idle', 'flying_idle', 'idle_2']);
      const walk = pickClip(model.animations,
        ['walk', 'gallop', 'fast_flying', 'run', 'flying_idle']);
      if (idle) entity.actions.idle = entity.mixer.clipAction(idle);
      if (walk) entity.actions.walk = entity.mixer.clipAction(walk);
      (entity.actions.idle ?? entity.actions.walk)?.play();
    }
  }

  /** Instanced GLB clouds replace the sphere clouds (audit §2 #30). */
  private async swapClouds(): Promise<void> {
    const entry = this.manifest.cloud ?? this.manifest['env-cloud'];
    if (!entry) return;
    const model = await loadModel(entry);
    if (!model || this.disposed) return;
    model.group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.group.matrixWorld).invert();
    const prims: {
      geo: THREE.BufferGeometry;
      mat: THREE.Material | THREE.Material[];
      m: THREE.Matrix4;
    }[] = [];
    model.group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) {
        prims.push({
          geo: mesh.geometry, mat: mesh.material,
          m: new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld),
        });
      }
    });
    if (prims.length === 0) return;
    const holder = new THREE.Group();
    for (const prim of prims) {
      const inst = new THREE.InstancedMesh(
        prim.geo, prim.mat, this.cloudTransforms.length);
      inst.userData.shared = true;
      inst.frustumCulled = false;
      this.cloudTransforms.forEach((c, i) => {
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(c.x, c.y, c.z),
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(0, i * 1.7, 0)),
          new THREE.Vector3(c.s, c.s, c.s));
        inst.setMatrixAt(i, m.multiply(prim.m));
      });
      inst.instanceMatrix.needsUpdate = true;
      holder.add(inst);
    }
    this.clouds.visible = false;
    this.clouds = holder as unknown as THREE.InstancedMesh;
    this.scene.add(holder);
    this.glbModels++;
  }

  /**
   * Replace instanced primitives with GLB scatter. Env GLBs are
   * single-mesh but multi-primitive (trunk+canopy materials), so each
   * primitive becomes one InstancedMesh: draw calls stay at 1-3 per
   * variant while hundreds of instances render. Matrices split across
   * variants by the pattern (tree species / rock shapes). Any load
   * failure keeps the primitive scatter untouched.
   */
  private async swapScatter(
    kind: string, variantKeys: string[], continentKeys: string[] = [],
  ): Promise<void> {
    const mats = this.scatterMatrices[kind] ?? [];
    if (mats.length === 0) return;
    const variants: {
      prims: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; m: THREE.Matrix4 }[];
      subset: THREE.Matrix4[];
    }[] = [];
    // Continent instances (x past the channel) use biome-themed
    // variants when the pack supplies them; otherwise normal variants.
    const eastX = this.terrain.layout.seaChannel.x1;
    const posOf = (m: THREE.Matrix4) =>
      new THREE.Vector3().setFromMatrixPosition(m);
    const continentMats = mats.filter((m) => posOf(m).x > eastX);
    const homeMats = mats.filter((m) => posOf(m).x <= eastX);
    const usableContinent = continentKeys.filter((k) => this.manifest[k]);
    const assignments: { key: string; subset: THREE.Matrix4[] }[] = [];
    const homeKeys = usableContinent.length ? homeMats : mats;
    for (const key of new Set(variantKeys)) {
      assignments.push({
        key,
        subset: homeKeys.filter(
          (_, i) => variantKeys[i % variantKeys.length] === key),
      });
    }
    if (usableContinent.length) {
      for (const key of new Set(usableContinent)) {
        assignments.push({
          key,
          subset: continentMats.filter(
            (_, i) => usableContinent[i % usableContinent.length] === key),
        });
      }
    }
    const uniqueKeys = [...new Set(assignments.map((a) => a.key))];
    const loaded = new Map<string, Awaited<ReturnType<typeof loadModel>>>();
    for (const key of uniqueKeys) {
      const entry = this.manifest[key];
      if (!entry) return;
      const model = await loadModel(entry);
      if (!model || this.disposed) return;
      loaded.set(key, model);
    }
    for (const { key, subset } of assignments) {
      const model = loaded.get(key);
      if (!model) return;
      model.group.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(model.group.matrixWorld).invert();
      const prims: typeof variants[number]['prims'] = [];
      model.group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          prims.push({
            geo: mesh.geometry, mat: mesh.material,
            m: new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld),
          });
        }
      });
      if (prims.length === 0) return;
      variants.push({ prims, subset });
    }
    for (const v of variants) {
      if (v.subset.length === 0) continue;
      for (const prim of v.prims) {
        const inst = new THREE.InstancedMesh(prim.geo, prim.mat, v.subset.length);
        inst.userData.shared = true;
        v.subset.forEach((mat, i) => {
          inst.setMatrixAt(i, mat.clone().multiply(prim.m));
        });
        inst.instanceMatrix.needsUpdate = true;
        this.scene.add(inst);
      }
      this.glbModels++;
    }
    for (const old of this.scatterMeshes[kind] ?? []) {
      if (kind === 'tree' && old.geometry.type === 'CircleGeometry') continue;
      old.visible = false;
    }
  }

  // -------------------------------------------------------------- input
  private bindInput(canvas: HTMLCanvasElement): void {
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      canvas.setPointerCapture(e.pointerId);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()] as [
          { x: number; y: number }, { x: number; y: number }];
        pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        this.camYaw -= dx * 0.0052;
        this.camPitch = clamp(this.camPitch + dy * 0.004, 0.14, 1.15);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()] as [
          { x: number; y: number }, { x: number; y: number }];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) {
          this.camDist = clamp(this.camDist * (pinchDist / d), 7, 17);
        }
        pinchDist = d;
      }
    };
    const onUp = (e: PointerEvent) => { pointers.delete(e.pointerId); };
    const onWheel = (e: WheelEvent) => {
      this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 1.2, 7, 17);
    };
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: true });

    const onKey = (down: boolean) => (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
      }
      if (down && k === 'e' && !e.repeat) this.interact();
      if (down) this.keys.add(k); else this.keys.delete(k);
    };
    const kd = onKey(true);
    const ku = onKey(false);
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    this.disposers.push(() => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    });
  }

  private bindLifecycle(): void {
    const onVis = () => {
      this.paused = document.hidden;
      this.lastTs = performance.now();
    };
    document.addEventListener('visibilitychange', onVis);
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.container);
    this.disposers.push(() => {
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
    });
  }

  private resize(): void {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // -------------------------------------------------------------- frame
  private frame(dt: number): void {
    this.elapsed += dt;
    if (this.dayLengthSec > 0) {
      this.timeOfDay = (this.timeOfDay + dt / this.dayLengthSec) % 1;
    }
    this.applyPalette();
    this.updateHero(dt);
    for (const mixer of this.figureMixers) mixer.update(dt);
    this.updateCompanions(dt);
    this.updateCamera(dt);
    this.updateAmbient(dt);
    this.updateProximity();
    this.updatePerf(dt);
    this.renderer.render(this.scene, this.camera);
  }

  private applyPalette(): void {
    const t = this.timeOfDay;
    let a = PALETTES[0] as Palette;
    let b = PALETTES[PALETTES.length - 1] as Palette;
    for (let i = 0; i < PALETTES.length - 1; i++) {
      const p = PALETTES[i] as Palette;
      const q = PALETTES[i + 1] as Palette;
      if (t >= p.t && t <= q.t) { a = p; b = q; break; }
    }
    const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    const mix = (x: string, y: string) =>
      new THREE.Color(x).lerp(new THREE.Color(y), f);
    (this.skyMat.uniforms.top as { value: THREE.Color }).value = mix(a.top, b.top);
    (this.skyMat.uniforms.bottom as { value: THREE.Color }).value =
      mix(a.bottom, b.bottom);
    (this.scene.fog as THREE.Fog).color.copy(mix(a.fog, b.fog));
    this.sun.color.copy(mix(a.sun, b.sun));
    this.sun.intensity = lerp(a.sunI, b.sunI, f);
    this.hemi.intensity = lerp(a.hemiI, b.hemiI, f);
    (this.stars.material as THREE.PointsMaterial).opacity =
      lerp(a.stars, b.stars, f);
    // Rain dims the world a little.
    if (this.weather === 'rain') {
      this.sun.intensity *= 0.55;
      this.hemi.intensity *= 0.8;
      (this.scene.fog as THREE.Fog).near = 34;
      (this.scene.fog as THREE.Fog).far = 125;
    } else {
      (this.scene.fog as THREE.Fog).near = 55;
      (this.scene.fog as THREE.Fog).far = 190;
    }
    const ang = (t - 0.25) * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    this.sun.position.copy(this.heroPos).addScaledVector(sunDir, 80);
    this.sun.target.position.copy(this.heroPos);
    this.sunBall.position.copy(this.heroPos).addScaledVector(sunDir, 560);
    this.moonBall.position.copy(this.heroPos).addScaledVector(sunDir, -560);
    this.stars.position.copy(this.heroPos);
    if (this.campfireLight) {
      const darkness = lerp(a.stars, b.stars, f);
      this.campfireLight.intensity =
        darkness * (14 + Math.sin(this.elapsed * 11) * 2.5);
    }
  }

  private updateHero(dt: number): void {
    if (this.frozen) {
      this.speed = 0;
      this.heroGroup.position.copy(this.heroPos);
      this.heroGroup.rotation.y = this.heading;
      if (this.heroGlbActive) this.heroMixer?.update(dt);
      return;
    }
    let ix = this.moveInput.x;
    let iy = this.moveInput.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) iy += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy -= 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
    const mag = Math.hypot(ix, iy);
    const sprint = this.keys.has('shift') ? 1.45 : 1;
    const groundHere = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    this.sailing = this.shipSpeedMul > 0 && groundHere < WATER_LEVEL - 0.25;
    const mountBoost = this.mountKind && this.stamina > 0.02
      ? this.mountSpeedMul : 1;
    const maxSpeed = 9.6 * sprint
      * (this.sailing ? this.shipSpeedMul : mountBoost);
    if (mag > 0.08) {
      const nx = ix / Math.max(1, mag);
      const ny = iy / Math.max(1, mag);
      // Camera-relative: forward is away from the camera.
      const fx = -Math.sin(this.camYaw);
      const fz = -Math.cos(this.camYaw);
      const rx = -fz;
      const rz = fx;
      const dx = fx * ny + rx * nx;
      const dz = fz * ny + rz * nx;
      const targetHeading = Math.atan2(dx, dz);
      let diff = targetHeading - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.heading += diff * Math.min(1, dt * 10);
      this.speed = Math.min(maxSpeed, this.speed + dt * 26);
      const vx = Math.sin(this.heading) * this.speed * dt;
      const vz = Math.cos(this.heading) * this.speed * dt;
      const nextX = clamp(this.heroPos.x + vx, -WORLD_HALF, WORLD_HALF);
      const nextZ = clamp(this.heroPos.z + vz, -WORLD_HALF, WORLD_HALF);
      const { seaChannel } = this.terrain.layout;
      if (!this.seaGateOpen && nextX > seaChannel.x0
        && this.heroPos.x < seaChannel.x1) {
        // Sea gate shut: the crossing turns the ship back to the west
        // shore (dramatic, recoverable, nothing lost). Island hop and
        // first-map waters west of x0 are never gated; a hero already
        // on the continent (x>=x1) moves freely and may sail home.
        this.heroPos.x = seaChannel.x0 - 6;
        this.heroPos.z = nextZ;
        this.heading = -Math.PI / 2; // face west, back to shore
        this.speed = 0;
        if (this.elapsed - this.lastSeaGateDeniedAt > 2.5) {
          this.lastSeaGateDeniedAt = this.elapsed;
          this.opts.onSeaGateDenied?.();
        }
      } else if (this.shipSpeedMul > 0
        || this.terrain.heightAt(nextX, nextZ) > WATER_LEVEL - 0.85) {
        // Deep water blocks on foot; with a ship it is sailable
        // (the mystery island is reachable only by boat).
        this.heroPos.x = nextX;
        this.heroPos.z = nextZ;
      } else {
        this.speed *= 0.4;
      }
      const last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(this.heroPos.x - last.x, this.heroPos.z - last.z) > 0.4) {
        this.trail.push({ x: this.heroPos.x, z: this.heroPos.z });
        if (this.trail.length > 500) this.trail.shift();
      }
    } else {
      this.speed = Math.max(0, this.speed - dt * 30);
    }
    const groundY = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    const wading = groundY < WATER_LEVEL ? 0.35 : 0;
    const rideLift = this.sailing ? 0.85 : this.mountKind ? 1.05 : 0;
    const surfaceY = this.sailing
      ? WATER_LEVEL + Math.sin(this.elapsed * 1.6) * 0.08
      : groundY - wading;
    this.heroPos.y += ((surfaceY + rideLift) - this.heroPos.y)
      * Math.min(1, dt * 12);
    // Mount stamina: drains at speed, regenerates when slow/idle.
    if (this.mountKind && this.speed > 6) {
      this.stamina = Math.max(0, this.stamina - dt * 0.045);
    } else {
      this.stamina = Math.min(1, this.stamina + dt * 0.07);
    }
    this.mountGroup.position.set(
      this.heroPos.x, surfaceY, this.heroPos.z);
    this.mountGroup.rotation.y = this.heading;
    this.mountGroup.visible = !this.sailing && this.mountKind !== null;
    if (this.boatGroup) {
      this.boatGroup.visible = this.sailing;
      this.boatGroup.position.set(
        this.heroPos.x, WATER_LEVEL - 0.15
          + Math.sin(this.elapsed * 1.6) * 0.08, this.heroPos.z);
      this.boatGroup.rotation.y = this.heading;
      this.boatGroup.rotation.z = Math.sin(this.elapsed * 1.3) * 0.04;
    }
    this.walkPhase += dt * (4 + this.speed * 1.5) * (this.speed > 0.2 ? 1 : 0);
    this.horseRig?.animate(this.walkPhase * 1.6, clamp(this.speed / 9.6, 0, 1));
    this.mountMixer?.update(dt);
    const amp = clamp(this.speed / 9.6, 0, 1);
    const bob = Math.abs(Math.sin(this.walkPhase)) * 0.09 * amp
      + Math.sin(this.elapsed * 2) * 0.015;
    this.heroGroup.position.copy(this.heroPos);
    this.heroGroup.rotation.y = this.heading;
    if (this.heroGlbActive) {
      this.heroMixer?.update(dt);
      const want = amp > 0.82 && this.heroActions.run
        ? this.heroActions.run
        : amp > 0.12 ? this.heroActions.walk : this.heroActions.idle;
      for (const action of Object.values(this.heroActions)) {
        if (action && action !== want && action.isRunning()) {
          action.fadeOut(0.2);
        }
      }
      if (want && !want.isRunning()) { want.reset().fadeIn(0.2).play(); }
      if (this.heroActions.walk) {
        this.heroActions.walk.timeScale = 0.7 + amp * 0.8;
      }
    } else {
      this.heroRig.animate(this.walkPhase, amp, bob);
    }
    if (this.ghost) {
      const gx = this.heroPos.x + Math.sin(this.heading) * 3.4;
      const gz = this.heroPos.z + Math.cos(this.heading) * 3.4;
      this.ghost.position.set(gx, this.terrain.heightAt(gx, gz), gz);
      this.ghost.rotation.y = this.heading;
    }
  }

  private updateCompanions(dt: number): void {
    const { base } = this.terrain.layout;
    this.companions.forEach((c, i) => {
      c.phase += dt * 3.2;
      let tx = c.group.position.x;
      let tz = c.group.position.z;
      let face = c.group.rotation.y;
      if (c.spec.state === 'follow') {
        const back = Math.min(this.trail.length - 1, (i + 1) * 6);
        const pt = back >= 0 ? this.trail[this.trail.length - 1 - back] : undefined;
        if (pt) {
          const lateral = (i % 2 === 0 ? 1 : -1) * Math.ceil((i + 1) / 2) * 0.9;
          tx = pt.x + Math.cos(this.heading) * lateral;
          tz = pt.z - Math.sin(this.heading) * lateral;
        } else {
          tx = this.heroPos.x - Math.sin(this.heading) * (2 + i);
          tz = this.heroPos.z - Math.cos(this.heading) * (2 + i);
        }
      } else if (c.spec.state === 'work') {
        const a = c.workAngle + Math.sin(this.elapsed * 0.35 + i) * 0.5;
        tx = base.x + Math.cos(a) * 5.6;
        tz = base.z + Math.sin(a) * 5.6;
        face = Math.atan2(base.x - tx, base.z - tz);
      } else {
        const a = c.workAngle;
        tx = base.x + Math.cos(a) * 8.6;
        tz = base.z + Math.sin(a) * 8.6;
      }
      const dx = tx - c.group.position.x;
      const dz = tz - c.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.25 && c.spec.state !== 'sleep') {
        const step = Math.min(dist, dt * clamp(dist * 2.2, 2.2, 9.5));
        c.group.position.x += (dx / dist) * step;
        c.group.position.z += (dz / dist) * step;
        face = Math.atan2(dx, dz);
      }
      let diff = face - c.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.group.rotation.y += diff * Math.min(1, dt * 6);
      const groundY = this.terrain.heightAt(
        c.group.position.x, c.group.position.z);
      const hop = c.spec.state === 'sleep'
        ? Math.sin(this.elapsed * 1.4 + c.phase) * 0.03
        : Math.abs(Math.sin(c.phase)) * (dist > 0.4 ? 0.22 : 0.07);
      c.group.position.y = groundY + hop;
      c.group.rotation.z = c.spec.state === 'sleep'
        ? 0.32 + Math.sin(this.elapsed * 1.4 + c.phase) * 0.04 : 0;
      c.sleepSprite.visible = c.spec.state === 'sleep';
      if (c.sleepSprite.visible) {
        c.sleepSprite.position.y = 1.55
          + Math.sin(this.elapsed * 1.4 + c.phase) * 0.12;
      }
      if (c.mixer) {
        c.mixer.update(dt);
        const moving = dist > 0.4 && c.spec.state !== 'sleep';
        const want = moving ? c.actions.walk : c.actions.idle;
        const other = moving ? c.actions.idle : c.actions.walk;
        if (want && !want.isRunning()) { want.reset().fadeIn(0.25).play(); }
        if (other?.isRunning()) other.fadeOut(0.25);
        const active = want ?? other;
        if (active) {
          active.timeScale = c.spec.state === 'sleep' ? 0.45
            : c.spec.state === 'work' ? 0.8 : 1;
        }
      }
    });
  }

  private updateCamera(dt: number): void {
    const horiz = Math.cos(this.camPitch) * this.camDist;
    const target = new THREE.Vector3(
      this.heroPos.x + Math.sin(this.camYaw) * horiz,
      this.heroPos.y + Math.sin(this.camPitch) * this.camDist + 1.6,
      this.heroPos.z + Math.cos(this.camYaw) * horiz,
    );
    const groundMin = this.terrain.heightAt(target.x, target.z) + 1.1;
    target.y = Math.max(target.y, groundMin, WATER_LEVEL + 1);
    const k = dt >= 1 ? 1 : Math.min(1, dt * 7);
    this.camera.position.lerp(target, k);
    this.camera.lookAt(
      this.heroPos.x, this.heroPos.y + 1.7, this.heroPos.z);
  }

  private updateAmbient(dt: number): void {
    this.water.position.y = WATER_LEVEL + Math.sin(this.elapsed * 0.7) * 0.05;
    this.clouds.rotation.y += dt * 0.004;
    if (this.portalMat) (this.portalMat.uniforms.time as { value: number }).value = this.elapsed;
    for (const b of this.bobbers) {
      if (b.obj.parent) {
        b.obj.position.y = b.baseY + Math.sin(this.elapsed * 1.8 + b.phase) * 0.16;
      }
    }
    this.gateRings.forEach((ring, i) => {
      const s = 1 + Math.sin(this.elapsed * 2.2 + i) * 0.05;
      ring.scale.set(s, s, 1);
    });
    for (const fog of this.mysteryFogs) fog.rotation.y += dt * 0.12;
    this.flames.forEach((flame, i) => {
      const s = 1 + Math.sin(this.elapsed * 13 + i * 2.4) * 0.16;
      flame.scale.set(s, 1 + Math.sin(this.elapsed * 17 + i) * 0.22, s);
    });
    if (this.weather === 'rain') {
      this.rain.position.set(this.heroPos.x, this.heroPos.y, this.heroPos.z);
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - (this.rainVel[i] as number) * dt;
        if (y < 0) y = 26;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
  }

  private updateProximity(): void {
    let district: string | null = null;
    let bestD = DISTRICT_ENTER_R;
    for (const d of this.terrain.layout.districts) {
      const dist = Math.hypot(this.heroPos.x - d.x, this.heroPos.z - d.z);
      if (dist < bestD) { bestD = dist; district = d.id; }
    }
    let poi: PoiSite | null = null;
    let bestP = Number.POSITIVE_INFINITY;
    for (const p of this.terrain.layout.pois) {
      const dist = Math.hypot(this.heroPos.x - p.x, this.heroPos.z - p.z);
      if (dist < POI_STYLE[p.kind].interactR && dist < bestP) {
        bestP = dist; poi = p;
      }
    }
    if (district !== this.nearDistrict) {
      if (this.nearDistrict) this.opts.onExitDistrict?.(this.nearDistrict);
      this.nearDistrict = district;
      if (district) this.opts.onEnterDistrict?.(district);
    }
    if (poi?.id !== this.nearPoi?.id || district !== this.nearDistrict) {
      this.nearPoi = poi;
    }
    const prox: Proximity = {
      districtId: this.nearDistrict,
      poiId: this.nearPoi?.id ?? null,
      poiKind: this.nearPoi?.kind ?? null,
      poiDistrictId: this.nearPoi?.districtId ?? null,
    };
    // Cheap change check via cached JSON on the instance.
    const key = `${prox.districtId}|${prox.poiId}`;
    if (key !== this.lastProxKey) {
      this.lastProxKey = key;
      this.opts.onProximity?.(prox);
    }
  }
  private lastProxKey = '';

  private updatePerf(dt: number): void {
    const fps = 1 / Math.max(dt, 1e-4);
    this.fpsEma = this.fpsEma * 0.94 + fps * 0.06;
    this.frameCount++;
    // Dynamic resolution: protect 30 fps on weak GPUs, sharpen when idle.
    if (this.frameCount % 90 === 0) {
      if (this.fpsEma < 27 && this.resolutionScale > 0.55) {
        this.resolutionScale = Math.max(0.55, this.resolutionScale - 0.12);
        this.renderer.setPixelRatio(this.basePixelRatio * this.resolutionScale);
        this.resize();
      } else if (this.fpsEma > 55 && this.resolutionScale < 1) {
        this.resolutionScale = Math.min(1, this.resolutionScale + 0.07);
        this.renderer.setPixelRatio(this.basePixelRatio * this.resolutionScale);
        this.resize();
      }
    }
    this.statsTimer += dt;
    if (this.statsTimer >= 0.25 && this.opts.onStats) {
      this.statsTimer = 0;
      const ds = this.renderer.domElement.dataset;
      ds.heroX = this.heroPos.x.toFixed(1);
      ds.heroZ = this.heroPos.z.toFixed(1);
      ds.glbModels = String(this.glbModels);
      ds.heroModel = this.heroGlbActive ? 'glb' : 'primitive';
      ds.mounted = this.mountKind ?? '';
      ds.sailing = this.sailing ? '1' : '0';
      ds.stamina = this.stamina.toFixed(2);
      ds.region = this.heroRegion();
      ds.seaGate = this.seaGateOpen ? 'open' : 'closed';
      ds.gateOpen = this.gateOpenVisual ? '1' : '0';
      // POI holders past the fog are culled (bounded draw calls).
      for (const obj of this.poiGroup.children) {
        obj.visible = Math.hypot(
          obj.position.x - this.heroPos.x,
          obj.position.z - this.heroPos.z) < 175;
      }
      for (const obj of this.regionGroup.children) {
        obj.visible = Math.hypot(
          obj.position.x - this.heroPos.x,
          obj.position.z - this.heroPos.z) < 200;
      }
      if (this.opts.gateSite) {
        this.gateGroup.visible = Math.hypot(
          this.opts.gateSite.x - this.heroPos.x,
          this.opts.gateSite.z - this.heroPos.z) < 230;
      }
      this.opts.onStats({
        fps: Math.round(this.fpsEma),
        drawCalls: this.renderer.info.render.calls,
        triangles: this.renderer.info.render.triangles,
        timeOfDay: this.timeOfDay,
        heroX: this.heroPos.x, heroZ: this.heroPos.z,
        heading: this.heading,
        resolutionScale: this.resolutionScale,
        glbModels: this.glbModels,
        stamina: this.stamina,
        sailing: this.sailing,
        region: this.heroRegion(),
      });
    }
  }
}

export { blobShadow };
