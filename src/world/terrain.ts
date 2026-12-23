/**
 * Pure world geography: seeded heightfield, moisture, biomes, district
 * + POI layout. No Three.js import — fully unit-testable, and the single
 * height function shared by terrain mesh, hero, scatter and placements
 * (research transfer: Stillwater's shared height function).
 *
 * Geography (v2.1 expansion, user demand: first map VERY diverse, very
 * very very large, full of exploration and risks + a sea crossing to a
 * far continent):
 *   - Playable square 680x680m (WORLD_HALF=340, ~2.6x the v2.0 area).
 *   - Main landmass west/centre: base at origin, six districts on a
 *     jittered ring ~190-250m out (stable loci), 40 first-map POIs.
 *   - Deep SEA CHANNEL on the east, x in [205,245], full z range.
 *   - FAR CONTINENT x>245: raised, drier land (distinct biome tint),
 *     camp pads + its own POIs (districtId 'continent') where the exam
 *     enemy groups live (logic/UI outside the engine).
 *   - Mystery island in a southern bay: a small boat hop, reachable
 *     with any boat long before the continent crossing opens.
 * Perf honesty (Galaxy M12 budget): area grows 2.6x but scatter counts
 * in the engine grow only ~1.4x (density lower far out) and stay
 * instanced; terrain mesh segments 116 -> 148 (one draw call); fog
 * unchanged, so per-frame cost is ~flat. See engine.ts.
 */
import { DISTRICTS } from '../lib/rules';
import { SimplexNoise, clamp, lerp, mulberry32, smoothstep } from './noise';
import type { PoiKind } from './types';

export const WORLD_SEED = 20261222;
/** Playable square is [-WORLD_HALF, WORLD_HALF] on both axes (metres). */
export const WORLD_HALF = 340;
export const WATER_LEVEL = 0.35;
/** Gradient magnitude above which walking uphill is blocked -> climb. */
export const CLIMB_GRADIENT = 0.62;

/** Deep sea channel separating the first map from the far continent. */
export const SEA_CHANNEL = { x0: 205, x1: 245 } as const;
/** Far continent centre + nominal radius (land runs x>245 to the edge). */
export const CONTINENT = { x: 293, z: 0, radius: 46 } as const;
/** Mystery island in the southern bay — small boat hop, any boat. */
export const ISLAND = { x: 128, z: 238, radius: 15 } as const;
/** Southern bay carved into the main landmass around the island. */
const BAY = { x: 128, z: 258, rx: 98, rz: 88 } as const;

export type Biome =
  | 'deep-water' | 'beach' | 'meadow' | 'forest' | 'dry-grass' | 'rock' | 'snow';

export const BIOME_COLORS: Record<Biome, string> = {
  'deep-water': '#1d5f7a',
  beach: '#e8d29a',
  meadow: '#58b368',
  forest: '#2e7d4f',
  'dry-grass': '#c2b280',
  rock: '#8d8d99',
  snow: '#f4f7fb',
};

/**
 * Classify a point. Height in metres, moisture in [0,1], slope in [0,1]
 * (0 flat, 1 vertical). Order matters: water and shore first, then
 * altitude bands, moisture splits the temperate band.
 */
export function classifyBiome(height: number, moisture: number, slope: number): Biome {
  if (height < WATER_LEVEL - 0.55) return 'deep-water';
  if (height < WATER_LEVEL + 0.45) return 'beach';
  if (height > 13.5) return 'snow';
  if (slope > 0.62 || height > 10.5) return 'rock';
  if (moisture > 0.58) return 'forest';
  if (moisture < 0.34) return 'dry-grass';
  return 'meadow';
}

export interface DistrictSite {
  id: string;
  x: number;
  z: number;
  /** Flattened pad radius (gate plaza). */
  radius: number;
  color: string;
  icon: string;
}

export interface PoiSite {
  id: string;
  kind: PoiKind;
  x: number;
  z: number;
  /**
   * Owning district id (nearest) for quest wiring outside the engine;
   * 'continent' for far-continent POIs, 'island' for the mystery island.
   */
  districtId: string;
}

export interface WorldLayout {
  seed: number;
  base: { x: number; z: number; radius: number };
  districts: DistrictSite[];
  /** ALL POIs: first map + island + continent (see continentPois). */
  pois: PoiSite[];
  /** Subset of pois with districtId 'continent' (same objects). */
  continentPois: PoiSite[];
  /** Mystery island in the southern bay — reachable only by boat. */
  island: { x: number; z: number; radius: number };
  /** Deep sea channel on the east, full z range. */
  seaChannel: { x0: number; x1: number };
  /** Far continent centre + nominal radius (land x>seaChannel.x1). */
  continent: { x: number; z: number; radius: number };
}

/** True inside the carved southern bay ellipse (open water, sans island). */
function insideBay(x: number, z: number, margin = 0): boolean {
  const dx = (x - BAY.x) / (BAY.rx + margin);
  const dz = (z - BAY.z) / (BAY.rz + margin);
  return dx * dx + dz * dz < 1;
}

/**
 * Deterministic layout: base at origin, six topic districts on a jittered
 * ring ~190-250m out across the 680x680m first map (east districts are
 * pulled west of the sea channel), 40 first-map POIs (4 per district +
 * 16 wild), 1 island shrine, 8 continent POIs. Same seed = same world,
 * every session (memory-palace stable loci).
 */
export function buildLayout(seed = WORLD_SEED): WorldLayout {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const districts: DistrictSite[] = DISTRICTS.map((d, i) => {
    const angle = (i / DISTRICTS.length) * Math.PI * 2 - Math.PI / 2
      + (rand() - 0.5) * 0.22;
    const dist = 190 + rand() * 60;
    return {
      id: d.id,
      // East districts stay on the main landmass, west of the channel.
      x: Math.min(Math.cos(angle) * dist, 172),
      z: Math.sin(angle) * dist,
      radius: 15,
      color: d.color,
      icon: d.icon,
    };
  });

  const pois: PoiSite[] = [];
  const island = { ...ISLAND };
  /** Geometric legality for a first-map POI (height pads do the rest). */
  const firstMapSpot = (x: number, z: number): boolean =>
    x <= SEA_CHANNEL.x0 - 19 && x >= -WORLD_HALF + 14
    && Math.abs(z) <= WORLD_HALF - 14
    && Math.hypot(x, z) <= 302
    && Math.hypot(x, z) >= 34 // clear of the base plaza
    && !insideBay(x, z, 6)
    && Math.hypot(x - island.x, z - island.z) > island.radius + 26
    && districts.every((d) => Math.hypot(x - d.x, z - d.z) >= 24)
    && pois.every((p) => Math.hypot(x - p.x, z - p.z) >= 20);

  // Four POIs per district, kinds rotated so every district offers a
  // reward, a lore site, a shrine and a risk (dangerous encounter site).
  const districtKinds: PoiKind[] = ['chest', 'ruin', 'shrine', 'risk'];
  districts.forEach((d, di) => {
    districtKinds.forEach((_, ki) => {
      const kind = districtKinds[(ki + di) % districtKinds.length] as PoiKind;
      for (let attempt = 0; attempt < 60; attempt++) {
        const angle = rand() * Math.PI * 2;
        const dist = 36 + rand() * 46;
        const x = d.x + Math.cos(angle) * dist;
        const z = d.z + Math.sin(angle) * dist;
        if (!firstMapSpot(x, z) && attempt < 59) continue;
        pois.push({
          id: `${d.id}-${kind}`,
          kind,
          x: clamp(x, -WORLD_HALF + 14, SEA_CHANNEL.x0 - 19),
          z: clamp(z, -WORLD_HALF + 14, WORLD_HALF - 14),
          districtId: d.id,
        });
        break;
      }
    });
  });

  // Sixteen wild POIs scattered over the whole first map: towers and
  // camps as exploration anchors, more chests/shrines/ruins/risks.
  const wildKinds: PoiKind[] = [
    'tower', 'camp', 'chest', 'risk', 'shrine', 'ruin',
    'tower', 'camp', 'risk', 'chest', 'shrine', 'tower',
    'camp', 'ruin', 'risk', 'chest',
  ];
  wildKinds.forEach((kind, i) => {
    for (let attempt = 0; attempt < 120; attempt++) {
      const angle = rand() * Math.PI * 2;
      const dist = 58 + rand() * 238;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      if (!firstMapSpot(x, z) && attempt < 119) continue;
      const nearest = districts.reduce((best, d) =>
        Math.hypot(x - d.x, z - d.z) < Math.hypot(x - best.x, z - best.z)
          ? d : best);
      pois.push({
        id: `wild-${kind}-${i}`,
        kind,
        x: clamp(x, -WORLD_HALF + 14, SEA_CHANNEL.x0 - 19),
        z: clamp(z, -WORLD_HALF + 14, WORLD_HALF - 14),
        districtId: nearest.id,
      });
      break;
    }
  });

  // Island shrine: the boat-hop reward, interactable like any POI.
  pois.push({
    id: 'island-shrine', kind: 'shrine',
    x: island.x, z: island.z - 4, districtId: 'island',
  });

  // Far continent: enemy camps + risk zones + exploration anchors,
  // jittered around fixed loci spanning the continent north to south.
  const continentLoci: { kind: PoiKind; x: number; z: number }[] = [
    { kind: 'camp', x: 272, z: -196 },
    { kind: 'risk', x: 306, z: -128 },
    { kind: 'tower', x: 284, z: -62 },
    { kind: 'camp', x: 268, z: 6 },
    { kind: 'shrine', x: 310, z: 58 },
    { kind: 'risk', x: 282, z: 124 },
    { kind: 'chest', x: 312, z: 178 },
    { kind: 'camp', x: 274, z: 232 },
  ];
  const continentPois: PoiSite[] = continentLoci.map((l, i) => {
    const poi: PoiSite = {
      id: `continent-${l.kind}-${i}`,
      kind: l.kind,
      x: clamp(l.x + (rand() - 0.5) * 14, SEA_CHANNEL.x1 + 17, WORLD_HALF - 14),
      z: clamp(l.z + (rand() - 0.5) * 18, -WORLD_HALF + 20, WORLD_HALF - 20),
      districtId: 'continent',
    };
    pois.push(poi);
    return poi;
  });

  return {
    seed,
    base: { x: 0, z: 0, radius: 15 },
    districts,
    pois,
    continentPois,
    island,
    seaChannel: { ...SEA_CHANNEL },
    continent: { ...CONTINENT },
  };
}

interface Pad { x: number; z: number; radius: number; height: number }

export class TerrainField {
  readonly layout: WorldLayout;
  private readonly heightNoise: SimplexNoise;
  private readonly moistureNoise: SimplexNoise;
  private readonly pads: Pad[];

  constructor(seed = WORLD_SEED) {
    this.layout = buildLayout(seed);
    this.heightNoise = new SimplexNoise(seed);
    this.moistureNoise = new SimplexNoise(seed ^ 0x51ab3);
    const raw = (x: number, z: number) => this.rawHeight(x, z);
    this.pads = [
      { ...this.layout.base, height: Math.max(raw(0, 0), WATER_LEVEL + 1.6) },
      ...this.layout.districts.map((d) => ({
        x: d.x, z: d.z, radius: d.radius,
        height: Math.max(raw(d.x, d.z), WATER_LEVEL + 1.4),
      })),
      // POI pads: every site stands on walkable ground (continent camps
      // get a wider plaza); the island shrine sits on the island flat.
      ...this.layout.pois
        .filter((p) => p.districtId !== 'island')
        .map((p) => ({
          x: p.x, z: p.z,
          radius: p.kind === 'camp' ? 11 : 6,
          height: Math.max(raw(p.x, p.z), WATER_LEVEL + 1.25),
        })),
    ];
  }

  private rawHeight(x: number, z: number): number {
    const n = this.heightNoise;
    const rolling = n.fbm(x * 0.0062, z * 0.0062, 4) * 7.5;
    const hills = Math.max(0, n.fbm(x * 0.0023 + 40, z * 0.0023 - 25, 3)) ** 2 * 26;
    let h = 2.6 + rolling + hills;
    // Far continent: raised plateau east of the channel (distinct land).
    const continentT = smoothstep(SEA_CHANNEL.x1, SEA_CHANNEL.x1 + 24, x);
    if (continentT > 0) {
      h = lerp(h, Math.max(h, 3.4 + rolling * 0.55 + hills * 0.5), continentT);
    }
    // Sea channel: deep water carved full z range; west shore slopes
    // down from ~x=188, east shore rises into the continent from x=245.
    const channelT = smoothstep(SEA_CHANNEL.x0 - 17, SEA_CHANNEL.x0 + 7, x)
      * (1 - smoothstep(SEA_CHANNEL.x1, SEA_CHANNEL.x1 + 22, x));
    if (channelT > 0) h = lerp(h, WATER_LEVEL - 3.4, channelT);
    // Southern bay around the mystery island.
    const bayD = Math.hypot((x - BAY.x) / BAY.rx, (z - BAY.z) / BAY.rz);
    if (bayD < 1.25) {
      h = lerp(WATER_LEVEL - 2.6, h, smoothstep(0.82, 1.25, bayD));
    }
    // World edge: sink below water so the square reads bounded (sea on
    // every side; the channel + continent keep their shape inside it).
    const e = Math.max(Math.abs(x), Math.abs(z)) / (WORLD_HALF * 1.06);
    h -= smoothstep(0.86, 1.04, e) * 16;
    return h;
  }

  /** Final height: raw field flattened toward pad heights near sites. */
  heightAt(x: number, z: number): number {
    let h = this.rawHeight(x, z);
    // Boat-only island: flat mystery shore ringed by deep water that
    // blocks walking/swimming (hero needs a ship to cross the bay).
    const isl = this.layout.island;
    const dIsl = Math.hypot(x - isl.x, z - isl.z);
    if (dIsl < isl.radius + 14) {
      const t = smoothstep(isl.radius, isl.radius + 14, dIsl);
      h = lerp(WATER_LEVEL + 2.2, Math.min(h, WATER_LEVEL - 1.6), t);
      return h;
    }
    for (const pad of this.pads) {
      const dx = x - pad.x; const dz = z - pad.z;
      const reach = pad.radius * 1.9;
      if (dx * dx + dz * dz < reach * reach) {
        const dist = Math.sqrt(dx * dx + dz * dz);
        const t = 1 - smoothstep(pad.radius * 0.55, pad.radius * 1.9, dist);
        h = lerp(h, pad.height, t);
      }
    }
    return h;
  }

  moistureAt(x: number, z: number): number {
    // Continent runs drier (dry-grass / rock tint vs the green west).
    const dry = smoothstep(SEA_CHANNEL.x1, SEA_CHANNEL.x1 + 30, x) * 0.24;
    return clamp(
      0.5 + this.moistureNoise.fbm(x * 0.0045 + 90, z * 0.0045 + 90, 3) * 0.62 - dry,
      0, 1,
    );
  }

  /** Slope 0..1 from central differences of the final heightfield. */
  slopeAt(x: number, z: number): number {
    const e = 1.4;
    const dx = this.heightAt(x + e, z) - this.heightAt(x - e, z);
    const dz = this.heightAt(x, z + e) - this.heightAt(x, z - e);
    return clamp(Math.hypot(dx, dz) / (2 * e), 0, 1);
  }

  /**
   * Height gradient (rise per metre) at a point: gx/gz point uphill,
   * magnitude = tan(slope angle). v2.4 locomotion reads this every
   * frame: normal walking is blocked uphill past CLIMB_GRADIENT and
   * the hero climbs instead; slide direction is -gradient.
   * Measured on the default seed: ~0.6% of samples exceed 0.62
   * (channel/island shores, pad rims, high hills) — real cliffs,
   * not everywhere.
   */
  gradientAt(x: number, z: number): { gx: number; gz: number; magnitude: number } {
    const e = 0.7;
    const gx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const gz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return { gx, gz, magnitude: Math.hypot(gx, gz) };
  }

  biomeAt(x: number, z: number): Biome {
    return classifyBiome(this.heightAt(x, z), this.moistureAt(x, z), this.slopeAt(x, z));
  }

  /** True inside a flattened site pad (scatter keeps these clear). */
  insidePad(x: number, z: number, margin = 0): boolean {
    return this.pads.some((p) => {
      const dx = x - p.x; const dz = z - p.z; const r = p.radius + margin;
      return dx * dx + dz * dz < r * r;
    });
  }
}
