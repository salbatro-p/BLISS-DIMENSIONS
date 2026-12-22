import { describe, expect, it } from 'vitest';
import { SimplexNoise } from '../noise';
import {
  TerrainField, WATER_LEVEL, WORLD_HALF, buildLayout, classifyBiome,
} from '../terrain';
import { POI_ASSET_KEYS, parseManifest, type PoiKind } from '../types';
import { DISTRICTS } from '../../lib/rules';

describe('seeded simplex noise', () => {
  it('is deterministic for the same seed', () => {
    const a = new SimplexNoise(42);
    const b = new SimplexNoise(42);
    for (let i = 0; i < 200; i++) {
      const x = i * 0.37 - 30;
      const y = i * 0.19 + 5;
      expect(a.noise2D(x, y)).toBe(b.noise2D(x, y));
      expect(a.fbm(x, y)).toBe(b.fbm(x, y));
    }
  });

  it('differs across seeds and stays in range', () => {
    const a = new SimplexNoise(1);
    const b = new SimplexNoise(2);
    let differ = 0;
    for (let i = 0; i < 500; i++) {
      const x = (i % 25) * 0.8;
      const y = Math.floor(i / 25) * 0.8;
      const va = a.noise2D(x, y);
      expect(Math.abs(va)).toBeLessThanOrEqual(1.05);
      expect(Math.abs(a.fbm(x, y))).toBeLessThanOrEqual(1.05);
      if (Math.abs(va - b.noise2D(x, y)) > 1e-9) differ++;
    }
    expect(differ).toBeGreaterThan(450);
  });

  it('is continuous (no jumps between neighbours)', () => {
    const n = new SimplexNoise(7);
    for (let i = 0; i < 100; i++) {
      const x = i * 0.11;
      const jump = Math.abs(n.noise2D(x + 0.01, 3) - n.noise2D(x, 3));
      expect(jump).toBeLessThan(0.08);
    }
  });
});

describe('biome classification', () => {
  it('classifies water, beach, altitude and moisture bands', () => {
    expect(classifyBiome(WATER_LEVEL - 2, 0.5, 0)).toBe('deep-water');
    expect(classifyBiome(WATER_LEVEL + 0.2, 0.5, 0)).toBe('beach');
    expect(classifyBiome(15, 0.5, 0)).toBe('snow');
    expect(classifyBiome(11.5, 0.5, 0)).toBe('rock');
    expect(classifyBiome(4, 0.5, 0.8)).toBe('rock'); // steep slope
    expect(classifyBiome(4, 0.8, 0.1)).toBe('forest');
    expect(classifyBiome(4, 0.2, 0.1)).toBe('dry-grass');
    expect(classifyBiome(4, 0.45, 0.1)).toBe('meadow');
  });
});

describe('district layout', () => {
  it('is deterministic and covers all six districts', () => {
    const a = buildLayout(20261222);
    const b = buildLayout(20261222);
    expect(a).toEqual(b);
    expect(a.districts.map((d) => d.id)).toEqual(DISTRICTS.map((d) => d.id));
    // 40 first-map + 1 island + 8 continent POIs, all six kinds.
    expect(a.pois).toHaveLength(49);
    const byKind = (k: PoiKind) => a.pois.filter((p) => p.kind === k).length;
    expect(byKind('chest')).toBe(10);
    expect(byKind('ruin')).toBe(8);
    expect(byKind('shrine')).toBe(10);
    expect(byKind('tower')).toBe(4);
    expect(byKind('camp')).toBe(6);
    expect(byKind('risk')).toBe(11);
    expect(a.pois.filter((p) => p.districtId === 'continent')).toHaveLength(8);
    expect(a.continentPois).toHaveLength(8);
    expect(a.pois.filter((p) => p.districtId === 'island')).toHaveLength(1);
    expect(a.pois.filter(
      (p) => p.districtId !== 'continent' && p.districtId !== 'island',
    )).toHaveLength(40);
    expect(new Set(a.pois.map((p) => p.id)).size).toBe(49);
    for (const kind of Object.keys(POI_ASSET_KEYS) as PoiKind[]) {
      expect(POI_ASSET_KEYS[kind].length, kind).toBeGreaterThan(0);
    }
  });

  it('keeps districts separated, inside the world, away from base', () => {
    const { districts, pois, base } = buildLayout();
    for (const d of districts) {
      expect(Math.abs(d.x)).toBeLessThan(WORLD_HALF);
      expect(Math.abs(d.z)).toBeLessThan(WORLD_HALF);
      expect(Math.hypot(d.x - base.x, d.z - base.z)).toBeGreaterThan(45);
    }
    for (let i = 0; i < districts.length; i++) {
      for (let j = i + 1; j < districts.length; j++) {
        const a = districts[i] as typeof districts[number];
        const b = districts[j] as typeof districts[number];
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(38);
      }
    }
    for (const p of pois) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_HALF);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_HALF);
      expect(districts.some((d) => d.id === p.districtId)
        || p.districtId === 'continent' || p.districtId === 'island').toBe(true);
    }
  });

  it('changes with the seed', () => {
    expect(buildLayout(1).districts).not.toEqual(buildLayout(2).districts);
  });
});

describe('terrain field', () => {
  it('is deterministic and pads are flat + above water', () => {
    const a = new TerrainField();
    const b = new TerrainField();
    for (const [x, z] of [[0, 0], [30, -40], [-70, 55], [100, 100]] as const) {
      expect(a.heightAt(x, z)).toBe(b.heightAt(x, z));
      expect(a.moistureAt(x, z)).toBeGreaterThanOrEqual(0);
      expect(a.moistureAt(x, z)).toBeLessThanOrEqual(1);
    }
    const sites = [a.layout.base, ...a.layout.districts];
    for (const s of sites) {
      const center = a.heightAt(s.x, s.z);
      expect(center).toBeGreaterThan(WATER_LEVEL + 0.8);
      // Inside the pad the ground barely moves (gate plaza is walkable).
      expect(Math.abs(a.heightAt(s.x + 4, s.z + 3) - center)).toBeLessThan(0.6);
      expect(Math.abs(a.heightAt(s.x - 5, s.z) - center)).toBeLessThan(0.6);
    }
  });

  it('sinks below water at the world edge (island falloff)', () => {
    const t = new TerrainField();
    expect(t.heightAt(WORLD_HALF + 30, 0)).toBeLessThan(WATER_LEVEL);
    expect(t.biomeAt(WORLD_HALF + 30, 0)).toBe('deep-water');
  });
});

describe('expanded geography: channel, continent, island', () => {
  it('is a 680x680m world with districts ringed west of the channel', () => {
    expect(WORLD_HALF).toBe(340);
    const layout = buildLayout();
    expect(layout.seaChannel).toEqual({ x0: 205, x1: 245 });
    expect(layout.continent.x).toBeGreaterThan(layout.seaChannel.x1);
    for (const d of layout.districts) {
      const dist = Math.hypot(d.x, d.z);
      expect(dist).toBeGreaterThan(170);
      expect(dist).toBeLessThan(265);
      expect(d.x + d.radius).toBeLessThan(layout.seaChannel.x0);
    }
    for (const p of layout.pois) {
      if (p.districtId === 'continent') {
        expect(p.x).toBeGreaterThan(layout.seaChannel.x1 + 10);
      } else if (p.districtId !== 'island') {
        expect(p.x).toBeLessThan(layout.seaChannel.x0 - 10);
      }
    }
  });

  it('carves a deep sea channel the full z range', () => {
    const t = new TerrainField();
    const { x0, x1 } = t.layout.seaChannel;
    for (let z = -320; z <= 320; z += 40) {
      const mid = (x0 + x1) / 2;
      expect(t.heightAt(mid, z), `z=${z}`).toBeLessThan(WATER_LEVEL - 1.5);
      expect(t.biomeAt(mid, z)).toBe('deep-water');
    }
  });

  it('raises walkable continent land with camp pads east of the channel', () => {
    const t = new TerrainField();
    for (const p of t.layout.continentPois) {
      expect(t.heightAt(p.x, p.z), p.id).toBeGreaterThan(WATER_LEVEL + 0.8);
    }
    let land = 0;
    let total = 0;
    for (let x = 268; x <= 326; x += 8) {
      for (let z = -264; z <= 264; z += 16) {
        total++;
        if (t.heightAt(x, z) > WATER_LEVEL + 0.4) land++;
      }
    }
    expect(land / total).toBeGreaterThan(0.8);
    // Continent runs drier than the first map (distinct biome tint).
    const avgMoisture = (x0: number, x1: number) => {
      let sum = 0; let n = 0;
      for (let x = x0; x <= x1; x += 10) {
        for (let z = -240; z <= 240; z += 24) { sum += t.moistureAt(x, z); n++; }
      }
      return sum / n;
    };
    expect(avgMoisture(265, 325)).toBeLessThan(avgMoisture(-240, 160));
  });

  it('keeps the mystery island a southern boat hop ringed by deep water', () => {
    const t = new TerrainField();
    const isl = t.layout.island;
    expect(isl.z).toBeGreaterThan(180); // south
    expect(isl.x).toBeLessThan(t.layout.seaChannel.x0 - 40);
    expect(t.heightAt(isl.x, isl.z)).toBeGreaterThan(WATER_LEVEL + 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = isl.x + Math.cos(a) * (isl.radius + 11);
      const z = isl.z + Math.sin(a) * (isl.radius + 11);
      expect(t.heightAt(x, z), `angle=${i}`).toBeLessThan(WATER_LEVEL - 0.5);
    }
  });

  it('samples at least six biomes across the expanded map', () => {
    const t = new TerrainField();
    const seen = new Set<string>();
    for (let x = -330; x <= 330; x += 9) {
      for (let z = -330; z <= 330; z += 9) seen.add(t.biomeAt(x, z));
    }
    expect(seen.size).toBeGreaterThanOrEqual(6);
    for (const b of ['deep-water', 'beach', 'meadow', 'forest', 'dry-grass']) {
      expect(seen.has(b), b).toBe(true);
    }
    expect(seen.has('rock') || seen.has('snow')).toBe(true);
  });

  it('is deterministic across channel, continent and island', () => {
    const a = new TerrainField();
    const b = new TerrainField();
    expect(a.layout).toEqual(b.layout);
    for (const [x, z] of [[225, 0], [225, -300], [293, 0], [128, 238],
      [310, 180], [-260, -200]] as const) {
      expect(a.heightAt(x, z)).toBe(b.heightAt(x, z));
      expect(a.biomeAt(x, z)).toBe(b.biomeAt(x, z));
    }
  });
});

describe('asset manifest parsing', () => {
  const url = '/assets3d/manifest.json';
  it('accepts the assets-table shape and resolves relative urls', () => {
    const m = parseManifest({
      assets: {
        hero: { url: 'hero.glb', scale: 1.2 },
        tree: { path: 'nature/tree.glb' },
        rock: 'rock.glb',
      },
    }, url);
    expect(m.hero).toEqual({ url: '/assets3d/hero.glb', scale: 1.2 });
    expect(m.tree?.url).toBe('/assets3d/nature/tree.glb');
    expect(m.rock?.url).toBe('/assets3d/rock.glb');
  });

  it('accepts the flat shape and keeps absolute urls', () => {
    const m = parseManifest({ hero: '/models/h.glb', x: 'https://a.b/c.glb' }, url);
    expect(m.hero?.url).toBe('/models/h.glb');
    expect(m.x?.url).toBe('https://a.b/c.glb');
  });

  it('degrades to {} on garbage (world must run asset-less)', () => {
    expect(parseManifest(null, url)).toEqual({});
    expect(parseManifest('nope', url)).toEqual({});
    expect(parseManifest({ hero: 42, tree: {} }, url)).toEqual({});
    expect(parseManifest({}, url)).toEqual({});
  });
});

describe('real v2.0 CC0 manifest bridge', () => {
  it('maps hero, all 12 creatures, structures and scatter from the pack', async () => {
    const { CREATURE_ASSET } = await import('../types');
    // Synthetic manifest in the real pack shape (the real file itself
    // is proven by the Playwright GLB load + 44-credit listing).
    const mk = (
      id: string, file: string, size: number[], animations: string[] = [],
      author = 'Kenney',
    ) => ({
      id, file, title: id, author, license: 'CC0 1.0', animations,
      bbox: {
        min: [-size[0]! / 2, 0, -size[2]! / 2],
        max: [size[0]! / 2, size[1]!, size[2]! / 2], size,
      },
    });
    const creatureIds = [...new Set(Object.values(CREATURE_ASSET))];
    const envIds = [
      'env-tree-default', 'env-tree-oak', 'env-tree-pine-tall',
      'env-tree-palm', 'env-rock-large', 'env-rock-tall', 'env-bush',
      'env-mushroom-group', 'env-grass-large', 'env-flower-red',
      'env-campfire-pit', 'env-chest', 'env-fence', 'env-fence-doorway',
      'env-fence-gate', 'env-workbench', 'env-workbench-anvil',
      'env-resource-wood', 'env-house-wall-door', 'env-house-wall-window',
      'env-house-wall-wood', 'env-roof-gable', 'env-market-stall',
      'env-lantern', 'env-crate', 'env-barrel', 'env-signpost',
      'env-tent', 'env-cart', 'env-resource-stone', 'env-roof',
      'env-shrine', 'env-tower', 'env-ruin', 'env-camp', 'env-hut',
      'env-crystal', 'env-cactus',
    ];
    const raw = {
      assets: [
        mk('hero-hooded-adventurer', 'characters/hero.glb',
          [1.649, 1.877, 0.987], ['CharacterArmature|Idle'], 'Quaternius'),
        ...creatureIds.map((id) => mk(id, `creatures/${id}.glb`,
          id === 'creature-dragon' ? [4.382, 1.541, 2.43] : [2, 2, 2],
          id === 'creature-dragon'
            ? ['CharacterArmature|Flying_Idle'] : ['CharacterArmature|Idle'],
          'Quaternius')),
        mk('enemy-monster', 'creatures/enemy-monster.glb', [2, 2.4, 2],
          ['CharacterArmature|Idle'], 'Quaternius'),
        ...envIds.map((id) => mk(id, `env/${id}.glb`,
          id === 'env-chest' ? [0.26, 0.257, 0.272] : [1, 1, 1])),
      ],
    };
    const m = parseManifest(raw, '/assets3d/manifest.json');
    for (const a of raw.assets) expect(m[a.id]?.url).toContain('/assets3d/');
    expect(m.hero?.url).toContain('characters/hero.glb');
    const creatureUrls = new Set<string>();
    for (const species of Object.keys(CREATURE_ASSET)) {
      const entry = m[`creature-${species}`];
      expect(entry, species).toBeDefined();
      creatureUrls.add(entry?.url ?? '');
    }
    expect(creatureUrls.size).toBe(12);
    expect(m['structure-campfire']?.url).toContain('env-campfire-pit.glb');
    expect(m['structure-chest']?.url).toContain('env-chest.glb');
    expect(m['structure-fence']?.url).toContain('env-fence.glb');
    expect(m['structure-house']?.parts?.length).toBeGreaterThanOrEqual(9);
    expect(m['structure-station']?.parts?.length).toBe(3);
    expect(m['structure-museum']?.parts?.length).toBeGreaterThanOrEqual(5);
    expect(m['structure-gate']?.parts?.length).toBeGreaterThanOrEqual(4);
    for (const key of ['tree-0', 'tree-1', 'tree-2', 'tree-3', 'rock-0',
      'rock-1', 'bush', 'mushroom', 'grass', 'flower', 'decor-tent',
      'decor-cart', 'decor-lantern', 'decor-signpost']) {
      expect(m[key], key).toBeDefined();
    }
    // Bbox normalization: hero ~2.05m tall (v2.2 bigger hero), tiny Kenney chest scaled up,
    // wide-winged dragon footprint-capped, flying creatures hover.
    expect(m.hero?.scale).toBeCloseTo(2.05 / 1.877, 2);
    expect(m['structure-chest']?.scale ?? 0).toBeGreaterThan(3);
    const dragon = m['creature-wave-serpent'];
    expect((dragon?.scale ?? 9) * 4.382).toBeLessThanOrEqual(2.41);
    expect(dragon?.hover).toBeGreaterThan(0);
    expect(m['creature-ember-cub']?.hover).toBeUndefined();
    // POI / dressing alias hooks resolve to real pack models.
    expect(m['poi-shrine']?.url).toContain('env-shrine.glb');
    expect(m['poi-tower']?.url).toContain('env-tower.glb');
    expect(m['poi-ruin']?.url).toContain('env-ruin.glb');
    expect(m['poi-camp']?.url).toContain('env-camp.glb');
    expect(m['poi-chest']?.url).toContain('env-chest.glb');
    expect(m['poi-risk']?.url).toContain('enemy-monster.glb');
    expect(m['decor-hut']?.url).toContain('env-hut.glb');
    expect(m['decor-crystal']?.url).toContain('env-crystal.glb');
    expect(m['decor-cactus']?.url).toContain('env-cactus.glb');
    expect(m.hero?.author).toBe('Quaternius');
    expect(m['structure-chest']?.author).toBe('Kenney');
    expect(m.hero?.license).toContain('CC0');
  });

  it('pickClip matches by exact suffix, not author prefix substrings', async () => {
    const { pickClip } = await import('../assets');
    const clip = (name: string) => ({ name }) as never;
    const clips = [
      clip('CharacterArmature|Idle_Sword'),
      clip('CharacterArmature|Flying_Idle'),
      clip('CharacterArmature|Idle'),
      clip('CharacterArmature|Fast_Flying'),
      clip('CharacterArmature|Walk'),
    ];
    expect(pickClip(clips, ['idle'])?.name).toBe('CharacterArmature|Idle');
    expect(pickClip(clips, ['flying_idle'])?.name)
      .toBe('CharacterArmature|Flying_Idle');
    expect(pickClip(clips, ['walk', 'fast_flying'])?.name)
      .toBe('CharacterArmature|Walk');
    expect(pickClip(clips, ['gallop', 'fast_flying'])?.name)
      .toBe('CharacterArmature|Fast_Flying');
    expect(pickClip(clips, ['dance'])).toBeNull();
  });
});
