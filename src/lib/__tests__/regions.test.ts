import { describe, expect, it } from 'vitest';
import { byId } from '../bank';
import { DISTRICTS } from '../rules';
import { TOPICS } from '../types';
import type { HeroXp } from '../power';
import {
  BLACK_STONES_REQUIRED, FINAL_REGION, GATE_SITE, REGIONS,
  buildFinalWar, gateCheck, regionAt,
} from '../regions';

const power = (seaReady: boolean): HeroXp => ({
  xp: seaReady ? 27900 : 100, maxXp: 31000, fraction: seaReady ? 0.9 : 0,
  level: seaReady ? 19 : 1, masteredCount: seaReady ? 28 : 0,
  totalRules: 31, overdueCount: 0, decay: 0, seaReady,
  seaXpRequired: 27900, seaMasteredRequired: 28,
});

describe('15 Lesson City regions', () => {
  it('exactly 15, numbered 1..15 in progression order', () => {
    expect(REGIONS).toHaveLength(15);
    expect(REGIONS.map((r) => r.n)).toEqual(
      Array.from({ length: 15 }, (_, i) => i + 1));
    expect(new Set(REGIONS.map((r) => r.id)).size).toBe(15);
  });

  it('MAT111 topics in logical order, grouped by the six cities', () => {
    const topicIds = new Set(TOPICS.map((t) => t.id));
    const cityIds = new Set(DISTRICTS.map((d) => d.id));
    for (const r of REGIONS.slice(0, 14)) {
      expect(topicIds.has(r.topic)).toBe(true);
      const topic = TOPICS.find((t) => t.id === r.topic);
      expect(topic?.course).toBe('mat1');
    }
    for (const r of REGIONS) expect(cityIds.has(r.districtId)).toBe(true);
    // Every city groups at least one region.
    for (const d of DISTRICTS) {
      expect(REGIONS.some((r) => r.districtId === d.id)).toBe(true);
    }
  });

  it('size grows and position moves southward with progression', () => {
    for (let i = 1; i < REGIONS.length; i++) {
      expect(REGIONS[i]?.radius).toBeGreaterThan(REGIONS[i - 1]?.radius ?? 0);
      expect(REGIONS[i]?.z).toBeGreaterThan(REGIONS[i - 1]?.z ?? -999);
    }
    expect(FINAL_REGION.n).toBe(15);
    expect(FINAL_REGION.radius).toBe(
      Math.max(...REGIONS.map((r) => r.radius)));
    // Gate in the southern sea beyond region 15.
    expect(GATE_SITE.z).toBeGreaterThan(FINAL_REGION.z + FINAL_REGION.radius);
  });

  it('regionAt finds region 15 and main-isle null', () => {
    expect(regionAt(FINAL_REGION.x, FINAL_REGION.z)?.n).toBe(15);
    expect(regionAt(0, 0)).toBeNull();
  });
});

describe('Gate law: power AND 8 stones', () => {
  it('locked without power, locked without stones', () => {
    expect(gateCheck(power(false), 8)).toEqual(
      { canOpen: false, reason: 'power' });
    expect(gateCheck(power(true), 0)).toEqual(
      { canOpen: false, reason: 'stones' });
    expect(gateCheck(power(true), 7).canOpen).toBe(false);
    expect(gateCheck(power(false), 0).canOpen).toBe(false);
  });

  it('opens only with seaReady power + exactly 8 stones', () => {
    expect(BLACK_STONES_REQUIRED).toBe(8);
    expect(gateCheck(power(true), 8)).toEqual(
      { canOpen: true, reason: 'ok' });
    expect(gateCheck(power(true), 8, true).reason).toBe('already-open');
  });
});

describe('region-15 Final War', () => {
  it('15 timed MAT111 production enemies, giant closer, no MCQ', () => {
    const war = buildFinalWar();
    expect(war.enemies).toHaveLength(15);
    expect(war.enemies[14]?.kind).toBe('giant');
    const kinds = new Set(war.enemies.map((e) => e.kind));
    for (const k of ['zombie', 'predator', 'monster', 'elf', 'giant']) {
      expect(kinds.has(k as never)).toBe(true);
    }
    for (const e of war.enemies) {
      const p = byId(e.problemId);
      expect(p?.course).toBe('mat1');
      expect(p?.type).not.toBe('mcq');
      expect(e.timeSec).toBeGreaterThanOrEqual(20);
    }
    expect(war.totalTimeSec).toBe(
      war.enemies.reduce((s, e) => s + e.timeSec, 0));
    // Deterministic.
    expect(buildFinalWar().enemies.map((e) => e.problemId))
      .toEqual(war.enemies.map((e) => e.problemId));
  });
});
