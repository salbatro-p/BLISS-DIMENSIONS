import { describe, expect, it } from 'vitest';
import {
  hexCentersInBounds, isMapLand, terrainAt,
} from '../../modes/mapTerrain';

describe('painterly organic map terrain', () => {
  it('is deterministic and separates sea, channel and land', () => {
    expect(terrainAt(-80, -40)).toEqual(terrainAt(-80, -40));
    expect(isMapLand(0, 0)).toBe(true);
    expect(isMapLand(225, 0)).toBe(false);
    expect(terrainAt(225, 0).kind).toMatch(/sea|shallows/);
    expect(isMapLand(290, 0)).toBe(true);
  });

  it('produces a vivid variety of biomes across the world', () => {
    const kinds = new Set<string>();
    for (let x = -320; x <= 330; x += 17) {
      for (let z = -320; z <= 330; z += 17) {
        kinds.add(terrainAt(x, z).kind);
      }
    }
    expect(kinds.size).toBeGreaterThanOrEqual(7);
    expect(kinds).toContain('forest');
    expect(kinds).toContain('desert');
    expect(kinds).toContain('beach');
  });

  it('marks lesson territories and visited state', () => {
    const unvisited = terrainAt(-30, -170, new Set());
    const visited = terrainAt(-30, -170, new Set([1]));
    expect(unvisited.territory).toBe(1);
    expect(unvisited.visitedTerritory).toBe(false);
    expect(visited.visitedTerritory).toBe(true);
  });

  it('sampled detail increases strongly when zooming in', () => {
    const coarse = hexCentersInBounds(-100, -100, 100, 100, 15);
    const fine = hexCentersInBounds(-100, -100, 100, 100, 4.5);
    expect(fine.length).toBeGreaterThan(coarse.length * 6);
  });
});
