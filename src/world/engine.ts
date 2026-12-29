/**
 * BLISS DIMENSIONS 3D world engine (Three.js, WebGL2).
 *
 * Budget for Galaxy-M12-class hardware: instanced scatter (KayKit
 * Forest + Quaternius MegaKit, CC0), one height function, fog,
 * dynamic resolution scale. v2.2 visual overhaul: HDRI environment
 * lighting (Poly Haven CC0), PCFSoft shadow map 1024 following the
 * hero (±38m), PBR terrain splat (Poly Haven CC0, tinted), instanced
 * wind grass cards, golden-hour default, closer shoulder camera,
 * Rapier character-controller collision (physics.ts, lazy WASM with
 * analytic fallback), locomotion state machine with crossfades.
 * No bloom/post chain: a full-screen pass is the wrong spend on
 * Mali-G52-class GPUs; ACES + exposure + fog carry the grade.
 * Honest limit: no M12 device proof yet; headless fps is SwiftShader.
 * HARD RULE: visible models are downloaded GLB assets (manifest decor
 * aliases, see POI_ASSET_KEYS / DRESSING_ASSET_KEYS in types.ts);
 * primitives below are ONLY the asset-less runtime fallback.
 *
 * The engine knows geography and entities only. Learning/game logic
 * (what a district means, what a chest grants) lives in React and is
 * reached through callbacks.
 */
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import {
  WorldPhysics, pushOutOfCircles, segmentCircleHit,
  type CapsuleProfile, type ColliderSpec,
} from './physics';
import {
  canTravelTo, commitTerritory, legaliseSpawn, territoryVerdict,
  type TerritoryCtx,
} from '../lib/rings';
import {
  BIOME_COLORS, CLIMB_GRADIENT, TerrainField, WATER_LEVEL, WORLD_HALF,
  WORLD_SEED, classifyBiome, type PoiSite,
} from './terrain';
import { EnemyAgents } from './agents';
import type { CompanionCombatProfile } from '../lib/summonCombat';
import {
  chooseCompanionIntent, steerArrive, steerSeparation,
  type CompanionIntent,
} from '../lib/brain';
import { clamp, lerp, mulberry32 } from './noise';
import {
  blobShadow, buildBoat, buildCreature, buildGate, buildHero,
  buildHorse, buildRuin, buildStructure, disposeObject,
  lambert, textSprite, type HeroRig,
} from './primitives';
import { cloneModel, fetchManifest, loadModel, pickClip } from './assets';
import {
  CITY_DRESSING_KEYS, DRESSING_ASSET_KEYS, POI_ASSET_KEYS,
  type AssetEntry, type AssetManifest, type CompanionSpec, type Placement, type PoiKind,
  type Proximity, type StructureKind, type WorldOptions, type WorldRegion,
} from './types';

interface Palette {
  t: number; top: string; bottom: string; fog: string;
  sun: string; sunI: number; hemiI: number; stars: number;
}
const PALETTES: Palette[] = [
  { t: 0.0, top: '#0b1026', bottom: '#1c2447', fog: '#141a33', sun: '#8fb7ff', sunI: 0.25, hemiI: 0.35, stars: 1 },
  { t: 0.22, top: '#2c3e70', bottom: '#e8a06a', fog: '#8d7d8f', sun: '#ffb37a', sunI: 0.9, hemiI: 0.55, stars: 0.25 },
  { t: 0.32, top: '#1e8fe8', bottom: '#fff0c2', fog: '#d8f0f2', sun: '#fff2d9', sunI: 2.25, hemiI: 1.12, stars: 0 },
  { t: 0.5, top: '#1593e6', bottom: '#f2fbff', fog: '#d9f2f7', sun: '#ffffff', sunI: 2.55, hemiI: 1.22, stars: 0 },
  { t: 0.68, top: '#2b7cd3', bottom: '#ffcf8f', fog: '#e8d9ae', sun: '#ffdf9e', sunI: 2.1, hemiI: 0.9, stars: 0 },
  { t: 0.78, top: '#3a3f7d', bottom: '#f08a4b', fog: '#9a7d8a', sun: '#ff9a5c', sunI: 0.8, hemiI: 0.55, stars: 0.3 },
  { t: 0.88, top: '#101736', bottom: '#2a2f57', fog: '#1a2040', sun: '#8fb7ff', sunI: 0.25, hemiI: 0.35, stars: 1 },
  { t: 1.0, top: '#0b1026', bottom: '#1c2447', fog: '#141a33', sun: '#8fb7ff', sunI: 0.25, hemiI: 0.35, stars: 1 },
];

interface CompanionEntity {
  spec: CompanionSpec;
  group: THREE.Group;
  phase: number;
  vx: number; vz: number;
  intent: CompanionIntent; intentTimer: number;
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
  private camPitch = 0.32;
  private camDist = 10.4;
  private camTargetSmooth = new THREE.Vector3(0, 2, 9);
  private sprintHeld = false;
  /** Smooth sprint blend 0..1 (no speed cliff at the stick rim). */
  private sprintBlend = 0;
  private heroLight: THREE.PointLight | null = null;
  private cloudMat: THREE.MeshLambertMaterial | null = null;
  private siteGroup = new THREE.Group();
  private challengeGroup = new THREE.Group();
  private companionReactUntil = 0;
  private companionReactKind: 'celebrate' | 'encourage' | 'warn' = 'celebrate';
  private companionGuard = false;
  // Summon law (v2.5): companions live in capsules, NOT glued
  // following. Only the summoned one is out; work-state companions
  // are out at base. Throw/release drama reuses one sphere+ring.
  private summonedId: string | null = null;
  /** Companion combat HP (v2.6); faint -> capsule, rests, no loss. */
  private companionHp = 60;
  private throwFx: {
    mesh: THREE.Mesh; ring: THREE.Mesh; t: number;
    from: THREE.Vector3; to: THREE.Vector3;
  } | null = null;
  private partnerFxKind = '';
  private companionCombat: CompanionCombatProfile | null = null;
  private companionBolt: {
    mesh: THREE.Mesh; label: THREE.Sprite; t: number;
    from: THREE.Vector3; to: THREE.Vector3;
  } | null = null;
  private companionLastHit = '';
  private ringGroup: THREE.Group | null = null;
  private ringPassed = -1;
  // Territory law (v2.6 ring seal): verdict ctx set at construction
  // (before frame 1, never gated on heroReady) + on change. Every
  // heroPos writer commits through commitHeroPos().
  private territory: TerritoryCtx = {
    passed: 0, hasShip: false, seaGateOpen: false, gateEarned: false,
  };
  private territoryBypass = false;
  private lastTerritoryDeniedAt = -99;
  /** Splash input freeze: keyboard/joystick/actions dead until the
   *  hero settles (audit S0-3 — law off + keys live was the escape). */
  private inputLocked = true;
  // Swim look (v2.6): smoothed body pitch/roll, stroke phase, tread,
  // pooled wake foam + splash/bubble particles, wet sheen/drips.
  private heroPitchSmooth = 0;
  private heroRollSmooth = 0;
  private swimPhase = 0;
  private treadTimer = 0;
  private treading = false;
  private wasSwimming = false;
  private wasDiving = false;
  private wetUntil = -1;
  private dripUntil = -1;
  private underwaterK = 0;
  private heroArmL: THREE.Object3D | null = null;
  private heroArmR: THREE.Object3D | null = null;
  private wakeMesh: THREE.InstancedMesh | null = null;
  private wakePool: { x: number; z: number; life: number; max: number }[] = [];
  private wakeCursor = 0;
  private wakeAcc = 0;
  private splashPoints: THREE.Points | null = null;
  private splashPos = new Float32Array(256 * 3);
  private splashCol = new Float32Array(256 * 3);
  private splashVel = new Float32Array(256 * 3);
  private splashLife = new Float32Array(256);
  private splashCursor = 0;
  private bubbleAcc = 0;
  private wadeRippleAcc = 0;
  // Locomotion / physics state (v2.2)
  private readonly physics = new WorldPhysics();
  private vy = 0;
  private airborne = false;
  private landTimer = 0;
  private knockback = new THREE.Vector3();
  private heroAnimState = 'idle';
  private collisionHit = false;
  private heroActionsAll: Record<string, THREE.AnimationAction> = {};
  private grassCards: THREE.InstancedMesh[] = [];
  private grassCardData: { x: number; z: number; s: number; rot: number }[][] = [];
  private grassMat: THREE.MeshLambertMaterial[] = [];
  private waterNormal: THREE.Texture | null = null;
  private fillLight: THREE.DirectionalLight | null = null;
  private heroBlob: THREE.Mesh | null = null;
  private readonly heroGroup = new THREE.Group();
  private heroRig: HeroRig;
  private heroMixer: THREE.AnimationMixer | null = null;
  private heroActions: Record<string, THREE.AnimationAction | undefined> = {};
  private heroGlbActive = false;
  /** True once exactly one hero (GLB or primitive fallback) is revealed. */
  private heroSettled = false;
  private sensitivity = 1;
  private qualityTier: 'auto' | 'performance' | 'quality' = 'auto';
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
  private regionLabels: {
    label: THREE.Object3D; ring: THREE.Object3D; x: number; z: number; radius: number;
  }[] = [];
  private shadowProxies: {
    inst: THREE.InstancedMesh; subset: THREE.Matrix4[]; primM: THREE.Matrix4;
  }[] = [];
  private proxyAnchor = new THREE.Vector2(1e9, 1e9);
  private heroCapeMat: THREE.MeshStandardMaterial | null = null;

  private manifest: AssetManifest = {};
  private scatterMatrices: Record<string, THREE.Matrix4[]> = {};
  private decorGroup = new THREE.Group();
  private decorMixers: THREE.AnimationMixer[] = [];
  private challengePropToken = 0;
  private figureGroup = new THREE.Group();
  private frozen = false;
  private glbModels = 0;
  private scatterMeshes: Record<string, THREE.InstancedMesh[]> = {};

  // Perf
  private fpsEma = 60;
  private lastRealDt = 1 / 60;
  private frameCount = 0;
  private resolutionScale = 0.85;
  private readonly basePixelRatio: number;
  private statsTimer = 0;
  private paused = false;
  // v2.4 locomotion + living enemies
  private readonly agents: EnemyAgents;
  private heroHp = 100;
  private heroStateStr = 'idle';
  private crouchHeld = false;
  private swimming = false;
  private diving = false;
  private climbing = false;
  private gliding = false;
  private sliding = false;
  private slideDirX = 0;
  private slideDirZ = 0;
  private slideTime = 0;
  private dodgeTimer = 0;
  private dodgeCooldown = 0;
  private dodgeDirX = 0;
  private dodgeDirZ = 0;
  private attackTimer = 0;
  private attackCooldown = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private fallPeakY = 0;
  private mantleT = 0;
  private mantleDur = 0.45;
  private mantleFrom = new THREE.Vector3();
  private mantleTo = new THREE.Vector3();
  private staminaDelay = 0;
  private exhausted = false;
  private climbSlipTimer = 3;
  private deathTimer = 0;
  /** Forgetting-field intensity 0..1 (staging only, lib/forgetting). */
  private forgettingIntensity = 0;
  private companionSense = { forgetting: 0, alert: 0, charge: 0, vitality: 1 };
  private heroBreathPhase = 0;
  private statsTick = 0;
  // Preallocated palette temps: applyPalette runs every frame and
  // must not allocate (GC hitches on A55 WebView).
  private readonly tmpColorA = new THREE.Color();
  private readonly tmpColorB = new THREE.Color();
  private readonly tmpSunDir = new THREE.Vector3();
  private readonly tmpFocus = new THREE.Vector3();
  private lastDamageAt = -99;
  private lastDodgeThroughAt = -99;
  private animLockUntil = 0;
  private inputDirX = 0;
  private inputDirZ = 0;
  private camMulSmooth = 1;
  private camPitchOffSmooth = 0;
  private heroScaleYSmooth = 1;

  constructor(container: HTMLElement, opts: WorldOptions = {}) {
    this.container = container;
    this.opts = opts;
    this.terrain = new TerrainField(opts.seed ?? WORLD_SEED);
    this.agents = new EnemyAgents(this.terrain, {
      damageHero: (amount, kind, dirX, dirZ) =>
        this.damageHero(amount, kind, dirX, dirZ),
      onEvent: (kind, x, z) => this.opts.onEnemyEvent?.(kind, x, z),
      onThief: (stole) => {
        if (stole) this.opts.onHeroHit?.(this.heroHp, 'thief');
      },
    });
    this.agents.setObstacleQuery(
      (x, z, r) => this.physics.queryCircles(x, z, r));
    this.timeOfDay = opts.timeOfDay ?? 0.55; // bright late-afternoon vista
    this.dayLengthSec = opts.dayLengthSec ?? 480;
    this.weather = opts.weather ?? 'clear';
    this.locked = new Set(opts.lockedDistricts ?? []);
    // Territory ctx BEFORE spawn/frame 1: spawn is legalised
    // against the law (denied -> radial clamp, unearned exempt
    // zone -> base), so a laundered save cannot start outside.
    if (opts.territory) this.territory = { ...opts.territory };
    this.territoryBypass = opts.territoryBypass ?? false;
    if (opts.spawn) {
      const legal = this.territoryBypass
        ? { x: opts.spawn.x, z: opts.spawn.z }
        : legaliseSpawn(opts.spawn.x, opts.spawn.z, this.territory);
      this.heroPos.set(legal.x, 0, legal.z);
      this.heading = opts.spawn.heading;
      this.camTargetSmooth.set(legal.x, 2, legal.z);
    }
    this.sensitivity = opts.sensitivity ?? 1;
    this.qualityTier = opts.quality ?? 'auto';
    this.resolutionScale = this.qualityTier === 'performance' ? 0.6
      : this.qualityTier === 'quality' ? 1 : 0.85;
    this.seaGateOpen = opts.seaGateOpen ?? false;
    this.cityLabels = opts.cityLabels ?? {};

    this.renderer = new THREE.WebGLRenderer({
      antialias: true, powerPreference: 'high-performance',
    });
    // M12 fill budget: cap 1.5 (was 1.75); adaptive ladder scales down.
    this.basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(this.basePixelRatio * this.resolutionScale);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = this.renderer.domElement;
    canvas.dataset.testid = 'world-canvas';
    canvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;';
    container.appendChild(canvas);

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 900);
    this.scene.fog = new THREE.Fog('#e8d9b8', 60, 260);

    this.buildSkyAndLights();
    if (this.qualityTier === 'performance') this.sun.castShadow = false;
    this.buildTerrainMesh();
    this.buildWater();
    this.buildScatter();
    this.buildMegaTrees();
    this.buildBase();
    this.buildIsland();
    this.buildSeaGateMarkers();
    this.buildRegionsAndGate();
    this.rebuildDistricts();
    this.buildPois();
    this.scene.add(this.districtGroup, this.poiGroup,
      this.placementGroup, this.companionGroup, this.decorGroup, this.figureGroup, this.mountGroup, this.regionGroup, this.gateGroup, this.siteGroup, this.challengeGroup, this.agents.group);
    this.setPlacements(opts.placements ?? []);
    this.setCompanions(opts.companions ?? []);

    this.heroRig = buildHero();
    // AUDIT Bug 1: primitive fallback starts HIDDEN. Exactly one hero
    // is revealed by loadAssets (GLB on success, primitive only on
    // failure/timeout) behind the loading splash — no visible swap.
    this.heroRig.group.visible = false;
    this.heroGroup.add(this.heroRig.group);
    this.heroBlob = blobShadow(0.62);
    this.heroBlob.position.y = 0.04;
    this.scene.add(this.heroBlob);
    this.heroPos.y = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    // Hero rim/key light (v2.3): the back view must never read as a
    // dark blob — a warm point light rides just behind/above him.
    this.heroLight = new THREE.PointLight('#ffe0b3', 14, 9, 1.6);
    this.heroLight.position.set(0, 3.1, -1.6);
    this.heroGroup.add(this.heroLight);
    this.scene.add(this.heroGroup);

    this.buildRain();
    this.bindInput(canvas);
    this.bindLifecycle();
    this.resize();
    this.applyPalette();
    this.updateCamera(1);
    void this.loadAssets();
    void this.loadEnvironment();
    // Obstacle circles + queued Rapier colliders exist from frame 1
    // (analytic agents/companion push-out must not wait for WASM).
    this.buildColliders();
    void this.physics.init();
    this.buildGrassCards();
    this.buildSwimFx();

    this.lastTs = performance.now();
    const loop = (ts: number) => {
      if (this.disposed) return;
      this.raf = requestAnimationFrame(loop);
      const realDt = (ts - this.lastTs) / 1000;
      const dt = Math.min(0.1, realDt);
      this.lastRealDt = realDt;
      this.lastTs = ts;
      if (!this.paused && dt > 0) this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ---------------------------------------------------------- public API
  setMoveInput(x: number, y: number): void {
    if (this.inputLocked) { this.moveInput = { x: 0, y: 0 }; return; }
    this.moveInput = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }
  /** Territory law context (sync, before frame 1 + on change). If a
   *  predicate is lost while the hero stands in that zone, the
   *  commit rule lets him retreat — never a yank across the map. */
  setTerritory(ctx: TerritoryCtx): void {
    this.territory = { ...ctx };
  }
  get territoryCtx(): TerritoryCtx { return { ...this.territory }; }
  /** Splash freeze release (hero settled / safety reveal). */
  setInputLocked(locked: boolean): void {
    this.inputLocked = locked;
    if (locked) { this.moveInput = { x: 0, y: 0 }; this.keys.clear(); }
  }
  get isInputLocked(): boolean { return this.inputLocked; }
  /** Verdict at a point under current law (UI/defence checks). */
  verdictAt(x: number, z: number): 'legal' | 'exempt' | 'denied' {
    return this.territoryBypass ? 'legal'
      : territoryVerdict(x, z, this.territory);
  }
  private notifyTerritoryDenied(): void {
    if (this.elapsed - this.lastTerritoryDeniedAt < 2.5) return;
    this.lastTerritoryDeniedAt = this.elapsed;
    this.opts.onTerritoryDenied?.();
  }
  /** Clear transient motion a wall/teleport must not carry over. */
  private clearTransientMotion(): void {
    this.mantleT = 0;
    this.dodgeTimer = 0;
    this.knockback.set(0, 0, 0);
    this.jumpBufferTimer = 0;
    this.coyoteTimer = 0;
  }
  /**
   * THE heroPos writer gate (v2.6): every spawn/teleport/mantle/
   * climb/movement commit routes here. Denial projects radially
   * (slide along the ring wall) or axis-slides at an exempt-zone
   * edge, strips outward knockback, and notifies (throttled).
   * Returns true when the proposal was accepted untouched.
   */
  private commitHeroPos(
    nextX: number, nextZ: number, notify = true,
  ): boolean {
    const cx = clamp(nextX, -WORLD_HALF, WORLD_HALF);
    const cz = clamp(nextZ, -WORLD_HALF, WORLD_HALF);
    if (this.territoryBypass) {
      this.heroPos.x = cx; this.heroPos.z = cz;
      return true;
    }
    const r = commitTerritory(
      this.heroPos.x, this.heroPos.z, cx, cz, this.territory);
    this.heroPos.x = r.x;
    this.heroPos.z = r.z;
    if (r.denied) {
      // Strip radial-outward knockback so a shove cannot re-cross.
      const d = Math.hypot(r.x, r.z);
      if (d > 1e-4) {
        const rx = r.x / d; const rz = r.z / d;
        const outward = this.knockback.x * rx + this.knockback.z * rz;
        if (outward > 0) {
          this.knockback.x -= rx * outward;
          this.knockback.z -= rz * outward;
        }
      }
      if (notify) this.notifyTerritoryDenied();
    }
    return !r.denied;
  }
  /** Sprint hold (joystick rim / UI button); Shift key also works. */
  setSprint(on: boolean): void { this.sprintHeld = on; }
  /** Settings: camera-drag sensitivity multiplier (0.4..2.5). */
  setSensitivity(v: number): void {
    this.sensitivity = clamp(v, 0.4, 2.5);
  }
  /** Settings: render quality tier (resolution + shadows + ladder). */
  setQuality(tier: 'auto' | 'performance' | 'quality'): void {
    this.qualityTier = tier;
    this.resolutionScale = tier === 'performance' ? 0.6
      : tier === 'quality' ? 1 : 0.85;
    this.renderer.setPixelRatio(this.basePixelRatio * this.resolutionScale);
    this.sun.castShadow = tier !== 'performance';
    this.resize();
  }
  /**
   * Jump press (edge-triggered): buffered 0.15s, coyote time 0.12s.
   * No jump while swimming/sailing; while climbing it detaches with
   * a leap away from the face.
   */
  jump(): void {
    if (this.inputLocked || this.frozen || this.sailing || this.swimming || this.deathTimer > 0) return;
    if (this.climbing) {
      const g = this.terrain.gradientAt(this.heroPos.x, this.heroPos.z);
      const m = Math.max(g.magnitude, 1e-4);
      this.climbing = false;
      this.airborne = true;
      this.vy = 5.6;
      this.fallPeakY = this.heroPos.y;
      this.knockback.set((-g.gx / m) * 4.6, 0, (-g.gz / m) * 4.6);
      this.setHeroAnim('jump', 0.08);
      return;
    }
    if (this.mantleT > 0) return;
    this.jumpBufferTimer = 0.15;
    if (!this.airborne || this.coyoteTimer > 0) this.doJump();
  }
  private doJump(): void {
    this.vy = this.mountKind ? 5.2 : 6.4;
    this.airborne = true;
    this.gliding = false;
    this.sliding = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.fallPeakY = this.heroPos.y;
    this.setHeroAnim('jump', 0.08);
  }
  /** Dodge roll: burst in input/heading direction, i-frames, cooldown. */
  dodge(): void {
    if (this.inputLocked || this.frozen || this.deathTimer > 0 || this.dodgeCooldown > 0
      || this.swimming || this.climbing || this.sailing || this.mountKind
      || this.mantleT > 0 || this.stamina < 0.12) return;
    const hasInput = Math.hypot(this.inputDirX, this.inputDirZ) > 0.1;
    this.dodgeDirX = hasInput ? this.inputDirX : Math.sin(this.heading);
    this.dodgeDirZ = hasInput ? this.inputDirZ : Math.cos(this.heading);
    this.heading = Math.atan2(this.dodgeDirX, this.dodgeDirZ);
    this.dodgeTimer = 0.42;
    this.dodgeCooldown = 0.95;
    this.sliding = false;
    this.drainStamina(0.16);
    this.setHeroAnim('roll', 0.06, true);
  }
  /** Crouch/sneak hold: slow, shrinks enemy vision; sprint+downhill = slide. */
  setCrouch(on: boolean): void {
    if (this.inputLocked) return;
    this.crouchHeld = on;
    if (!on && this.slideTime > 0.45) this.sliding = false;
  }
  get crouching(): boolean { return this.crouchHeld; }
  /**
   * Context action: dive/surface while swimming, drop from a climb,
   * mantle a ledge (0.4..2.2m) or start climbing a steep face when
   * grounded, toggle glide while airborne.
   */
  contextAction(): void {
    if (this.inputLocked || this.frozen || this.deathTimer > 0 || this.mantleT > 0) return;
    if (this.swimming) {
      if (this.diving) { this.diving = false; return; }
      const ground = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
      if (WATER_LEVEL - ground > 1.0) this.diving = true;
      return;
    }
    if (this.climbing) {
      const g = this.terrain.gradientAt(this.heroPos.x, this.heroPos.z);
      const m = Math.max(g.magnitude, 1e-4);
      this.climbing = false;
      this.airborne = true;
      this.vy = 0;
      this.fallPeakY = this.heroPos.y;
      this.knockback.set((-g.gx / m) * 2.6, 0, (-g.gz / m) * 2.6);
      return;
    }
    if (this.airborne) {
      if (this.gliding) { this.gliding = false; return; }
      const ground = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
      if (this.heroPos.y - ground > 2.2 && this.stamina > 0.03
        && !this.mountKind && !this.sailing) {
        this.gliding = true;
        this.vy = Math.max(this.vy, -1.2);
        this.setHeroAnim('glide', 0.14);
      }
      return;
    }
    if (this.sailing || this.mountKind) return;
    if (this.tryMantle()) return;
    // Facing a steep face: start climbing it.
    const fx = Math.sin(this.heading); const fz = Math.cos(this.heading);
    const px = this.heroPos.x + fx * 1.0;
    const pz = this.heroPos.z + fz * 1.0;
    const g = this.terrain.gradientAt(px, pz);
    if (g.magnitude > CLIMB_GRADIENT && this.stamina > 0.03
      && this.terrain.heightAt(px, pz) > this.heroPos.y + 0.2) {
      this.climbing = true;
      this.heading = Math.atan2(g.gx, g.gz);
      this.setHeroAnim('climb', 0.14);
    }
  }
  /** Melee swing: hits living agents in a frontal arc, staggers them. */
  attack(): void {
    if (this.inputLocked || this.frozen || this.deathTimer > 0 || this.attackCooldown > 0
      || this.climbing || this.sailing || this.mantleT > 0) return;
    this.attackCooldown = 0.45;
    this.attackTimer = 0.3;
    this.setHeroAnim('attack', 0.06, true);
    if (!this.swimming && !this.airborne) {
      this.knockback.set(
        Math.sin(this.heading) * 2.4, 0, Math.cos(this.heading) * 2.4);
    }
    this.agents.hitArc(
      this.heroPos.x, this.heroPos.z, this.heading, 2.7, 1.9, 4,
      { dodgeThrough: this.elapsed - this.lastDodgeThroughAt < 1.4 });
  }
  /** Current locomotion state (also in WorldStats.heroState). */
  get heroState(): string { return this.heroStateStr; }
  get heroHealth(): number { return this.heroHp; }
  private drainStamina(amount: number): void {
    this.stamina = clamp(this.stamina - amount, 0, 1);
    this.staminaDelay = 0.75;
    if (this.stamina <= 0.01) this.exhausted = true;
  }
  private tryMantle(): boolean {
    const fx = Math.sin(this.heading); const fz = Math.cos(this.heading);
    for (const reach of [1.05, 1.45]) {
      const px = this.heroPos.x + fx * reach;
      const pz = this.heroPos.z + fz * reach;
      const topY = this.terrain.heightAt(px, pz);
      const rise = topY - this.heroPos.y;
      if (rise >= 0.4 && rise <= 2.2
        && this.terrain.gradientAt(px, pz).magnitude < CLIMB_GRADIENT
        && topY > WATER_LEVEL - 0.1) {
        this.startMantle(px, topY, pz, 0.42);
        return true;
      }
    }
    return false;
  }
  private startMantle(x: number, y: number, z: number, dur: number): void {
    // Territory law: a mantle whose target is denied never starts
    // (shore-exit onto unearned dry land was a window amplifier).
    if (!this.territoryBypass
      && !canTravelTo(x, z, this.territory)) {
      this.notifyTerritoryDenied();
      return;
    }
    if (this.swimming) {
      // Shore exit polish: splash + drips + wet sheen.
      this.spawnSplash(this.heroPos.x, WATER_LEVEL, this.heroPos.z, 14, 1);
      this.dripUntil = this.elapsed + 1.5;
      this.wetUntil = this.elapsed + 4;
    }
    this.mantleFrom.copy(this.heroPos);
    this.mantleTo.set(
      clamp(x, -WORLD_HALF, WORLD_HALF), y, clamp(z, -WORLD_HALF, WORLD_HALF));
    this.mantleDur = dur;
    this.mantleT = dur;
    this.climbing = false;
    this.swimming = false;
    this.diving = false;
    this.airborne = false;
    this.gliding = false;
    this.vy = 0;
    this.speed = 0;
    this.setHeroAnim('mantle', 0.1, true);
  }
  /**
   * Damage entry point (agents, fall, drowning). Dodge-roll i-frames
   * and frozen encounters eat the hit. Death soft-respawns at base.
   */
  private damageHero(
    amount: number, kind: string, dirX: number, dirZ: number,
  ): boolean {
    if (this.frozen || this.deathTimer > 0 || amount <= 0) return false;
    if (this.dodgeTimer > 0) return false; // i-frames
    this.heroHp = clamp(this.heroHp - amount, 0, 100);
    // Summoned companion shares the fight: splash damage can faint
    // it to its capsule (ethical failure: rests, no bond loss).
    if (this.summonedId && kind !== 'fall' && kind !== 'drown') {
      this.companionHp -= amount * 0.6;
      if (this.companionHp <= 0) {
        this.companionHp = 60;
        this.setSummoned(null);
        this.opts.onCompanionFaint?.();
      }
    }
    this.lastDamageAt = this.elapsed;
    const len = Math.hypot(dirX, dirZ);
    if (len > 0.01) {
      this.knockback.set((dirX / len) * 6.5, 0, (dirZ / len) * 6.5);
    }
    this.setHeroAnim('hit', 0.06, true);
    this.opts.onHeroHit?.(this.heroHp, kind);
    if (this.heroHp <= 0) {
      this.deathTimer = 2.6;
      this.heroStateStr = 'death';
      this.climbing = false;
      this.gliding = false;
      this.sliding = false;
      this.diving = false;
      this.setHeroAnim('death', 0.2, true);
      this.opts.onHeroHit?.(0, 'death');
    }
    return true;
  }
  /** Knockback impulse (enemy hits): decays over ~0.4s, collides. */
  applyKnockback(dirX: number, dirZ: number, power = 7): void {
    if (this.dodgeTimer > 0) return; // i-frames
    const len = Math.hypot(dirX, dirZ) || 1;
    this.knockback.set((dirX / len) * power, 0, (dirZ / len) * power);
    this.setHeroAnim('hit', 0.06, true);
  }
  /** One-shot hero clip (interact/pickup/hit/death) if present. */
  playHeroClip(name: string): void { this.setHeroAnim(name, 0.1, true); }
  get animState(): string { return this.heroAnimState; }
  get physicsReady(): boolean { return this.physics.ready; }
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
      const sleepSprite = textSprite('💤', 1.5);
      sleepSprite.position.y = 2.7;
      sleepSprite.visible = spec.state === 'sleep';
      group.add(sleepSprite);
      if (spec.badge) {
        const badge = textSprite(spec.badge, 1.15);
        badge.position.y = 3.1;
        badge.name = 'badge';
        group.add(badge);
        this.bobbers.push({ obj: badge, baseY: 3.1, phase: i * 1.3 });
      }
      // v2.2 polish: companions are small pals beside the hero
      // (~0.55x of the old scale), anchored side-forward so they
      // never stand at his feet or between camera and hero.
      const s = (spec.scale ?? 1) * 0.46;
      group.scale.setScalar(s);
      const start = prevPos.get(spec.id) ?? this.companionAnchor(i);
      start.y = this.terrain.heightAt(start.x, start.z);
      group.position.copy(start);
      this.companionGroup.add(group);
      const entity: CompanionEntity = {
        spec, group, phase: i * 1.7, sleepSprite, mixer: null, actions: {},
        vx: 0, vz: 0, intent: 'follow', intentTimer: i * 0.07,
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
    this.refreshPlacementColliders();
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
    if (this.inputLocked || this.frozen) return;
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
    this.camDist = clamp(dist, 5.5, 22);
    this.updateCamera(1);
  }
  setHeading(heading: number): void {
    this.heading = heading;
    this.camYaw = heading + Math.PI;
    this.updateCamera(1);
  }
  /** Side-forward companion anchor (never behind hero / at camera). */
  private companionAnchor(i: number): THREE.Vector3 {
    // Offset, not glued (v2.3): wider side lane, slightly behind
    // the hero's shoulder, each companion in its own lane; the
    // follow movement lags (deadzone + capped speed) so they trail
    // like animals instead of riding a rigid anchor.
    let ax: number; let az: number;
    if (this.companionGuard && i === 0) {
      const fx = Math.sin(this.heading); const fz = Math.cos(this.heading);
      ax = this.heroPos.x + fx * 3.1;
      az = this.heroPos.z + fz * 3.1;
    } else {
      const side = (i % 2 === 0 ? 1 : -1) * Math.ceil((i + 1) / 2);
      const fx = Math.sin(this.heading); const fz = Math.cos(this.heading);
      const rx = -Math.cos(this.heading); const rz = Math.sin(this.heading);
      const lat = side * 2.2;
      ax = this.heroPos.x + rx * lat - fx * 0.7;
      az = this.heroPos.z + rz * lat - fz * 0.7;
    }
    // Anchors never stand beyond the wall (guard step included):
    // commit-rule projection from the hero's own position.
    if (!this.territoryBypass) {
      const r = commitTerritory(
        this.heroPos.x, this.heroPos.z, ax, az, this.territory);
      ax = r.x; az = r.z;
    }
    return new THREE.Vector3(ax, 0, az);
  }
  /** Companion reaction beat (celebrate/encourage/warn hop). */
  companionReact(kind: 'celebrate' | 'encourage' | 'warn'): void {
    this.companionReactKind = kind;
    this.companionReactUntil = this.elapsed + 1.6;
  }
  /** Guard companion steps between hero and threat (telegraph). */
  setCompanionGuard(on: boolean): void { this.companionGuard = on; }
  /** Summon/recall: only the summoned companion is out of capsule. */
  setSummoned(id: string | null): void {
    if (id && id !== this.summonedId) this.companionHp = 60;
    this.summonedId = id;
    for (const c of this.companions) {
      c.group.visible = c.spec.id === id || c.spec.state === 'work';
    }
  }
  summoned(): string | null { return this.summonedId; }
  /** Combat profile of the summoned companion (job/stage/bond). */
  setCompanionCombat(profile: CompanionCombatProfile | null): void {
    this.companionCombat = profile;
  }
  /**
   * Throw/release drama: sphere arcs from hero, bursts into a ring,
   * companion pops out celebrating at the landing point.
   */
  throwRelease(color = '#2ee6a8'): void {
    const target = this.companions.find(
      (c) => c.spec.id === this.summonedId)?.group.position
      ?? this.companions[0]?.group.position
      ?? new THREE.Vector3(this.heroPos.x + 3, 0, this.heroPos.z + 3);
    if (this.throwFx) this.scene.remove(this.throwFx.mesh, this.throwFx.ring);
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 14, 10),
      new THREE.MeshBasicMaterial({ color }));
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.85, 28),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0,
        side: THREE.DoubleSide, depthWrite: false,
      }));
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(mesh, ring);
    const to = target.clone();
    if (!this.territoryBypass) {
      const r = commitTerritory(
        this.heroPos.x, this.heroPos.z, to.x, to.z, this.territory);
      to.x = r.x; to.z = r.z;
    }
    this.throwFx = {
      mesh, ring, t: 0,
      from: new THREE.Vector3(this.heroPos.x,
        this.terrain.heightAt(this.heroPos.x, this.heroPos.z) + 1.7,
        this.heroPos.z),
      to,
    };
    this.companionReact('celebrate');
  }
  /**
   * Concentric lesson-ring boundaries around Main (0,0): unlocked
   * boundary glows green (gold for review), next locked ring is a
   * faint mist line. Terrain-following ribbons, rebuilt on pass.
   */
  setRings(passed: number, unlockedR: number, nextR: number,
    isReview: boolean): void {
    if (passed === this.ringPassed) return;
    this.ringPassed = passed;
    if (this.ringGroup) {
      this.scene.remove(this.ringGroup);
      this.ringGroup.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        (mesh.material as THREE.Material)?.dispose();
      });
    }
    const group = new THREE.Group();
    // Owner correction 2026-12-29: NO bright ground lines drawn
    // over the scenery. Boundaries are physical rune stones planted
    // in the terrain (instanced, 1 draw call each) — guidance you
    // can see and walk to, never a neon ribbon across the world.
    const stones = (radius: number, color: string, scale: number) => {
      const count = Math.max(12, Math.min(72,
        Math.round((Math.PI * 2 * radius) / 16)));
      const geo = new THREE.DodecahedronGeometry(0.42, 0);
      const mat = new THREE.MeshStandardMaterial({
        color, roughness: 0.55, metalness: 0.1,
        emissive: color, emissiveIntensity: 0.35,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, count);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const x = Math.cos(a) * radius; const z = Math.sin(a) * radius;
        dummy.position.set(x,
          Math.max(this.terrain.heightAt(x, z), WATER_LEVEL) + 0.28, z);
        dummy.rotation.set(0, a, 0.15);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.castShadow = true;
      group.add(mesh);
    };
    stones(unlockedR, isReview ? '#e8aa31' : '#1fae7d', 1);
    if (nextR > unlockedR) stones(nextR, '#5a6a8a', 0.7);
    this.ringGroup = group;
    this.scene.add(group);
  }
  /** Partner skill active in combat/world by job. Returns affected. */
  partnerSkillFx(job: string): number {
    this.partnerFxKind = job;
    const colors: Record<string, string> = {
      guard: '#4da3ff', sing: '#ff8fab', gather: '#2ee6a8',
      scout: '#ffd166', craft: '#ff9f43', cook: '#ff6b6b',
    };
    this.throwRelease(colors[job] ?? '#2ee6a8');
    return this.agents.partnerSkillFx(job, this.heroPos.x, this.heroPos.z);
  }
  /** Companion production strike: decisive damage (v2.6). */
  companionStrike(dmg: number): {
    hit: boolean; killed: boolean; kind: string | null;
    shieldBroke: boolean;
  } {
    this.companionReact('celebrate');
    return this.agents.companionStrike(
      dmg, this.heroPos.x, this.heroPos.z);
  }
  nearestEnemyInfo(): ReturnType<EnemyAgents['nearestEnemy']> {
    return this.agents.nearestEnemy(this.heroPos.x, this.heroPos.z);
  }
  /** Cook finisher heal (hero + companion). */
  healFromCompanion(amount: number): void {
    this.heroHp = clamp(this.heroHp + amount, 0, 100);
    this.companionHp = clamp(this.companionHp + amount, 0, 60);
  }
  get companionHealth(): number { return this.companionHp; }
  /** Forgetting field staging: fog thickens, never extra punishment. */
  setForgetting(intensity: number): void {
    this.forgettingIntensity = clamp(intensity, 0, 1);
  }
  /** Companion-brain sense inputs from React (derived state). */
  setCompanionSense(sense: {
    forgetting: number; alert: number; charge: number; vitality: number;
  }): void { this.companionSense = sense; }
  /** Current companion intents (QA dataset / bark sync). */
  companionIntents(): string {
    return this.companions.map((c) => `${c.spec.id}:${c.intent}`).join(' ');
  }
  /**
   * Visible encounter-site markers: one instanced ground ring
   * (radius = trigger radius) + one instanced light pillar, so
   * sites are seen and chosen, never blind-stepped into.
   */
  setSiteMarkers(sites: readonly {
    x: number; z: number; color: string; icon: string;
    /** Beyond the ring wall: dimmed, never triggers (v2.6). */
    locked?: boolean;
  }[]): void {
    for (const child of [...this.siteGroup.children]) {
      this.siteGroup.remove(child);
      disposeObject(child);
    }
    if (sites.length === 0) return;
    const pillarGeo = new THREE.CylinderGeometry(0.22, 0.4, 6, 8, 1, true);
    const pillars = new THREE.InstancedMesh(pillarGeo,
      new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0.2, depthWrite: false,
        side: THREE.DoubleSide,
      }), sites.length);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    sites.forEach((site, i) => {
      const y = this.terrain.heightAt(site.x, site.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.position.set(site.x, y + 3, site.z);
      dummy.updateMatrix();
      pillars.setMatrixAt(i, dummy.matrix);
      pillars.setColorAt(i, color.set(site.color)
        .multiplyScalar(site.locked ? 0.25 : 1));
      const icon = textSprite(site.icon, 1.5);
      icon.position.set(site.x, y + 3.9, site.z);
      icon.name = 'site-icon';
      this.siteGroup.add(icon);
    });
    pillars.name = 'site-pillars';
    this.siteGroup.add(pillars);
  }
  /** Challenge/micro-beat target: ring + pillar + icon (or clear). */
  setChallengeMarker(marker: {
    x: number; z: number; color: string; icon: string;
    /** v2.3: GLB prop planted at the ring edge (manifest key). */
    propKey?: string;
  } | null): void {
    const token = ++this.challengePropToken;
    for (const child of [...this.challengeGroup.children]) {
      this.challengeGroup.remove(child);
      disposeObject(child);
    }
    if (!marker) return;
    const y = this.terrain.heightAt(marker.x, marker.z);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.5, 5, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: marker.color, transparent: true, opacity: 0.18,
        depthWrite: false, side: THREE.DoubleSide,
      }));
    pillar.position.set(marker.x, y + 2.5, marker.z);
    const icon = textSprite(marker.icon, 1.35);
    icon.position.set(marker.x, y + 3.4, marker.z);
    icon.name = 'challenge-icon';
    this.challengeGroup.add(pillar, icon);
    this.challengeGroup.userData.marker = marker;
    // Plant the challenge's real GLB prop at the ring edge (race
    // finish sign, fishing bucket, gold chest, watchtower...).
    // Token-guarded: a stale load never lands on the next ring.
    const propEntry = marker.propKey
      ? this.manifest[marker.propKey] : undefined;
    if (propEntry) {
      void loadModel(propEntry).then((model) => {
        if (!model || this.disposed
          || token !== this.challengePropToken) return;
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.name = 'challenge-prop';
        const holder = new THREE.Group();
        holder.add(clone);
        holder.position.set(marker.x + 3.2,
          this.terrain.heightAt(marker.x + 3.2, marker.z - 1),
          marker.z - 1);
        holder.rotation.y = -0.5;
        holder.scale.setScalar(
          marker.propKey === 'decor-watchtower' ? 0.5
            : marker.propKey === 'prop-finish-sign' ? 0.8 : 1);
        this.challengeGroup.add(holder);
        this.glbModels++;
      });
    }
  }
  /**
   * Fast travel: validated against territory law regardless of
   * caller (single canTravelTo in UI + re-validation here).
   * Refused teleports return false and notify; accepted ones clear
   * mantle/dodge/knockback/buffer/coyote so no in-flight motion
   * can override the landing point next frame.
   */
  /** TEMPORARY developer teleport (owner order, remove with the
   *  dev stages button): ignores territory law. */
  teleportDev(x: number, z: number): boolean {
    const prev = this.territoryBypass;
    this.territoryBypass = true;
    const ok = this.teleport(x, z);
    this.territoryBypass = prev;
    return ok;
  }
  teleport(x: number, z: number): boolean {
    const tx = clamp(x, -WORLD_HALF, WORLD_HALF);
    const tz = clamp(z, -WORLD_HALF, WORLD_HALF);
    if (!this.territoryBypass && !canTravelTo(tx, tz, this.territory)) {
      this.notifyTerritoryDenied();
      return false;
    }
    this.clearTransientMotion();
    this.heroPos.set(tx, 0, tz);
    this.heroPos.y = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    this.trail.length = 0;
    this.speed = 0;
    // Companions travel with the hero (snap to side anchors, no
    // cross-map trek through the camera after fast travel).
    this.companions.forEach((c, i) => {
      if (c.spec.state !== 'follow') return;
      const a = this.companionAnchor(i);
      c.group.position.set(a.x, this.terrain.heightAt(a.x, a.z), a.z);
    });
    this.climbing = false;
    this.swimming = false;
    this.diving = false;
    this.gliding = false;
    this.sliding = false;
    this.airborne = false;
    this.vy = 0;
    this.agents.clearAll();
    this.updateCamera(1);
    return true;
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
      // Figures surround the hero's FRONT (heading direction):
      // heading+PI put them behind him, between camera and hero,
      // occluding him in the telegraph shot (v2.3 QA find).
      const angle = this.heading
        + (i - (n - 1) / 2) * 0.95;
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
            ['attack', 'idle', 'flying_idle', 'walk']);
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
    // Cape tint rides the hero's own cape mesh (no separate model).
    this.heroCapeMat?.color.set(capeColor ?? '#8fd8ec');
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
    this.agents.dispose();
    cancelAnimationFrame(this.raf);
    for (const d of this.disposers) d();
    this.scene.traverse((o) => disposeObject(o));
    this.physics.dispose();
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
      // No ground ring drawn over the scenery (owner correction);
      // region identity lives on the side map + city dressing.
      const ring = new THREE.Object3D();
      ring.position.set(r.x, y, r.z);
      this.regionGroup.add(ring);
      // No floating place/lesson name in world (owner law):
      // names live on the side map only. Ring stays as a marker.
      this.regionLabels.push(
        { label: ring, ring, x: r.x, z: r.z, radius: r.radius });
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
          #include <colorspace_fragment>
        }`,
    });
    const portal = new THREE.Mesh(
      new THREE.CircleGeometry(6.2, 48), this.portalMat);
    portal.position.set(0, 9.5, -1.5);
    portal.renderOrder = 5;
    portal.rotation.y = Math.PI;
    this.gateGroup.add(portal);
    // No floating GATE name: side map only (owner law).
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


  /** HDRI environment lighting (Poly Haven CC0). Visible sky stays the
   *  stylized gradient + sun disc: the photo HDRI as background would
   *  clash with the KayKit palette (judged in screenshots). */
  private async loadEnvironment(): Promise<void> {
    try {
      const base = `${import.meta.env.BASE_URL}assets3d/env/tex/`;
      const hdr = await new RGBELoader().loadAsync(`${base}sky.hdr`);
      if (this.disposed) return;
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      const env = pmrem.fromEquirectangular(hdr).texture;
      this.scene.environment = env;
      this.scene.environmentIntensity = 0.34;
      hdr.dispose(); pmrem.dispose();
    } catch { /* gradient sky + lights remain; offline-safe */ }
  }

  /** Static obstacle colliders from scatter/POI/district positions. */
  private buildColliders(): void {
    const specs: ColliderSpec[] = [];
    const pos = new THREE.Vector3(); const scl = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const addFrom = (kind: string, r: number, hh: number) => {
      for (const m of this.scatterMatrices[kind] ?? []) {
        m.decompose(pos, quat, scl);
        specs.push({ x: pos.x, y: pos.y + hh, z: pos.z, r: r * scl.x, halfHeight: hh });
      }
    };
    addFrom('tree', 0.42, 2.2);
    addFrom('megatree', 0.55, 2.6);
    // Rock collider top = visual rock height (~1.0m at scale 1):
    // a jump (apex ~1.17m) can clear/land on it (plan §4.2.4).
    addFrom('rock', 0.85, 0.5);
    for (const poi of this.terrain.layout.pois) {
      if (poi.kind === 'chest') {
        // Chest was walk-through; small collider, mantle-height top.
        specs.push({
          x: poi.x, y: this.terrain.heightAt(poi.x, poi.z) + 0.45,
          z: poi.z, r: 0.7, halfHeight: 0.45,
        });
        continue;
      }
      specs.push({
        x: poi.x, y: this.terrain.heightAt(poi.x, poi.z) + 1.4, z: poi.z,
        r: poi.kind === 'tower' ? 2.0 : 1.5, halfHeight: 1.6,
      });
    }
    for (const d of this.terrain.layout.districts) {
      specs.push({ x: d.x, y: this.terrain.heightAt(d.x, d.z) + 1.6, z: d.z, r: 1.1, halfHeight: 1.8 });
    }
    this.physics.addStaticColliders(specs);
    this.refreshPlacementColliders();
  }

  private refreshPlacementColliders(): void {
    const specs: ColliderSpec[] = this.currentPlacements()
      .filter((p) => p.kind !== 'campfire')
      .map((p) => ({
        x: p.x, y: this.terrain.heightAt(p.x, p.z) + 1.2, z: p.z,
        r: 1.4 * (p.scale ?? 1), halfHeight: 1.4,
        ...(p.kind === 'house' || p.kind === 'museum'
          ? { box: [2.3, 1.6, 2.3] as [number, number, number] } : {}),
        rotationY: p.rotationY ?? 0,
      }));
    this.physics.setPlacementColliders(specs);
  }

  /**
   * Instanced alpha grass cards (OpenGameArt CC0): ~9k cross-quads in
   * a 92m box that wraps around the hero, wind sway in the vertex
   * shader via onBeforeCompile. One draw call per card texture (3).
   */
  private buildGrassCards(): void {
    const base = `${import.meta.env.BASE_URL}assets3d/env/tex/`;
    const loader = new THREE.TextureLoader();
    const per = 1650; const box = 76;
    const rand = mulberry32(0x9a55);
    // Cross-quad geometry (two quads at 90 degrees), base at y=0.
    const geo = new THREE.BufferGeometry();
    const w = 0.38; const h = 0.48;
    const verts = new Float32Array([
      -w,0,0, w,0,0, w,h,0, -w,h,0,  0,0,-w, 0,0,w, 0,h,w, 0,h,-w]);
    const uvs = new Float32Array([0,0, 1,0, 1,1, 0,1, 0,0, 1,0, 1,1, 0,1]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex([0,1,2, 0,2,3, 4,5,6, 4,6,7]);
    geo.computeVertexNormals();
    for (let t = 0; t < 2; t++) {
      const tex = loader.load(`${base}grass-card-${t + 1}.png`);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      const mat = new THREE.MeshLambertMaterial({
        map: tex, alphaTest: 0.58, side: THREE.DoubleSide,
        color: '#e2f6c4', emissive: new THREE.Color('#2c4d1a'),
      });
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = { value: 0 };
        mat.userData.shader = shader;
        shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            #ifdef USE_INSTANCING
              float swayPh = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.41;
              transformed.x += sin(uTime * 1.9 + swayPh) * 0.09 * uv.y;
              transformed.z += cos(uTime * 1.4 + swayPh) * 0.05 * uv.y;
            #endif`);
      };
      const inst = new THREE.InstancedMesh(geo, mat, per);
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      inst.frustumCulled = false;
      inst.castShadow = false; inst.receiveShadow = false;
      const data: { x: number; z: number; s: number; rot: number }[] = [];
      for (let i = 0; i < per; i++) {
        data.push({
          x: (rand() * 2 - 1) * box / 2, z: (rand() * 2 - 1) * box / 2,
          s: 0.5 + rand() * 0.6, rot: rand() * Math.PI,
        });
      }
      this.grassCards.push(inst);
      this.grassCardData.push(data);
      this.grassMat.push(mat);
      this.scene.add(inst);
    }
    this.updateGrassCards(true);
  }

  private grassAnchor = new THREE.Vector2(1e9, 1e9);
  private updateGrassCards(force = false): void {
    if (this.grassCards.length === 0) return;
    const box = 76;
    if (!force && Math.hypot(
      this.heroPos.x - this.grassAnchor.x,
      this.heroPos.z - this.grassAnchor.y) < 6) return;
    this.grassAnchor.set(this.heroPos.x, this.heroPos.z);
    const dummy = new THREE.Object3D();
    this.grassCards.forEach((inst, t) => {
      const data = this.grassCardData[t] as typeof this.grassCardData[number];
      data.forEach((d, i) => {
        // Wrap the card field around the hero (toroidal box).
        let x = d.x + Math.round((this.heroPos.x - d.x) / box) * box;
        let z = d.z + Math.round((this.heroPos.z - d.z) / box) * box;
        const y = this.terrain.heightAt(x, z);
        const ok = y > WATER_LEVEL + 0.45 && y < 10.5
          && this.terrain.moistureAt(x, z) > 0.28
          && !this.terrain.insidePad(x, z, -9.5);
        dummy.position.set(x, ok ? y - 0.03 : y - 30, z);
        dummy.rotation.set(0, d.rot, 0);
        // Density/size gradient: foreground cards stay small so they
        // read as grass, not dark scribbles across the camera.
        const hd = Math.hypot(x - this.heroPos.x, z - this.heroPos.z);
        dummy.scale.setScalar(d.s * clamp(0.45 + hd / 18, 0.45, 1.0));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        void x; void z;
      });
      inst.instanceMatrix.needsUpdate = true;
    });
  }

  private buildSkyAndLights(): void {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color('#4a90d9') },
        bottom: { value: new THREE.Color('#cfe8f7') },
        sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunCol: { value: new THREE.Color('#ffd9a0') },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 top; uniform vec3 bottom;
        uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP;
        void main(){ vec3 d = normalize(vP);
        float h = clamp(d.y * 2.6 + 0.06, 0.0, 1.0);
        vec3 col = mix(bottom, top, pow(h, 0.65));
        col += vec3(1.0, 0.62, 0.28) * pow(max(0.0, 1.0 - abs(d.y + 0.02) * 5.5), 2.0) * 0.10;
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        col += sunCol * (pow(sd, 350.0) * 1.6 + pow(sd, 18.0) * 0.28);
        col = mix(col, bottom, smoothstep(0.06, -0.12, d.y) * 0.7);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(620, 24, 14), this.skyMat);
    sky.name = 'sky';
    this.scene.add(sky);

    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#4a7c59', 0.8);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#ffffff', 2.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -38; sc.right = 38; sc.top = 38; sc.bottom = -38;
    sc.near = 5; sc.far = 220;
    this.sun.shadow.camera.layers.enable(1);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.06;
    this.scene.add(this.sun, this.sun.target);
    // Cool fill/rim from the opposite side: separates hero + canopies
    // from the background without a second shadow map.
    this.fillLight = new THREE.DirectionalLight('#bcd8ff', 0.55);
    this.scene.add(this.fillLight, this.fillLight.target);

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

    // Instanced clouds: multi-puff clusters (3 spheres each, one
    // draw call) so they read as clouds, not flattened UFO ovals.
    const cloudGeo = new THREE.SphereGeometry(1, 10, 8);
    this.cloudMat = new THREE.MeshLambertMaterial({
      color: '#ffffff', emissive: new THREE.Color('#cfe2f2'),
      transparent: true, opacity: 0.78, fog: false,
    });
    this.clouds = new THREE.InstancedMesh(cloudGeo, this.cloudMat, 66);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    let puff = 0;
    for (let i = 0; i < 22; i++) {
      // First clouds seed the northern spawn vista; rest ring the map.
      const a = i < 7 ? -Math.PI / 2 + (rand() - 0.5) * 1.9
        : rand() * Math.PI * 2;
      const r = i < 7 ? 70 + rand() * 150 : 45 + rand() * 240;
      const cx = Math.cos(a) * r;
      const cy = 40 + rand() * 18;
      const cz = Math.sin(a) * r;
      this.cloudTransforms.push({ x: cx, y: cy, z: cz, s: 0.8 + rand() * 0.9 });
      const base = 5.5 + rand() * 5;
      const puffs: [number, number, number, number][] = [
        [0, 0, 0, 1], [-base * 0.75, -base * 0.08, base * 0.18, 0.68],
        [base * 0.78, -base * 0.05, -base * 0.14, 0.74],
      ];
      for (const [ox, oy, oz, os] of puffs) {
        m.compose(
          new THREE.Vector3(cx + ox, cy + oy, cz + oz), q,
          new THREE.Vector3(base * os, base * os * 0.42, base * os * 0.72));
        this.clouds.setMatrixAt(puff++, m);
      }
    }
    this.scene.add(this.clouds);
  }

  private buildTerrainMesh(): void {
    const size = WORLD_HALF * 2 + 70;
    const seg = 144; // 680m map, ~41k tris, still 1 draw call
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    // Splat weights: grass, sand, rock, snow, path (per-vertex).
    const weights = new Float32Array(pos.count * 4);
    const pathW = new Float32Array(pos.count);
    const c = new THREE.Color();
    const tint = new THREE.Color();
    const rand = mulberry32(this.terrain.layout.seed ^ 0xbeef);
    const jitter: number[] = [];
    for (let i = 0; i < pos.count; i++) jitter.push(0.94 + rand() * 0.12);
    // Dirt paths: base -> each district (curved via midpoint bow) and
    // base -> sea-gate shore. Distance to polyline drives path weight.
    const pathLines: { x: number; z: number }[][] = [];
    for (const d of this.terrain.layout.districts) {
      const mx = d.x * 0.5 + (rand() - 0.5) * 36;
      const mz = d.z * 0.5 + (rand() - 0.5) * 36;
      const pts: { x: number; z: number }[] = [];
      for (let t = 0; t <= 20; t++) {
        const u = t / 20;
        pts.push({
          x: (1 - u) * (1 - u) * 0 + 2 * (1 - u) * u * mx + u * u * d.x,
          z: (1 - u) * (1 - u) * 0 + 2 * (1 - u) * u * mz + u * u * d.z,
        });
      }
      pathLines.push(pts);
    }
    pathLines.push([{ x: 0, z: 0 }, { x: 90, z: 14 }, { x: 196, z: 0 }]);
    const distToPaths = (x: number, z: number): number => {
      let best = 1e9;
      for (const line of pathLines) {
        for (let i = 0; i < line.length - 1; i++) {
          const a = line[i] as { x: number; z: number };
          const b = line[i + 1] as { x: number; z: number };
          const abx = b.x - a.x; const abz = b.z - a.z;
          const t = Math.max(0, Math.min(1,
            ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz || 1)));
          best = Math.min(best, Math.hypot(x - (a.x + abx * t), z - (a.z + abz * t)));
        }
      }
      return best;
    };
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.terrain.heightAt(x, z);
      pos.setY(i, h);
      const moisture = this.terrain.moistureAt(x, z);
      const slope = this.terrain.slopeAt(x, z);
      const biome = classifyBiome(h, moisture, slope);
      c.set(BIOME_COLORS[biome]);
      // Richer meadow/forest greens than the flat v2.1 palette.
      if (biome === 'meadow') c.set('#3f9e4d').lerp(tint.set('#79c94f'), moisture);
      if (biome === 'forest') c.set('#1f7a3d').lerp(tint.set('#3f9e4d'), moisture - 0.4);
      if (biome === 'dry-grass') c.set('#c9b96a');
      for (const d of this.terrain.layout.districts) {
        const dist = Math.hypot(x - d.x, z - d.z);
        const tintR = d.radius * 2.4;
        if (dist < tintR) {
          tint.set(d.color);
          c.lerp(tint, 0.34 * (1 - dist / tintR) ** 1.4);
        }
      }
      if (x > this.terrain.layout.seaChannel.x1) {
        tint.set('#d9a05b');
        c.lerp(tint, 0.2);
      }
      const j = jitter[i] as number;
      colors.set([c.r * j, c.g * j, c.b * j], i * 3);
      // Splat weights from the same fields that chose the biome.
      let wGrass = 0; let wSand = 0; let wRock = 0; let wSnow = 0;
      if (biome === 'beach' || biome === 'deep-water') wSand = 1;
      else if (biome === 'snow') wSnow = 1;
      else if (biome === 'rock') wRock = 1;
      else wGrass = 1;
      // Soft transitions by height/slope instead of hard biome edges.
      const sandT = 1 - Math.min(1, Math.max(0, (h - WATER_LEVEL - 0.2) / 1.6));
      wSand = Math.max(wSand, sandT * (biome === 'deep-water' ? 1 : 0.9));
      const rockT = Math.min(1, Math.max(0, (slope - 0.34) / 0.3));
      wRock = Math.max(wRock, rockT);
      const snowT = Math.min(1, Math.max(0, (h - 11.5) / 3));
      wSnow = Math.max(wSnow, snowT);
      wGrass = Math.max(0, 1 - wSand - wRock - wSnow) + (wGrass > 0 ? 0.35 : 0);
      const sum = wGrass + wSand + wRock + wSnow || 1;
      weights.set([wGrass / sum, wSand / sum, wRock / sum, wSnow / sum], i * 4);
      const pd = distToPaths(x, z);
      pathW[i] = h > WATER_LEVEL + 0.5 && slope < 0.5
        ? Math.max(0, 1 - pd / 3.4) ** 1.6 : 0;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aWeights', new THREE.BufferAttribute(weights, 4));
    geo.setAttribute('aPath', new THREE.BufferAttribute(pathW, 1));
    geo.computeVertexNormals();
    const base = `${import.meta.env.BASE_URL}assets3d/env/tex/`;
    const loader = new THREE.TextureLoader();
    const loadTex = (name: string, srgb: boolean) => {
      const t = loader.load(`${base}${name}`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.96, metalness: 0,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrass = { value: loadTex('grass_ground_diff.jpg', true) };
      shader.uniforms.uSand = { value: loadTex('sand_01_diff.jpg', true) };
      shader.uniforms.uRock = { value: loadTex('rock_face_diff.jpg', true) };
      shader.uniforms.uSnow = { value: loadTex('snow_02_diff.jpg', true) };
      shader.uniforms.uPath = { value: loadTex('grass_path_3_diff.jpg', true) };
      shader.vertexShader = `attribute vec4 aWeights; attribute float aPath;
        varying vec4 vWeights; varying float vPath; varying vec2 vWorldXZ;
`
        + shader.vertexShader.replace('#include <begin_vertex>',
          `#include <begin_vertex>
           vWeights = aWeights; vPath = aPath;
           vWorldXZ = (modelMatrix * vec4(position, 1.0)).xz;`);
      shader.fragmentShader = `uniform sampler2D uGrass; uniform sampler2D uSand;
        uniform sampler2D uRock; uniform sampler2D uSnow; uniform sampler2D uPath;
        varying vec4 vWeights; varying float vPath; varying vec2 vWorldXZ;
`
        + shader.fragmentShader.replace('#include <color_fragment>',
          `#include <color_fragment>
           vec2 uvA = vWorldXZ * 0.14;
           vec2 uvB = vWorldXZ * 0.031;
           vec3 texCol =
             texture2D(uGrass, uvA).rgb * vWeights.x +
             texture2D(uSand, uvA).rgb * vWeights.y +
             texture2D(uRock, uvA * 0.7).rgb * vWeights.z +
             texture2D(uSnow, uvA).rgb * vWeights.w;
           // Macro variation breaks tiling at distance.
           texCol *= 0.82 + texture2D(uGrass, uvB).g * 0.36;
           vec3 pathCol = texture2D(uPath, vWorldXZ * 0.11).rgb * 1.25;
           texCol = mix(texCol, pathCol, clamp(vPath, 0.0, 1.0) * 0.92);
           // Blend PBR detail with biome vertex colour (tinted, not raw
           // photoreal): luminance from texture, hue from the palette.
           float lum = dot(texCol, vec3(0.333));
           diffuseColor.rgb = diffuseColor.rgb * (0.55 + lum * 1.05)
             + texCol * 0.22;`);
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'terrain';
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  private buildWater(): void {
    const loader = new THREE.TextureLoader();
    const normal = loader.load(
      `${import.meta.env.BASE_URL}assets3d/env/tex/rock_face_nor.jpg`);
    normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
    normal.repeat.set(90, 90);
    this.waterNormal = normal;
    this.water = new THREE.Mesh(
      new THREE.CircleGeometry(WORLD_HALF * 1.45, 48),
      new THREE.MeshStandardMaterial({
        color: '#1f7fa8', transparent: true, opacity: 0.8,
        roughness: 0.14, metalness: 0.05,
        normalMap: normal, normalScale: new THREE.Vector2(0.55, 0.55),
        envMapIntensity: 1.15,
      }),
    );
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = WATER_LEVEL;
    this.water.receiveShadow = true;
    this.scene.add(this.water);
  }

  private buildScatter(): void {
    const rand = mulberry32(this.terrain.layout.seed ^ 0x5eed);
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const place = (count: number, test: (x: number, z: number, h: number) => boolean,
      scaleRange: [number, number] = [0.75, 1.45]) => {
      const mats: THREE.Matrix4[] = [];
      let guard = count * 30;
      while (mats.length < count && guard-- > 0) {
        const x = (rand() * 2 - 1) * (WORLD_HALF - 4);
        const z = (rand() * 2 - 1) * (WORLD_HALF - 4);
        const h = this.terrain.heightAt(x, z);
        if (!test(x, z, h)) continue;
        dummy.position.set(x, h, z);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        const s = scaleRange[0] + rand() * (scaleRange[1] - scaleRange[0]);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        mats.push(dummy.matrix.clone());
      }
      return mats;
    };
    const clearOfPads = (x: number, z: number) =>
      !this.terrain.insidePad(x, z, 1.5);

    // v2.2 counts: fuller KayKit/MegaKit models cost more tris than
    // the Kenney cones they replace, so counts drop while near-field
    // density rises (grass cards + bushes). Trees ~380 instanced.
    const treeMats = place(305, (x, z, h) =>
      h > WATER_LEVEL + 0.7 && h < 11 && clearOfPads(x, z)
      && this.terrain.slopeAt(x, z) < 0.55
      && this.terrain.moistureAt(x, z) > 0.3, [0.8, 1.3]);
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
    const rockMats = place(160, (x, z, h) =>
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
    const tuftMats = place(440, (x, z, h) =>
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

    const flowerMats = place(56, (x, z, h) =>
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
    const bushMats = place(105, (x, z, h) =>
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

    const mushMats = place(26, (x, z, h) =>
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

  /** MegaKit hero trees: textured, high-tri, so only ~30, clustered
   *  where the player actually looks: spawn vista, district rings,
   *  path bends. Primitive cone fallback until GLBs swap in. */
  private buildMegaTrees(): void {
    const rand = mulberry32(this.terrain.layout.seed ^ 0x3ee7);
    const dummy = new THREE.Object3D();
    const spots: { x: number; z: number }[] = [
      // Spawn vista framing (hero at 0,9 facing -Z toward base):
      { x: -9, z: -14 }, { x: 11, z: -18 }, { x: -16, z: -30 },
      { x: 18, z: -34 }, { x: -7, z: 16 }, { x: 13, z: 13 },
    ];
    for (const d of this.terrain.layout.districts) {
      for (let i = 0; i < 2; i++) {
        const a = rand() * Math.PI * 2;
        spots.push({ x: d.x + Math.cos(a) * (19 + rand() * 9), z: d.z + Math.sin(a) * (19 + rand() * 9) });
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = rand() * Math.PI * 2; const r = 45 + rand() * 90;
      spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
    }
    const mats: THREE.Matrix4[] = [];
    for (const sp of spots) {
      const h = this.terrain.heightAt(sp.x, sp.z);
      if (h < WATER_LEVEL + 0.7 || this.terrain.insidePad(sp.x, sp.z, 2)) continue;
      dummy.position.set(sp.x, h, sp.z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.setScalar(0.85 + rand() * 0.4);
      dummy.updateMatrix();
      mats.push(dummy.matrix.clone());
    }
    this.scatterMatrices.megatree = mats;
    const coneGeo = new THREE.ConeGeometry(2.2, 7, 8);
    coneGeo.translate(0, 4.4, 0);
    const cones = new THREE.InstancedMesh(coneGeo, lambert('#2e7d4f'), mats.length);
    mats.forEach((m, i) => cones.setMatrixAt(i, m));
    cones.castShadow = false; // GLB swap adds near-field shadow proxies
    this.scatterMeshes.megatree = [cones];
    this.scene.add(cones);
  }

  private buildBase(): void {
    const { base } = this.terrain.layout;
    const y = this.terrain.heightAt(base.x, base.z);
    const plazaTex = new THREE.TextureLoader().load(
      `${import.meta.env.BASE_URL}assets3d/env/tex/sand_01_diff.jpg`);
    plazaTex.wrapS = plazaTex.wrapT = THREE.RepeatWrapping;
    plazaTex.repeat.set(7, 7);
    plazaTex.colorSpace = THREE.SRGBColorSpace;
    const plaza = new THREE.Mesh(
      new THREE.CircleGeometry(base.radius * 0.58, 36),
      new THREE.MeshStandardMaterial({
        map: plazaTex, color: '#c6c096',
        roughness: 1,
      }),
    );
    plaza.receiveShadow = true;
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(base.x, y + 0.05, base.z);
    this.scene.add(plaza);
    // Worn stone path: spawn (south) -> plaza -> north gate arch, so
    // the first vista has a leading line instead of empty tan.
    const pathTex = new THREE.TextureLoader().load(
      `${import.meta.env.BASE_URL}assets3d/env/tex/grass_path_3_diff.jpg`);
    pathTex.wrapS = pathTex.wrapT = THREE.RepeatWrapping;
    pathTex.repeat.set(1, 10);
    pathTex.colorSpace = THREE.SRGBColorSpace;
    const path = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 24),
      new THREE.MeshStandardMaterial({
        map: pathTex, color: '#f4e8cc', roughness: 1,
        transparent: true, opacity: 0.45,
      }));
    path.rotation.x = -Math.PI / 2;
    path.position.set(base.x, y + 0.09, base.z - 1);
    path.receiveShadow = true;
    this.scene.add(path);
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
    this.gateMarkers.push(sign);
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
    this.gateMarkers.push(sign);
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
      // No floating city/lesson name (side map only, owner law).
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
  /** Reveal the primitive hero as the genuine asset-less fallback. */
  private revealPrimitiveHero(): void {
    if (this.heroSettled || this.disposed) return;
    this.heroSettled = true;
    this.heroRig.group.visible = true;
    this.opts.onLoadProgress?.(1);
    this.setInputLocked(false);
    this.opts.onHeroReady?.('primitive');
  }

  private async loadAssets(): Promise<void> {
    const url = this.opts.manifestUrl
      ?? `${import.meta.env.BASE_URL}assets3d/manifest.json`;
    this.opts.onLoadProgress?.(0.15);
    this.manifest = await fetchManifest(url);
    if (this.disposed) return;
    this.agents.setManifest(this.manifest);
    this.opts.onLoadProgress?.(0.45);
    if (Object.keys(this.manifest).length === 0) {
      this.revealPrimitiveHero();
      return;
    }
    const heroEntry = this.manifest.hero;
    if (heroEntry) {
      // Race the GLB against a timeout: on timeout the primitive is
      // revealed behind the splash and a late GLB is ignored for the
      // hero, so the player never sees a character swap (Bug 1).
      const model = await Promise.race([
        loadModel(heroEntry),
        new Promise<null>((resolve) => {
          window.setTimeout(() => resolve(null), 8000);
        }),
      ]);
      if (this.disposed) return;
      if (model && !this.heroSettled) {
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.name = 'hero-glb';
        // Cape/body/mask are separable meshes sharing one textured
        // material: clone per part and tint — deep teal cloak, navy
        // body, gold mask trim — so the back view is not a plain
        // green blob. Only the big parts cast shadows (perf).
        clone.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          const name = mesh.name.toLowerCase();
          mesh.castShadow = name.includes('cape') || name.includes('body');
          if (name.includes('cape') || name.includes('body')
            || name.includes('mask') || name.includes('head')) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.emissive = new THREE.Color('#17557f');
            mat.emissiveIntensity = 0.05;
            if (name.includes('cape')) {
              this.heroCapeMat = mat;
              mat.color.set(this.cosmeticsState.capeColor ?? '#8fd8ec');
            } else if (name.includes('body')) mat.color.set('#b8e6f2');
            else if (name.includes('head')) mat.color.set('#c8ecf6');
            else mat.color.set('#2a7a8c');
            mesh.material = mat;
          }
        });
        this.heroGroup.add(clone);
        // Procedural swim arm-swing bones (KayKit Rig_Medium names).
        this.heroArmL = clone.getObjectByName('upperarm.l') ?? null;
        this.heroArmR = clone.getObjectByName('upperarm.r') ?? null;
        this.heroRig.group.visible = false;
        this.heroGlbActive = true;
        this.glbModels++;
        if (model.animations.length) {
          this.heroMixer = new THREE.AnimationMixer(clone);
          for (const name of ['idle', 'walk', 'run', 'jump', 'fall',
            'land', 'hit', 'death', 'interact', 'pickup', 'throw',
            // v2.4 whitelist: used automatically if a pack ships them.
            'roll', 'crouch', 'climb', 'swim', 'tread', 'glide', 'slide',
            'mantle', 'attack', 'crawl', 'sneak', 'dodge']) {
            const clip = pickClip(model.animations, [name]);
            if (clip) this.heroActions[name] = this.heroMixer.clipAction(clip);
          }
          this.heroActionsAll = Object.fromEntries(
            Object.entries(this.heroActions).filter(([, v]) => v)) as
            Record<string, THREE.AnimationAction>;
          this.heroAnimState = '';
          this.setHeroAnim('idle', 0);
        }
        this.heroSettled = true;
        this.opts.onLoadProgress?.(1);
        this.setInputLocked(false);
        this.opts.onHeroReady?.('glb');
      } else if (!model) {
        this.revealPrimitiveHero();
      }
    } else {
      this.revealPrimitiveHero();
    }
    // Re-run entity builders so manifest entries swap in.
    if (!this.disposed) {
      this.setCompanions(this.companions.map((c) => c.spec));
      this.setPlacements(this.currentPlacements());
      await this.buildDecor();
      await this.swapPoiModels();
      await this.swapDistrictDressing();
      // Variant counts are a draw-call budget: each variant x prim
      // is a call, so 4 tree / 2 megatree / 2 rock / 2 bush species.
      await this.swapScatter('tree',
        ['tree-0', 'tree-1', 'tree-2', 'tree-5'],
        [DRESSING_ASSET_KEYS.continentTree[0] as string]);
      await this.swapScatter('megatree', ['megatree-0', 'megatree-1']);
      await this.swapScatter('rock', ['rock-0', 'rock-1'],
        [DRESSING_ASSET_KEYS.continentRock[0] as string]);
      await this.swapScatter('bush', ['bush', 'bush-1']);
      await this.swapScatter('mushroom', ['mushroom']);
      await this.swapScatter('grass', ['grass']);
      await this.swapScatter('flower', ['clover', 'flower']);
      // Clouds stay stylized primitive puffs: the GLB cloud reads as
      // grey floating rocks in screenshots (visual-review judgement).
      // await this.swapClouds();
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
    const decor: { key: string; x: number; z: number; rot?: number; scale?: number; y?: number }[] = [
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
      // v2.2 spawn-vista + quality dressing (KayKit/MegaKit CC0):
      { key: 'decor-mk-bush-flowers', x: -5.2, z: 8.8, scale: 1.3 },
      { key: 'decor-mk-bush-common', x: 5.6, z: 9.6, scale: 1.2 },
      { key: 'decor-mk-flower-group-4', x: -3.8, z: 11.5 },
      { key: 'decor-mk-flower-group-3', x: 4.4, z: 12.2 },
      { key: 'decor-kk-tree-umbrella-b', x: -14.5, z: 6, scale: 1.1 },
      { key: 'decor-mk-flower-group-3', x: -4.6, z: -4.8, scale: 1.3 },
      { key: 'decor-kk-tree-umbrella-a', x: 15, z: -8 },
      { key: 'decor-kk-rock-round', x: -18, z: -16 },
      { key: 'decor-kk-rock-stack', x: 22, z: -22 },
      { key: 'decor-mk-tree-dead-2', x: 288, z: -40, scale: 1 },
      { key: 'decor-mk-tree-common-1', x: -26, z: -38, scale: 1 },
      // v2.2 integration polish — spawn vista dressing (existing
      // GLBs only): inhabited plaza edges, banner/lantern arch
      // framing the north path, framing trees, mountain silhouettes
      // on the horizon. Centre path stays walkable/clear.
      { key: 'decor-market-stall', x: -5.2, z: -1.6, rot: 0.55 },
      { key: 'decor-workbench', x: 5.2, z: -1.2, rot: -0.6 },
      { key: 'decor-campfire-pit', x: -3.2, z: -5.4, scale: 1.7 },
      { key: 'decor-lantern', x: -2.7, z: -8.8 },
      { key: 'decor-lantern', x: 2.7, z: -8.8 },
      { key: 'decor-banner', x: -3.8, z: -9.8, rot: 0.15 },
      { key: 'decor-banner', x: 3.8, z: -9.8, rot: -0.15 },
      { key: 'decor-mk-flower-group-4', x: -4.9, z: 2.6, scale: 1.4 },
      { key: 'decor-mk-bush-flowers', x: 5.1, z: 3.4, scale: 1.3 },
      { key: 'decor-kk-rock-small', x: -2.2, z: 4.2, scale: 0.6 },
      { key: 'decor-kk-rock-small', x: 2.2, z: 0.4, scale: 0.55 },
      { key: 'decor-kk-rock-small', x: -2.2, z: -4.4, scale: 0.6 },
      { key: 'decor-kk-tree-umbrella-a', x: -11.5, z: -7, scale: 1.15 },
      { key: 'decor-kk-tree-round-b', x: 13.5, z: -13, scale: 1.1 },
      { key: 'decor-mountain', x: -88, z: -178, rot: 0.4, scale: 3.4 },
      { key: 'decor-mountain', x: 98, z: -190, rot: -0.3, scale: 2.7 },
      // v2.3 landmarks + props (KayKit/Quaternius/Vuena CC0, balloon
      // CC-BY credited): castle/watchtower vista anchors off the
      // centre path, lantern-post pair, orange pines, camp props,
      // race start behind spawn, fishing dock bucket, animated sea
      // life in the channel, continent crypt, snowman in the north.
      // All distance-culled like the rest of decorGroup.
      { key: 'decor-castle', x: -27, z: -42, rot: 0.5 },
      { key: 'decor-watchtower', x: 25, z: -38, rot: -0.4 },
      { key: 'decor-house-medieval', x: -22, z: 20, rot: 0.8 },
      { key: 'decor-watermill', x: 58, z: 34, rot: -0.6 },
      { key: 'decor-lantern-post', x: -4.6, z: -15 },
      { key: 'decor-lantern-post', x: 4.6, z: -15 },
      { key: 'decor-tree-pine-orange', x: -17, z: -22 },
      { key: 'decor-tree-pine-orange', x: 18, z: -26, scale: 1.15 },
      { key: 'decor-chest-gold', x: 4.1, z: -6.4, rot: -0.3 },
      { key: 'decor-coin-stack', x: -6.6, z: -3.4 },
      { key: 'decor-sword-shield-gold', x: 6.8, z: -3.6, rot: -0.5 },
      { key: 'decor-journal', x: -6.4, z: 0.6, rot: 0.4 },
      { key: 'creature-pig', x: 8.2, z: 7.6, rot: -0.8, scale: 0.62 },
      { key: 'decor-flag-red', x: -6, z: 17, rot: 0.3 },
      { key: 'decor-flag-blue', x: 6, z: 17, rot: -0.3 },
      { key: 'decor-finish-sign', x: 0, z: 21, rot: Math.PI },
      { key: 'decor-bucket-of-fish', x: 196.5, z: 3.4 },
      { key: 'decor-fishing-rod', x: 196.5, z: -3.2, rot: 0.6 },
      { key: 'creature-dolphin', x: 224, z: -34, y: -0.5, rot: 0.4 },
      { key: 'creature-whale', x: 228, z: 64, y: -1.4, rot: -0.3 },
      { key: 'creature-shark', x: 222, z: 18, y: -0.9, rot: 2.6 },
      { key: 'creature-fish-1', x: 216, z: -12, y: -0.4, rot: 0.9 },
      { key: 'creature-fish-2', x: 218, z: 42, y: -0.4, rot: -1.2 },
      { key: 'creature-fish-3', x: 214, z: 84, y: -0.4, rot: 1.8 },
      { key: 'decor-crypt', x: 296, z: 58, rot: -0.4 },
      { key: 'decor-jack-o-lantern', x: 290, z: 50 },
      { key: 'decor-snowman', x: -104, z: -252, rot: 0.4 },
      { key: 'decor-hot-air-balloon', x: -32, z: -74, y: 19 },
      // v3.3 campus vista + floating-island backdrop (existing CC0):
      { key: 'decor-house-medieval', x: -19, z: -30, rot: 0.45, scale: 1.7 },
      { key: 'decor-house-medieval', x: 19, z: -32, rot: -0.45, scale: 1.7 },
      { key: 'decor-flag-red', x: -5.6, z: -12.5, rot: 0.2 },
      { key: 'decor-flag-blue', x: 5.6, z: -12.5, rot: -0.2 },
      { key: 'decor-mountain', x: -58, z: -118, y: 34, rot: 0.5, scale: 1.15 },
      { key: 'decor-temple', x: -58, z: -118, y: 43, rot: 0.4, scale: 0.8 },
      { key: 'decor-mountain', x: 64, z: -132, y: 40, rot: -0.4, scale: 0.95 },
      { key: 'decor-crystal', x: 64, z: -132, y: 49, scale: 1.4 },
      { key: 'decor-crystal', x: -34, z: -96, y: 30, scale: 1.1 },
      { key: 'decor-crystal', x: 38, z: -104, y: 36, scale: 1.2 },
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
            || key === 'decor-tower-guard' || key === 'decor-castle'
            || key === 'decor-watchtower' ? 0.75 : 1,
        });
      });
    }
    let decorTick = 0;
    for (const d of decor) {
      // Yield to the frame/input loop during the GLB load wave so
      // the world stays responsive while dressing streams in.
      if (++decorTick % 4 === 0) {
        await new Promise((r) => setTimeout(r, 24));
        if (this.disposed) return;
      }
      const entry = this.manifest[d.key];
      if (!entry || this.disposed) continue;
      const model = await loadModel(entry);
      if (!model || this.disposed) continue;
      const clone = cloneModel(model);
      clone.userData.shared = true;
      const holder = new THREE.Group();
      holder.userData.key = d.key;
      holder.add(clone);
      holder.position.set(d.x, (d.y ?? this.terrain.heightAt(d.x, d.z)), d.z);
      holder.rotation.y = d.rot ?? 0;
      holder.scale.setScalar(d.scale ?? 1);
      // Horizon silhouettes survive distance culling (fog-faded).
      if (d.key.includes('mountain') || d.key.includes('windmill')
        || d.key.includes('hot-air-balloon') || d.key.includes('castle')
        || (d.y ?? 0) > 20 || d.key.includes('watchtower')) {
        holder.userData.backdrop = true;
      }
      // Only large props cast shadows; small dressing (lanterns,
      // flowers, crates...) would each cost a shadow draw call.
      holder.userData.castOk = (d.y ?? 0) <= 20 && /tower|temple|house|hut|dock|bridge|shipwreck|castle|watermill|crypt/.test(d.key);
      this.decorGroup.add(holder);
      this.glbModels++;
      if (model.animations.length) {
        const mixer = new THREE.AnimationMixer(clone);
        const clip = pickClip(model.animations,
          ['swim', 'idle', 'walk', 'fly']);
        if (clip) {
          mixer.clipAction(clip).play();
          this.decorMixers.push(mixer);
        }
      }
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
      // Risk sites rotate through the whole enemy roster (v2.3:
      // monster/zombie/predator/giant/elf + skeletons/spider/snake)
      // instead of one cloned figure everywhere; other kinds keep
      // their single landmark model.
      const entries = kind === 'risk'
        ? POI_ASSET_KEYS[kind].slice(1)
          .map((key) => this.manifest[key])
          .filter((e): e is AssetEntry => e !== undefined)
        : [POI_ASSET_KEYS[kind]
          .map((key) => this.manifest[key])
          .find((e) => e !== undefined)]
          .filter((e): e is AssetEntry => e !== undefined);
      if (!entries.length) continue;
      const models = await Promise.all(
        entries.map((e) => loadModel(e)));
      if (this.disposed) continue;
      holders.forEach((obj, hi) => {
        const model = models[hi % models.length];
        if (!model) return;
        const clone = cloneModel(model);
        clone.userData.shared = true;
        clone.scale.multiplyScalar(POI_STYLE[kind].scale);
        for (const child of obj.children) {
          if (child.name === 'primitive') child.visible = false;
        }
        obj.add(clone);
        obj.userData.glbSwapped = true;
        this.glbModels++;
      });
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
    let districtTick = 0;
    for (const obj of tagged) {
      if (++districtTick % 4 === 0) {
        await new Promise((r) => setTimeout(r, 24));
        if (this.disposed) return;
      }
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
    clone.traverse((o) => { (o as THREE.Mesh).castShadow = false; });
    entity.group.add(clone);
    entity.group.userData.shared = true;
    this.glbModels++;
    const prim = entity.group.getObjectByName('primitive');
    if (prim) prim.visible = false;
    if (model.animations.length) {
      entity.mixer = new THREE.AnimationMixer(clone);
      const idle = pickClip(model.animations, ['idle', 'flying_idle', 'idle_2']);
      const walk = pickClip(model.animations,
        ['walk', 'gallop', 'run', 'fast_flying', 'flying_idle']);
      if (idle) entity.actions.idle = entity.mixer.clipAction(idle);
      if (walk) entity.actions.walk = entity.mixer.clipAction(walk);
      (entity.actions.idle ?? entity.actions.walk)?.play();
    }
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
    const castKinds = new Set(['tree', 'megatree']);
    for (const v of variants) {
      if (v.subset.length === 0) continue;
      // Shadow proxy only for the largest prim (canopy): trunk
      // shadows are invisible under it and cost a call per variant.
      const biggest = v.prims.reduce((a, b) =>
        ((b.geo.index?.count ?? 0) > (a.geo.index?.count ?? 0) ? b : a));
      for (const prim of v.prims) {
        const inst = new THREE.InstancedMesh(
          prim.geo, prim.mat, v.subset.length);
        inst.userData.shared = true;
        inst.castShadow = false;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        v.subset.forEach((mat, i) => {
          inst.setMatrixAt(i, mat.clone().multiply(prim.m));
        });
        inst.instanceMatrix.needsUpdate = true;
        this.scene.add(inst);
        if (castKinds.has(kind) && prim === biggest) {
          // Shadow proxy: same instances, layer 1 only (invisible to
          // the main camera, visible to the shadow camera), filled
          // with just the near-field subset so the 1024 shadow map
          // never rasterizes the whole 680m forest.
          const proxy = new THREE.InstancedMesh(
            prim.geo, prim.mat, v.subset.length);
          proxy.userData.shared = true;
          proxy.castShadow = true;
          proxy.receiveShadow = false;
          proxy.frustumCulled = false;
          proxy.layers.set(1);
          proxy.count = 0;
          this.scene.add(proxy);
          this.shadowProxies.push(
            { inst: proxy, subset: v.subset, primM: prim.m });
        }
      }
      this.glbModels++;
    }
    this.proxyAnchor.set(1e9, 1e9);
    this.rebuildShadowProxies();
    for (const old of this.scatterMeshes[kind] ?? []) {
      if (kind === 'tree' && old.geometry.type === 'CircleGeometry') continue;
      old.visible = false;
    }
  }

  /** Fill layer-1 shadow proxies with instances within 62m of hero. */
  private rebuildShadowProxies(): void {
    if (Math.hypot(this.heroPos.x - this.proxyAnchor.x,
      this.heroPos.z - this.proxyAnchor.y) < 16) return;
    this.proxyAnchor.set(this.heroPos.x, this.heroPos.z);
    const pos = new THREE.Vector3();
    for (const proxy of this.shadowProxies) {
      let n = 0;
      for (const mat of proxy.subset) {
        pos.setFromMatrixPosition(mat);
        if (Math.hypot(pos.x - this.heroPos.x,
          pos.z - this.heroPos.z) < 62) {
          proxy.inst.setMatrixAt(n++, mat.clone().multiply(proxy.primM));
        }
      }
      proxy.inst.count = n;
      proxy.inst.visible = n > 0;
      proxy.inst.instanceMatrix.needsUpdate = true;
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
        this.camYaw -= dx * 0.0052 * this.sensitivity;
        this.camPitch = clamp(
          this.camPitch + dy * 0.004 * this.sensitivity, 0.14, 1.15);
      } else if (pointers.size === 2) {
        const [a, b] = [...pointers.values()] as [
          { x: number; y: number }, { x: number; y: number }];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) {
          this.camDist = clamp(this.camDist * (pinchDist / d), 5.5, 17);
        }
        pinchDist = d;
      }
    };
    const onUp = (e: PointerEvent) => { pointers.delete(e.pointerId); };
    const onWheel = (e: WheelEvent) => {
      this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 1.2, 5.5, 17);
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
      // Edge-triggered actions (holding space must not bunny-hop).
      if (down && !e.repeat) {
        if (k === ' ') { e.preventDefault(); this.jump(); }
        else if (k === 'q') this.dodge();
        else if (k === 'f') this.attack();
        else if (k === 'v') this.contextAction();
        else if (k === 'c') this.setCrouch(!this.crouchHeld);
      }
      // Splash freeze: movement keys never accumulate behind the
      // loading screen (audit S0-3 keyboard dash).
      if (down && !this.inputLocked) this.keys.add(k);
      else this.keys.delete(k);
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
    // Real pause (v2.6 UI grammar): any open sheet/map/encounter
    // freezes the SIMULATION — clock, agents, companions, ambient,
    // throw FX — not just hero input. Rendering + camera continue so
    // the paused world stays visible behind the sheet; hero idle
    // breathing continues inside updateHero's frozen branch.
    const simDt = this.frozen || this.inputLocked ? 0 : dt;
    this.elapsed += simDt;
    if (this.throwFx && simDt > 0) {
      const fx = this.throwFx;
      fx.t += dt / 0.85;
      if (fx.t >= 1.6) {
        this.scene.remove(fx.mesh, fx.ring);
        this.throwFx = null;
      } else if (fx.t < 1) {
        const prevX = fx.mesh.position.x;
        const prevZ = fx.mesh.position.z;
        fx.mesh.position.lerpVectors(fx.from, fx.to, fx.t);
        fx.mesh.position.y += Math.sin(fx.t * Math.PI) * 3.2 + 0.4;
        fx.mesh.rotation.x += dt * 9;
        // Analytic CCD: the scripted sphere cannot pass through a
        // trunk/roof — earliest segment-vs-circle contact bursts it
        // there (no dynamic body; capture flow is a later slice).
        const hitT = segmentCircleHit(
          prevX, prevZ, fx.mesh.position.x, fx.mesh.position.z, 0.28,
          () => fx.mesh.position.y,
          this.physics.queryCircles(
            fx.mesh.position.x, fx.mesh.position.z, 3));
        if (hitT !== null && fx.t > 0.08) {
          fx.to.set(
            prevX + (fx.mesh.position.x - prevX) * hitT,
            fx.to.y,
            prevZ + (fx.mesh.position.z - prevZ) * hitT);
          fx.t = 1;
        }
      } else {
        const k = (fx.t - 1) / 0.6;
        fx.mesh.visible = false;
        fx.ring.position.set(fx.to.x,
          this.terrain.heightAt(fx.to.x, fx.to.z) + 0.15, fx.to.z);
        const sc = 1 + k * 5;
        fx.ring.scale.set(sc, sc, sc);
        (fx.ring.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      }
    }
    if (this.dayLengthSec > 0 && simDt > 0) {
      this.timeOfDay = (this.timeOfDay + simDt / this.dayLengthSec) % 1;
    }
    this.applyPalette();
    this.updateHero(dt);
    this.agents.update(simDt, {
      x: this.heroPos.x, y: this.heroPos.y, z: this.heroPos.z,
      heading: this.heading, speed: this.speed,
      crouching: this.heroStateStr === 'crouch',
      state: this.heroStateStr, frozen: this.frozen || this.inputLocked,
      iframes: this.dodgeTimer > 0,
    }, this.timeOfDay);
    const summonedEntity = this.companions.find(
      (c) => c.spec.id === this.summonedId);
    const autoHit = this.agents.companionAutoTick(
      simDt, this.summonedId ? this.companionCombat : null,
      this.heroPos.x, this.heroPos.z,
      summonedEntity?.group.position.x ?? this.heroPos.x,
      summonedEntity?.group.position.z ?? this.heroPos.z);
    if (autoHit) {
      if (autoHit.heal > 0) this.healFromCompanion(autoHit.heal);
      this.companionReact('celebrate');
      this.companionLastHit = `${autoHit.damage}:${autoHit.kind}`
        + `${autoHit.killed ? ':kill' : ''}`
        + `${autoHit.shieldBroke ? ':shield' : ''}`
        + `${autoHit.empowered ? ':empowered' : ''}`;
      if (this.companionBolt) {
        this.scene.remove(this.companionBolt.mesh, this.companionBolt.label);
        disposeObject(this.companionBolt.mesh);
        disposeObject(this.companionBolt.label);
      }
      const color = autoHit.empowered ? '#ffd166' : '#2ee6a8';
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(autoHit.empowered ? 0.34 : 0.24, 12, 8),
        new THREE.MeshBasicMaterial({ color }));
      const label = textSprite(`-${autoHit.damage}`, 1.35);
      const from = summonedEntity
        ? summonedEntity.group.position.clone()
        : this.heroPos.clone();
      from.y += 1.4;
      const to = new THREE.Vector3(autoHit.x,
        this.terrain.heightAt(autoHit.x, autoHit.z) + 1.5, autoHit.z);
      mesh.position.copy(from);
      label.position.copy(to).y += 1.2;
      this.scene.add(mesh, label);
      this.companionBolt = { mesh, label, t: 0, from, to };
    }
    if (this.companionBolt && simDt > 0) {
      const bolt = this.companionBolt;
      bolt.t += simDt / 0.32;
      if (bolt.t >= 1.8) {
        this.scene.remove(bolt.mesh, bolt.label);
        disposeObject(bolt.mesh); disposeObject(bolt.label);
        this.companionBolt = null;
      } else {
        bolt.mesh.position.lerpVectors(
          bolt.from, bolt.to, Math.min(1, bolt.t));
        bolt.mesh.position.y += Math.sin(
          Math.min(1, bolt.t) * Math.PI) * 1.1;
        bolt.mesh.visible = bolt.t < 1;
        bolt.label.position.y = bolt.to.y + 1.2
          + Math.max(0, bolt.t - 0.7) * 0.8;
      }
    }
    for (const mixer of this.figureMixers) mixer.update(simDt);
    for (const mixer of this.decorMixers) mixer.update(simDt);
    this.updateCompanions(simDt);
    if (!this.frozen && !this.inputLocked) this.updateSwimFx(dt);
    this.updateCamera(dt);
    this.updateAmbient(simDt);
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
    const mixInto = (target: THREE.Color, x: string, y: string) => {
      target.set(x).lerp(this.tmpColorB.set(y), f);
      return target;
    };
    mixInto((this.skyMat.uniforms.top as { value: THREE.Color }).value,
      a.top, b.top);
    mixInto((this.skyMat.uniforms.bottom as { value: THREE.Color }).value,
      a.bottom, b.bottom);
    mixInto((this.scene.fog as THREE.Fog).color, a.fog, b.fog);
    // Forgetting field: fog takes a violet-grey cast as overdue
    // rules manifest. Staging only — decay law lives in power.ts.
    if (this.forgettingIntensity > 0.02) {
      (this.scene.fog as THREE.Fog).color.lerp(
        this.tmpColorA.set('#4a4460'), this.forgettingIntensity * 0.45);
    }
    mixInto(this.sun.color, a.sun, b.sun);
    this.sun.intensity = lerp(a.sunI, b.sunI, f);
    this.hemi.intensity = lerp(a.hemiI, b.hemiI, f) * 0.78;
    const starO = lerp(a.stars, b.stars, f);
    (this.stars.material as THREE.PointsMaterial).opacity = starO;
    this.stars.visible = starO > 0.03;
    // Rain dims the world a little.
    const fog = this.scene.fog as THREE.Fog;
    if (this.weather === 'rain') {
      this.sun.intensity *= 0.55;
      this.hemi.intensity *= 0.8;
      fog.near = 34; fog.far = 150;
    } else {
      // Forgetting fog closes in (min far 120: cities stay findable,
      // the field pressures staging, never navigation fairness).
      const k = this.forgettingIntensity;
      fog.near = 72 - k * 34;
      fog.far = Math.max(120, 235 - k * 95);
    }
    // Underwater grade (v2.6): fog closes to deep teal, water disc
    // opacity rises — no post chain, palette lerp only.
    {
      const wantUnder = (this.diving
        || this.camera.position.y < WATER_LEVEL) ? 1 : 0;
      this.underwaterK += (wantUnder - this.underwaterK)
        * Math.min(1, this.lastRealDt * 3.5);
      const k = this.underwaterK;
      if (k > 0.01) {
        fog.color.lerp(this.tmpColorA.set('#0b3d54'), k * 0.85);
        fog.near = lerp(fog.near, 2, k);
        fog.far = lerp(fog.far, 42, k);
        this.hemi.intensity *= 1 - k * 0.3;
      }
      const waterMat = this.water.material as THREE.MeshStandardMaterial;
      waterMat.opacity = 0.8 + k * 0.14;
    }
    const ang = (t - 0.25) * Math.PI * 2;
    const sunDir = this.tmpSunDir
      .set(Math.cos(ang), Math.sin(ang), 0.35).normalize();
    // Shadow camera follows the hero, snapped to texel-ish steps so
    // edges do not shimmer while walking.
    const snap = 1.5;
    const focus = this.tmpFocus.set(
      Math.round(this.heroPos.x / snap) * snap, 0,
      Math.round(this.heroPos.z / snap) * snap);
    this.sun.position.copy(focus).addScaledVector(sunDir, 110);
    this.sun.target.position.copy(focus);
    if (this.fillLight) {
      this.fillLight.position.copy(this.heroPos)
        .addScaledVector(sunDir, -60).y += 34;
      this.fillLight.target.position.copy(this.heroPos);
      this.fillLight.intensity = 0.25 + this.hemi.intensity * 0.4;
    }
    (this.skyMat.uniforms.sunDir as { value: THREE.Vector3 }).value.copy(sunDir);
    (this.skyMat.uniforms.sunCol as { value: THREE.Color }).value
      .copy(this.sun.color).multiplyScalar(Math.min(1, this.sun.intensity / 2));
    this.sunBall.position.copy(this.heroPos).addScaledVector(sunDir, 560);
    this.moonBall.position.copy(this.heroPos).addScaledVector(sunDir, -560);
    this.sunBall.visible = sunDir.y > -0.08;
    this.moonBall.visible = starO > 0.1;
    this.stars.position.copy(this.heroPos);
    if (this.cloudMat) {
      const dark = lerp(a.stars, b.stars, f);
      this.cloudMat.color.set('#ffffff')
        .lerp(this.tmpColorA.set('#2c3a5e'), dark);
      this.cloudMat.emissive.set('#cfe2f2')
        .lerp(this.tmpColorA.set('#141c33'), dark);
      this.cloudMat.opacity = 0.78 - dark * 0.25;
    }
    if (this.heroLight) {
      this.heroLight.intensity = 10 + lerp(a.stars, b.stars, f) * 16;
    }
    if (this.campfireLight) {
      const darkness = lerp(a.stars, b.stars, f);
      this.campfireLight.intensity =
        darkness * (14 + Math.sin(this.elapsed * 11) * 2.5);
    }
  }

  /**
   * Locomotion state machine: idle/walk/run/jump/fall/land/swim/ride
   * (+ one-shots hit/interact/pickup/death). Crossfades every
   * transition; walk/run timeScale tracks ground speed so feet do
   * not slide (stride-matched in updateHero). Swim/ride reuse the
   * fall/idle clips with body pitch — KayKit Rig_Medium ships no
   * swim/ride clip and Quaternius UAL uses an incompatible rig, so
   * that gap is documented, not faked with a T-pose.
   */
  private setHeroAnim(state: string, fade = 0.18, oneShot = false): void {
    // Clip gap (documented): the KayKit hero has no climb/roll/
    // crouch/swim/glide/slide/mantle clip. Those states fall back to
    // the nearest shipped clip + body pitch/scale in presentHero;
    // the real names are whitelisted at load if a pack adds them.
    const clipFor: Record<string, string> = {
      swim: 'walk', tread: 'idle', ride: 'idle', land: 'land',
      climb: 'walk', roll: 'fall', crouch: 'idle', glide: 'fall',
      slide: 'land', mantle: 'jump', attack: 'throw',
    };
    const action = this.heroActions[state]
      ?? this.heroActions[clipFor[state] ?? '']
      ?? this.heroActions.idle;
    if (!action) { this.heroAnimState = state; return; }
    if (oneShot) this.animLockUntil = this.elapsed + 0.45;
    if (this.heroAnimState === state && action.isRunning() && !oneShot) return;
    const prev = this.heroActionsAll[this.heroAnimState]
      ?? this.heroActions[clipFor[this.heroAnimState] ?? ''];
    this.heroAnimState = state;
    action.enabled = true;
    action.setLoop(oneShot || state === 'jump' || state === 'land'
      || state === 'death' || state === 'roll' || state === 'mantle'
      ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    action.clampWhenFinished = state === 'death';
    action.reset().fadeIn(fade).play();
    if (prev && prev !== action) prev.fadeOut(fade);
    this.heroActionsAll[state] = action;
  }

  private updateHero(dt: number): void {
    // Death: brief fall, then soft-respawn at base (kids' game).
    if (this.deathTimer > 0) {
      this.deathTimer -= dt;
      this.speed = 0;
      this.heroGroup.position.copy(this.heroPos);
      this.heroGroup.rotation.y = this.heading;
      if (this.heroGlbActive) this.heroMixer?.update(dt);
      if (this.deathTimer <= 0) {
        this.heroHp = 60;
        this.stamina = 1;
        this.exhausted = false;
        this.commitHeroPos(0, 9, false);
        this.heroPos.y = this.terrain.heightAt(0, 9);
        this.heading = Math.PI;
        this.camTargetSmooth.set(0, 2, 9);
        this.agents.clearAll();
        this.heroStateStr = 'idle';
        this.setHeroAnim('idle', 0.2);
      }
      return;
    }
    if (this.frozen || this.inputLocked) {
      // Splash freeze (S0-3): no movement, no timers, no side
      // effects behind the loading screen — keyboard included.
      this.speed = 0;
      this.heroGroup.position.copy(this.heroPos);
      this.heroGroup.rotation.y = this.heading;
      if (this.heroGlbActive) this.heroMixer?.update(dt);
      return;
    }
    // Timers.
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.attackTimer = Math.max(0, this.attackTimer - dt);
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    if (this.airborne) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.landTimer > 0) this.landTimer -= dt;
    this.staminaDelay = Math.max(0, this.staminaDelay - dt);
    if (this.exhausted && this.stamina > 0.28) this.exhausted = false;
    // Slow hp regen when safe (no combat, no recent damage).
    if (this.heroHp > 0 && this.heroHp < 100
      && this.elapsed - this.lastDamageAt > 9
      && this.agents.alertLevel() < 2) {
      this.heroHp = Math.min(100, this.heroHp + dt * 1.6);
    }

    let ix = this.moveInput.x;
    let iy = this.moveInput.y;
    if (this.keys.has('w') || this.keys.has('arrowup')) iy += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) iy -= 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
    const mag = Math.hypot(ix, iy);
    // Camera-relative desired direction (also feeds dodge()).
    const camFx = -Math.sin(this.camYaw);
    const camFz = -Math.cos(this.camYaw);
    const camRx = -camFz;
    const camRz = camFx;
    if (mag > 0.08) {
      const nx = ix / Math.max(1, mag);
      const ny = iy / Math.max(1, mag);
      const dx = camFx * ny + camRx * nx;
      const dz = camFz * ny + camRz * nx;
      const dl = Math.max(Math.hypot(dx, dz), 1e-4);
      this.inputDirX = dx / dl;
      this.inputDirZ = dz / dl;
    } else {
      this.inputDirX = 0;
      this.inputDirZ = 0;
    }

    const groundHere = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    this.sailing = this.shipSpeedMul > 0 && groundHere < WATER_LEVEL - 0.25;
    // Stored swim state with hysteresis (enter deep, exit at shore).
    if (this.sailing) {
      this.swimming = false;
      this.diving = false;
    } else if (!this.swimming && groundHere < WATER_LEVEL - 0.4
      && !this.airborne) {
      this.swimming = true;
      this.climbing = false;
      this.gliding = false;
      this.sliding = false;
    } else if (this.swimming && groundHere > WATER_LEVEL - 0.08) {
      this.swimming = false;
      this.diving = false;
    }
    // Mount auto-dismounts in deep water (it swims off; ship wins).
    if (this.mountKind && !this.sailing && groundHere < WATER_LEVEL - 0.9) {
      void this.setMount(null);
      this.spawnSplash(this.heroPos.x, WATER_LEVEL, this.heroPos.z, 16, 1.2);
    }
    if (this.swimming) {
      this.airborne = false;
      this.vy = 0;
      this.gliding = false;
    }
    // Swim transitions: splash beats + companion auto-recall in
    // water (owner-decided: recall to capsule, never seabed-walk).
    if (this.swimming && !this.wasSwimming) {
      this.spawnSplash(this.heroPos.x, WATER_LEVEL, this.heroPos.z,
        18, 1 + Math.min(1.5, this.speed * 0.25));
      this.wetUntil = this.elapsed + 4;
      if (this.summonedId) this.opts.onCompanionAutoRecall?.();
    }
    if (!this.swimming && this.wasSwimming && this.mantleT <= 0
      && !this.sailing) {
      this.dripUntil = this.elapsed + 1.5;
      this.wetUntil = this.elapsed + 4;
    }
    if (this.diving && !this.wasDiving) {
      this.spawnSplash(this.heroPos.x, WATER_LEVEL, this.heroPos.z, 12, 0.9);
    }
    if (!this.diving && this.wasDiving && this.swimming) {
      // Breach: head/shoulders burst + drips.
      this.spawnSplash(this.heroPos.x, WATER_LEVEL, this.heroPos.z, 20, 1.3);
      this.dripUntil = this.elapsed + 1.5;
    }
    this.wasSwimming = this.swimming;
    this.wasDiving = this.diving;
    // Capsule profile by state (v2.6): swim/sail collide too — no
    // ghosting through trees/docks; mount/boat get real radii.
    const profile: CapsuleProfile = this.sailing
      ? (this.shipSpeedMul >= 1.9 ? 'boat-galleon'
        : this.shipSpeedMul >= 1.5 ? 'boat-sailboat' : 'boat-raft')
      : this.swimming ? 'swim'
        : this.mountKind
          ? (this.mountSpeedMul >= 2 ? 'mount-dragon' : 'mount')
          : 'foot';
    this.physics.setCapsuleProfile(profile);

    const sprintWanted = (this.sprintHeld || this.keys.has('shift'))
      && !this.crouchHeld && !this.exhausted && this.stamina > 0.02;
    this.sprintBlend = clamp(
      this.sprintBlend + (sprintWanted ? dt * 2.2 : -dt * 3.4), 0, 1);

    // Mantle: scripted ledge/shore/climb-top transition.
    if (this.mantleT > 0) {
      this.mantleT -= dt;
      const t = clamp(1 - this.mantleT / this.mantleDur, 0, 1);
      const ease = t * t * (3 - 2 * t);
      const mx = this.mantleFrom.x
        + (this.mantleTo.x - this.mantleFrom.x) * ease;
      const mz = this.mantleFrom.z
        + (this.mantleTo.z - this.mantleFrom.z) * ease;
      // Mantle lerp commits through the wall like every writer;
      // denial (ctx changed mid-mantle) cancels the mantle.
      if (!this.commitHeroPos(mx, mz)) this.mantleT = 0;
      this.heroPos.y = this.mantleFrom.y
        + (this.mantleTo.y - this.mantleFrom.y) * ease
        + Math.sin(t * Math.PI) * 0.32;
      this.heroStateStr = 'mantle';
      this.presentHero(dt, this.mantleTo.y);
      return;
    }

    // Climbing a steep face (gradient > CLIMB_GRADIENT).
    if (this.climbing) {
      this.updateClimb(dt, ix, iy);
      return;
    }

    // Enter climb / block steep uphill walking.
    const gradHere = this.terrain.gradientAt(this.heroPos.x, this.heroPos.z);
    if (!this.airborne && !this.swimming && !this.sailing && !this.mountKind
      && this.dodgeTimer <= 0 && mag > 0.12) {
      const px = this.heroPos.x + this.inputDirX * 1.0;
      const pz = this.heroPos.z + this.inputDirZ * 1.0;
      const g = this.terrain.gradientAt(px, pz);
      const uphillDot = g.magnitude > 1e-4
        ? (this.inputDirX * g.gx + this.inputDirZ * g.gz) / g.magnitude : 0;
      if (g.magnitude > CLIMB_GRADIENT && uphillDot > 0.35
        && this.terrain.heightAt(px, pz) > this.heroPos.y + 0.22) {
        if (this.stamina > 0.03 && !this.exhausted) {
          this.climbing = true;
          this.heading = Math.atan2(g.gx, g.gz);
          this.climbSlipTimer = 2.5 + Math.random() * 2.5;
          this.setHeroAnim('climb', 0.14);
          this.updateClimb(dt, ix, iy);
          return;
        }
        // Too exhausted to climb: the face blocks normal walking.
        this.speed *= 0.35;
      }
    }

    // Slide trigger: sprint + crouch on a downhill slope.
    if (!this.sliding && this.crouchHeld && !this.airborne && !this.swimming
      && !this.mountKind && !this.sailing && this.speed > 5.0
      && gradHere.magnitude > 0.16) {
      const downhillDot = -(Math.sin(this.heading) * gradHere.gx
        + Math.cos(this.heading) * gradHere.gz)
        / Math.max(gradHere.magnitude, 1e-4);
      if (downhillDot > 0.3) {
        this.sliding = true;
        this.slideTime = 0;
        const inv = 1 / Math.max(gradHere.magnitude, 1e-4);
        this.slideDirX = Math.sin(this.heading) * 0.55
          - gradHere.gx * inv * 0.45;
        this.slideDirZ = Math.cos(this.heading) * 0.55
          - gradHere.gz * inv * 0.45;
        const l = Math.max(Math.hypot(this.slideDirX, this.slideDirZ), 1e-4);
        this.slideDirX /= l;
        this.slideDirZ /= l;
        this.setHeroAnim('slide', 0.1);
      }
    }

    const mountBoost = this.mountKind && this.stamina > 0.02
      ? this.mountSpeedMul : 1;
    const slopeHere = this.terrain.slopeAt(this.heroPos.x, this.heroPos.z);
    const slopeFactor = clamp(1.12 - slopeHere * 0.85, 0.45, 1.08);
    const baseSpeed = this.swimming
      ? (this.diving ? 2.2 : 2.7 + this.sprintBlend * 1.25)
      : this.crouchHeld && !this.mountKind && !this.sailing
        ? 2.25
        : 5.1 + this.sprintBlend * 3.3;
    // Wading slowdown: knee-deep water drags (plan §3.4).
    const wadeFrac = !this.swimming && !this.sailing && !this.airborne
      && groundHere < WATER_LEVEL && groundHere > WATER_LEVEL - 0.4
      ? (WATER_LEVEL - groundHere) / 0.4 : 0;
    const wadeMul = 1 - 0.45 * wadeFrac;
    // Sailing speed caps per tier (plan §4.2.7): the old formula
    // made a galleon ~27 m/s, a formula accident, not a boat.
    const sailCap = this.shipSpeedMul >= 1.9 ? 8.5
      : this.shipSpeedMul >= 1.5 ? 6.5 : 4.5;
    const maxSpeed = this.sailing
      ? Math.min(baseSpeed * slopeFactor * this.shipSpeedMul * 1.6,
        sailCap)
      : baseSpeed * slopeFactor * mountBoost * wadeMul;

    let moveX = 0; let moveZ = 0;
    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      const burst = 9.4 * (0.55 + 0.45 * (this.dodgeTimer / 0.42));
      this.speed = burst;
      moveX = this.dodgeDirX * burst * dt;
      moveZ = this.dodgeDirZ * burst * dt;
      if (this.agents.anyWithin(this.heroPos.x, this.heroPos.z, 1.5)) {
        this.lastDodgeThroughAt = this.elapsed;
      }
    } else if (this.sliding) {
      this.slideTime += dt;
      const downhill = -(this.slideDirX * gradHere.gx
        + this.slideDirZ * gradHere.gz);
      this.speed = clamp(
        this.speed + dt * (downhill > 0 ? 2.5 + downhill * 16 : -7),
        0, 12.5);
      if (mag > 0.2) { // slight steering
        this.slideDirX += this.inputDirX * dt * 0.7;
        this.slideDirZ += this.inputDirZ * dt * 0.7;
        const l = Math.max(Math.hypot(this.slideDirX, this.slideDirZ), 1e-4);
        this.slideDirX /= l;
        this.slideDirZ /= l;
      }
      this.heading = Math.atan2(this.slideDirX, this.slideDirZ);
      moveX = this.slideDirX * this.speed * dt;
      moveZ = this.slideDirZ * this.speed * dt;
      if (this.speed < 3.2 || downhill < -0.28
        || (!this.crouchHeld && this.slideTime > 0.45)
        || this.swimming || this.airborne) {
        this.sliding = false;
      }
    } else if (mag > 0.08) {
      const analog = clamp((Math.min(mag, 1) - 0.08) / 0.92, 0, 1);
      const targetSpeed = this.gliding
        ? Math.max(6.8, maxSpeed)
        : maxSpeed * (0.22 + 0.78 * analog);
      const targetHeading = Math.atan2(this.inputDirX, this.inputDirZ);
      let diff = targetHeading - this.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turnRate = this.mountKind && !this.sailing ? 4.2
        : this.gliding ? 2.6 : this.swimming ? 5.5 : 10;
      this.heading += diff * Math.min(1, dt * turnRate);
      const accel = this.airborne ? 7 : this.swimming ? 9 : 24;
      this.speed = this.speed < targetSpeed
        ? Math.min(targetSpeed, this.speed + dt * accel)
        : Math.max(targetSpeed, this.speed - dt * 18);
      moveX = Math.sin(this.heading) * this.speed * dt;
      moveZ = Math.cos(this.heading) * this.speed * dt;
    } else {
      const decel = this.gliding ? 0 : this.airborne ? 2
        : this.swimming ? 6 : 30;
      this.speed = this.gliding
        ? Math.max(6.8, this.speed - dt * 1.2)
        : Math.max(0, this.speed - dt * decel);
      if (this.speed > 0.05) {
        moveX = Math.sin(this.heading) * this.speed * dt;
        moveZ = Math.cos(this.heading) * this.speed * dt;
      }
    }
    // Shore exit: swimming into shallows mantles onto the bank.
    if (this.swimming && !this.diving && mag > 0.2) {
      const px = this.heroPos.x + this.inputDirX * 1.35;
      const pz = this.heroPos.z + this.inputDirZ * 1.35;
      const hAhead = this.terrain.heightAt(px, pz);
      if (hAhead > WATER_LEVEL - 0.02 && hAhead < WATER_LEVEL + 1.7
        && hAhead > groundHere + 0.35) {
        this.startMantle(px, hAhead, pz, 0.5);
        this.presentHero(dt, hAhead);
        return;
      }
    }
    // Knockback impulse, decayed, also collision-resolved.
    if (this.knockback.lengthSq() > 0.01) {
      moveX += this.knockback.x * dt;
      moveZ += this.knockback.z * dt;
      this.knockback.multiplyScalar(Math.max(0, 1 - dt * 7));
    }
    // Vertical displacement fed through the controller (jump/glide
    // landing on low rocks/placements resolves; terrain is floor).
    const dy = this.airborne
      ? (this.gliding
        ? Math.max(this.vy - 7 * dt, -1.7)
        : this.vy - 17.5 * dt) * dt
      : 0;
    let yFed = false;
    if (moveX !== 0 || moveZ !== 0 || dy !== 0) {
      // Collision in EVERY medium (v2.6): swimming/sailing no
      // longer ghost through trees, rocks, docks, placements.
      const resolved = this.physics.move(
        this.heroPos, moveX, moveZ, true, dy, dt);
      this.collisionHit = resolved.hit;
      if (resolved.hit) this.speed *= 0.72;
      if (this.airborne) {
        this.heroPos.y += resolved.y;
        yFed = true;
        // Rigidbody landing: the controller stopped the fall on a
        // collider top (rock/placement), above analytic terrain.
        // Land there instead of hovering airborne forever.
        if (resolved.grounded && dy < 0 && this.vy <= 0
          && resolved.y > dy + 0.001) {
          this.airborne = false;
          this.gliding = false;
          this.vy = 0;
          this.coyoteTimer = 0.12;
          this.landTimer = 0.22;
          this.setHeroAnim('land', 0.07);
        }
      }
      let nextX = clamp(this.heroPos.x + resolved.x, -WORLD_HALF, WORLD_HALF);
      let nextZ = clamp(this.heroPos.z + resolved.z, -WORLD_HALF, WORLD_HALF);
      // Steep-face block: momentum/knockback cannot walk up cliffs.
      if (!this.airborne && !this.swimming && !this.sailing && !this.mountKind) {
        const nextH = this.terrain.heightAt(nextX, nextZ);
        if (nextH > groundHere + 0.32
          && this.terrain.gradientAt(nextX, nextZ).magnitude > CLIMB_GRADIENT) {
          if (this.terrain.heightAt(nextX, this.heroPos.z) <= groundHere + 0.32) {
            nextZ = this.heroPos.z;
          } else if (this.terrain.heightAt(this.heroPos.x, nextZ)
            <= groundHere + 0.32) {
            nextX = this.heroPos.x;
          } else {
            nextX = this.heroPos.x;
            nextZ = this.heroPos.z;
            this.speed *= 0.4;
          }
        }
      }
      // Deep-water block without ship/swim (unchanged law).
      if (this.shipSpeedMul <= 0 && !this.swimming
        && this.terrain.heightAt(nextX, nextZ) <= WATER_LEVEL - 0.85) {
        nextX = this.heroPos.x;
        nextZ = this.heroPos.z;
        this.speed *= 0.4;
      }
      // Territory wall (v2.6): per-frame commit, radial slide.
      // Sea-channel denial keeps its specific toast; the old
      // bounce teleported x=199 westbound for free — deleted.
      const channelDenied = !this.territory.seaGateOpen
        && nextX >= 205
        && !canTravelTo(nextX, nextZ, this.territory);
      const accepted = this.commitHeroPos(
        nextX, nextZ, !(channelDenied && !this.territoryBypass));
      // QA sea fixture bypasses the wall but must still surface
      // the denial cue the fixture exists to verify.
      if (channelDenied && this.territoryBypass
        && this.elapsed - this.lastSeaGateDeniedAt > 2.5) {
        this.lastSeaGateDeniedAt = this.elapsed;
        this.opts.onSeaGateDenied?.();
      }
      if (!accepted) {
        if (channelDenied
          && this.elapsed - this.lastSeaGateDeniedAt > 2.5) {
          this.lastSeaGateDeniedAt = this.elapsed;
          this.opts.onSeaGateDenied?.();
        }
        // Head-on into the wall cancels dodge/slide/glide;
        // tangential motion slides along it (feel preserved).
        const d = Math.max(Math.hypot(this.heroPos.x, this.heroPos.z), 1e-4);
        const radial = (moveX * this.heroPos.x
          + moveZ * this.heroPos.z) / d;
        const tangential = Math.abs(moveX * -this.heroPos.z
          + moveZ * this.heroPos.x) / d;
        if (radial > tangential) {
          this.dodgeTimer = 0;
          this.sliding = false;
          if (this.gliding) {
            this.gliding = false;
            this.vy = Math.min(this.vy, 0);
          }
          this.speed *= 0.55;
        }
      }
      const last = this.trail[this.trail.length - 1];
      if (!last || Math.hypot(this.heroPos.x - last.x, this.heroPos.z - last.z) > 0.4) {
        this.trail.push({ x: this.heroPos.x, z: this.heroPos.z });
        if (this.trail.length > 500) this.trail.shift();
      }
    }

    const groundY = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    const wading = groundY < WATER_LEVEL && !this.swimming
      ? 0.3 * clamp((WATER_LEVEL - groundY) / 0.4, 0, 1) : 0;
    const rideLift = this.sailing ? 0.85 : this.mountKind ? 1.05 : 0;
    const surfaceY = this.sailing
      ? WATER_LEVEL + Math.sin(this.elapsed * 1.6) * 0.08
      : this.swimming
        ? this.diving
          ? Math.max(groundY + 0.55, WATER_LEVEL - 1.7)
          : WATER_LEVEL - 0.55
        : groundY - wading;
    // Gravity / jump / glide / land against the analytic ground.
    if (this.airborne) {
      this.fallPeakY = Math.max(this.fallPeakY, this.heroPos.y);
      // Splashdown: deep water catches the fall (no fall damage).
      if (!this.sailing && groundY < WATER_LEVEL - 0.4
        && this.heroPos.y <= WATER_LEVEL - 0.25) {
        this.swimming = true;
        this.airborne = false;
        this.gliding = false;
        this.vy = 0;
        this.heroPos.y = Math.max(this.heroPos.y, WATER_LEVEL - 0.55);
      }
      if (!this.airborne) {
        // just splashed down; buoyancy below takes over next frame
      } else if (this.gliding) {
        this.vy = Math.max(this.vy - 7 * dt, -1.7);
        this.drainStamina(dt * 0.07);
        if (this.stamina <= 0.01) this.gliding = false;
      } else {
        this.vy -= 17.5 * dt;
      }
      if (this.airborne && !yFed) this.heroPos.y += this.vy * dt;
      if (this.airborne && this.heroPos.y <= surfaceY + rideLift) {
        const drop = this.fallPeakY - (surfaceY + rideLift);
        const wasGliding = this.gliding;
        this.heroPos.y = surfaceY + rideLift;
        this.airborne = false;
        this.gliding = false;
        this.vy = 0;
        this.coyoteTimer = 0.12;
        if (drop > 6 && !wasGliding && !this.swimming && !this.sailing) {
          this.landTimer = 0.42;
          this.damageHero(Math.min(42, (drop - 6) * 4.5), 'fall', 0, 0);
        } else {
          this.landTimer = 0.22;
          this.setHeroAnim('land', 0.07);
        }
        if (this.jumpBufferTimer > 0 && !this.swimming) this.doJump();
      }
    } else if (!this.swimming) {
      const targetY = surfaceY + rideLift;
      if (this.heroPos.y - targetY > 1.15 && !this.sailing) {
        this.airborne = true;
        this.vy = 0;
        this.coyoteTimer = 0.12;
        this.fallPeakY = this.heroPos.y;
        if (this.jumpBufferTimer > 0) this.doJump();
      } else {
        this.heroPos.y += (targetY - this.heroPos.y) * Math.min(1, dt * 14);
        this.coyoteTimer = 0.12;
        this.fallPeakY = this.heroPos.y;
        if (this.jumpBufferTimer > 0) this.doJump();
      }
    } else {
      // Swimming: buoyancy toward surface/dive depth.
      this.heroPos.y += (surfaceY - this.heroPos.y) * Math.min(1, dt * 5);
      this.fallPeakY = this.heroPos.y;
    }

    // Unified stamina: sprint / mount gallop / swim-sprint / dive.
    let draining = false;
    if (this.sprintBlend > 0.55 && this.speed > 5.4 && !this.airborne) {
      this.drainStamina(dt * (this.mountKind ? 0.045 : 0.105));
      draining = true;
    } else if (this.swimming && this.sprintBlend > 0.55 && this.speed > 3.1) {
      this.drainStamina(dt * 0.09);
      draining = true;
    }
    if (this.diving) {
      this.drainStamina(dt * 0.055); // breath
      draining = true;
      if (this.stamina <= 0.01) {
        this.diving = false;
        this.damageHero(4, 'drown', 0, 0);
      }
    }
    if (!draining && this.staminaDelay <= 0 && !this.gliding) {
      const regen = this.swimming ? 0.05
        : this.speed < 3 ? 0.115 : 0.07;
      this.stamina = Math.min(1, this.stamina + dt * regen);
    }

    // Tread water: idle swim is sculling/bobbing, never walk clip.
    if (this.swimming && !this.diving && this.speed < 0.35) {
      this.treadTimer += dt;
    } else {
      this.treadTimer = 0;
    }
    this.treading = this.treadTimer > 0.25;
    // Locomotion state (contract string).
    this.heroStateStr = this.dodgeTimer > 0 ? 'roll'
      : this.sliding ? 'slide'
      : this.swimming
        ? (this.diving ? 'dive' : this.treading ? 'tread' : 'swim')
      : this.sailing ? 'sail'
      : this.gliding ? 'glide'
      : this.airborne ? (this.vy > 1.2 ? 'jump' : 'fall')
      : this.mountKind ? 'ride'
      : this.crouchHeld ? 'crouch'
      : this.attackTimer > 0 ? 'attack'
      : this.landTimer > 0 && this.speed < 1 ? 'land'
      : this.speed > 5.6 ? 'run'
      : this.speed > 0.35 ? 'walk' : 'idle';
    this.presentHero(dt, surfaceY);
  }

  /** Climb movement: up/down the gradient, strafe the contour. */
  private updateClimb(dt: number, ix: number, iy: number): void {
    const g = this.terrain.gradientAt(this.heroPos.x, this.heroPos.z);
    const m = Math.max(g.magnitude, 1e-4);
    const ux = g.gx / m; const uz = g.gz / m; // uphill
    const cx = -uz; const cz = ux; // contour
    const rain = this.weather === 'rain';
    const climbSpeed = rain ? 1.25 : 1.6;
    const moveUp = clamp(iy, -1, 1) * climbSpeed;
    const moveSide = clamp(ix, -1, 1) * 1.05;
    let nx = this.heroPos.x + (ux * moveUp + cx * moveSide) * dt;
    let nz = this.heroPos.z + (uz * moveUp + cz * moveSide) * dt;
    nx = clamp(nx, -WORLD_HALF, WORLD_HALF);
    nz = clamp(nz, -WORLD_HALF, WORLD_HALF);
    const moving = Math.abs(moveUp) > 0.1 || Math.abs(moveSide) > 0.1;
    this.drainStamina(dt * (moving ? 0.085 : 0.035) * (rain ? 1.6 : 1));
    // Rain-slick rock: periodic slip down the face.
    if (rain) {
      this.climbSlipTimer -= dt;
      if (this.climbSlipTimer <= 0) {
        this.climbSlipTimer = 2.5 + Math.random() * 2.5;
        nx -= ux * 0.75;
        nz -= uz * 0.75;
        this.drainStamina(0.05);
      }
    }
    // Climb commits through the wall: contour strafe slides along
    // it; climbing head-on out of territory detaches (audit S2).
    const climbAccepted = this.commitHeroPos(nx, nz);
    nx = this.heroPos.x;
    nz = this.heroPos.z;
    if (!climbAccepted && moveUp > 0.2) {
      this.climbing = false;
      this.airborne = true;
      this.vy = 0;
      this.fallPeakY = this.heroPos.y;
    }
    const groundY = this.terrain.heightAt(nx, nz);
    this.heroPos.y = groundY + 0.12;
    this.speed = Math.hypot(moveUp, moveSide);
    const targetHeading = Math.atan2(ux, uz);
    let diff = targetHeading - this.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.heading += diff * Math.min(1, dt * 8);
    this.heroStateStr = 'climb';
    const gradNow = this.terrain.gradientAt(nx, nz).magnitude;
    if (this.stamina <= 0.01) {
      // Grip fails: fall off the face.
      this.climbing = false;
      this.airborne = true;
      this.vy = -0.6;
      this.fallPeakY = this.heroPos.y;
      this.knockback.set(-ux * 2.2, 0, -uz * 2.2);
    } else if (groundY < WATER_LEVEL - 0.25) {
      this.climbing = false;
      this.swimming = true;
    } else if (moveUp > 0.2 && gradNow < 0.45) {
      // Mantle exit over the lip.
      const tx = nx + ux * 1.35;
      const tz = nz + uz * 1.35;
      this.startMantle(tx, this.terrain.heightAt(tx, tz), tz, 0.45);
    } else if (moveUp < -0.2 && gradNow < 0.5) {
      this.climbing = false; // stepped back onto walkable ground
    }
    this.presentHero(dt, groundY);
  }

  /** Shared hero/mount/boat presentation + animation selection. */
  private presentHero(dt: number, surfaceY: number): void {
    const groundY = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    this.mountGroup.position.set(this.heroPos.x, surfaceY, this.heroPos.z);
    this.mountGroup.rotation.y = this.heading;
    this.mountGroup.rotation.z = clamp(
      (this.mountKind ? Math.sin(this.walkPhase) * 0.03 * clamp(this.speed / 8, 0, 1) : 0), -0.05, 0.05);
    this.mountGroup.visible = !this.sailing && this.mountKind !== null
      && !this.swimming;
    if (this.boatGroup) {
      const wave = (x: number, z: number) =>
        Math.sin(this.elapsed * 1.5 + x * 0.16 + z * 0.11) * 0.09
        + Math.cos(this.elapsed * 1.1 + z * 0.2) * 0.05;
      const hx = Math.sin(this.heading); const hz = Math.cos(this.heading);
      const bow = wave(this.heroPos.x + hx * 2.4, this.heroPos.z + hz * 2.4);
      const stern = wave(this.heroPos.x - hx * 2.4, this.heroPos.z - hz * 2.4);
      const port = wave(this.heroPos.x - hz * 1.4, this.heroPos.z + hx * 1.4);
      const star = wave(this.heroPos.x + hz * 1.4, this.heroPos.z - hx * 1.4);
      this.boatGroup.visible = this.sailing;
      this.boatGroup.position.set(
        this.heroPos.x,
        WATER_LEVEL - 0.15 + (bow + stern + port + star) / 4,
        this.heroPos.z);
      this.boatGroup.rotation.y = this.heading;
      this.boatGroup.rotation.x = Math.atan2(stern - bow, 4.8);
      this.boatGroup.rotation.z = Math.atan2(port - star, 2.8);
    }
    this.walkPhase += dt * (4 + this.speed * 1.5) * (this.speed > 0.2 ? 1 : 0);
    this.horseRig?.animate(this.walkPhase * 1.6, clamp(this.speed / 8.4, 0, 1));
    this.mountMixer?.update(dt);
    const amp = clamp(this.speed / 8.4, 0, 1);
    const bob = Math.abs(Math.sin(this.walkPhase)) * 0.09 * amp
      + Math.sin(this.elapsed * 2) * 0.015;
    this.heroGroup.position.copy(this.heroPos);
    this.heroGroup.rotation.y = this.heading;
    // Swim look (v2.6): no CC0 human swim clip exists in-repo
    // (KayKit hero ships none; Quaternius UAL is a different rig),
    // so the stroke is procedural and honest: smoothed pitch/roll
    // (critically damped, never assigned), stroke-cycle roll+bob,
    // tread state, arm-swing overlay on the real upperarm bones.
    // A retargeted clip, if a pack ever ships one, is whitelisted
    // at load and replaces the fallback automatically.
    const state = this.heroStateStr;
    if (this.swimming) {
      const freq = this.treading ? 0.9
        : 0.85 + Math.min(1.5, this.speed) * 0.28;
      this.swimPhase += dt * Math.PI * 2 * freq;
      const bobAmp = this.treading ? 0.06 : 0.04;
      this.heroGroup.position.y += Math.sin(this.swimPhase) * bobAmp;
    }
    const pitchTarget = state === 'climb' ? 0.62
      : state === 'dive' ? 0.95
      : state === 'swim' ? 0.45 + Math.sin(this.swimPhase) * 0.06
      : state === 'tread' ? 0.15
      : state === 'glide' ? 0.38
      : state === 'slide' ? -0.34
      : state === 'mantle' ? 0.3
      : this.airborne ? clamp(-this.vy * 0.012, -0.14, 0.2) : 0;
    const rollTarget = state === 'swim'
      ? Math.sin(this.swimPhase) * 0.08
      : state === 'tread' ? Math.sin(this.swimPhase) * 0.03
      : state === 'dive' ? Math.sin(this.swimPhase * 0.5) * 0.04
      : 0;
    const dampK = 1 - Math.exp(-dt * 6);
    this.heroPitchSmooth += (pitchTarget - this.heroPitchSmooth) * dampK;
    this.heroRollSmooth += (rollTarget - this.heroRollSmooth) * dampK;
    this.heroGroup.rotation.x = state === 'roll'
      ? (1 - this.dodgeTimer / 0.42) * Math.PI * 2
      : this.heroPitchSmooth;
    const targetScaleY = state === 'crouch' ? 0.76
      : state === 'slide' ? 0.82 : state === 'climb' ? 0.95 : 1;
    this.heroScaleYSmooth += (targetScaleY - this.heroScaleYSmooth)
      * Math.min(1, dt * 10);
    // Procedural life: breathing when idle/slow, weight-shift sway.
    // Look-at is heading-level (head bone rotation would fight the
    // mixer); blink lives on companions/agents with eye sprites.
    this.heroBreathPhase += dt * (this.speed > 2 ? 3.2 : 1.6);
    const breath = this.speed < 0.4
      ? 1 + Math.sin(this.heroBreathPhase) * 0.012 : 1;
    this.heroGroup.scale.set(1, this.heroScaleYSmooth * breath, 1);
    this.heroGroup.rotation.z = this.swimming
      ? this.heroRollSmooth
      : state === 'idle' || this.speed < 0.4
        ? Math.sin(this.heroBreathPhase * 0.5) * 0.008
        : 0;
    if (this.heroBlob) {
      // Swimming: soft ellipse ON the surface, not seabed shadow.
      const blobY = this.swimming || this.sailing
        ? WATER_LEVEL + 0.04 : groundY + 0.05;
      this.heroBlob.position.set(this.heroPos.x, blobY, this.heroPos.z);
      const airH = clamp(this.heroPos.y - groundY, 0, 3);
      this.heroBlob.scale.setScalar(this.swimming
        ? 1.25 : 1 - airH * 0.16);
      (this.heroBlob.material as THREE.MeshBasicMaterial).opacity =
        this.diving ? 0.12 : 0.3 - airH * 0.07;
    }
    if (this.heroGlbActive) {
      this.heroMixer?.update(dt);
      if (this.elapsed >= this.animLockUntil
        && this.heroAnimState !== 'death') {
        const animState = state === 'sail' ? 'ride'
          : state === 'dive' ? 'swim'
          : state;
        this.setHeroAnim(animState, animState === 'idle' ? 0.24 : 0.16);
      }
      if (this.heroActions.walk) {
        this.heroActions.walk.timeScale = clamp(this.speed / 2.9, 0.55, 1.7);
      }
      if (this.heroActions.run) {
        this.heroActions.run.timeScale = clamp(this.speed / 6.4, 0.75, 1.45);
      }
      if (this.heroActions.idle) this.heroActions.idle.timeScale = 1;
      // Real swim/tread clips (if a pack ships them) stride-match.
      if (this.heroActions.swim) {
        this.heroActions.swim.timeScale =
          clamp(this.speed / 2.7, 0.7, 1.5);
      }
      if (this.heroActions.tread) this.heroActions.tread.timeScale = 1;
      // Procedural arm stroke overlay (only when no real swim
      // clip): alternating upperarm swing synced to body roll,
      // applied AFTER the mixer so it rides the walk/idle base.
      if (this.swimming && !this.heroActions.swim
        && this.heroArmL && this.heroArmR) {
        const swing = this.treading ? 0.35 : 0.85;
        this.heroArmL.rotation.x += Math.sin(this.swimPhase) * swing;
        this.heroArmR.rotation.x += Math.sin(this.swimPhase + Math.PI)
          * swing;
        this.heroArmL.rotation.z += 0.25;
        this.heroArmR.rotation.z -= 0.25;
      }
      // Wet sheen for a few seconds after leaving the water.
      if (this.heroCapeMat) {
        this.heroCapeMat.emissiveIntensity =
          this.elapsed < this.wetUntil ? 0.85 : 0.5;
      }
    } else {
      this.heroRig.animate(this.walkPhase, amp, bob);
    }
    if (this.ghost) {
      let gx = this.heroPos.x + Math.sin(this.heading) * 3.4;
      let gz = this.heroPos.z + Math.cos(this.heading) * 3.4;
      if (!this.territoryBypass) {
        const r = commitTerritory(
          this.heroPos.x, this.heroPos.z, gx, gz, this.territory);
        gx = r.x; gz = r.z;
      }
      this.ghost.position.set(gx, this.terrain.heightAt(gx, gz), gz);
      this.ghost.rotation.y = this.heading;
    }
  }

  private updateCompanions(dt: number): void {
    const { base } = this.terrain.layout;
    const night = this.timeOfDay >= 0.8 || this.timeOfDay < 0.2;
    this.companions.forEach((c, i) => {
      // Auto-recall in water: follow companion is in its capsule
      // while the hero swims (React clears summonedId; belt here).
      c.group.visible = (c.spec.id === this.summonedId
        && !this.swimming) || c.spec.state === 'work';
      c.phase += dt * 3.2;
      // Companion brain v1: utility intent at 5Hz staggered.
      c.intentTimer -= dt;
      const anchor0 = this.companionAnchor(i);
      const anchorDist = Math.hypot(
        anchor0.x - c.group.position.x, anchor0.z - c.group.position.z);
      if (c.intentTimer <= 0) {
        c.intentTimer = 0.2;
        c.intent = c.spec.state === 'sleep' ? 'rest'
          : chooseCompanionIntent({
            anchorDist,
            forgetting: this.companionSense.forgetting,
            vitality: this.companionSense.vitality,
            alert: this.companionSense.alert,
            charge: this.companionSense.charge,
            night,
            justProduced: this.elapsed < this.companionReactUntil
              && this.companionReactKind === 'celebrate',
          }, c.intent).id;
      }
      let tx = c.group.position.x;
      let tz = c.group.position.z;
      let face = c.group.rotation.y;
      let maxSpeed = 8.2;
      if (c.spec.state === 'follow') {
        const anchor = anchor0;
        tx = anchor.x; tz = anchor.z;
        // Intent flavours the loose follow (never glued):
        if (c.intent === 'hide') {
          // Behind the hero, trembling toward the threat (radar).
          const fx = Math.sin(this.heading);
          const fz = Math.cos(this.heading);
          tx = this.heroPos.x - fx * 1.6;
          tz = this.heroPos.z - fz * 1.6;
          maxSpeed = 6.5;
        } else if (c.intent === 'warn') {
          // Step forward, face outward: visible help/telegraph.
          const fx = Math.sin(this.heading);
          const fz = Math.cos(this.heading);
          tx = this.heroPos.x + fx * 3.4;
          tz = this.heroPos.z + fz * 3.4;
          face = this.heading;
          maxSpeed = 7.5;
        } else if (c.intent === 'demand-review'
          || c.intent === 'hint') {
          // Circle the hero slowly, begging for a review session.
          const ang = this.elapsed * 0.9 + i * 2.4;
          tx = this.heroPos.x + Math.sin(ang) * 2.6;
          tz = this.heroPos.z + Math.cos(ang) * 2.6;
          face = Math.atan2(
            this.heroPos.x - c.group.position.x,
            this.heroPos.z - c.group.position.z);
          maxSpeed = 4.2;
        } else if (c.intent === 'rest') {
          maxSpeed = 2.2;
        }
        // Hard guarantee: if a companion ever ends up far (teleport
        // races, knockback), snap instead of trekking past camera.
        if (Math.hypot(tx - c.group.position.x, tz - c.group.position.z) > 26) {
          c.group.position.x = tx; c.group.position.z = tz;
          c.vx = 0; c.vz = 0;
        }
      } else if (c.spec.state === 'work') {
        const a = c.workAngle + Math.sin(this.elapsed * 0.35 + i) * 0.5;
        tx = base.x + Math.cos(a) * 5.6;
        tz = base.z + Math.sin(a) * 5.6;
        face = Math.atan2(base.x - tx, base.z - tz);
        maxSpeed = 3.2;
      } else {
        const a = c.workAngle;
        tx = base.x + Math.cos(a) * 8.6;
        tz = base.z + Math.sin(a) * 8.6;
        maxSpeed = 2.4;
      }
      const dx = tx - c.group.position.x;
      const dz = tz - c.group.position.z;
      const dist = Math.hypot(dx, dz);
      // Loose steering: arrive (decelerate into the anchor) +
      // separation from other companions, velocity-smoothed so
      // they trail like animals instead of riding a rigid anchor.
      if (dist > 0.35 && c.spec.state !== 'sleep') {
        const arrive = steerArrive(
          { x: c.group.position.x, z: c.group.position.z },
          { x: tx, z: tz }, maxSpeed, 3.2);
        const sep = steerSeparation(
          { x: c.group.position.x, z: c.group.position.z },
          this.companions.filter((o) => o !== c)
            .map((o) => ({ x: o.group.position.x, z: o.group.position.z })),
          1.7);
        const wantX = arrive.x + sep.x;
        const wantZ = arrive.z + sep.z;
        const k = Math.min(1, dt * 4.5);
        c.vx += (wantX - c.vx) * k;
        c.vz += (wantZ - c.vz) * k;
        c.group.position.x += c.vx * dt;
        c.group.position.z += c.vz * dt;
        if (Math.hypot(c.vx, c.vz) > 0.4
          && c.intent !== 'warn' && c.intent !== 'demand-review') {
          face = Math.atan2(c.vx, c.vz);
        }
      } else {
        c.vx *= Math.max(0, 1 - dt * 5);
        c.vz *= Math.max(0, 1 - dt * 5);
        // Idle look-at: watch the hero (saccade-ish stepped turns).
        if (c.spec.state === 'follow') {
          face = Math.atan2(
            this.heroPos.x - c.group.position.x,
            this.heroPos.z - c.group.position.z);
        }
      }
      // Analytic obstacle circles + territory clamp (v2.6):
      // companions slide around buildings/props and never stand
      // beyond the ring wall.
      {
        const fixed = pushOutOfCircles(
          c.group.position.x, c.group.position.z, 0.4,
          this.physics.queryCircles(
            c.group.position.x, c.group.position.z, 1.4));
        c.group.position.x = fixed.x;
        c.group.position.z = fixed.z;
        if (!this.territoryBypass && c.spec.state === 'follow') {
          const r = commitTerritory(
            this.heroPos.x, this.heroPos.z,
            c.group.position.x, c.group.position.z, this.territory);
          c.group.position.x = r.x;
          c.group.position.z = r.z;
        }
      }
      let diff = face - c.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      c.group.rotation.y += diff * Math.min(1, dt * 6);
      const groundY = this.terrain.heightAt(
        c.group.position.x, c.group.position.z);
      const reacting = this.elapsed < this.companionReactUntil
        && c.spec.state === 'follow';
      const tremble = c.intent === 'hide'
        ? Math.abs(Math.sin(this.elapsed * 17 + c.phase)) * 0.06 : 0;
      const hop = c.spec.state === 'sleep'
        ? Math.sin(this.elapsed * 1.4 + c.phase) * 0.03
        : reacting
          ? Math.abs(Math.sin(this.elapsed * 11 + c.phase))
            * (this.companionReactKind === 'celebrate' ? 0.55 : 0.3)
          : Math.abs(Math.sin(c.phase)) * (dist > 0.9 ? 0.22 : 0.07)
            + tremble;
      c.group.position.y = groundY + hop;
      c.group.rotation.z = c.spec.state === 'sleep'
        ? 0.32 + Math.sin(this.elapsed * 1.4 + c.phase) * 0.04
        : Math.sin(c.phase * 0.5) * 0.02; // idle sway
      c.sleepSprite.visible = c.spec.state === 'sleep';
      if (c.sleepSprite.visible) {
        c.sleepSprite.position.y = 2.7
          + Math.sin(this.elapsed * 1.4 + c.phase) * 0.12;
      }
      // Camera-near guard + breathing scale (desynced per companion).
      const camD = c.group.position.distanceTo(this.camera.position);
      const nearFade = clamp((camD - 2.2) / 2.4, 0.3, 1);
      const breath = 1 + Math.sin(
        this.elapsed * (c.spec.state === 'sleep' ? 1.1 : 2.0)
        + c.phase) * 0.02;
      const baseScale = (c.spec.scale ?? 1) * 0.46 * nearFade;
      c.group.scale.set(baseScale, baseScale * breath, baseScale);
      if (c.mixer) {
        c.mixer.update(dt);
        const moving = dist > 0.4 && c.spec.state !== 'sleep';
        const want = moving ? c.actions.walk : c.actions.idle;
        const other = moving ? c.actions.idle : c.actions.walk;
        if (want && !want.isRunning()) { want.reset().fadeIn(0.28).play(); }
        if (other?.isRunning() && other !== want) other.fadeOut(0.28);
        if (c.actions.walk) {
          c.actions.walk.timeScale = clamp(dist * 0.55, 0.6, 1.8);
        }
        const active = want ?? other;
        if (active) {
          active.timeScale = c.spec.state === 'sleep' ? 0.45
            : c.spec.state === 'work' ? 0.8 : 1;
        }
      }
    });
  }

  private updateCamera(dt: number): void {
    // Subtle per-state framing: closer in climb/crouch/swim, wider
    // in glide/slide. User pitch/dist stay the base values.
    const stateCam: Record<string, [number, number]> = {
      climb: [0.76, 0.13], crouch: [0.88, 0.05], swim: [0.86, 0.04],
      tread: [0.86, 0.04],
      dive: [0.8, 0.1], glide: [1.2, -0.05], slide: [1.08, 0.02],
      roll: [1.05, 0], mantle: [0.85, 0.06], sail: [1.15, 0],
    };
    const [mul, pitchOff] = stateCam[this.heroStateStr] ?? [1, 0];
    const ck = dt >= 1 ? 1 : 1 - Math.exp(-dt * 3.5);
    this.camMulSmooth += (mul - this.camMulSmooth) * ck;
    this.camPitchOffSmooth += (pitchOff - this.camPitchOffSmooth) * ck;
    const effDist = this.camDist * this.camMulSmooth;
    const effPitch = clamp(this.camPitch + this.camPitchOffSmooth, 0.05, 1.2);
    const horiz = Math.cos(effPitch) * effDist;
    // Shoulder offset: hero sits lower-third / slightly left, vista
    // (path, gate, sea) owns the frame centre.
    const rightX = Math.cos(this.camYaw); const rightZ = -Math.sin(this.camYaw);
    const target = new THREE.Vector3(
      this.heroPos.x + Math.sin(this.camYaw) * horiz + rightX * 0.7,
      this.heroPos.y + Math.sin(effPitch) * effDist + 1.45,
      this.heroPos.z + Math.cos(this.camYaw) * horiz + rightZ * 0.7,
    );
    const groundMin = this.terrain.heightAt(target.x, target.z) + 0.85;
    // Camera commits underwater while diving (floor WATER-1.2,
    // terrain clamp retained); surface swim keeps it above water.
    const waterFloor = this.diving
      ? WATER_LEVEL - 1.2 : WATER_LEVEL + 0.8;
    target.y = Math.max(target.y, groundMin, waterFloor);
    // Basic camera collision: pull the camera in along the
    // hero->camera ray wherever terrain rises into the ray, so it
    // never buries itself in a hillside behind the hero.
    {
      const anchor = new THREE.Vector3(
        this.heroPos.x, this.heroPos.y + 1.8, this.heroPos.z);
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        const px = anchor.x + (target.x - anchor.x) * t;
        const py = anchor.y + (target.y - anchor.y) * t;
        const pz = anchor.z + (target.z - anchor.z) * t;
        if (py < this.terrain.heightAt(px, pz) + 0.65) {
          const pull = Math.max(0.18, (i - 1) / 8);
          target.set(
            anchor.x + (target.x - anchor.x) * pull,
            Math.max(anchor.y + (target.y - anchor.y) * pull,
              this.terrain.heightAt(
                anchor.x + (target.x - anchor.x) * pull,
                anchor.z + (target.z - anchor.z) * pull) + 0.85),
            anchor.z + (target.z - anchor.z) * pull);
          break;
        }
      }
    }
    // Critically-damped-ish spring: frame-rate independent, no jitter,
    // small lag sells speed. Snap on teleport/setCamera (dt>=1).
    const k = dt >= 1 ? 1 : 1 - Math.exp(-dt * 6.5);
    this.camera.position.lerp(target, k);
    // Look above the hero's head: he sits lower-third (~19% of frame
    // height at the default distance), vista owns the centre.
    const look = new THREE.Vector3(
      this.heroPos.x - rightX * 0.35,
      this.heroPos.y + 2.55,
      this.heroPos.z - rightZ * 0.35);
    this.camTargetSmooth.lerp(look, dt >= 1 ? 1 : 1 - Math.exp(-dt * 9));
    this.camera.lookAt(this.camTargetSmooth);
    // Subtle sprint FOV kick.
    const wantFov = 55 + clamp((this.speed - 5.6) / 3, 0, 1) * 3.5;
    if (Math.abs(this.camera.fov - wantFov) > 0.05) {
      this.camera.fov += (wantFov - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
    }
  }

  private updateAmbient(dt: number): void {
    this.water.position.y = WATER_LEVEL + Math.sin(this.elapsed * 0.7) * 0.05;
    if (this.waterNormal) {
      this.waterNormal.offset.set(
        (this.elapsed * 0.008) % 1, (this.elapsed * 0.005) % 1);
    }
    for (const mat of this.grassMat) {
      const shader = mat.userData.shader as
        { uniforms: Record<string, { value: number }> } | undefined;
      if (shader) (shader.uniforms.uTime as { value: number }).value = this.elapsed;
    }
    this.updateGrassCards();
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


  // ---- Swim FX pools (v2.6): one InstancedMesh wake (<=64) + one
  // Points pool (<=256) for splash/bubbles/drips. Code-driven
  // radial foam rings; no new assets, two draw calls total.
  private buildSwimFx(): void {
    const ringGeo = new THREE.RingGeometry(0.72, 1, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.wakeMesh = new THREE.InstancedMesh(ringGeo,
      new THREE.MeshBasicMaterial({
        transparent: true, opacity: 0.55, depthWrite: false,
        side: THREE.DoubleSide,
      }), 64);
    this.wakeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wakeMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    for (let i = 0; i < 64; i++) {
      this.wakePool.push({ x: 0, z: 0, life: 0, max: 1 });
      this.wakeMesh.setMatrixAt(i, dummy.matrix);
      this.wakeMesh.setColorAt(i, new THREE.Color('#ffffff'));
    }
    this.scene.add(this.wakeMesh);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',
      new THREE.BufferAttribute(this.splashPos, 3));
    geo.setAttribute('color',
      new THREE.BufferAttribute(this.splashCol, 3));
    this.splashPoints = new THREE.Points(geo,
      new THREE.PointsMaterial({
        size: 0.15, vertexColors: true, transparent: true,
        opacity: 0.9, depthWrite: false, sizeAttenuation: true,
      }));
    this.splashPoints.frustumCulled = false;
    this.scene.add(this.splashPoints);
  }
  private spawnSplash(
    x: number, y: number, z: number, count: number, power: number,
  ): void {
    for (let n = 0; n < count; n++) {
      const i = this.splashCursor;
      this.splashCursor = (this.splashCursor + 1) % 256;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.45;
      this.splashPos[i * 3] = x + Math.cos(a) * r;
      this.splashPos[i * 3 + 1] = y + 0.05;
      this.splashPos[i * 3 + 2] = z + Math.sin(a) * r;
      this.splashVel[i * 3] = Math.cos(a) * (0.6 + Math.random()) * power;
      this.splashVel[i * 3 + 1] = (1.4 + Math.random() * 1.8) * power;
      this.splashVel[i * 3 + 2] = Math.sin(a) * (0.6 + Math.random()) * power;
      this.splashLife[i] = 0.55 + Math.random() * 0.4;
      this.splashCol[i * 3] = 0.92;
      this.splashCol[i * 3 + 1] = 0.98;
      this.splashCol[i * 3 + 2] = 1;
    }
  }
  private spawnBubble(x: number, y: number, z: number): void {
    const i = this.splashCursor;
    this.splashCursor = (this.splashCursor + 1) % 256;
    this.splashPos[i * 3] = x + (Math.random() - 0.5) * 0.5;
    this.splashPos[i * 3 + 1] = y;
    this.splashPos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.5;
    this.splashVel[i * 3] = 0;
    this.splashVel[i * 3 + 1] = 0.75;
    this.splashVel[i * 3 + 2] = 0;
    this.splashLife[i] = 1.1;
    this.splashCol[i * 3] = 0.65;
    this.splashCol[i * 3 + 1] = 0.9;
    this.splashCol[i * 3 + 2] = 1;
  }
  private updateSwimFx(dt: number): void {
    // Wake foam spawn: swimming/sailing speed, wading ripples.
    const ground = this.terrain.heightAt(this.heroPos.x, this.heroPos.z);
    const wading = !this.swimming && !this.sailing && !this.airborne
      && ground < WATER_LEVEL && ground > WATER_LEVEL - 0.4;
    if (((this.swimming && !this.diving) || this.sailing)
      && this.speed > 1) {
      this.wakeAcc += dt * 8;
    } else if (wading && this.speed > 1.2) {
      this.wadeRippleAcc += dt;
      if (this.wadeRippleAcc > 0.35) {
        this.wadeRippleAcc = 0;
        this.wakeAcc += 1;
        this.spawnSplash(
          this.heroPos.x, WATER_LEVEL, this.heroPos.z, 3, 0.45);
      }
    } else if (this.treading) {
      this.wakeAcc += dt * 1.6;
    }
    while (this.wakeAcc >= 1) {
      this.wakeAcc -= 1;
      const w = this.wakePool[this.wakeCursor] as
        { x: number; z: number; life: number; max: number };
      this.wakeCursor = (this.wakeCursor + 1) % 64;
      w.x = this.heroPos.x - Math.sin(this.heading) * 0.7;
      w.z = this.heroPos.z - Math.cos(this.heading) * 0.7;
      w.max = 1.2;
      w.life = w.max;
    }
    if (this.wakeMesh) {
      const dummy = new THREE.Object3D();
      const col = new THREE.Color();
      this.wakePool.forEach((w, i) => {
        if (w.life > 0) w.life -= dt;
        const k = w.life > 0 ? 1 - w.life / w.max : 1;
        dummy.position.set(w.x, WATER_LEVEL + 0.04, w.z);
        dummy.scale.setScalar(w.life > 0 ? 0.6 + k * 1.6 : 0);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        (this.wakeMesh as THREE.InstancedMesh)
          .setMatrixAt(i, dummy.matrix);
        // Foam white fading into water teal (per-instance colour).
        col.set('#ffffff').lerp(
          new THREE.Color('#1f7fa8'), k);
        (this.wakeMesh as THREE.InstancedMesh).setColorAt(i, col);
      });
      this.wakeMesh.instanceMatrix.needsUpdate = true;
      if (this.wakeMesh.instanceColor) {
        this.wakeMesh.instanceColor.needsUpdate = true;
      }
    }
    // Bubbles underwater, drips after exit.
    if (this.diving) {
      this.bubbleAcc += dt * 6;
      while (this.bubbleAcc >= 1) {
        this.bubbleAcc -= 1;
        this.spawnBubble(
          this.heroPos.x, this.heroPos.y + 0.9, this.heroPos.z);
      }
    }
    if (this.elapsed < this.dripUntil && Math.random() < dt * 14) {
      this.spawnSplash(
        this.heroPos.x, this.heroPos.y + 0.7, this.heroPos.z, 1, 0.18);
    }
    // Integrate particle pool (gravity, surface kill for bubbles).
    for (let i = 0; i < 256; i++) {
      if ((this.splashLife[i] as number) <= 0) {
        this.splashPos[i * 3 + 1] = -50;
        continue;
      }
      this.splashLife[i] = (this.splashLife[i] as number) - dt;
      const vy = this.splashVel[i * 3 + 1] as number;
      if (vy < 1.2) this.splashVel[i * 3 + 1] = vy - 6.5 * dt;
      this.splashPos[i * 3] = (this.splashPos[i * 3] as number)
        + (this.splashVel[i * 3] as number) * dt;
      this.splashPos[i * 3 + 1] = (this.splashPos[i * 3 + 1] as number)
        + (this.splashVel[i * 3 + 1] as number) * dt;
      this.splashPos[i * 3 + 2] = (this.splashPos[i * 3 + 2] as number)
        + (this.splashVel[i * 3 + 2] as number) * dt;
      if ((this.splashPos[i * 3 + 1] as number) > WATER_LEVEL + 0.02
        && vy > 0 && vy < 1.2) {
        this.splashLife[i] = 0; // bubble burst at surface
      }
    }
    if (this.splashPoints) {
      const geo = this.splashPoints.geometry;
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private updateProximity(): void {
    // Defence in depth (v2.6): interact/enter only when hero AND
    // the POI/district centre are occupiable under territory law,
    // and never behind the splash.
    const heroOk = !this.inputLocked
      && this.verdictAt(this.heroPos.x, this.heroPos.z) !== 'denied';
    let district: string | null = null;
    let bestD = DISTRICT_ENTER_R;
    if (heroOk) {
      for (const d of this.terrain.layout.districts) {
        if (this.verdictAt(d.x, d.z) === 'denied') continue;
        const dist = Math.hypot(this.heroPos.x - d.x, this.heroPos.z - d.z);
        if (dist < bestD) { bestD = dist; district = d.id; }
      }
    }
    let poi: PoiSite | null = null;
    let bestP = Number.POSITIVE_INFINITY;
    if (heroOk) {
      for (const p of this.terrain.layout.pois) {
        if (this.verdictAt(p.x, p.z) === 'denied') continue;
        const dist = Math.hypot(this.heroPos.x - p.x, this.heroPos.z - p.z);
        if (dist < POI_STYLE[p.kind].interactR && dist < bestP) {
          bestP = dist; poi = p;
        }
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
    const fps = 1 / Math.max(this.lastRealDt, 1e-4); void dt;
    this.fpsEma = this.fpsEma * 0.94 + fps * 0.06;
    this.frameCount++;
    // Adaptive quality ladder: resolution first, then shadow map,
    // then grass cards. Checked often and steps are large when fps
    // is far below target, so a weak GPU recovers in seconds.
    if (this.frameCount % 30 === 0) {
      const minScale = this.qualityTier === 'quality' ? 0.8 : 0.5;
      const maxScale = this.qualityTier === 'performance' ? 0.65 : 1;
      if (this.fpsEma < 27 && this.resolutionScale > minScale) {
        const step = this.fpsEma < 14 ? 0.22 : 0.1;
        this.resolutionScale = Math.max(minScale, this.resolutionScale - step);
        this.renderer.setPixelRatio(this.basePixelRatio * this.resolutionScale);
        this.resize();
      } else if (this.fpsEma < 16 && this.sun.castShadow) {
        this.sun.castShadow = false;
      } else if (this.fpsEma < 13
        && this.grassCards.some((g) => g.visible)) {
        for (const g of this.grassCards) g.visible = false;
      } else if (this.fpsEma > 55 && this.resolutionScale < maxScale) {
        this.resolutionScale = Math.min(maxScale, this.resolutionScale + 0.07);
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
      ds.heroReady = this.heroSettled ? '1' : '0';
      ds.mounted = this.mountKind ?? '';
      ds.sailing = this.sailing ? '1' : '0';
      ds.stamina = this.stamina.toFixed(2);
      ds.region = this.heroRegion();
      ds.seaGate = this.seaGateOpen ? 'open' : 'closed';
      ds.gateOpen = this.gateOpenVisual ? '1' : '0';
      ds.animState = this.heroAnimState;
      ds.heroState = this.heroStateStr;
      ds.heroHp = String(Math.round(this.heroHp));
      ds.enemyAlert = String(this.agents.alertLevel());
      ds.forgetting = this.forgettingIntensity.toFixed(2);
      ds.companionIntents = this.companionIntents();
      ds.summoned = this.summonedId ?? '';
      ds.companionHp = String(Math.round(this.companionHp));
      ds.partnerFx = this.partnerFxKind;
      ds.companionLastHit = this.companionLastHit;
      ds.ringsPassed = String(this.ringPassed);
      ds.pixelRatio = this.renderer.getPixelRatio().toFixed(2);
      ds.nearestEnemy = this.agents.nearestDist(
        this.heroPos.x, this.heroPos.z).toFixed(1);
      ds.agents = String(this.agents.count);
      ds.physics = this.physics.ready ? 'rapier'
        : this.physics.failed ? 'fallback' : 'loading';
      ds.territory = this.verdictAt(this.heroPos.x, this.heroPos.z);
      ds.capsule = this.physics.capsuleProfile;
      ds.physicsSubsteps = String(this.physics.lastSubsteps);
      ds.obstacles = String(this.physics.obstacleCount);
      ds.inputLocked = this.inputLocked ? '1' : '0';
      ds.airborne = this.airborne ? '1' : '0';
      ds.collisionHit = this.collisionHit ? '1' : '0';
      ds.speed = this.speed.toFixed(2);
      ds.siteMarkers = String(this.siteGroup.children.length);
      ds.challengeMarker = this.challengeGroup.children.length
        ? '1' : '0';
      ds.fps = String(Math.round(this.fpsEma));
      ds.drawCalls = String(this.renderer.info.render.calls);
      ds.triangles = String(this.renderer.info.render.triangles);
      ds.resScale = this.resolutionScale.toFixed(2);
      const distTo = (o: THREE.Object3D) => Math.hypot(
        o.position.x - this.heroPos.x, o.position.z - this.heroPos.z);
      ds.companions = this.companions.map((c) =>
        `${c.spec.id}@${c.group.position.x.toFixed(1)},${c.group.position.z.toFixed(1)}`).join(' ');
      ds.scatter = Object.entries(this.scatterMatrices)
        .map(([k, v]) => `${k}:${v.length}`).join(' ');
      const countVisible = (root: THREE.Object3D) => {
        let n = 0;
        root.traverse((o) => {
          const m = o as THREE.Mesh;
          if ((m.isMesh || (o as THREE.Sprite).isSprite)
            && o.visible && o.layers.test(this.camera.layers)) {
            let p: THREE.Object3D | null = o;
            let vis = true;
            while (p && p !== root) { if (!p.visible) vis = false; p = p.parent; }
            if (vis) n++;
          }
        });
        return n;
      };
      this.statsTick += 1;
      if (this.statsTick % 8 === 1) {
        const frustum = new THREE.Frustum().setFromProjectionMatrix(
          new THREE.Matrix4().multiplyMatrices(
            this.camera.projectionMatrix, this.camera.matrixWorldInverse));
        const approx = (root: THREE.Object3D) => {
          let main = 0; let shadow = 0;
          root.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh && !(o as THREE.Sprite).isSprite) return;
            let q: THREE.Object3D | null = o; let vis = true;
            while (q) { if (!q.visible) vis = false; q = q.parent; }
            if (!vis) return;
            if (o.layers.test(this.camera.layers)
              && (!(o as THREE.Mesh).frustumCulled
                || frustum.intersectsObject(o))) main++;
            if (m.isMesh && m.castShadow && this.sun.castShadow) shadow++;
          });
          return `${main}+${shadow}`;
        };
        ds.renderApprox = [
          `decor:${approx(this.decorGroup)}`,
          `poi:${approx(this.poiGroup)}`,
          `district:${approx(this.districtGroup)}`,
          `region:${approx(this.regionGroup)}`,
          `hero:${approx(this.heroGroup)}`,
          `agents:${approx(this.agents.group)}`,
          `scene:${approx(this.scene)}`,
        ].join(' ');
      }
      if (this.statsTick % 8 === 1) ds.visibleMeshes = [
        `decor:${countVisible(this.decorGroup)}`,
        `poi:${countVisible(this.poiGroup)}`,
        `district:${countVisible(this.districtGroup)}`,
        `region:${countVisible(this.regionGroup)}`,
        `companion:${countVisible(this.companionGroup)}`,
        `hero:${countVisible(this.heroGroup)}`,
        `placement:${countVisible(this.placementGroup)}`,
        `scene:${countVisible(this.scene)}`,
      ].join(' ');
      // Distance culling + shadow gating (draw-call budget <=150 at
      // spawn, measured headless): holders past ~100m hide, only
      // near-field meshes cast into the shadow map, markers/labels
      // fade by distance and hide off-axis or when already inside.
      this.rebuildShadowProxies();
      const gateShadow = (o: THREE.Object3D, on: boolean) => {
        o.traverse((c) => {
          const m = c as THREE.Mesh;
          if (m.isMesh && m.castShadow !== on) m.castShadow = on;
        });
      };
      for (const obj of this.poiGroup.children) {
        const d = distTo(obj);
        obj.visible = d < 78;
        if (obj.visible) {
          gateShadow(obj, d < 26
            && obj.userData.poiKind !== 'chest'
            && obj.userData.poiKind !== 'risk');
          for (const child of obj.children) {
            if (child.name === 'poi-marker') child.visible = d < 38;
            if (child.name === 'poi-ring') child.visible = d < 30;
          }
        }
      }
      for (const obj of this.decorGroup.children) {
        const d = distTo(obj);
        obj.visible = d < 78 || obj.userData.backdrop === true;
        if (obj.visible) {
          gateShadow(obj, d < 22 && obj.userData.castOk === true);
        }
      }
      for (const obj of this.districtGroup.children) {
        const d = distTo(obj);
        obj.visible = d < 165;
        if (obj.visible) {
          gateShadow(obj, d < 32);
          const sign = obj.getObjectByName('city-sign') as
            THREE.Sprite | undefined;
          if (sign) {
            const fade = clamp((88 - d) / 26, 0, 1);
            sign.visible = fade > 0.02;
            (sign.material as THREE.SpriteMaterial).opacity = fade;
          }
        }
      }
      for (const obj of this.placementGroup.children) {
        gateShadow(obj, distTo(obj) < 26);
      }
      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      for (const r of this.regionLabels) {
        const d = Math.hypot(r.x - this.heroPos.x, r.z - this.heroPos.z);
        r.ring.visible = d < 90;
      }
      for (const m of this.gateMarkers) {
        // Sea-gate ⛔ markers also respect the gate state.
        const seaMarker = Math.abs(m.position.x
          - this.terrain.layout.seaChannel.x0) < 1;
        m.visible = distTo(m) < 120 && (!seaMarker || !this.seaGateOpen);
      }
      if (this.opts.gateSite) {
        this.gateGroup.visible = Math.hypot(
          this.opts.gateSite.x - this.heroPos.x,
          this.opts.gateSite.z - this.heroPos.z) < 195;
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
        camYaw: this.camYaw,
        speed: this.speed,
        region: this.heroRegion(),
        heroState: this.heroStateStr,
        heroStamina: this.stamina,
        heroHp: Math.round(this.heroHp),
        enemyAlert: this.agents.alertLevel(),
        nearestEnemyDist: this.agents.nearestDist(
          this.heroPos.x, this.heroPos.z),
        enemies: this.agents.pings(),
        territory: this.verdictAt(this.heroPos.x, this.heroPos.z),
      });
    }
  }
}

export { blobShadow };
