/**
 * Living enemy agents (v2.4): mistreevous behaviour trees (MIT) over
 * packs spawned at risk/camp POIs + night horror stalkers.
 *
 * Design / budget (Galaxy M12): max 12 active agents, BT + perception
 * tick at 10Hz staggered per agent, steering/separation per frame is
 * O(n^2) with n<=12. Models are the existing enemy-* GLBs via the
 * asset system (same pattern as engine.showFigures); the primitive
 * creature is ONLY the asset-less fallback. Alert icon (?/!) and hp
 * bar are sprites shown only when relevant, so calm packs cost just
 * their model meshes.
 *
 * The tree decides a MODE (patrol/investigate/chase/flee/attack/...);
 * per-frame steering turns the mode into motion (flank offsets,
 * horror orbit, separation, water/slope avoidance). Guards abort a
 * running branch when a higher-priority state appears, so the
 * selector re-decides within one 10Hz tick.
 */
import * as THREE from 'three';
import { BehaviourTree, State } from 'mistreevous';
import { WATER_LEVEL, type PoiSite, type TerrainField } from './terrain';
import { clamp, mulberry32 } from './noise';
import { buildCreature, textSprite } from './primitives';
import { cloneModel, loadModel, pickClip } from './assets';
import type { AssetManifest } from './types';
import {
  pushOutOfCircles, type ObstacleCircle,
} from './physics';
import {
  chooseEnemyIntent, combineSteering, leashTarget, memoryStrength,
  steerArrive, steerFlee, steerPursuit, steerSeek, steerSeparation,
  steerWander, type EnemyIntent,
} from '../lib/brain';
import {
  COMPANION_AUTO_RANGE, COMPANION_EMPOWER_EVERY, HERO_MELEE_DMG,
  SHIELD_FAMILY, companionAutoCooldown, companionAutoDamage,
  companionAutoResult, companionTargetScore, finisherDamage,
  heroMeleeResult, type CompanionCombatProfile,
} from '../lib/summonCombat';
import type { CreatureJob } from '../lib/world';

export type AgentKind =
  | 'brute' | 'stalker' | 'thief' | 'splitter' | 'shielded'
  | 'mirror' | 'horror' | 'minion'
  // v2.5 creative kinds (production counters in encounters.ts):
  | 'echo-mimic' | 'asymptote-stalker' | 'denominator-spider'
  | 'derivative-hound';

export type AgentMode =
  | 'patrol' | 'hide' | 'investigate' | 'chase' | 'attack'
  | 'flee' | 'stagger' | 'dead';

export interface HeroSense {
  x: number; y: number; z: number;
  heading: number;
  speed: number;
  crouching: boolean;
  /** Engine heroState string (sprint noise, swim splash, ...). */
  state: string;
  frozen: boolean;
  /** Dodge-roll i-frames active. */
  iframes: boolean;
}

export interface AgentHooks {
  /** Apply damage to hero; false when i-frames/frozen ate the hit. */
  damageHero: (amount: number, kind: string, dirX: number, dirZ: number) => boolean;
  onEvent: (
    kind: 'alert' | 'chase' | 'attack' | 'flee' | 'stagger' | 'horror',
    x: number, z: number,
  ) => void;
  /** Tile-thief stole a tile (no hp loss) / was caught and dropped it. */
  onThief?: (stole: boolean, x: number, z: number) => void;
}

export const MAX_AGENTS = 12;
const BT_TICK = 0.1; // 10Hz, staggered by agent index

interface KindSpec {
  hp: number; speed: number; dmg: number; attackRange: number;
  vision: number; scale: number; color: string; assets: string[];
  /** Flees below this hp fraction (0 = never). */
  fleeAt: number;
  /** Utility personality 0..1 (brain.ts). */
  aggression: number; cowardice: number;
}
const KINDS: Record<AgentKind, KindSpec> = {
  brute: {
    hp: 90, speed: 3.4, dmg: 14, attackRange: 2.5, vision: 24,
    scale: 1.25, color: '#8d3b3b', fleeAt: 0,
    aggression: 0.9, cowardice: 0.05,
    assets: ['enemy-monster', 'enemy-giant', 'enemy-zombie'],
  },
  stalker: {
    hp: 45, speed: 4.6, dmg: 9, attackRange: 2.1, vision: 28,
    scale: 0.95, color: '#4a6741', fleeAt: 0.22,
    aggression: 0.7, cowardice: 0.35,
    assets: ['enemy-predator', 'enemy-spider', 'enemy-snake'],
  },
  thief: {
    hp: 35, speed: 5.4, dmg: 0, attackRange: 1.9, vision: 24,
    scale: 0.9, color: '#b8860b', fleeAt: 0.3,
    aggression: 0.35, cowardice: 0.8,
    assets: ['enemy-elf', 'enemy-skeleton-minion'],
  },
  splitter: {
    hp: 55, speed: 3.8, dmg: 8, attackRange: 2.2, vision: 25,
    scale: 1.05, color: '#6b4a8d', fleeAt: 0.18,
    aggression: 0.6, cowardice: 0.4,
    assets: ['enemy-skeleton-mage', 'enemy-monster'],
  },
  shielded: {
    hp: 70, speed: 3.6, dmg: 11, attackRange: 2.3, vision: 25,
    scale: 1.05, color: '#5a6b7d', fleeAt: 0.15,
    aggression: 0.65, cowardice: 0.3,
    assets: ['enemy-skeleton-warrior', 'enemy-zombie'],
  },
  mirror: {
    hp: 50, speed: 4.4, dmg: 10, attackRange: 2.2, vision: 26,
    scale: 0.95, color: '#3b7d8d', fleeAt: 0.2,
    aggression: 0.75, cowardice: 0.25,
    assets: ['enemy-elf', 'enemy-skeleton-minion'],
  },
  horror: {
    hp: 65, speed: 5.0, dmg: 16, attackRange: 2.4, vision: 36,
    scale: 1.1, color: '#1c1c28', fleeAt: 0,
    aggression: 0.95, cowardice: 0.0,
    assets: ['enemy-snake', 'enemy-spider', 'enemy-zombie'],
  },
  minion: {
    hp: 22, speed: 4.9, dmg: 5, attackRange: 1.8, vision: 24,
    scale: 0.62, color: '#7d5a8d', fleeAt: 0.25,
    aggression: 0.55, cowardice: 0.6,
    assets: ['enemy-skeleton-minion', 'enemy-spider'],
  },
  // Echo Mimic: copies hero heading, advances only while hero is
  // still/silent (weeping-angel rule), counter = produce true sign.
  'echo-mimic': {
    hp: 48, speed: 4.2, dmg: 10, attackRange: 2.1, vision: 30,
    scale: 0.98, color: '#3b7d8d', fleeAt: 0.18,
    aggression: 0.72, cowardice: 0.3,
    assets: ['enemy-elf', 'enemy-skeleton-mage'],
  },
  // Asymptote Stalker: approach speed decays as 1/dist — it never
  // quite arrives while you keep moving/producing limit steps.
  'asymptote-stalker': {
    hp: 60, speed: 5.2, dmg: 12, attackRange: 2.3, vision: 34,
    scale: 1.12, color: '#2c3e70', fleeAt: 0,
    aggression: 0.88, cowardice: 0.05,
    assets: ['enemy-snake', 'enemy-zombie'],
  },
  // Denominator Spider: scuttling strafe bursts; correct
  // simplification folds its legs (overlay), wrong regrows them.
  'denominator-spider': {
    hp: 52, speed: 4.7, dmg: 9, attackRange: 2.2, vision: 27,
    scale: 1.0, color: '#5a3b8d', fleeAt: 0.2,
    aggression: 0.68, cowardice: 0.38,
    assets: ['enemy-spider'],
  },
  // Derivative Hound: predictive pursuit — reads hero velocity.
  'derivative-hound': {
    hp: 44, speed: 5.6, dmg: 10, attackRange: 2.0, vision: 32,
    scale: 0.92, color: '#8d5a3b', fleeAt: 0.22,
    aggression: 0.85, cowardice: 0.28,
    assets: ['enemy-predator', 'enemy-spider'],
  },
};

// ------------------------------------------------------------------
// Pure helpers (unit-tested)
// ------------------------------------------------------------------

/** Difficulty multiplier by distance from base + continent bonus. */
export function difficultyScaleAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const continent = x > 245 ? 0.45 : 0;
  return 1 + clamp(dist / 320, 0, 1) * 0.65 + continent;
}

/** How far the hero can be heard, by locomotion state/speed. */
export function noiseRadiusFor(state: string, speed: number): number {
  if (state === 'crouch') return speed > 0.3 ? 3.5 : 1.5;
  if (state === 'slide' || state === 'roll') return 11;
  if (state === 'swim' || state === 'dive') return 8;
  if (state === 'climb') return 4;
  if (speed > 5.6) return 17; // sprint
  if (speed > 0.4) return 7.5; // walk/run
  return 2;
}

/** Vision range after crouch/night modifiers. */
export function visionRangeFor(
  kind: AgentKind, crouching: boolean, night: boolean,
): number {
  let r = KINDS[kind].vision;
  if (crouching) r *= 0.45; // sneak shrinks the cone's reach
  if (night) r *= kind === 'horror' ? 1.2 : 0.78;
  return r;
}

/**
 * Vision-cone test: inside range, inside ~65deg half-angle (or point
 * blank), crouching hero behind the agent is effectively invisible.
 */
export function canSeeHero(args: {
  agentX: number; agentZ: number; agentHeading: number;
  heroX: number; heroZ: number;
  range: number; crouching: boolean;
}): boolean {
  const dx = args.heroX - args.agentX;
  const dz = args.heroZ - args.agentZ;
  const dist = Math.hypot(dx, dz);
  if (dist > args.range) return false;
  if (dist < (args.crouching ? 2.2 : 4)) return true;
  const fx = Math.sin(args.agentHeading);
  const fz = Math.cos(args.agentHeading);
  const dot = (fx * dx + fz * dz) / Math.max(dist, 1e-4);
  return dot > Math.cos(1.15); // ~66deg half-angle
}

/** Melee arc test (hero attack() and agent strikes share it). */
export function inAttackArc(args: {
  fromX: number; fromZ: number; heading: number;
  toX: number; toZ: number; range: number; arcRad: number;
}): boolean {
  const dx = args.toX - args.fromX;
  const dz = args.toZ - args.fromZ;
  const dist = Math.hypot(dx, dz);
  if (dist > args.range) return false;
  if (dist < 0.9) return true;
  const dot = (Math.sin(args.heading) * dx + Math.cos(args.heading) * dz)
    / Math.max(dist, 1e-4);
  return dot > Math.cos(args.arcRad / 2);
}

/**
 * Shielded agents block frontal hits. The shield breaks only from a
 * hit from behind, or an attack right after dodging through them.
 */
export function shieldBlocksHit(args: {
  agentHeading: number; heroX: number; heroZ: number;
  agentX: number; agentZ: number;
  shieldBroken: boolean; dodgeThrough: boolean;
}): boolean {
  if (args.shieldBroken || args.dodgeThrough) return false;
  const dx = args.heroX - args.agentX;
  const dz = args.heroZ - args.agentZ;
  const dist = Math.max(Math.hypot(dx, dz), 1e-4);
  const facing = (Math.sin(args.agentHeading) * dx
    + Math.cos(args.agentHeading) * dz) / dist;
  return facing > -0.25; // hero in front hemisphere-ish -> blocked
}

export function alertFromMeter(meter: number): 0 | 1 | 2 {
  return meter >= 1 ? 2 : meter > 0.32 ? 1 : 0;
}

export function isNight(timeOfDay: number): boolean {
  return timeOfDay >= 0.8 || timeOfDay < 0.2;
}

// ------------------------------------------------------------------
// Agent entity + system
// ------------------------------------------------------------------

interface Agent {
  id: number;
  kind: AgentKind;
  spec: KindSpec;
  group: THREE.Group;
  model: THREE.Object3D | null;
  mixer: THREE.AnimationMixer | null;
  actions: Record<string, THREE.AnimationAction | undefined>;
  anim: string;
  x: number; z: number; heading: number;
  vx: number; vz: number;
  homeX: number; homeZ: number;
  siteId: string | null;
  role: 'direct' | 'flank-l' | 'flank-r' | 'ambush';
  hp: number; maxHp: number; dmg: number; speedMul: number;
  mode: AgentMode;
  meter: number; // alert 0..1+
  lastKnownX: number; lastKnownZ: number; lastSeenAt: number;
  patrolX: number; patrolZ: number; patrolWait: number;
  staggerT: number; attackPhase: 'none' | 'windup' | 'strike' | 'recover';
  attackT: number; attackCooldown: number;
  knockX: number; knockZ: number;
  shieldBroken: boolean; hasSplit: boolean; stoleTile: boolean;
  /** v2.6 summon combat: hero melee mark + shield pool/break window. */
  markedUntil: number; shieldHp: number; breakWindowUntil: number;
  hidden: boolean; orbitDir: number; orbitT: number; lunging: number;
  bt: BehaviourTree; btTimer: number; lastTickAt: number;
  alertIcon: THREE.Sprite; iconKind: string;
  hpBg: THREE.Sprite; hpFg: THREE.Sprite;
  eyes: THREE.Sprite | null;
  flashT: number; deadT: number; chaseEventAt: number; scaleMul: number;
  /** Partner-skill slow (sing) expiry, elapsed seconds. */
  slowUntil: number;
  rand: () => number;
  /** v2.5 utility intent (flavour inside BT hard states). */
  intent: EnemyIntent; wanderAngle: number; breathPhase: number;
}

const BT_DEFINITION = `
root {
  selector {
    sequence { condition [IsStaggered] action [Stagger] while(IsStaggered) }
    sequence { condition [ShouldFlee] action [Flee] while(ShouldFlee) }
    sequence { condition [InAttackRange] action [Attack] while(NotStaggered) }
    sequence { condition [InCombat] action [Chase] while(CanChase) }
    sequence { condition [Suspicious] action [Investigate] while(Suspicious) }
    action [Patrol] until(AnyAlert)
  }
}`;

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class EnemyAgents {
  readonly group = new THREE.Group();
  private readonly terrain: TerrainField;
  private readonly hooks: AgentHooks;
  private manifest: AssetManifest = {};
  private agents: Agent[] = [];
  private nextId = 1;
  private elapsed = 0;
  private spawnTimer = 0;
  private horrorTimer = 18; // first stalkers arrive a bit into night
  private readonly siteState = new Map<string, {
    spawned: boolean; cooldownUntil: number;
  }>();
  private hero: HeroSense = {
    x: 0, y: 0, z: 9, heading: Math.PI, speed: 0,
    crouching: false, state: 'idle', frozen: false, iframes: false,
  };
  private night = false;
  private disposed = false;
  /** Hero velocity estimate for predictive pursuit (hound). */
  private heroVelX = 0; private heroVelZ = 0;
  /** Analytic obstacle circles (v2.6): agents slide around trees/
   *  buildings/props instead of walking through them. Queried via
   *  callback so the spatial hash stays owned by WorldPhysics. */
  private obstacleQuery: ((x: number, z: number, r: number)
    => ObstacleCircle[]) | null = null;
  setObstacleQuery(fn: (x: number, z: number, r: number)
    => ObstacleCircle[]): void {
    this.obstacleQuery = fn;
  }
  private prevHeroX = 0; private prevHeroZ = 0;

  constructor(terrain: TerrainField, hooks: AgentHooks) {
    this.terrain = terrain;
    this.hooks = hooks;
  }

  setManifest(manifest: AssetManifest): void {
    this.manifest = manifest;
    // Agents spawned asset-less get their GLB swapped in.
    for (const a of this.agents) {
      if (!a.model?.userData.shared) void this.attachModel(a);
    }
  }

  get count(): number { return this.agents.length; }

  alertLevel(): number {
    let level = 0;
    for (const a of this.agents) {
      if (a.mode !== 'dead') level = Math.max(level, alertFromMeter(a.meter));
    }
    return level;
  }

  nearestDist(x: number, z: number): number {
    let best = -1;
    for (const a of this.agents) {
      if (a.mode === 'dead') continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (best < 0 || d < best) best = d;
    }
    return best;
  }

  /** Live radar pings (v2.4): position + alert 0/1/2 per agent. */
  pings(): { x: number; z: number; alert: number }[] {
    return this.agents.filter((a) => a.mode !== 'dead')
      .map((a) => ({ x: a.x, z: a.z, alert: alertFromMeter(a.meter) }));
  }

  anyWithin(x: number, z: number, r: number): boolean {
    return this.agents.some((a) => a.mode !== 'dead'
      && Math.hypot(a.x - x, a.z - z) < r);
  }

  // ------------------------------------------------------------ spawn
  spawnAt(
    kind: AgentKind, x: number, z: number,
    opts: { siteId?: string; role?: Agent['role']; homeX?: number; homeZ?: number } = {},
  ): Agent | null {
    if (this.agents.length >= MAX_AGENTS || this.disposed) return null;
    const spec = KINDS[kind];
    const diff = difficultyScaleAt(x, z);
    const group = new THREE.Group();
    const maxHp = Math.round(spec.hp * diff);
    const agent: Agent = {
      id: this.nextId++, kind, spec, group,
      model: null, mixer: null, actions: {}, anim: '',
      x, z, heading: Math.atan2(this.hero.x - x, this.hero.z - z),
      vx: 0, vz: 0,
      homeX: opts.homeX ?? x, homeZ: opts.homeZ ?? z,
      siteId: opts.siteId ?? null,
      role: opts.role ?? 'direct',
      hp: maxHp, maxHp,
      dmg: Math.round(spec.dmg * (0.8 + diff * 0.35)),
      speedMul: 0.92 + clamp(diff - 1, 0, 1) * 0.18,
      mode: opts.role === 'ambush' ? 'hide' : 'patrol',
      meter: 0, lastKnownX: x, lastKnownZ: z, lastSeenAt: -99,
      patrolX: x, patrolZ: z, patrolWait: 0,
      staggerT: 0, attackPhase: 'none', attackT: 0, attackCooldown: 0,
      knockX: 0, knockZ: 0,
      shieldBroken: false, hasSplit: false, stoleTile: false,
      markedUntil: 0, shieldHp: Math.round(maxHp * 0.4),
      breakWindowUntil: 0,
      hidden: opts.role === 'ambush',
      orbitDir: this.nextId % 2 === 0 ? 1 : -1, orbitT: 0, lunging: 0,
      bt: null as unknown as BehaviourTree,
      btTimer: (this.nextId % 10) * (BT_TICK / 10),
      lastTickAt: this.elapsed,
      alertIcon: this.makeIcon(''),
      iconKind: '',
      hpBg: this.makeBar('#1c1c28', 0.85),
      hpFg: this.makeBar('#57cc5e', 0.95),
      eyes: kind === 'horror' || kind === 'asymptote-stalker'
        || kind === 'echo-mimic' ? this.makeEyes() : null,
      flashT: 0, deadT: 0, chaseEventAt: -99, scaleMul: 1, slowUntil: 0,
      intent: 'patrol', wanderAngle: this.nextId * 1.37,
      breathPhase: this.nextId * 0.83,
      rand: mulberry32(hashStr(`${kind}:${Math.round(x)}:${Math.round(z)}:${this.nextId}`)),
    };
    agent.bt = new BehaviourTree(BT_DEFINITION, this.btFacade(agent));
    group.position.set(x, this.terrain.heightAt(x, z), z);
    group.scale.setScalar(spec.scale);
    agent.alertIcon.position.y = 2.6;
    agent.alertIcon.visible = false;
    agent.hpBg.position.y = 2.25;
    agent.hpFg.position.y = 2.25;
    agent.hpBg.visible = false;
    agent.hpFg.visible = false;
    group.add(agent.alertIcon, agent.hpBg, agent.hpFg);
    if (agent.eyes) {
      agent.eyes.position.set(0, 1.55, 0.42);
      group.add(agent.eyes);
    }
    this.group.add(group);
    this.agents.push(agent);
    void this.attachModel(agent);
    return agent;
  }

  private makeIcon(text: string): THREE.Sprite {
    if (typeof document === 'undefined' || !text) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        color: text === '!' ? '#ff5252' : '#ffd166',
        transparent: true, opacity: 0.95, depthWrite: false,
      }));
      s.scale.set(0.55, 0.55, 1);
      return s;
    }
    const s = textSprite(text, 0.85, text === '!' ? '#c62828' : '#8a6d00');
    return s;
  }

  private makeBar(color: string, opacity: number): THREE.Sprite {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      color, transparent: true, opacity, depthWrite: false,
    }));
    s.scale.set(1.25, 0.16, 1);
    return s;
  }

  private makeEyes(): THREE.Sprite {
    if (typeof document === 'undefined') {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        color: '#ff2222', transparent: true, opacity: 0.95,
        depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      s.scale.set(0.5, 0.18, 1);
      return s;
    }
    const s = textSprite('👁️', 0.55);
    (s.material as THREE.SpriteMaterial).color.set('#ff6b6b');
    return s;
  }

  private async attachModel(agent: Agent): Promise<void> {
    const keys = agent.spec.assets;
    const entry = keys
      .map((k) => this.manifest[k])
      .find((e) => e !== undefined);
    if (!entry) {
      if (!agent.model) {
        const prim = buildCreature(agent.spec.color);
        prim.scale.setScalar(1.55);
        agent.model = prim;
        agent.group.add(prim);
      }
      return;
    }
    const model = await loadModel(entry);
    if (this.disposed || !this.agents.includes(agent)) return;
    if (agent.model?.userData.shared) return;
    if (!model) {
      if (!agent.model) {
        const prim = buildCreature(agent.spec.color);
        prim.scale.setScalar(1.55);
        agent.model = prim;
        agent.group.add(prim);
      }
      return;
    }
    if (agent.model) {
      agent.group.remove(agent.model);
      if (!agent.model.userData.shared) this.disposeLoose(agent.model);
    }
    const clone = cloneModel(model);
    clone.userData.shared = true;
    agent.model = clone;
    agent.group.add(clone);
    if (model.animations.length) {
      agent.mixer = new THREE.AnimationMixer(clone);
      for (const name of ['idle', 'walk', 'run', 'attack', 'hit', 'death']) {
        const clip = pickClip(model.animations,
          name === 'run' ? ['run', 'fast_flying', 'gallop']
            : name === 'hit' ? ['hit', 'death']
            : [name]);
        if (clip) agent.actions[name] = agent.mixer.clipAction(clip);
      }
      agent.anim = '';
      this.setAnim(agent, 'idle');
    }
  }

  private setAnim(agent: Agent, name: string): void {
    if (agent.anim === name) return;
    const next = agent.actions[name] ?? agent.actions.idle;
    if (!next) { agent.anim = name; return; }
    const prev = agent.actions[agent.anim];
    agent.anim = name;
    next.enabled = true;
    next.setLoop(
      name === 'attack' || name === 'hit' || name === 'death'
        ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = name === 'death';
    next.reset().fadeIn(0.14).play();
    if (prev && prev !== next) prev.fadeOut(0.14);
  }

  // ------------------------------------------------------------ BT
  private btFacade(a: Agent): Record<string, () => boolean | State> {
    return {
      IsStaggered: () => a.staggerT > 0,
      NotStaggered: () => a.staggerT <= 0 && a.mode !== 'dead',
      ShouldFlee: () => this.shouldFlee(a),
      InAttackRange: () => this.inAttackRange(a),
      InCombat: () => a.meter >= 1 && a.mode !== 'dead',
      CanChase: () => a.meter >= 1 && !this.shouldFlee(a)
        && a.staggerT <= 0 && !this.inAttackRange(a),
      Suspicious: () => a.meter > 0.32 && a.meter < 1,
      AnyAlert: () => a.meter > 0.32,
      Stagger: () => { a.mode = 'stagger'; return State.RUNNING; },
      Flee: () => {
        if (a.mode !== 'flee') {
          a.mode = 'flee';
          this.hooks.onEvent('flee', a.x, a.z);
        }
        return State.RUNNING;
      },
      Attack: () => {
        a.mode = 'attack';
        if (a.attackPhase === 'none' && a.attackCooldown <= 0) {
          a.attackPhase = 'windup';
          a.attackT = a.kind === 'horror' ? 0.42 : 0.58;
          this.hooks.onEvent('attack', a.x, a.z);
          this.setAnim(a, 'attack');
        }
        return a.attackPhase === 'none' ? State.SUCCEEDED : State.RUNNING;
      },
      Chase: () => {
        if (a.mode !== 'chase') {
          a.mode = 'chase';
          if (this.elapsed - a.chaseEventAt > 4) {
            a.chaseEventAt = this.elapsed;
            this.hooks.onEvent('chase', a.x, a.z);
          }
        }
        return State.RUNNING;
      },
      Investigate: () => { a.mode = 'investigate'; return State.RUNNING; },
      Patrol: () => {
        a.mode = a.hidden ? 'hide' : 'patrol';
        return State.RUNNING;
      },
    };
  }

  private shouldFlee(a: Agent): boolean {
    if (a.mode === 'dead' || a.spec.fleeAt <= 0) return false;
    if (a.kind === 'thief' && a.stoleTile) return true;
    const dist = Math.hypot(this.hero.x - a.x, this.hero.z - a.z);
    return a.hp / a.maxHp < a.spec.fleeAt && dist < 30;
  }

  private inAttackRange(a: Agent): boolean {
    if (a.meter < 1 || a.attackCooldown > 0 || this.hero.frozen) return false;
    if (a.kind === 'thief' && a.stoleTile) return false;
    const dist = Math.hypot(this.hero.x - a.x, this.hero.z - a.z);
    return dist < a.spec.attackRange + 0.35;
  }

  // ------------------------------------------------------------ update
  update(dt: number, hero: HeroSense, timeOfDay: number): void {
    if (dt > 0) {
      const vx = (hero.x - this.prevHeroX) / dt;
      const vz = (hero.z - this.prevHeroZ) / dt;
      // Smooth + clamp: teleports must not launch the hound.
      this.heroVelX += (clamp(vx, -9, 9) - this.heroVelX) * 0.35;
      this.heroVelZ += (clamp(vz, -9, 9) - this.heroVelZ) * 0.35;
    }
    this.prevHeroX = hero.x; this.prevHeroZ = hero.z;
    this.hero = hero;
    this.night = isNight(timeOfDay);
    if (hero.frozen) {
      for (const a of this.agents) a.mixer?.update(dt * 0.25);
      return;
    }
    this.elapsed += dt;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.5;
      this.manageSpawns();
    }
    this.manageHorror(dt);
    for (const a of [...this.agents]) {
      a.btTimer -= dt;
      if (a.btTimer <= 0) {
        a.btTimer = BT_TICK;
        const tickDt = Math.max(this.elapsed - a.lastTickAt, BT_TICK);
        a.lastTickAt = this.elapsed;
        this.perceive(a, tickDt);
        if (a.mode !== 'dead') {
          a.intent = chooseEnemyIntent({
            dist: Math.hypot(hero.x - a.x, hero.z - a.z),
            meter: a.meter, hpFrac: a.hp / a.maxHp,
            heroSpeed: hero.speed, night: this.night,
            aggression: a.spec.aggression, cowardice: a.spec.cowardice,
            sinceSeen: this.elapsed - a.lastSeenAt,
            packmates: this.agents.filter((o) => o !== a
              && o.mode !== 'dead'
              && Math.hypot(o.x - a.x, o.z - a.z) < 32).length,
          }, a.intent).id;
          if (a.intent === 'call-pack' && a.meter >= 1) {
            this.shout(a);
          }
          a.bt.step();
        }
      }
      this.stepAgent(a, dt);
    }
    // Reap dead / far-fled.
    for (const a of [...this.agents]) {
      const dist = Math.hypot(a.x - hero.x, a.z - hero.z);
      if ((a.mode === 'dead' && a.deadT > 1.4)
        || (a.mode === 'flee' && dist > 85)
        || dist > 115) {
        this.removeAgent(a);
      }
    }
  }

  private perceive(a: Agent, tickDt: number): void {
    if (a.mode === 'dead') return;
    const hero = this.hero;
    const dist = Math.hypot(hero.x - a.x, hero.z - a.z);
    const range = visionRangeFor(a.kind, hero.crouching, this.night);
    let sees = canSeeHero({
      agentX: a.x, agentZ: a.z, agentHeading: a.heading,
      heroX: hero.x, heroZ: hero.z, range, crouching: hero.crouching,
    });
    if (sees && dist > 6) {
      // Cheap terrain LOS: 3 samples between eyes.
      const eyeY = this.terrain.heightAt(a.x, a.z) + 1.7;
      const heroY = hero.y + 1.4;
      for (const t of [0.3, 0.55, 0.8]) {
        const sx = a.x + (hero.x - a.x) * t;
        const sz = a.z + (hero.z - a.z) * t;
        if (this.terrain.heightAt(sx, sz) > eyeY + (heroY - eyeY) * t + 0.4) {
          sees = false;
          break;
        }
      }
    }
    if (a.hidden && dist < 11) {
      a.hidden = false; // ambush burst
      a.meter = Math.max(a.meter, 0.88);
      a.lastKnownX = hero.x; a.lastKnownZ = hero.z;
    }
    const heard = dist < noiseRadiusFor(hero.state, hero.speed);
    const wasCombat = a.meter >= 1;
    if (sees) {
      const rate = 1.9 * (1 - (dist / Math.max(range, 1)) * 0.55);
      a.meter = Math.min(1.25, a.meter + rate * tickDt);
      a.lastKnownX = hero.x; a.lastKnownZ = hero.z;
      a.lastSeenAt = this.elapsed;
      if (a.hidden && dist < 15) a.hidden = false;
    } else if (heard) {
      a.meter = Math.min(0.92, a.meter + 0.85 * tickDt);
      a.lastKnownX = hero.x; a.lastKnownZ = hero.z;
      if (a.hidden && dist < 10) a.hidden = false;
    } else if (a.meter >= 1 && this.elapsed - a.lastSeenAt > 6) {
      a.meter = 0.62; // lost him: investigate last known
    } else if (a.meter < 1) {
      a.meter = Math.max(0, a.meter - 0.055 * tickDt * 10 * 0.1);
      if (this.elapsed - a.lastSeenAt > 16) a.meter = 0;
    }
    if (!wasCombat && a.meter >= 1) this.enterCombat(a);
  }

  private enterCombat(a: Agent): void {
    a.meter = Math.max(a.meter, 1);
    a.hidden = false;
    this.hooks.onEvent('alert', a.x, a.z);
    this.shout(a);
  }

  /**
   * Shout/alert propagation (DCSS pattern): near packmates join at
   * once, farther ones only hear *where* to investigate — the alert
   * reads as a wave, not telepathy. Memory of the shout position
   * decays like any last-seen position (brain.memoryStrength).
   */
  private shout(a: Agent): void {
    for (const other of this.agents) {
      if (other === a || other.mode === 'dead' || other.meter >= 1) continue;
      const d = Math.hypot(other.x - a.x, other.z - a.z);
      if (d < 17) {
        other.meter = 1;
        other.hidden = false;
        other.lastKnownX = this.hero.x;
        other.lastKnownZ = this.hero.z;
        other.lastSeenAt = this.elapsed;
      } else if (d < 34) {
        other.meter = Math.max(other.meter, 0.62);
        other.hidden = false;
        other.lastKnownX = this.hero.x;
        other.lastKnownZ = this.hero.z;
        other.lastSeenAt = this.elapsed
          - (1 - memoryStrength(0)) * 0; // fresh shout, full memory
      }
    }
  }

  private stepAgent(a: Agent, dt: number): void {
    const hero = this.hero;
    a.attackCooldown = Math.max(0, a.attackCooldown - dt);
    a.flashT = Math.max(0, a.flashT - dt);
    if (a.staggerT > 0) a.staggerT -= dt;
    if (a.mode === 'dead') {
      a.deadT += dt;
      a.group.rotation.x = Math.min(Math.PI / 2, a.deadT * 3.2);
      const s = a.spec.scale * a.scaleMul * Math.max(0.01, 1 - Math.max(0, a.deadT - 0.9) * 2);
      a.group.scale.setScalar(s);
      a.mixer?.update(dt);
      return;
    }
    // Attack phase machine (telegraph -> strike -> recover).
    if (a.attackPhase !== 'none') {
      a.attackT -= dt;
      if (a.attackPhase === 'windup' && a.attackT <= 0) {
        a.attackPhase = 'strike';
        a.attackT = 0.16;
        this.resolveStrike(a);
      } else if (a.attackPhase === 'strike' && a.attackT <= 0) {
        a.attackPhase = 'recover';
        a.attackT = a.kind === 'horror' ? 0.55 : 0.85;
      } else if (a.attackPhase === 'recover' && a.attackT <= 0) {
        a.attackPhase = 'none';
        a.attackCooldown = a.kind === 'thief' ? 0.4 : 1.1;
      }
    }
    // Desired velocity by mode.
    let tx = a.x; let tz = a.z; let speed = 0;
    const distHero = Math.hypot(hero.x - a.x, hero.z - a.z);
    switch (a.mode) {
      case 'hide':
        speed = 0;
        a.heading += (Math.atan2(hero.x - a.x, hero.z - a.z) - a.heading)
          * Math.min(1, dt * 2);
        break;
      case 'patrol': {
        if (a.meter > 0.15) {
          // Suspicion glance: stop and stare at the stimulus, which
          // lets the meter finish filling instead of patrolling off.
          const target = Math.atan2(a.lastKnownX - a.x, a.lastKnownZ - a.z);
          let diff = target - a.heading;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          a.heading += diff * Math.min(1, dt * 5);
          break;
        }
        const d = Math.hypot(a.patrolX - a.x, a.patrolZ - a.z);
        if (d < 1.2) {
          a.patrolWait -= dt;
          if (a.patrolWait <= 0) {
            const ang = a.rand() * Math.PI * 2;
            const r = 4 + a.rand() * 9;
            a.patrolX = a.homeX + Math.sin(ang) * r;
            a.patrolZ = a.homeZ + Math.cos(ang) * r;
            a.patrolWait = 1.5 + a.rand() * 3;
          }
        } else { tx = a.patrolX; tz = a.patrolZ; speed = 1.35; }
        break;
      }
      case 'investigate':
        tx = a.lastKnownX; tz = a.lastKnownZ; speed = 2.6;
        if (Math.hypot(tx - a.x, tz - a.z) < 1.4) speed = 0;
        break;
      case 'chase': {
        speed = a.spec.speed * a.speedMul;
        if (a.kind === 'mirror') {
          // Copies the hero's heading; strafes to stay beside him.
          a.heading = hero.heading;
          const side = Math.sin(hero.heading + Math.PI / 2);
          const sideZ = Math.cos(hero.heading + Math.PI / 2);
          tx = hero.x + side * 3.2; tz = hero.z + sideZ * 3.2;
          if (distHero < a.spec.attackRange + 0.6) { tx = hero.x; tz = hero.z; }
        } else if (a.kind === 'horror' && a.lunging <= 0 && distHero > 4.5) {
          // Circle-strafe before the lunge.
          a.orbitT += dt;
          const ang = Math.atan2(a.x - hero.x, a.z - hero.z)
            + a.orbitDir * dt * 0.85;
          const radius = 6.5;
          tx = hero.x + Math.sin(ang) * radius;
          tz = hero.z + Math.cos(ang) * radius;
          speed *= 1.05;
          if (a.orbitT > 2.2 + (a.id % 3)) {
            a.orbitT = 0;
            a.lunging = 0.85;
            this.hooks.onEvent('horror', a.x, a.z);
          }
        } else if (a.role === 'flank-l' || a.role === 'flank-r') {
          const s = a.role === 'flank-l' ? -1 : 1;
          const px = Math.cos(hero.heading) * s;
          const pz = -Math.sin(hero.heading) * s;
          const blend = clamp((distHero - 4) / 10, 0, 1);
          tx = hero.x + px * 5.5 * blend;
          tz = hero.z + pz * 5.5 * blend;
        } else {
          tx = a.lastSeenAt > this.elapsed - 1.2 ? hero.x : a.lastKnownX;
          tz = a.lastSeenAt > this.elapsed - 1.2 ? hero.z : a.lastKnownZ;
        }
        // v2.5 kind/intent flavour inside the chase.
        if (a.kind === 'echo-mimic') {
          // Weeping-angel rule: advances while hero is still/silent,
          // freezes when he moves; copies his heading like a mirror.
          a.heading = hero.heading;
          tx = hero.x; tz = hero.z;
          speed *= hero.speed > 1.2 ? 0.06 : 1;
        } else if (a.kind === 'asymptote-stalker') {
          // 1/x approach: speed decays as it nears, never quite
          // arriving while the hero keeps producing/moving away.
          tx = hero.x; tz = hero.z;
          speed *= clamp((distHero - 2.0) / 9, 0.14, 1);
        } else if (a.kind === 'denominator-spider') {
          // Scuttle bursts: lateral strafe sine over the approach.
          const px = Math.cos(hero.heading);
          const pz = -Math.sin(hero.heading);
          const strafe = Math.sin(this.elapsed * 5.2 + a.id * 2.1) * 2.6;
          tx = hero.x + px * strafe; tz = hero.z + pz * strafe;
          speed *= 0.85 + Math.abs(Math.sin(this.elapsed * 2.6 + a.id)) * 0.45;
        } else if (a.intent === 'circle' && distHero > 4.2) {
          const ang = Math.atan2(a.x - hero.x, a.z - hero.z)
            + a.orbitDir * dt * 0.7;
          tx = hero.x + Math.sin(ang) * 5.6;
          tz = hero.z + Math.cos(ang) * 5.6;
        } else if (a.intent === 'stalk' && distHero < 8) {
          // Hold the ring, watching: scarier than charging.
          const ang = Math.atan2(a.x - hero.x, a.z - hero.z);
          tx = hero.x + Math.sin(ang) * 8.5;
          tz = hero.z + Math.cos(ang) * 8.5;
          speed *= 0.55;
        }
        if (a.lunging > 0) {
          a.lunging -= dt;
          tx = hero.x; tz = hero.z;
          speed = a.spec.speed * 1.75;
        }
        break;
      }
      case 'attack':
        speed = a.attackPhase === 'strike' ? 2.2 : 0;
        tx = hero.x; tz = hero.z;
        a.heading += (Math.atan2(hero.x - a.x, hero.z - a.z) - a.heading)
          * Math.min(1, dt * (a.attackPhase === 'windup' ? 3.2 : 8));
        break;
      case 'flee': {
        const away = Math.atan2(a.x - hero.x, a.z - hero.z);
        tx = a.x + Math.sin(away) * 20;
        tz = a.z + Math.cos(away) * 20;
        speed = a.spec.speed * 1.18 * a.speedMul;
        break;
      }
      case 'stagger':
        speed = 0;
        break;
      default:
        break;
    }
    // Steering (v2.5 Reynolds): prioritised forces — separation
    // first, then the mode behaviour, wander as idle flavour.
    // Leash: site figures give up at the territory edge.
    if (a.siteId && a.mode === 'chase') {
      const leashed = leashTarget(
        { x: a.x, z: a.z }, { x: a.homeX, z: a.homeZ },
        { x: tx, z: tz }, 58);
      if (leashed.leashed) {
        tx = leashed.target.x; tz = leashed.target.z;
        speed = Math.min(speed, 2.8);
        if (a.meter >= 1) a.meter = 0.62; // lost him at the border
      }
    }
    const pos = { x: a.x, z: a.z };
    const neighbours = this.agents
      .filter((o) => o !== a && o.mode !== 'dead')
      .map((o) => ({ x: o.x, z: o.z }));
    if (this.elapsed < a.slowUntil) speed *= 0.45; // sing slow
    let behaviour = { x: 0, z: 0 };
    if (speed > 0) {
      if (a.mode === 'flee') {
        behaviour = steerFlee(pos, { x: hero.x, z: hero.z }, speed, 26);
      } else if (a.kind === 'derivative-hound' && a.mode === 'chase') {
        behaviour = steerPursuit(pos, { x: hero.x, z: hero.z },
          { x: this.heroVelX, z: this.heroVelZ }, speed);
      } else if (a.mode === 'patrol' || a.mode === 'investigate') {
        behaviour = steerArrive(pos, { x: tx, z: tz }, speed, 2.6);
        if (a.mode === 'patrol' && a.meter <= 0.15) {
          a.wanderAngle += (a.rand() - 0.5) * dt * 2.4;
          const w = steerWander(pos, a.heading, a.wanderAngle, speed * 0.5);
          behaviour = {
            x: behaviour.x * 0.72 + w.x * 0.28,
            z: behaviour.z * 0.72 + w.z * 0.28,
          };
        }
      } else {
        behaviour = steerSeek(pos, { x: tx, z: tz }, speed);
      }
    }
    const combined = speed > 0
      ? combineSteering(
        [steerSeparation(pos, neighbours), behaviour],
        Math.max(speed, 1.2))
      : { x: 0, z: 0 };
    let vx = combined.x; let vz = combined.z;
    // Keep off the hero's toes (no model overlap while attacking).
    if (distHero > 0.01 && distHero < 1.15 && a.mode !== 'hide') {
      vx += ((a.x - hero.x) / distHero) * (1.15 - distHero) * 5;
      vz += ((a.z - hero.z) / distHero) * (1.15 - distHero) * 5;
    }
    vx += a.knockX; vz += a.knockZ;
    a.knockX *= Math.max(0, 1 - dt * 6);
    a.knockZ *= Math.max(0, 1 - dt * 6);
    // Avoid deep water + unclimbable faces (agents don't swim/climb).
    const nx = a.x + vx * dt;
    const nz = a.z + vz * dt;
    const groundNext = this.terrain.heightAt(nx, nz);
    if (groundNext < WATER_LEVEL - 0.45 && a.mode !== 'flee') {
      // Slide along the shore instead of entering.
      if (this.terrain.heightAt(nx, a.z) >= WATER_LEVEL - 0.45) a.x = nx;
      else if (this.terrain.heightAt(a.x, nz) >= WATER_LEVEL - 0.45) a.z = nz;
    } else if (this.terrain.gradientAt(nx, nz).magnitude > 0.85
      && groundNext > this.terrain.heightAt(a.x, a.z) + 0.3) {
      if (this.terrain.gradientAt(nx, a.z).magnitude <= 0.85) a.x = nx;
      else if (this.terrain.gradientAt(a.x, nz).magnitude <= 0.85) a.z = nz;
    } else {
      a.x = clamp(nx, -338, 338);
      a.z = clamp(nz, -338, 338);
    }
    // Analytic circle collision vs buildings/props/trees (only
    // near the hero — far agents are unobserved, skip the cost).
    // Knockback is corrected by the same push-out: no shoving an
    // enemy through a trunk.
    if (this.obstacleQuery && distHero < 34) {
      const agentR = a.kind === 'brute' || a.kind === 'horror'
        ? 0.7 : 0.45;
      const fixed = pushOutOfCircles(a.x, a.z, agentR,
        this.obstacleQuery(a.x, a.z, agentR + 1));
      a.x = fixed.x; a.z = fixed.z;
    }
    a.vx = vx; a.vz = vz;
    const moveSpeed = Math.hypot(vx, vz);
    if (moveSpeed > 0.3 && a.mode !== 'attack' && a.kind !== 'mirror') {
      const target = Math.atan2(vx, vz);
      let diff = target - a.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      a.heading += diff * Math.min(1, dt * 7);
    }
    // Presentation.
    const groundY = this.terrain.heightAt(a.x, a.z);
    const bob = a.kind === 'horror'
      ? 0.35 + Math.sin(this.elapsed * 2.4 + a.id) * 0.12 : 0;
    a.group.position.set(a.x, groundY + bob, a.z);
    a.group.rotation.y = a.heading;
    const windupLean = a.attackPhase === 'windup' ? -0.28 : 0;
    a.group.rotation.x += (windupLean - a.group.rotation.x)
      * Math.min(1, dt * 10);
    const squash = a.hidden ? 0.62 : 1;
    const flash = a.flashT > 0 ? 1.12 : 1;
    // Procedural life: breathing (desynced per agent), spider scuttle
    // roll, asymptote sway. Sine math only, no extra draw calls.
    a.breathPhase += dt * (a.meter >= 1 ? 3.4 : 1.7);
    const breath = 1 + Math.sin(a.breathPhase) * 0.025;
    a.group.scale.set(
      a.spec.scale * a.scaleMul * flash,
      a.spec.scale * a.scaleMul * squash * flash * breath,
      a.spec.scale * a.scaleMul * flash);
    a.group.rotation.z = a.kind === 'denominator-spider'
      ? Math.sin(this.elapsed * 7 + a.id) * 0.07
      : a.kind === 'asymptote-stalker'
        ? Math.sin(this.elapsed * 1.3 + a.id) * 0.05 : 0;
    if (a.mixer) {
      // Mixer distance gate: far agents hold pose (M12 budget);
      // near agents animate at full rate.
      if (distHero < 46) a.mixer.update(dt);
      else if ((this.elapsed * 10 + a.id) % 4 < 1) a.mixer.update(dt * 4);
      if (a.attackPhase === 'none' && a.staggerT <= 0) {
        this.setAnim(a, moveSpeed > 3.4 ? 'run'
          : moveSpeed > 0.35 ? 'walk' : 'idle');
      }
      if (a.actions.walk) {
        a.actions.walk.timeScale = clamp(moveSpeed / 2.4, 0.6, 1.8);
      }
      if (a.actions.run) {
        a.actions.run.timeScale = clamp(moveSpeed / 4.6, 0.7, 1.6);
      }
    }
    // Alert icon + hp bar.
    const alert = alertFromMeter(a.meter);
    const icon = alert === 2 ? '!' : alert === 1 ? '?' : '';
    if (icon !== a.iconKind) {
      a.iconKind = icon;
      const y = a.alertIcon.position.y;
      a.group.remove(a.alertIcon);
      this.disposeLoose(a.alertIcon);
      a.alertIcon = this.makeIcon(icon);
      a.alertIcon.position.y = y;
      a.group.add(a.alertIcon);
    }
    a.alertIcon.visible = icon !== '';
    if (a.alertIcon.visible) {
      a.alertIcon.position.y = 2.6 + Math.sin(this.elapsed * 5 + a.id) * 0.08;
      // Alert readability: aggro icon pulses larger/faster than '?'.
      const pulse = alert === 2
        ? 1.18 + Math.sin(this.elapsed * 9 + a.id) * 0.16
        : 0.92 + Math.sin(this.elapsed * 4 + a.id) * 0.07;
      a.alertIcon.scale.set(0.85 * pulse, 0.85 * pulse, 1);
    }
    const showHp = a.hp < a.maxHp;
    a.hpBg.visible = showHp;
    a.hpFg.visible = showHp;
    if (showHp) {
      const frac = clamp(a.hp / a.maxHp, 0, 1);
      a.hpFg.scale.set(1.25 * frac, 0.16, 1);
      a.hpFg.center.set(0.5 - frac / 2, 0.5);
      (a.hpFg.material as THREE.SpriteMaterial).color.set(
        frac > 0.5 ? '#57cc5e' : frac > 0.25 ? '#ffd166' : '#ff5252');
    }
    if (a.eyes) {
      a.eyes.visible = this.night || a.meter >= 1;
      // Blink: brief scale-y collapse on a desynced cycle.
      const blink = (this.elapsed * 0.37 + a.id * 0.61) % 1;
      a.eyes.scale.y = blink > 0.965 ? 0.08 : 0.55;
    }
  }

  private resolveStrike(a: Agent): void {
    const hero = this.hero;
    if (a.kind === 'thief') {
      // Steals a tile instead of dealing damage, then flees; catch
      // it with attack() to get the tile back.
      if (Math.hypot(hero.x - a.x, hero.z - a.z) < 2.4 && !a.stoleTile) {
        a.stoleTile = true;
        this.hooks.onThief?.(true, a.x, a.z);
        this.hooks.onEvent('flee', a.x, a.z);
      }
      return;
    }
    const hit = inAttackArc({
      fromX: a.x, fromZ: a.z, heading: a.heading,
      toX: hero.x, toZ: hero.z,
      range: a.spec.attackRange + 0.55, arcRad: 2.0,
    });
    if (hit) {
      const dx = hero.x - a.x; const dz = hero.z - a.z;
      this.hooks.damageHero(a.dmg, a.kind, dx, dz);
    }
  }

  // ------------------------------------------------------------ combat
  /**
   * Hero melee swing: agents in the arc take damage + stagger.
   * Returns how many were hit. Shielded frontal hits are blocked
   * unless dodgeThrough (attack right after rolling through them).
   */
  /**
   * Partner skill in combat (v2.5): guard = knockback + break chase,
   * sing = slow field, scout/gather = mark (investigate the hero's
   * decoy point away from him). Returns affected count.
   */
  /** Nearest living enemy info for scout report / strike targeting. */
  nearestEnemy(x: number, z: number): {
    kind: AgentKind; shield: string; hp: number; maxHp: number;
    dist: number; marked: boolean; shieldBroken: boolean;
    breakWindow: boolean;
  } | null {
    let best: Agent | null = null; let bestD = Infinity;
    for (const a of this.agents) {
      if (a.mode === 'dead') continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (!best) return null;
    return {
      kind: best.kind, shield: SHIELD_FAMILY[best.kind],
      hp: best.hp, maxHp: best.maxHp, dist: bestD,
      marked: best.markedUntil > this.elapsed,
      shieldBroken: best.shieldBroken,
      breakWindow: best.breakWindowUntil > this.elapsed,
    };
  }

  private killIfDead(a: Agent): boolean {
    if (a.hp > 0) return false;
    a.mode = 'dead'; a.deadT = 0;
    a.alertIcon.visible = false;
    a.hpBg.visible = false; a.hpFg.visible = false;
    this.setAnim(a, 'death');
    return true;
  }

  /**
   * Companion production strike (v2.6): the decisive damage. Targets
   * the marked enemy first, else nearest within 32. Can finish
   * shielded enemies; breaks the shield pool -> free-switch window.
   */
  companionStrike(dmg: number, x: number, z: number): {
    hit: boolean; killed: boolean; kind: AgentKind | null;
    shieldBroke: boolean;
  } {
    let target: Agent | null = null; let bestD = 32;
    for (const a of this.agents) {
      if (a.mode === 'dead') continue;
      const d = Math.hypot(a.x - x, a.z - z)
        - (a.markedUntil > this.elapsed ? 100 : 0);
      if (d < bestD) { bestD = d; target = a; }
    }
    if (!target) return { hit: false, killed: false, kind: null,
      shieldBroke: false };
    const a = target;
    a.hp -= dmg;
    a.flashT = 0.3;
    a.staggerT = Math.max(a.staggerT, 0.8);
    a.attackPhase = 'none';
    let shieldBroke = false;
    if (!a.shieldBroken) {
      a.shieldHp -= dmg;
      if (a.shieldHp <= 0) {
        a.shieldBroken = true;
        a.breakWindowUntil = this.elapsed + 6;
        shieldBroke = true;
      }
    }
    if (a.meter < 1) this.enterCombat(a);
    a.lastKnownX = x; a.lastKnownZ = z; a.lastSeenAt = this.elapsed;
    this.hooks.onEvent('stagger', a.x, a.z);
    return { hit: true, killed: this.killIfDead(a), kind: a.kind,
      shieldBroke };
  }

  private autoTimer = 0;
  private autoHits = 0;
  /**
   * Companion auto-combat (v3.7): smart targeting (attacking/marked/
   * tile-thief/low-HP first), real starter damage, shield-pool break,
   * and a job effect on every 4th (empowered) hit. Returns the hit
   * so the engine can draw the bolt + damage number — help the
   * player can SEE, not silent chip damage.
   */
  companionAutoTick(
    dt: number, profile: CompanionCombatProfile | null,
    heroX: number, heroZ: number, fromX = heroX, fromZ = heroZ,
  ): {
    damage: number; x: number; z: number; killed: boolean;
    shieldBroke: boolean; empowered: boolean; heal: number;
    kind: AgentKind;
  } | null {
    if (!profile) { this.autoTimer = 0; this.autoHits = 0; return null; }
    this.autoTimer -= dt;
    if (this.autoTimer > 0) return null;
    let target: Agent | null = null; let bestScore = -Infinity;
    for (const a of this.agents) {
      if (a.mode === 'dead') continue;
      const heroDist = Math.hypot(a.x - heroX, a.z - heroZ);
      const fromDist = Math.hypot(a.x - fromX, a.z - fromZ);
      if (heroDist > COMPANION_AUTO_RANGE
        && fromDist > COMPANION_AUTO_RANGE) continue;
      const hostile = a.meter >= 0.55 || a.hp < a.maxHp
        || a.markedUntil > this.elapsed || a.attackPhase !== 'none'
        || a.stoleTile;
      if (!hostile) continue;
      const score = companionTargetScore({
        dist: Math.min(heroDist, fromDist),
        hpFraction: a.hp / Math.max(1, a.maxHp),
        marked: a.markedUntil > this.elapsed,
        attacking: a.attackPhase === 'windup'
          || a.attackPhase === 'strike',
        stoleTile: a.stoleTile, alert: a.meter,
      });
      if (score > bestScore) { bestScore = score; target = a; }
    }
    if (!target) { this.autoTimer = 0.2; return null; }
    this.autoTimer = companionAutoCooldown(profile);
    this.autoHits += 1;
    const empowered = this.autoHits % COMPANION_EMPOWER_EVERY === 0;
    const damage = companionAutoDamage(profile, target.kind, empowered);
    let shieldBroke = false;
    if (!target.shieldBroken) {
      target.shieldHp -= damage * (profile.job === 'craft' ? 1.6 : 1);
      if (target.shieldHp <= 0) {
        target.shieldBroken = true;
        target.breakWindowUntil = this.elapsed + 6;
        shieldBroke = true;
      }
    }
    const result = companionAutoResult(
      target.hp, target.kind, damage, target.shieldBroken);
    target.hp = result.hp;
    target.flashT = 0.3;
    target.staggerT = Math.max(target.staggerT, empowered ? 0.9 : 0.45);
    target.attackPhase = empowered ? 'none' : target.attackPhase;
    if (target.meter < 1) this.enterCombat(target);
    target.lastKnownX = heroX; target.lastKnownZ = heroZ;
    target.lastSeenAt = this.elapsed;
    let heal = 0;
    // Minor job identity on EVERY hit, major effect when empowered.
    if (profile.job === 'sing') {
      target.slowUntil = Math.max(target.slowUntil, this.elapsed + 1.6);
    } else if (profile.job === 'scout') {
      target.markedUntil = Math.max(
        target.markedUntil, this.elapsed + 3);
    } else if (profile.job === 'cook') {
      heal = 1;
    }
    if (empowered) {
      const dx = target.x - fromX; const dz = target.z - fromZ;
      const inv = 1 / Math.max(0.5, Math.hypot(dx, dz));
      if (profile.job === 'guard') {
        target.knockX += dx * inv * 12;
        target.knockZ += dz * inv * 12;
      } else if (profile.job === 'scout') {
        target.markedUntil = this.elapsed + 8;
      } else if (profile.job === 'sing') {
        target.slowUntil = this.elapsed + 4;
      } else if (profile.job === 'gather' && target.stoleTile) {
        target.stoleTile = false;
        target.staggerT = Math.max(target.staggerT, 1.6);
        this.hooks.onThief?.(false, target.x, target.z);
      } else if (profile.job === 'cook') {
        heal = 4; // empowered cook feast tick
      }
    }
    const killed = this.killIfDead(target);
    this.hooks.onEvent('stagger', target.x, target.z);
    return {
      damage, x: target.x, z: target.z, killed, shieldBroke,
      empowered, heal, kind: target.kind,
    };
  }

  partnerSkillFx(
    job: string, x: number, z: number, radius = 16,
  ): number {
    let affected = 0;
    for (const a of this.agents) {
      if (a.mode === 'dead') continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d > radius) continue;
      affected++;
      // v2.6 finisher damage per job (decisive, counter-scaled).
      a.hp -= finisherDamage(job as CreatureJob, a.kind);
      a.flashT = 0.3;
      a.staggerT = Math.max(a.staggerT, 0.7);
      if (job === 'craft' && !a.shieldBroken) {
        a.shieldBroken = true;
        a.breakWindowUntil = this.elapsed + 6;
      }
      if (job === 'scout') a.markedUntil = this.elapsed + 8;
      this.killIfDead(a);
      if (job === 'guard') {
        const inv = 1 / Math.max(d, 0.5);
        a.knockX += (a.x - x) * inv * 14;
        a.knockZ += (a.z - z) * inv * 14;
        a.meter = Math.min(a.meter, 0.55);
        a.mode = 'investigate';
        a.lastKnownX = a.x; a.lastKnownZ = a.z;
      } else if (job === 'sing') {
        a.slowUntil = this.elapsed + 5;
        a.flashT = Math.max(a.flashT, 0.3);
      } else if (job === 'scout' || job === 'gather') {
        a.mode = 'investigate';
        a.meter = Math.min(a.meter, 0.6);
        a.lastKnownX = x + 18; a.lastKnownZ = z - 18;
      }
    }
    return affected;
  }

  hitArc(
    x: number, z: number, heading: number,
    range = 2.7, arcRad = 1.9, dmg = HERO_MELEE_DMG,
    opts: { dodgeThrough?: boolean } = {},
  ): number {
    let hits = 0;
    for (const a of [...this.agents]) {
      if (a.mode === 'dead') continue;
      if (!inAttackArc({
        fromX: x, fromZ: z, heading, toX: a.x, toZ: a.z, range, arcRad,
      })) continue;
      if (a.kind === 'shielded' && shieldBlocksHit({
        agentHeading: a.heading, heroX: x, heroZ: z,
        agentX: a.x, agentZ: a.z,
        shieldBroken: a.shieldBroken,
        dodgeThrough: opts.dodgeThrough ?? false,
      })) {
        a.flashT = 0.18;
        a.knockX += Math.sin(heading) * 2;
        a.knockZ += Math.cos(heading) * 2;
        continue; // clang: no damage, no stagger
      }
      if (a.kind === 'shielded' && !a.shieldBroken) a.shieldBroken = true;
      hits++;
      // Hero melee = chip/stagger/mark; shielded floor at 1 HP —
      // only a companion production strike finishes them (v2.6).
      a.hp = heroMeleeResult(a.hp, a.kind, dmg).hp;
      a.markedUntil = this.elapsed + 6;
      a.flashT = 0.22;
      a.knockX += Math.sin(heading) * 5.5;
      a.knockZ += Math.cos(heading) * 5.5;
      a.attackPhase = 'none'; // interrupt the telegraph
      a.staggerT = a.kind === 'brute' || a.kind === 'horror' ? 0.38 : 0.62;
      this.setAnim(a, 'hit');
      this.hooks.onEvent('stagger', a.x, a.z);
      if (a.kind === 'thief' && a.stoleTile) {
        a.stoleTile = false;
        a.staggerT = 1.6; // caught: drops the tile, long stagger
        this.hooks.onThief?.(false, a.x, a.z);
      }
      if (a.kind === 'splitter' && !a.hasSplit && a.hp > 0) {
        a.hasSplit = true;
        for (const s of [-1, 1]) {
          const m = this.spawnAt('minion',
            a.x + Math.cos(a.heading) * s * 1.6,
            a.z - Math.sin(a.heading) * s * 1.6,
            { siteId: a.siteId ?? undefined, homeX: a.homeX, homeZ: a.homeZ });
          if (m) { m.meter = 1; m.lastSeenAt = this.elapsed; }
        }
        a.scaleMul = 0.78;
      }
      if (a.meter < 1) this.enterCombat(a);
      a.lastKnownX = x; a.lastKnownZ = z; a.lastSeenAt = this.elapsed;
      if (a.hp <= 0) {
        a.mode = 'dead';
        a.deadT = 0;
        a.alertIcon.visible = false;
        a.hpBg.visible = false;
        a.hpFg.visible = false;
        this.setAnim(a, 'death');
      }
    }
    return hits;
  }

  // ------------------------------------------------------------ spawns
  private packFor(site: PoiSite): { kind: AgentKind; role: Agent['role'] }[] {
    const h = hashStr(site.id);
    const continent = site.districtId === 'continent';
    const rotations: AgentKind[][] = [
      ['brute', 'stalker', 'thief'],
      ['shielded', 'stalker', 'splitter'],
      ['splitter', 'mirror', 'stalker'],
      ['stalker', 'shielded', 'thief'],
      ['mirror', 'brute', 'stalker'],
      ['derivative-hound', 'stalker', 'thief'],
      ['denominator-spider', 'splitter', 'stalker'],
      ['echo-mimic', 'mirror', 'stalker'],
    ];
    const kinds = rotations[h % rotations.length] as AgentKind[];
    const size = site.kind === 'camp' ? 2 : continent ? 3 : 2 + (h % 2);
    return kinds.slice(0, size).map((kind, i) => ({
      kind,
      role: i === 0 && (kind === 'stalker' || kind === 'shielded')
        ? 'ambush' as const
        : i === 1 ? 'flank-l' as const
        : i === 2 ? 'flank-r' as const : 'direct' as const,
    }));
  }

  private manageSpawns(): void {
    const hero = this.hero;
    // Nearest sites stream in first; site packs soft-cap at 9 so
    // horror/minions always have headroom under MAX_AGENTS.
    const sites = this.terrain.layout.pois
      .filter((site) => site.kind === 'risk' || site.kind === 'camp')
      .sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z)
        - Math.hypot(b.x - hero.x, b.z - hero.z));
    for (const site of sites) {
      if (site.kind !== 'risk' && site.kind !== 'camp') continue;
      const dist = Math.hypot(site.x - hero.x, site.z - hero.z);
      let state = this.siteState.get(site.id);
      if (!state) {
        state = { spawned: false, cooldownUntil: 0 };
        this.siteState.set(site.id, state);
      }
      const alive = this.agents.filter((a) => a.siteId === site.id);
      if (state.spawned && alive.length === 0) {
        state.spawned = false;
        state.cooldownUntil = this.elapsed + 120;
      }
      if (state.spawned && dist > 100) {
        for (const a of alive) this.removeAgent(a);
        state.spawned = false;
        continue;
      }
      if (!state.spawned && dist < 60 && dist > 10
        && this.elapsed >= state.cooldownUntil) {
        const pack = this.packFor(site);
        if (this.agents.length + pack.length > 9) continue;
        const rand = mulberry32(hashStr(site.id) ^ 0x51ab);
        pack.forEach((member, i) => {
          const ang = (i / pack.length) * Math.PI * 2 + rand() * 0.8;
          const r = 3.5 + rand() * 4;
          this.spawnAt(member.kind,
            site.x + Math.sin(ang) * r, site.z + Math.cos(ang) * r,
            { siteId: site.id, role: member.role, homeX: site.x, homeZ: site.z });
        });
        state.spawned = true;
      }
    }
  }

  private manageHorror(dt: number): void {
    if (!this.night) {
      // Dawn: stalkers melt away.
      for (const a of [...this.agents]) {
        if (a.kind === 'horror') this.removeAgent(a);
      }
      this.horrorTimer = 14;
      return;
    }
    this.horrorTimer -= dt;
    if (this.horrorTimer > 0) return;
    this.horrorTimer = 55;
    const hero = this.hero;
    if (hero.state === 'sail' || hero.state === 'swim') return;
    for (let i = 0; i < 2; i++) {
      if (this.agents.length >= MAX_AGENTS) break;
      for (let attempt = 0; attempt < 8; attempt++) {
        const ang = Math.random() * Math.PI * 2;
        const r = 27 + Math.random() * 9;
        const x = clamp(hero.x + Math.sin(ang) * r, -330, 330);
        const z = clamp(hero.z + Math.cos(ang) * r, -330, 330);
        if (this.terrain.heightAt(x, z) < WATER_LEVEL + 0.3) continue;
        const nightKind: AgentKind = i === 1
          ? (Math.random() < 0.5 ? 'asymptote-stalker' : 'echo-mimic')
          : 'horror';
        const a = this.spawnAt(nightKind, x, z, { homeX: x, homeZ: z });
        if (a) {
          a.meter = 0.55; // they know where you are; you hear them first
          a.lastKnownX = hero.x; a.lastKnownZ = hero.z;
          this.hooks.onEvent('horror', x, z);
        }
        break;
      }
    }
  }

  private removeAgent(a: Agent): void {
    this.agents = this.agents.filter((o) => o !== a);
    this.group.remove(a.group);
    a.mixer?.stopAllAction();
    this.disposeLoose(a.group);
  }

  /** Despawn everything (teleport / encounter freeze reset). */
  clearAll(): void {
    for (const a of [...this.agents]) this.removeAgent(a);
    for (const state of this.siteState.values()) state.spawned = false;
  }

  dispose(): void {
    this.disposed = true;
    this.clearAll();
  }

  /** Dispose non-shared geometry/materials (GLB clones stay cached). */
  private disposeLoose(root: THREE.Object3D): void {
    const walk = (o: THREE.Object3D): void => {
      if (o.userData.shared) return; // cached GLB subtree: keep intact
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (o as THREE.Mesh).material as
        THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(mat) ? mat : mat ? [mat] : []) {
        const withMap = m as THREE.MeshBasicMaterial;
        if (withMap.map) withMap.map.dispose();
        m.dispose();
      }
      for (const child of o.children) walk(child);
    };
    walk(root);
  }
}
