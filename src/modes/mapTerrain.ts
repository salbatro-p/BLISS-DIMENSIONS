/**
 * BLISS DIMENSIONS detailed hex-terrain map painter.
 *
 * One deterministic terrain model feeds both the circular side
 * minimap and the expanded full map: vivid sea, coast, meadow,
 * forest, desert, rock and snow hexes; gold lesson territories;
 * rivers, roads, relief marks and soft edge clouds. Presentation
 * only — gameplay coordinates and travel rules are untouched.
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
  'deep-sea': ['#075985', '#082f49'],
  sea: ['#0e9bb5', '#0369a1'],
  shallows: ['#67e8f9', '#14b8a6'],
  beach: ['#fde68a', '#d97706'],
  meadow: ['#facc15', '#84cc16'],
  grass: ['#4ade80', '#15803d'],
  forest: ['#22c55e', '#14532d'],
  desert: ['#fbbf24', '#c2410c'],
  rock: ['#d6a05a', '#713f12'],
  snow: ['#ffffff', '#bae6fd'],
};

function hexPath(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  cx: number,
  cz: number,
  radius: number,
  shrink = 0.965,
): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i += 1) {
    const angle = (Math.PI / 3) * i;
    const [px, py] = project(
      cx + Math.cos(angle) * radius * shrink,
      cz + Math.sin(angle) * radius * shrink,
    );
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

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

/** Paint the complete detailed terrain under markers/labels. */
export function drawDetailedTerrain(
  ctx: CanvasRenderingContext2D,
  project: MapProject,
  options: TerrainPaintOptions,
): void {
  const detail = options.detail ?? 1;
  const centers = hexCentersInBounds(
    options.minX, options.minZ, options.maxX, options.maxZ,
    options.hexRadius,
  );
  for (const center of centers) {
    const sample = terrainAt(center.x, center.z, options.visited);
    const [cx, cy] = project(center.x, center.z);
    const [edgeX, edgeY] = project(
      center.x + options.hexRadius, center.z + options.hexRadius,
    );
    const pxRadius = Math.max(3, Math.hypot(edgeX - cx, edgeY - cy) / Math.SQRT2);
    const gradient = ctx.createLinearGradient(
      cx - pxRadius, cy - pxRadius, cx + pxRadius, cy + pxRadius,
    );
    if (sample.territory !== null && !sample.kind.includes('sea')
      && sample.kind !== 'shallows') {
      const gold = sample.visitedTerritory
        ? ['#fef9c3', '#facc15'] : ['#fde68a', '#f59e0b'];
      gradient.addColorStop(0, gold[0] as string);
      gradient.addColorStop(0.55, sample.visitedTerritory ? '#fde047' : '#fbbf24');
      gradient.addColorStop(1, gold[1] as string);
    } else {
      const [light, dark] = PALETTE[sample.kind];
      gradient.addColorStop(0, light);
      gradient.addColorStop(1, dark);
    }
    hexPath(ctx, project, center.x, center.z, options.hexRadius);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = sample.territory !== null
      ? 'rgba(120,53,15,.42)' : 'rgba(7,22,51,.24)';
    ctx.lineWidth = Math.max(0.7, pxRadius * 0.055);
    ctx.stroke();
    // Sunlit upper-left facet: gives every hex a carved relief feel.
    ctx.save();
    hexPath(ctx, project, center.x, center.z, options.hexRadius, 0.9);
    ctx.clip();
    const shine = ctx.createLinearGradient(
      cx - pxRadius, cy - pxRadius, cx + pxRadius * 0.25, cy + pxRadius,
    );
    shine.addColorStop(0, 'rgba(255,255,255,.24)');
    shine.addColorStop(0.48, 'rgba(255,255,255,0)');
    shine.addColorStop(1, 'rgba(0,0,0,.16)');
    ctx.fillStyle = shine;
    ctx.fillRect(cx - pxRadius, cy - pxRadius, pxRadius * 2, pxRadius * 2);
    ctx.restore();
    drawRelief(ctx, project, center, options.hexRadius, sample, detail);
  }

  // Rivers sit above hexes, with a pale bank and bright water core.
  for (const river of RIVERS) {
    drawPolyline(ctx, project, river, 'rgba(186,230,253,.5)',
      Math.max(2.2, options.hexRadius * 0.24));
    drawPolyline(ctx, project, river, 'rgba(14,165,183,.88)',
      Math.max(1.2, options.hexRadius * 0.12));
  }

  if (options.roads) {
    const route: [number, number][] = [[0, 0],
      ...REGIONS.map((r) => [r.x, r.z] as [number, number])];
    drawPolyline(ctx, project, route, 'rgba(69,26,3,.38)',
      Math.max(2.4, options.hexRadius * 0.2));
    drawPolyline(ctx, project, route, 'rgba(255,247,214,.78)',
      Math.max(1.2, options.hexRadius * 0.1), [5, 5]);
  }

  if (options.clouds) {
    const cloudPoints: [number, number, number][] = [
      [-318, -292, 54], [318, -250, 62], [332, 238, 76],
      [-286, 318, 70], [96, 336, 58],
    ];
    for (const [x, z, r] of cloudPoints) {
      const [cx, cy] = project(x, z);
      const [ex] = project(x + r, z);
      const radius = Math.abs(ex - cx);
      for (let i = 0; i < 5; i += 1) {
        const ox = (terrainHash(x, z, i) - 0.5) * radius * 1.25;
        const oy = (terrainHash(z, x, i + 9) - 0.5) * radius * 0.42;
        const puff = radius * (0.34 + terrainHash(x, z, i + 20) * 0.3);
        const g = ctx.createRadialGradient(
          cx + ox, cy + oy, 0, cx + ox, cy + oy, puff,
        );
        g.addColorStop(0, 'rgba(255,255,255,.52)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, puff, 0, Math.PI * 2);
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
