/** Public engine contract. Game logic lives outside; engine only emits. */

export type StructureKind =
  | 'house' | 'campfire' | 'station' | 'fence' | 'chest'
  | 'museum' | 'gate';

export interface Placement {
  id: string;
  kind: StructureKind;
  x: number;
  z: number;
  rotationY?: number;
  scale?: number;
  /** Manifest key override (decor props); default structure-<kind>. */
  assetKey?: string;
}

export type CompanionState = 'follow' | 'sleep' | 'work';

/** POI kinds across first map, island and far continent. */
export type PoiKind = 'chest' | 'ruin' | 'shrine' | 'tower' | 'camp' | 'risk';

/** Where the hero currently is (sea = channel / deep water). */
export type WorldRegion = 'first-map' | 'island' | 'sea' | 'continent';

/**
 * Manifest alias hooks for POI rendering, in priority order. HARD RULE
 * (user): visible models are real downloaded assets, never hand-made;
 * the engine tries these GLB aliases first and only falls back to the
 * existing primitives when no asset exists (asset-less runtime). The
 * asset pack should supply env-shrine / env-tower / env-ruin / env-camp
 * (bridged to decor-* + poi-* below) and enemy-* for risk sites.
 */
export const POI_ASSET_KEYS: Record<PoiKind, readonly string[]> = {
  chest: ['poi-chest', 'structure-chest', 'decor-chest'],
  ruin: ['poi-ruin', 'decor-ruin-column', 'decor-ruin', 'decor-ruins', 'decor-arch', 'decor-fence-gate'],
  shrine: ['poi-shrine', 'decor-shrine', 'decor-altar', 'decor-statue', 'decor-crystal', 'decor-lantern'],
  tower: ['poi-tower', 'decor-tower-guard', 'decor-tower', 'decor-watchtower', 'decor-lighthouse'],
  camp: ['poi-camp', 'decor-tent', 'structure-campfire'],
  risk: ['poi-risk', 'enemy-monster', 'enemy-zombie', 'enemy-predator', 'enemy-giant', 'enemy-elf',
    'enemy-skeleton-warrior', 'enemy-skeleton-mage', 'enemy-skeleton-minion',
    'enemy-spider', 'enemy-snake'],
};

/** Per-Lesson-City themed dressing (downloaded GLBs, audit §4). */
export const CITY_DRESSING_KEYS: Record<string, readonly string[]> = {
  'power-plains': ['decor-windmill', 'decor-banner', 'decor-house-medieval'],
  'trig-district': ['decor-dock', 'decor-bridge', 'decor-watermill'],
  'explog-tower': ['decor-tower-guard', 'decor-banner', 'decor-torch', 'decor-watchtower'],
  'structure-forge': ['decor-bonfire', 'decor-workbench-anvil', 'decor-crate', 'decor-lantern-post'],
  'limit-gate': ['decor-ruin-arch', 'decor-lantern', 'decor-crypt', 'decor-tree-pine-orange'],
  'integral-vault': ['decor-temple', 'decor-shrine', 'decor-castle'],
};

/** District / continent dressing alias hooks (same GLB-first rule). */
export const DRESSING_ASSET_KEYS = {
  hut: ['district-hut', 'decor-hut', 'decor-house', 'decor-cabin', 'structure-house'],
  crystal: ['district-crystal', 'decor-crystal', 'decor-gem', 'poi-shrine', 'decor-shrine'],
  gate: ['district-gate', 'decor-castle-gate', 'structure-gate', 'decor-gate', 'decor-fence-gate'],
  continentTree: ['decor-kk-tree-bare-b', 'decor-kk-tree-bare-a', 'cactus', 'tree-dead', 'decor-cactus', 'decor-tree-dead', 'tree-3'],
  continentRock: ['decor-kk-rock-stack', 'decor-mk-rock-medium-3', 'decor-rock-tall', 'rock-1'],
} as const;

export interface CompanionSpec {
  id: string;
  /** Hex colour for the primitive creature / tint. */
  color: string;
  state: CompanionState;
  /** Manifest key for a GLB creature, e.g. "creature-ember-cub". */
  assetKey?: string;
  scale?: number;
  /** Emoji badge floated above the creature (stage / hybrid marker). */
  badge?: string;
}

export interface Proximity {
  districtId: string | null;
  poiId: string | null;
  poiKind: PoiKind | null;
  /** Owning district of the near POI ('continent' / 'island' possible). */
  poiDistrictId?: string | null;
}

export interface WorldStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  /** 0..1, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset. */
  timeOfDay: number;
  heroX: number;
  heroZ: number;
  heading: number;
  /** Resolution scale actually applied (dynamic, 0.55..1 of base DPR). */
  resolutionScale: number;
  /** GLB models actually swapped in (0 = primitive fallback world). */
  glbModels: number;
  stamina: number;
  sailing: boolean;
  /** Camera yaw (tutorial look beat + QA). */
  camYaw: number;
  /** Ground speed m/s (analog-speed QA). */
  speed: number;
  /** first-map / island / sea (channel or deep water) / continent. */
  region: WorldRegion;
  /** v2.4 locomotion state: idle|walk|run|crouch|slide|roll|jump|fall|
   * glide|climb|mantle|swim|dive|ride|sail|attack|death. */
  heroState: string;
  /** Unified hero stamina 0..1 (sprint/climb/swim-dive/glide/dodge). */
  heroStamina: number;
  /** Hero health 0..100 (enemy hits, fall damage, drowning). */
  heroHp: number;
  /** Highest living-enemy alert: 0 calm, 1 suspicious, 2 combat. */
  enemyAlert: number;
  /** Distance (m) to nearest living enemy agent, -1 when none active. */
  nearestEnemyDist: number;
  enemies: { x: number; z: number; alert: number }[];
  /** Territory verdict at hero position (v2.6 ring seal). */
  territory?: 'legal' | 'exempt' | 'denied';
}

import type { TerritoryCtx } from '../lib/rings';
export type { TerritoryCtx };

export interface WorldCallbacks {
  /** Territory wall denied a move/teleport (throttled by caller). */
  onTerritoryDenied?: () => void;
  /** Hero entered swim water: summoned companion auto-recalls. */
  onCompanionAutoRecall?: () => void;
  /** Companion fainted to capsule (v2.6 ethical failure). */
  onCompanionFaint?: () => void;
  onEnterDistrict?: (districtId: string) => void;
  onExitDistrict?: (districtId: string) => void;
  /** Fired by interact() / E key while near a POI. */
  onInteractPOI?: (poiId: string, kind: PoiKind, districtId: string) => void;
  /**
   * Fired (throttled) when the hero tries to cross the sea channel
   * eastward while the sea gate is closed; the ship turns back to the
   * west shore, nothing is lost. UI explains what unlocks the crossing.
   */
  onSeaGateDenied?: () => void;
  /** Fired by interact() / E key while near a district gate (no POI nearer). */
  onInteractDistrict?: (districtId: string) => void;
  onProximity?: (p: Proximity) => void;
  onStats?: (s: WorldStats) => void;
  /** Hero model settled (GLB installed or primitive fallback revealed).
   * The loading splash lifts on this — never before (AUDIT Bug 1). */
  onHeroReady?: (model: 'glb' | 'primitive') => void;
  /** Loading progress 0..1 (manifest -> hero). */
  onLoadProgress?: (fraction: number) => void;
  /**
   * Hero took damage (v2.4): hp after the hit, kind = enemy kind /
   * 'fall' / 'drown' / 'thief' (tile stolen, no hp loss) / 'death'.
   * UI drives the red vignette + hp bar from this.
   */
  onHeroHit?: (hp: number, kind: string) => void;
  /**
   * Living-enemy event (v2.4) at world x/z, for spatial audio/UI:
   * alert = pack entered combat, chase = pursuit started,
   * attack = telegraphed windup began, flee/stagger as named,
   * horror = night stalker spawned or lunged.
   */
  onEnemyEvent?: (
    kind: 'alert' | 'chase' | 'attack' | 'flee' | 'stagger' | 'horror',
    x: number, z: number,
  ) => void;
}

export interface WorldOptions extends WorldCallbacks {
  seed?: number;
  /** District ids rendered as mystery fog silhouettes. */
  lockedDistricts?: readonly string[];
  companions?: readonly CompanionSpec[];
  placements?: readonly Placement[];
  /** Start time 0..1 (default 0.36, morning). */
  timeOfDay?: number;
  /** Seconds per full day/night cycle (default 480). 0 freezes time. */
  dayLengthSec?: number;
  weather?: 'clear' | 'rain';
  /** Initial sea-gate state (default closed); see engine.setSeaGate. */
  seaGateOpen?: boolean;
  /** Localized Lesson City gate-sign labels by district id. */
  cityLabels?: Record<string, string>;
  /** Numbered Lesson City region markers (1..15 + main isle). */
  regionMarkers?: {
    n: number; x: number; z: number; radius: number;
    color: string; label: string;
  }[];
  /** Gate monument site in the southern sea. */
  gateSite?: { x: number; z: number };
  /** Manifest URL; default `${BASE_URL}assets3d/manifest.json`. */
  manifestUrl?: string;
  /** Continue spawn (persisted player position/heading). */
  spawn?: { x: number; z: number; heading: number };
  /** Territory law context, set BEFORE the first frame (v2.6). */
  territory?: TerritoryCtx;
  /** QA fixture only (worldtest sea/gate): bypass territory law.
   *  Never set in production builds (testMode is compiled out). */
  territoryBypass?: boolean;
  /** Settings: render quality tier + camera sensitivity multiplier. */
  quality?: 'auto' | 'performance' | 'quality';
  sensitivity?: number;
}

export interface AssetPart {
  entry: AssetEntry;
  offset: [number, number, number];
  rotationY?: number;
  /** Extra multiplier on the part's bbox-normalized scale. */
  scaleMul?: number;
}

export interface AssetEntry {
  url: string;
  scale?: number;
  rotationY?: number;
  yOffset?: number;
  /** Model-space point placed at the holder origin: [centerX, minY, centerZ]. */
  center?: [number, number, number];
  /** Hover height above ground for flying creatures. */
  hover?: number;
  /** Composite structure assembled from several GLBs (house, gate...). */
  parts?: AssetPart[];
  id?: string;
  title?: string;
  author?: string;
  license?: string;
  animations?: string[];
}

export type AssetManifest = Record<string, AssetEntry>;

// ---------------------------------------------------------------------------
// Real manifest bridge (public/assets3d/manifest.json, v2.0 CC0 pack).
// Shape: { assets: [ { id, file, category, title, author, license,
//          animations, bbox: { min, max, size }, ... } ] }
// Packs author at wildly different scales (Kenney survival props ~0.25u,
// fantasy-town walls ~1u, Quaternius creatures ~2-4u), so every entry is
// normalized from its bbox to a target height in world metres, with a
// footprint cap for wide-winged creatures. Animation names keep the
// author prefix ("CharacterArmature|Idle"); assets.pickClip matches by
// exact suffix. Legacy table/flat shapes still parse (unit-tested), and
// anything malformed yields {} — the world must work asset-less.
// ---------------------------------------------------------------------------

/** Target world height (m) per manifest asset id. */
const TARGET_HEIGHT: Record<string, number> = {
  'hero-hooded-adventurer': 2.05, 'hero-rogue-hooded': 2.05,
  'creature-fox': 1.0, 'creature-dragon': 1.5, 'creature-ghost': 1.5,
  'creature-mushroom-king': 1.7, 'creature-cactoro': 1.5,
  'creature-yeti': 1.6, 'creature-frog': 1.2, 'creature-dino': 1.6,
  'creature-green-blob': 1.0, 'creature-mushnub': 1.1,
  'creature-armabee': 1.1, 'creature-goleling': 1.3,
  'env-tree-default': 5.6, 'env-tree-oak': 5.0, 'env-tree-pine-tall': 6.2,
  'env-tree-palm': 5.2, 'env-bush': 0.9, 'env-mushroom-group': 0.7,
  'env-flower-red': 0.55, 'env-grass-large': 0.7, 'env-rock-large': 1.1,
  'env-rock-tall': 1.6, 'env-campfire-pit': 0.55, 'env-chest': 1.0,
  'env-fence': 1.35, 'env-fence-doorway': 1.35, 'env-workbench': 1.05,
  'env-workbench-anvil': 1.1, 'env-tent': 1.9, 'env-barrel': 1.0,
  'env-crate': 0.95, 'env-resource-wood': 0.35, 'env-resource-stone': 0.55,
  'env-signpost': 1.7, 'env-house-wall-door': 2.2,
  'env-house-wall-window': 2.2, 'env-house-wall-wood': 2.2,
  'env-roof-gable': 2.0, 'env-roof': 1.9, 'env-fence-gate': 2.4,
  'env-market-stall': 2.6, 'env-lantern': 2.4, 'env-cart': 1.25,
  // v2.1 pack (docs/ASSET_AUDIT_v21.md §3 target heights, all 32 ids).
  'enemy-zombie': 1.8, 'enemy-predator': 1.0, 'enemy-monster': 2.2,
  'enemy-giant': 3.4, 'enemy-elf': 1.8,
  'mount-horse': 1.8, 'vehicle-glider': 0.9, 'vehicle-raft': 0.8,
  'vehicle-sailboat': 2.8, 'vehicle-ship': 6.5,
  'cosmetic-wizard-hat': 0.55,
  'env-hut': 3.2, 'env-ruin-column': 3.6, 'env-ruin-arch': 3.8,
  'env-shrine': 1.6, 'env-tower-guard': 6.5, 'env-castle-gate': 3.4,
  'env-crystal': 2.6, 'env-cloud': 9.9, 'env-dock': 2.9,
  'env-bridge': 2.6, 'env-cactus': 1.6, 'env-tree-dead': 5.5,
  'env-tree-pine-snow': 6.0, 'env-grave': 1.1, 'env-banner': 3.4,
  'env-windmill': 7.5, 'env-temple': 9.0, 'env-mountain': 7.0,
  'env-torch': 1.8, 'env-bonfire': 0.5, 'env-shipwreck': 10.3,
  // v2.2 KayKit Forest + Quaternius MegaKit (docs/ASSET_AUDIT_v22.md).
  'env-kk-tree-round-a': 5.6, 'env-kk-tree-round-b': 6.2,
  'env-kk-tree-cube-a': 5.8, 'env-kk-tree-cube-b': 6.6, 'env-kk-tree-cube-c': 7.4,
  'env-kk-tree-umbrella-a': 4.6, 'env-kk-tree-umbrella-b': 5.4,
  'env-kk-tree-pine-a': 6.4, 'env-kk-tree-pine-b': 7.6,
  'env-kk-tree-bare-a': 4.4, 'env-kk-tree-bare-b': 6.4,
  'env-kk-bush-round': 1.15, 'env-kk-bush-disc': 0.8, 'env-kk-bush-hedge': 0.95,
  'env-kk-bush-small': 0.55, 'env-kk-rock-round': 2.6, 'env-kk-rock-block': 2.2,
  'env-kk-rock-stack': 3.0, 'env-kk-rock-small': 0.95, 'env-kk-grass-tuft': 0.62,
  'env-mk-tree-common-1': 8.6, 'env-mk-tree-common-3': 9.6, 'env-mk-tree-common-5': 8.4,
  'env-mk-tree-pine-1': 9.2, 'env-mk-tree-pine-5': 10.4, 'env-mk-tree-dead-2': 9.8,
  'env-mk-bush-common': 1.25, 'env-mk-bush-flowers': 1.25, 'env-mk-fern': 1.1,
  'env-mk-flower-group-3': 0.85, 'env-mk-flower-group-4': 0.95,
  'env-mk-grass-tall': 0.8, 'env-mk-grass-wispy': 0.75,
  'env-mk-mushroom-common': 0.55, 'env-mk-rock-medium-1': 1.7,
  'env-mk-rock-medium-2': 1.5, 'env-mk-rock-medium-3': 1.8,
  'env-mk-plant-big': 2.2, 'env-mk-clover': 0.6,
  // v2.3 pack (docs/ASSET_AUDIT_v23.md): skeletons/spider/snake,
  // Vuena companions, sea creatures, landmarks, challenge props.
  // Companion targets match the 0.46 companion shrink in-engine.
  'enemy-skeleton-warrior': 2.35, 'enemy-skeleton-mage': 2.15,
  'enemy-skeleton-minion': 1.85, 'enemy-spider': 1.15,
  'enemy-snake': 1.6,
  'creature-cat': 1.5, 'creature-owl': 1.45, 'creature-pig': 1.5,
  'creature-fish-1': 0.55, 'creature-fish-2': 0.5,
  'creature-fish-3': 0.45, 'creature-shark': 1.7,
  'creature-dolphin': 1.4, 'creature-whale': 3.4,
  'env-castle': 10.5, 'env-watermill': 4.6, 'env-house-medieval': 3.4,
  'env-crypt': 4.2, 'env-jack-o-lantern': 0.85,
  'env-lantern-post': 3.1, 'env-tree-pine-orange': 6.4,
  'env-snowman': 1.9, 'env-hot-air-balloon': 13,
  'prop-chest-gold': 1.05, 'prop-coin-stack': 0.8, 'prop-coin': 0.32,
  'prop-key': 0.55, 'prop-sword-shield-gold': 1.5,
  'prop-banner-red': 3.0, 'prop-flag-red': 2.6, 'prop-flag-blue': 2.6,
  'prop-flag-green': 2.6, 'prop-flag-yellow': 2.6,
  'prop-finish-sign': 3.6, 'prop-star': 0.85, 'prop-present': 0.7,
  'prop-sword': 1.35, 'prop-shield': 1.0, 'prop-staff': 1.9,
  'prop-map': 0.5, 'prop-journal': 0.6, 'prop-pickaxe': 1.1,
  'prop-magnifying-glass': 0.7, 'prop-gold-nuggets': 0.55,
  'prop-fishing-rod': 1.9, 'prop-lure': 0.45,
  'prop-bucket-of-fish': 0.75, 'prop-race-flag': 3.2,
  'prop-trophy': 0.9,
  // Legacy/synthetic-pack ids (unit tests, older packs).
  'env-altar': 1.6, 'env-statue': 3.0, 'env-tower': 6.5,
  'env-watchtower': 6.0, 'env-lighthouse': 7.0, 'env-ruin': 3.2,
  'env-ruins': 3.2, 'env-arch': 3.4, 'env-camp': 2.2,
  'env-cabin': 2.8, 'env-house': 3.2, 'env-gem': 1.8,
  'env-dead-tree': 4.6, 'env-palm': 5.2, 'env-boulder': 1.6,
};
/** Authored root sits above bbox min (roots below ground): sink back. */
const Y_OFFSET: Record<string, number> = Object.fromEntries(
  ['env-kk-tree-round-a','env-kk-tree-round-b','env-kk-tree-cube-a',
   'env-kk-tree-cube-b','env-kk-tree-cube-c','env-kk-tree-umbrella-a',
   'env-kk-tree-umbrella-b','env-kk-tree-pine-a','env-kk-tree-pine-b',
   'env-kk-tree-bare-a','env-kk-tree-bare-b','env-mk-tree-common-1',
   'env-mk-tree-common-3','env-mk-tree-common-5','env-mk-tree-pine-1',
   'env-mk-tree-pine-5','env-mk-tree-dead-2'].map((id) => [id, -0.34]));
/** Wide creatures (wings/arms) are capped by footprint, not height. */
const FOOTPRINT_CAP = 2.4;

/**
 * Species/hybrid -> creature GLB. Six family species + four hybrids use
 * ten of the twelve creatures; green-blob + mushnub are the wild
 * starters that keep day one alive before the first capture.
 */
export const CREATURE_ASSET: Record<string, string> = {
  'ember-cub': 'creature-fox',
  'wave-serpent': 'creature-dragon',
  'crystal-owl': 'creature-owl',
  'forge-boar': 'creature-pig',
  'mist-lynx': 'creature-cat',
  'amber-turtle': 'creature-frog',
  'storm-serpent': 'creature-dino',
  'forge-phoenix': 'creature-cactoro',
  'vault-leviathan': 'creature-mushroom-king',
  'gate-keeper': 'creature-yeti',
  'wild-blob': 'creature-green-blob',
  'wild-mushnub': 'creature-mushnub',
};

interface RawAsset {
  id: string; file: string; title?: string; author?: string;
  license?: string; animations?: string[];
  bbox?: { min: number[]; max: number[]; size: number[] };
}

function entryFromRaw(raw: RawAsset, dir: string): AssetEntry {
  const size = raw.bbox?.size ?? [1, 1, 1];
  const min = raw.bbox?.min ?? [0, 0, 0];
  const max = raw.bbox?.max ?? [size[0] ?? 1, size[1] ?? 1, size[2] ?? 1];
  const target = TARGET_HEIGHT[raw.id] ?? 1.2;
  let scale = target / Math.max(0.01, size[1] ?? 1);
  const footprint = Math.max(size[0] ?? 0, size[2] ?? 0) * scale;
  const seaCreature = /^creature-(fish-|shark|dolphin|whale)/.test(raw.id);
  if ((raw.id.startsWith('creature-') || raw.id.startsWith('enemy-'))
      && !seaCreature && footprint > FOOTPRINT_CAP) {
    scale *= FOOTPRINT_CAP / footprint;
  }
  const flying = raw.id === 'creature-owl' || (raw.animations ?? []).some(
    (a) => a.toLowerCase().endsWith('flying_idle'));
  return {
    url: dir + raw.file,
    scale,
    center: [
      ((min[0] ?? 0) + (max[0] ?? 0)) / 2,
      min[1] ?? 0,
      ((min[2] ?? 0) + (max[2] ?? 0)) / 2,
    ],
    ...(flying ? { hover: 0.55 } : {}),
    ...(Y_OFFSET[raw.id] ? { yOffset: Y_OFFSET[raw.id] } : {}),
    id: raw.id,
    ...(raw.title ? { title: raw.title } : {}),
    ...(raw.author ? { author: raw.author } : {}),
    ...(raw.license ? { license: raw.license } : {}),
    ...(raw.animations ? { animations: raw.animations } : {}),
  };
}

function composite(
  id: string, parts: AssetPart[],
): AssetEntry {
  return { url: `composite:${id}`, parts, id };
}

function bridgeRealManifest(
  list: unknown[], manifestUrl: string,
): AssetManifest {
  const dir = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);
  const out: AssetManifest = {};
  const byId = new Map<string, AssetEntry>();
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as RawAsset;
    if (typeof raw.id !== 'string' || typeof raw.file !== 'string') continue;
    // v2.3 icons (.png) and sounds (.ogg) live in the same manifest
    // for credits/audit; they are not GLBs and must never reach the
    // model loader.
    if (!raw.file.endsWith('.glb')) continue;
    const entry = entryFromRaw(raw, dir);
    byId.set(raw.id, entry);
    out[raw.id] = entry;
  }
  const get = (id: string): AssetEntry | undefined => byId.get(id);
  const alias = (key: string, id: string) => {
    const e = get(id);
    if (e) out[key] = e;
  };
  const part = (
    id: string, offset: [number, number, number],
    rotationY = 0, scaleMul = 1,
  ): AssetPart | null => {
    const entry = get(id);
    return entry ? { entry, offset, rotationY, scaleMul } : null;
  };
  const parts = (...ps: (AssetPart | null)[]): AssetPart[] =>
    ps.filter((p): p is AssetPart => p !== null);

  if (!get('hero-rogue-hooded')) alias('hero', 'hero-hooded-adventurer');
  else alias('hero', 'hero-rogue-hooded');
  alias('creature', 'creature-green-blob');
  for (const [species, assetId] of Object.entries(CREATURE_ASSET)) {
    alias(`creature-${species}`, assetId);
  }
  // Scatter variants (engine splits instance matrices across them).
  // v2.2 scatter: KayKit Forest variants first (fuller canopies),
  // Kenney ids remain as fallback if the new pack is absent.
  const treeIds = ['env-kk-tree-cube-a','env-kk-tree-round-a','env-kk-tree-pine-a',
    'env-kk-tree-cube-b','env-kk-tree-umbrella-a','env-kk-tree-round-b',
    'env-kk-tree-pine-b','env-kk-tree-cube-c'];
  alias('tree', treeIds[0] as string);
  treeIds.forEach((id, i) => alias(`tree-${i}`, id));
  if (!get(treeIds[0] as string)) {
    alias('tree', 'env-tree-default'); alias('tree-0', 'env-tree-default');
    alias('tree-1', 'env-tree-oak'); alias('tree-2', 'env-tree-pine-tall');
    alias('tree-3', 'env-tree-palm');
  }
  alias('megatree-0', 'env-mk-tree-common-5');
  alias('megatree-1', 'env-mk-tree-pine-5');
  alias('megatree-2', 'env-mk-tree-common-3');
  alias('megatree-3', 'env-mk-tree-pine-1');
  alias('rock', 'env-kk-rock-small');
  alias('rock-0', 'env-kk-rock-small');
  alias('rock-1', 'env-mk-rock-medium-2');
  alias('rock-2', 'env-mk-rock-medium-1');
  alias('rock-3', 'env-kk-rock-block');
  if (!get('env-kk-rock-small')) {
    alias('rock', 'env-rock-large'); alias('rock-0', 'env-rock-large');
    alias('rock-1', 'env-rock-tall');
  }
  alias('bush', 'env-kk-bush-round');
  alias('bush-1', 'env-kk-bush-disc');
  alias('bush-2', 'env-kk-bush-hedge');
  if (!get('env-kk-bush-round')) alias('bush', 'env-bush');
  alias('mushroom', 'env-mk-mushroom-common');
  if (!get('env-mk-mushroom-common')) alias('mushroom', 'env-mushroom-group');
  alias('grass', 'env-kk-grass-tuft');
  if (!get('env-kk-grass-tuft')) alias('grass', 'env-grass-large');
  alias('clover', 'env-mk-clover');
  const flower = get('env-flower-red');
  // Primitive flower matrices sit +0.42 up (sphere on a stem); ground it.
  if (flower) out.flower = { ...flower, yOffset: -0.42 };
  // Decor props by short name: decor-barrel, decor-tent, ...
  for (const [id, entry] of byId) {
    if (id.startsWith('env-')) out[`decor-${id.slice(4)}`] = entry;
    if (id.startsWith('prop-')) out[`decor-${id.slice(5)}`] = entry;
  }

  // POI hooks: poi-<kind> resolves to the pack's env/enemy model so the
  // engine renders real GLBs; missing ids simply leave the hook unset.
  alias('poi-chest', 'env-chest');
  // Ruin/camp are composites of downloaded pieces (audit §7.1) unless
  // a pack ships a single env-ruin/env-camp model.
  if (get('env-ruin')) alias('poi-ruin', 'env-ruin');
  else {
    const ruinParts = parts(
      part('env-ruin-column', [-1.7, 0, 0], 0.15),
      part('env-ruin-column', [1.7, 0, 0.3], -0.1, 0.72),
      part('env-ruin-arch', [0, 0, -1.2], 0),
      part('env-crystal', [0.4, 0, 1.1], 0.4, 0.55),
      part('env-torch', [-2.4, 0, 1.2], 0),
    );
    if (ruinParts.length) out['poi-ruin'] = composite('poi-ruin', ruinParts);
  }
  alias('poi-shrine', 'env-shrine');
  if (get('env-tower-guard')) alias('poi-tower', 'env-tower-guard');
  else alias('poi-tower', 'env-tower');
  if (get('env-camp')) alias('poi-camp', 'env-camp');
  else {
    const campParts = parts(
      part('env-tent', [-1.4, 0, -0.6], 0.5),
      part('env-bonfire', [0.9, 0, 0.6], 0),
      part('env-crate', [2.0, 0, -0.7], 0.4),
      part('env-banner', [-2.6, 0, 1.0], -0.3),
    );
    if (campParts.length) out['poi-camp'] = composite('poi-camp', campParts);
  }
  for (const enemy of ['enemy-monster', 'enemy-zombie', 'enemy-predator',
    'enemy-giant', 'enemy-elf', 'enemy-skeleton-warrior',
    'enemy-skeleton-mage', 'enemy-skeleton-minion', 'enemy-spider',
    'enemy-snake']) {
    if (get(enemy) && !out['poi-risk']) out['poi-risk'] = get(enemy) as AssetEntry;
  }
  // v2.1 mount / vehicle / cosmetic / scatter / district aliases (§7.1).
  alias('mount-pony', 'mount-horse');
  alias('ship-raft', 'vehicle-raft');
  alias('ship-sailboat', 'vehicle-sailboat');
  alias('ship-galleon', 'vehicle-ship');
  alias('cosmetic-hat', 'cosmetic-wizard-hat');
  alias('tree-snow', 'env-tree-pine-snow');
  alias('tree-dead', 'env-tree-dead');
  alias('cactus', 'env-cactus');
  alias('cloud', 'env-cloud');
  alias('district-hut', 'env-hut');
  alias('district-crystal', 'env-crystal');
  if (get('env-castle-gate')) {
    const gateParts = parts(
      part('env-castle-gate', [0, 0, 0], 0),
      part('env-ruin-column', [-4.9, 0, 0.4], 0.1, 0.9),
      part('env-ruin-column', [4.9, 0, 0.4], -0.1, 0.9),
      part('env-banner', [-3.4, 0, 1.0], 0.2, 0.9),
      part('env-banner', [3.4, 0, 1.0], -0.2, 0.9),
    );
    if (gateParts.length) {
      out['district-gate'] = composite('district-gate', gateParts);
    }
  }
  alias('structure-campfire', 'env-campfire-pit');
  alias('structure-chest', 'env-chest');
  alias('structure-fence', 'env-fence');
  out['structure-station'] = composite('station', parts(
    part('env-workbench', [0, 0, 0]),
    part('env-workbench-anvil', [1.2, 0, 0.25], -0.5),
    part('env-resource-wood', [-1.15, 0, 0.55], 0.4),
  ));
  // House: 4.4m square of 2.2m wall segments + gable roof.
  const W = 2.2; // wall segment width after normalization
  const wall = (
    id: string, x: number, z: number, rot: number,
  ) => part(id, [x, 0, z], rot);
  out['structure-house'] = composite('house', parts(
    wall('env-house-wall-door', -W / 2, W, Math.PI / 2),
    wall('env-house-wall-window', W / 2, W, Math.PI / 2),
    wall('env-house-wall-wood', -W / 2, -W, Math.PI / 2),
    wall('env-house-wall-window', W / 2, -W, Math.PI / 2),
    wall('env-house-wall-window', -W, -W / 2, 0),
    wall('env-house-wall-wood', -W, W / 2, 0),
    wall('env-house-wall-wood', W, -W / 2, 0),
    wall('env-house-wall-window', W, W / 2, 0),
    part('env-roof-gable', [0, W, 0], 0, 2.15),
    part('env-lantern', [W + 0.55, 0, W + 0.55]),
  ));
  // Museum: market-stall pavilion scaled up, lanterns + stored rules.
  out['structure-museum'] = composite('museum', parts(
    part('env-market-stall', [0, 0, 0], 0, 1.7),
    part('env-lantern', [-2.5, 0, 2.2]),
    part('env-lantern', [2.5, 0, 2.2]),
    part('env-crate', [-2.1, 0, -0.6], 0.4),
    part('env-barrel', [2.1, 0, -0.6]),
    part('env-signpost', [0, 0, 2.9], 0.2),
  ));
  // Knowledge gate: tall fence-gate turned across the path + lanterns.
  out['structure-gate'] = composite('gate', parts(
    part('env-fence-gate', [0, 0, 0], Math.PI / 2),
    part('env-fence-doorway', [-3.6, 0, 0], 0, 1.6),
    part('env-fence-doorway', [3.6, 0, 0], 0, 1.6),
    part('env-lantern', [-2.6, 0, 0.9]),
    part('env-lantern', [2.6, 0, 0.9]),
  ));
  return out;
}

/**
 * Normalize a manifest of any known shape:
 *   real v2.0: { "assets": [ { "id": ..., "file": ..., "bbox": ... } ] }
 *   legacy:    { "assets": { "hero": { "url": "hero.glb", "scale": 1 } } }
 *              { "hero": "hero.glb" }
 * Relative urls resolve against the manifest's own directory.
 * Returns {} for anything malformed — the world must work asset-less.
 */
export function parseManifest(raw: unknown, manifestUrl: string): AssetManifest {
  if (!raw || typeof raw !== 'object') return {};
  const root = raw as Record<string, unknown>;
  if (Array.isArray(root.assets)) {
    return bridgeRealManifest(root.assets, manifestUrl);
  }
  const table = (root.assets && typeof root.assets === 'object'
    ? root.assets : root) as Record<string, unknown>;
  const dir = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);
  const out: AssetManifest = {};
  for (const [key, value] of Object.entries(table)) {
    let entry: AssetEntry | null = null;
    if (typeof value === 'string' && value) {
      entry = { url: value };
    } else if (value && typeof value === 'object') {
      const v = value as Record<string, unknown>;
      const url = typeof v.url === 'string' ? v.url
        : typeof v.path === 'string' ? v.path
        : typeof v.file === 'string' ? v.file : '';
      if (url) {
        entry = { url };
        if (typeof v.scale === 'number' && v.scale > 0) entry.scale = v.scale;
        if (typeof v.rotationY === 'number') entry.rotationY = v.rotationY;
        if (typeof v.yOffset === 'number') entry.yOffset = v.yOffset;
      }
    }
    if (entry) {
      if (!/^(https?:)?\/\//.test(entry.url) && !entry.url.startsWith('/')) {
        entry.url = dir + entry.url;
      }
      out[key] = entry;
    }
  }
  return out;
}
