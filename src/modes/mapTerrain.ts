/**
 * BLISS DIMENSIONS painterly terrain map painter (v3.4).
 *
 * One deterministic terrain model feeds both the circular side
 * minimap and the expanded full map. Owner correction 2026-12-29:
 * terrain is bright, shining, organic land — NEVER hex/square
 * tiles. Overlapping soft colour washes, contour shading, relief
 * marks, rivers, roads and edge clouds. Presentation only.
 */
import { REGIONS } from '../lib/regions';

export type MapProject = (x: number, z: number) => [number, number];
export type TerrainKind =
  | 'deep-sea' | 'sea' | 'shallows' | 'beach' | 'meadow'
  | 'grass' | 'forest' | 'desert' | 'rock' | 'snow';

export interface TerrainSample {
  kind: TerrainKind;
  elevation: number;
  moisture: number;
  territory: number | null;
  visitedTerritory: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Stable integer hash -> 0..1 (same terrain every launch). */
export function terrainHash(x: number, z: number, salt = 0): number {
  let h = Math.imul(Math.round(x * 10) + salt * 101, 374761393);
  h = Math.imul(h ^ Math.round(z * 10), 668265263);
  h ^= h >>> 13;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x: number, z: number, scale: number, salt: number) {
  const gx = x / scale;
  const gz = z / scale;
  const x0 = Math.floor(gx);
  const z0 = Math.floor(gz);
  const tx = gx - x0;
  const tz = gz - z0;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = terrainHash(x0, z0, salt);
  const b = terrainHash(x0 + 1, z0, salt);
  const c = terrainHash(x0, z0 + 1, salt);
  const d = terrainHash(x0 + 1, z0 + 1, salt);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x: number, z: number, salt: number): number {
  return clamp01(
    smoothNoise(x, z, 150, salt) * 0.52
    + smoothNoise(x, z, 72, salt + 7) * 0.31
    + smoothNoise(x, z, 31, salt + 13) * 0.17,
  );
}

/** Signed-ish land test with an organic, noisy coastline. */
export function isMapLand(x: number, z: number): boolean {
  const coast = (fbm(x, z, 31) - 0.5) * 42;
  const main = x > -338 + coast * 0.35
    && x < 207 + coast
    && z > -338 + coast * 0.3
    && z < 294 - Math.max(0, x - 55) * 0.22 + coast * 0.55;
  const examEllipse = ((x - 291) / (50 + coast * 0.18)) ** 2
    + (z / (337 + coast * 0.2)) ** 2;
  const exam = examEllipse < 1;
  // A small green islet in the channel, like the reference coast.
  const islet = Math.hypot(x - 226, z - 118) < 17 + coast * 0.12;
  return main || exam || islet;
}

function coastDistance(x: number, z: number): number {
  // Cheap deterministic approximation from the known water bodies.
  const channel = Math.min(Math.abs(x - 207), Math.abs(x - 244));
  const south = Math.abs(z - (294 - Math.max(0, x - 55) * 0.22));
  const north = Math.abs(z + 338);
  const west = Math.abs(x + 338);
  return Math.min(channel, south, north, west);
}

export function terrainAt(
  x: number, z: number, visited: ReadonlySet<number> = new Set(),
): TerrainSample {
  let territory: number | null = null;
  let territoryDist = Number.POSITIVE_INFINITY;
  for (const region of REGIONS) {
    const d = Math.hypot(x - region.x, z - region.z);
    if (d < region.radius * 0.94 && d < territoryDist) {
      territory = region.n;
      territoryDist = d;
    }
  }
  const visitedTerritory = territory !== null && visited.has(territory);
  if (!isMapLand(x, z)) {
    const depth = clamp01(
      Math.min(1, coastDistance(x, z) / 105)
      + fbm(x, z, 71) * 0.22,
    );
    return {
      kind: depth > 0.72 ? 'deep-sea' : depth > 0.34 ? 'sea' : 'shallows',
      elevation: -depth,
      moisture: 1,
      territory,
      visitedTerritory,
    };
  }
  const ridge = Math.exp(-((x + 178 - z * 0.24) ** 2) / 5200)
    + Math.exp(-((x - 92 + z * 0.18) ** 2) / 6800)
    + Math.exp(-((x - 292) ** 2) / 2600) * 0.55;
  const elevation = clamp01(
    fbm(x, z, 17) * 0.72 + ridge * 0.38
    + Math.max(0, -z - 120) / 900,
  );
  const moisture = clamp01(
    fbm(x, z, 53) * 0.78
    + (x < -80 ? 0.16 : 0)
    - Math.max(0, z - 90) / 520
    - (x > 235 ? 0.12 : 0),
  );
  let kind: TerrainKind;
  if (coastDistance(x, z) < 13) kind = 'beach';
  else if (elevation > 0.93) kind = 'snow';
  else if (elevation > 0.77) kind = 'rock';
  else if (z > 118 && moisture < 0.48) kind = 'desert';
  else if (x > 238 && moisture < 0.42) kind = 'desert';
  else if (moisture > 0.62) kind = 'forest';
  else if (moisture > 0.43) kind = 'grass';
  else kind = 'meadow';
  return { kind, elevation, moisture, territory, visitedTerritory };
}

const PALETTE: Record<TerrainKind, [string, string]> = {
  'deep-sea': ['#0ea5c6', '#075985'],
  sea: ['#22d3ee', '#0284c7'],
  shallows: ['#a5f3fc', '#2dd4bf'],
  beach: ['#fde68a', '#d97706'],
  meadow: ['#d9f99d', '#65a30d'],
  grass: ['#86efac', '#22c55e'],
  forest: ['#4ade80', '#15803d'],
  desert: ['#fde68a', '#f97316'],
  rock: ['#d6a05a', '#713f12'],
  snow: ['#ffffff', '#bae6fd'],
};

export interface HexCenter { x: number; z: number; q: number; row: number }

export function hexCentersInBounds(
  minX: number, minZ: number, maxX: number, maxZ: number,
  radius: number,
): HexCenter[] {
  const centers: HexCenter[] = [];
  const qMin = Math.floor((minX - radius * 2) / (1.5 * radius));
  const qMax = Math.ceil((maxX + radius * 2) / (1.5 * radius));
  const rowMin = Math.floor((minZ - radius * 2) / (Math.sqrt(3) * radius));
  const rowMax = Math.ceil((maxZ + radius * 2) / (Math.sqrt(3) * radius));
  for (let q = qMin; q <= qMax; q += 1) {
    for (let row = rowMin; row <= rowMax; row += 1) {
      centers.push({
        q,
        row,
        x: 1.5 * radius * q,
        z: Math.sqrt(3) * radius * (row + (Math.abs(q) % 2) * 0.5),
      });
    }
  }
  return centers;
}

function drawRelief(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  center: HexCenter,
  radius: number,
  sample: TerrainSample,
  detail: number,
): void {
  const [cx, cy] = project(center.x, center.z);
  const [ex] = project(center.x + radius, center.z);
  const pxRadius = Math.max(2, Math.abs(ex - cx));
  if (pxRadius < 5) return;
  const seed = terrainHash(center.q, center.row, 91);
  ctx.save();
  ctx.lineCap = 'round';
  if (sample.kind === 'forest' || sample.kind === 'grass') {
    const trees = sample.kind === 'forest' ? 3 : 1;
    for (let i = 0; i < trees; i += 1) {
      const ox = (terrainHash(center.q, center.row, 100 + i) - 0.5)
        * pxRadius * 0.95;
      const oy = (terrainHash(center.q, center.row, 110 + i) - 0.5)
        * pxRadius * 0.75;
      const s = pxRadius * (0.2 + seed * 0.08) * detail;
      ctx.fillStyle = 'rgba(20,83,45,.78)';
      ctx.beginPath();
      ctx.moveTo(cx + ox, cy + oy - s);
      ctx.lineTo(cx + ox - s * 0.62, cy + oy + s * 0.72);
      ctx.lineTo(cx + ox + s * 0.62, cy + oy + s * 0.72);
      ctx.closePath();
      ctx.fill();
    }
  } else if (sample.kind === 'rock' || sample.kind === 'snow') {
    const s = pxRadius * 0.58;
    ctx.fillStyle = sample.kind === 'snow'
      ? 'rgba(255,255,255,.92)' : 'rgba(87,52,24,.72)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx - s * 0.86, cy + s * 0.72);
    ctx.lineTo(cx + s * 0.86, cy + s * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,214,.55)';
    ctx.lineWidth = Math.max(1, pxRadius * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx - s * 0.28, cy + s * 0.18);
    ctx.lineTo(cx + s * 0.12, cy + s * 0.72);
    ctx.stroke();
  } else if (sample.kind === 'desert' || sample.kind === 'beach') {
    ctx.strokeStyle = 'rgba(146,64,14,.42)';
    ctx.lineWidth = Math.max(1, pxRadius * 0.07);
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.arc(cx, cy + i * pxRadius * 0.34, pxRadius * 0.48,
        Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  } else if (sample.kind.includes('sea') || sample.kind === 'shallows') {
    if (seed > 0.42) {
      ctx.strokeStyle = 'rgba(224,242,254,.5)';
      ctx.lineWidth = Math.max(1, pxRadius * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, pxRadius * 0.42, Math.PI * 1.08, Math.PI * 1.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + pxRadius * 0.2, cy + pxRadius * 0.28,
        pxRadius * 0.3, Math.PI * 1.08, Math.PI * 1.72);
      ctx.stroke();
    }
  } else if (seed > 0.62) {
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.2, pxRadius * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const RIVERS: [number, number][][] = [
  [[-248, -318], [-218, -238], [-238, -154], [-196, -72], [-214, 22], [-178, 112], [-196, 214], [-158, 292]],
  [[92, -326], [70, -244], [104, -166], [76, -82], [112, -6], [88, 82], [126, 174], [104, 268]],
  [[292, -318], [276, -226], [302, -132], [282, -38], [306, 58], [286, 154], [300, 252]],
];

function drawPolyline(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  points: [number, number][],
  stroke: string,
  width: number,
  dash: number[] = [],
): void {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.setLineDash(dash);
  ctx.beginPath();
  points.forEach(([x, z], index) => {
    const [px, py] = project(x, z);
    if (index === 0) ctx.moveTo(px, py);
    else {
      const [prevX, prevZ] = points[index - 1] as [number, number];
      const [mx, my] = project((x + prevX) / 2, (z + prevZ) / 2);
      ctx.quadraticCurveTo(mx, my, px, py);
    }
  });
  ctx.stroke();
  ctx.restore();
}

export interface TerrainPaintOptions {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  hexRadius: number;
  visited: ReadonlySet<number>;
  detail?: number;
  roads?: boolean;
  clouds?: boolean;
}

/** Paint bright organic terrain under markers/labels. No tiles:
 * overlapping soft washes sampled from the world; zoom samples
 * finer, so detail genuinely increases. */
export function drawDetailedTerrain(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  options: TerrainPaintOptions,
): void {
  const detail = options.detail ?? 1;
  const step = Math.max(2.2, options.hexRadius);
  // Base sea wash first so no gaps can show between land washes.
  const [bx0, by0] = project(options.minX, options.minZ);
  const [bx1, by1] = project(options.maxX, options.maxZ);
  const sea = ctx.createLinearGradient(
    Math.min(bx0, bx1), Math.min(by0, by1),
    Math.max(bx0, bx1), Math.max(by0, by1));
  sea.addColorStop(0, '#67e8f9'); sea.addColorStop(.55, '#0ea5c6');
  sea.addColorStop(1, '#0369a1');
  ctx.fillStyle = sea;
  ctx.fillRect(Math.min(bx0, bx1) - 90, Math.min(by0, by1) - 90,
    Math.abs(bx1 - bx0) + 180, Math.abs(by1 - by0) + 180);
  const centers = hexCentersInBounds(
    options.minX, options.minZ, options.maxX, options.maxZ, step);
  // Two passes: broad colour washes, then relief/sparkle. Circles
  // overlap heavily and jitter deterministically, so coasts and
  // biome edges read as painted land, never a tile grid.
  for (const pass of [0, 1]) {
    for (const center of centers) {
      const jx = (terrainHash(center.q, center.row, 7) - .5) * step * .9;
      const jz = (terrainHash(center.q, center.row, 11) - .5) * step * .9;
      const sample = terrainAt(center.x + jx, center.z + jz, options.visited);
      const [cx, cy] = project(center.x + jx, center.z + jz);
      const [ex] = project(center.x + step, center.z);
      const px = Math.max(3, Math.abs(ex - cx));
      if (pass === 1) {
        if (!sample.kind.includes('sea') && sample.kind !== 'shallows') {
          drawRelief(ctx, project,
            { ...center, x: center.x + jx, z: center.z + jz },
            step, sample, detail);
        }
        continue;
      }
      const [light, dark] = PALETTE[sample.kind];
      const r = px * (sample.kind.includes('sea') ? 1.15 : 1.55);
      const g = ctx.createRadialGradient(
        cx - r * .35, cy - r * .4, r * .08, cx, cy, r);
      const territoryGlow = sample.territory !== null
        && !sample.kind.includes('sea') && sample.kind !== 'shallows';
      g.addColorStop(0, territoryGlow ? '#fff7cc' : light);
      g.addColorStop(.62, territoryGlow
        ? (sample.visitedTerritory ? '#fef08a' : '#fde68a') : light);
      g.addColorStop(1, territoryGlow ? 'rgba(245,158,11,0)' : dark);
      ctx.globalAlpha = sample.kind.includes('sea') ? .45 : .68;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * .82,
        terrainHash(center.q, center.row, 3) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Sunlit sparkle on land: the shining reference-map feel.
      if (!sample.kind.includes('sea')
        && terrainHash(center.q, center.row, 41) > .72) {
        ctx.fillStyle = 'rgba(255,255,220,.5)';
        ctx.beginPath();
        ctx.ellipse(cx - px * .3, cy - px * .35,
          px * .42, px * .16, -.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  for (const river of RIVERS) {
    drawPolyline(ctx, project, river, 'rgba(224,242,254,.65)',
      Math.max(2.4, step * .26));
    drawPolyline(ctx, project, river, 'rgba(2,132,199,.9)',
      Math.max(1.3, step * .13));
  }
  if (options.roads) {
    const route: [number, number][] = [[0, 0],
      ...REGIONS.map((r) => [r.x, r.z] as [number, number])];
    drawPolyline(ctx, project, route, 'rgba(69,26,3,.35)',
      Math.max(2.4, step * .2));
    drawPolyline(ctx, project, route, 'rgba(255,247,214,.85)',
      Math.max(1.2, step * .1), [5, 5]);
  }
  if (options.clouds) {
    const cloudPoints: [number, number, number][] = [
      [-318, -292, 54], [318, -250, 62], [332, 238, 76],
      [-286, 318, 70], [96, 336, 58]];
    for (const [x, z, r] of cloudPoints) {
      const [cx, cy] = project(x, z);
      const [ex] = project(x + r, z);
      const radius = Math.abs(ex - cx);
      for (let i = 0; i < 5; i += 1) {
        const ox = (terrainHash(x, z, i) - .5) * radius * 1.25;
        const oy = (terrainHash(z, x, i + 9) - .5) * radius * .42;
        const puff = radius * (.34 + terrainHash(x, z, i + 20) * .3);
        const g = ctx.createRadialGradient(cx + ox, cy + oy, 0,
          cx + ox, cy + oy, puff);
        g.addColorStop(0, 'rgba(255,255,255,.52)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx + ox, cy + oy, puff, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/** Diamond shield marker used by regions, sites and landmarks. */
export function drawMapShield(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  fill: string,
  stroke = '#facc15',
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.lineTo(x + size * 0.82, y);
  ctx.lineTo(x, y + size);
  ctx.lineTo(x - size * 0.82, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(1.4, size * 0.14);
  ctx.stroke();
  ctx.restore();
}
