export { WorldEngine } from './engine';
export { SimplexNoise, mulberry32 } from './noise';
export {
  TerrainField, buildLayout, classifyBiome, BIOME_COLORS,
  WATER_LEVEL, WORLD_HALF, WORLD_SEED,
  type Biome, type DistrictSite, type PoiSite, type WorldLayout,
} from './terrain';
export { parseManifest } from './types';
export type {
  AssetEntry, AssetManifest, CompanionSpec, CompanionState, Placement,
  Proximity, StructureKind, WorldCallbacks, WorldOptions, WorldStats,
} from './types';
