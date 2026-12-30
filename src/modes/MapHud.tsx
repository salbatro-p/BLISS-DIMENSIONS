/**
 * GTA-style map system: circular heading-up radar, compass strip,
 * full-screen map with tap waypoint + fast travel. Canvas 2D drawn
 * from layout data only (perf-light, redraws on stats ticks ~2/s).
 * Fog of discovery: unvisited regions show as grey "?" until entered.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Map as MapIcon } from 'lucide-react';
import { GATE_SITE, MAIN_ISLE, REGIONS } from '../lib/regions';
import {
  RINGS, canTravelTo, currentRing, territoryName,
  type TerritoryCtx,
} from '../lib/rings';
import {
  drawDetailedTerrain, drawMapShield,
} from './mapTerrain';

export interface MapPoint { x: number; z: number }
/** Enemy ping (v2.4): alert 0 calm, 1 suspicious, 2 aggro. */
export interface EnemyPing extends MapPoint { alert?: number }

interface RadarProps {
  heroX: number; heroZ: number; heading: number;
  visited: number[]; waypoint: MapPoint | null;
  /** Tracked objective (waypoint overrides quest objective). */
  objective: MapPoint | null;
  caption: string;
  zoom: number; onToggleZoom: () => void; onOpenMap: () => void;
  lang: 'tr' | 'ar';
  /** Visible encounter sites (ring markers in world + dots here). */
  sites?: { x: number; z: number; icon: string; locked?: boolean }[];
  /** Heading-up rotation (default north-up Navigation Atlas). */
  headingUp?: boolean;
  onToggleHeadingUp?: () => void;
  /** Live enemy pings from engine stats / enemy events. */
  enemies?: EnemyPing[];
}

export function Radar(props: RadarProps): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const {
    heroX, heroZ, heading, visited, waypoint, objective, zoom, sites,
    headingUp, enemies,
  } = props;
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const S = canvas.width;
    const c = S / 2;
    const scale = c / zoom; // zoom = visible radius in metres
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.clip();
    const fx = Math.sin(heading); const fz = Math.cos(heading);
    const rx = -Math.cos(heading); const rz = Math.sin(heading);
    const rot = (x: number, z: number): [number, number] => {
      const dx = x - heroX; const dz = z - heroZ;
      return headingUp
        ? [c + (dx * rx + dz * rz) * scale,
          c - (dx * fx + dz * fz) * scale]
        : [c + dx * scale, c + dz * scale];
    };
    // Painterly terrain (v3.4): organic relief, never tiles.
    // Zooming samples finer world detail, so coast/forest/rock
    // detail grows instead of merely enlarging a blurry picture.
    drawDetailedTerrain(ctx, rot, {
      minX: heroX - zoom * 1.45,
      minZ: heroZ - zoom * 1.45,
      maxX: heroX + zoom * 1.45,
      maxZ: heroZ + zoom * 1.45,
      hexRadius: zoom <= 60 ? 5.5 : 10,
      visited: new Set(visited),
      detail: zoom <= 60 ? 1.15 : 0.85,
      roads: true,
    });
    // Region shields: number stays readable at minimap size.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of REGIONS) {
      const [x, y] = rot(r.x, r.z);
      if (x < -24 || y < -24 || x > S + 24 || y > S + 24) continue;
      const seen = visited.includes(r.n);
      drawMapShield(ctx, x, y, zoom <= 60 ? 17 : 14,
        seen ? 'rgba(7,22,51,.92)' : 'rgba(55,48,38,.9)');
      ctx.fillStyle = seen ? '#fff6da' : '#e7e5e4';
      ctx.font = `900 ${zoom <= 60 ? 19 : 16}px sans-serif`;
      ctx.fillText(seen ? String(r.n) : '?', x, y + 1);
    }
    // Encounter sites: gold-rimmed navy diamonds, chosen not stumbled into.
    if (sites) {
      for (const site of sites) {
        const [x, y] = rot(site.x, site.z);
        if (x < 8 || y < 8 || x > S - 8 || y > S - 8) continue;
        drawMapShield(ctx, x, y, 14,
          site.locked ? 'rgba(55,48,38,.82)' : 'rgba(7,22,51,.88)');
        ctx.font = '17px sans-serif';
        ctx.fillText(site.icon, x, y + 1);
      }
    }
    // Main isle + Gate.
    const [mx, my] = rot(MAIN_ISLE.x, MAIN_ISLE.z);
    ctx.font = '24px sans-serif';
    ctx.fillText('🏠', mx, my);
    const [gx, gy] = rot(GATE_SITE.x, GATE_SITE.z);
    ctx.font = '29px sans-serif';
    ctx.fillText('⛩️', gx, gy);
    // Enemy pings (v2.4): red dots, ?/! by alert, rim-clamped so an
    // off-radar aggro still shows its bearing.
    if (enemies) {
      for (const enemy of enemies) {
        const [ex, ey] = rot(enemy.x, enemy.z);
        const dx = ex - c; const dy = ey - c;
        const dist = Math.hypot(dx, dy);
        const maxR = c - 19;
        const bx = dist > maxR ? c + (dx / dist) * maxR : ex;
        const by = dist > maxR ? c + (dy / dist) * maxR : ey;
        const alert = enemy.alert ?? 0;
        ctx.beginPath();
        ctx.arc(bx, by, alert >= 2 ? 14 : 11, 0, Math.PI * 2);
        ctx.fillStyle = alert >= 2 ? '#e63946'
          : alert === 1 ? '#ffb703' : 'rgba(230,57,70,0.55)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,15,32,0.85)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        if (alert >= 1) {
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 17px sans-serif';
          ctx.fillText(alert >= 2 ? '!' : '?', bx, by + 0.5);
        }
      }
    }
    // Objective/waypoint blip clamped to rim (GTA behaviour) with a
    // dashed bearing line — honest guidance, never a fake route.
    const target = waypoint ?? objective;
    if (target) {
      const [tx, ty] = rot(target.x, target.z);
      const dx = tx - c;
      const dy = ty - c;
      const dist = Math.hypot(dx, dy);
      const maxR = c - 23;
      const bx = dist > maxR ? c + (dx / dist) * maxR : tx;
      const by = dist > maxR ? c + (dy / dist) * maxR : ty;
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(bx, by); ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(bx, by, 15, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.5; ctx.stroke();
      ctx.font = '23px sans-serif';
      ctx.fillText(waypoint ? '📍' : '⚔️', bx, by);
    }
    // North marker: fixed at top north-up; orbits rim heading-up.
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 21px sans-serif';
    if (headingUp) {
      const r = c - 21;
      ctx.fillText('N', c - Math.sin(heading) * r,
        c + Math.cos(heading) * r);
    } else ctx.fillText('N', c, 20);
    ctx.restore();
    // Rim + player arrow.
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.strokeStyle = headingUp ? '#2ee6a8' : '#ffd166';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Arrow rotates with heading north-up (0=south=down, PI=north=
    // up); heading-up it always points up (facing = screen-up).
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(headingUp ? 0 : Math.PI - heading);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-12, 14);
    ctx.lineTo(12, 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }, [heroX, heroZ, heading, visited, waypoint, objective, zoom, sites,
    headingUp, enemies]);
  return (
    <div className="world-radar" data-testid="world-radar"
      data-heading-up={headingUp ? '1' : '0'}>
      <button type="button" className="world-radar-btn"
        data-testid="world-open-map" onClick={props.onOpenMap}
        aria-label={props.lang === 'tr' ? 'Harita' : 'الخريطة'}>
        <canvas ref={ref} width={288} height={288} />
      </button>
      <div className="world-radar-caption" data-testid="world-radar-caption">
        {props.caption}
      </div>
      <button type="button" className="world-radar-zoom"
        data-testid="world-radar-zoom" onClick={props.onToggleZoom}
        aria-label={props.lang === 'tr' ? 'Yakınlaştır' : 'تكبير'}>
        {zoom <= 60 ? '+' : '−'}
      </button>
      {props.onToggleHeadingUp && (
        <button type="button" className="world-radar-zoom"
          data-testid="world-radar-heading"
          style={{ insetInlineEnd: 'auto', insetInlineStart: -2,
            fontSize: 11 }}
          aria-pressed={headingUp ? 'true' : 'false'}
          onClick={props.onToggleHeadingUp}
          aria-label={props.lang === 'tr'
            ? (headingUp ? 'Kuzey yukarıda' : 'Yön yukarıda')
            : (headingUp ? 'الشمال في الأعلى' : 'الاتجاه في الأعلى')}>
          {headingUp ? '🧭' : 'N'}
        </button>
      )}
    </div>
  );
}

interface CompassProps {
  heading: number;
  /** Bearing to objective in degrees (0=N, 90=E) or null. */
  objectiveBearing: number | null;
  lang: 'tr' | 'ar';
}

/** Top compass strip: cardinal ticks + objective marker. */
export function CompassStrip(props: CompassProps): React.JSX.Element {
  // heading: 0=south, PI=north (engine). Compass deg: 0=N,90=E.
  const deg = ((180 - (props.heading * 180) / Math.PI) % 360 + 360) % 360;
  const cardinals: { deg: number; tr: string; ar: string }[] = [
    { deg: 0, tr: 'K', ar: 'ش' }, { deg: 45, tr: 'KD', ar: 'ش ق' },
    { deg: 90, tr: 'D', ar: 'ق' }, { deg: 135, tr: 'GD', ar: 'ج ق' },
    { deg: 180, tr: 'G', ar: 'ج' }, { deg: 225, tr: 'GB', ar: 'ج غ' },
    { deg: 270, tr: 'B', ar: 'غ' }, { deg: 315, tr: 'KB', ar: 'ش غ' },
  ];
  const rel = (d: number) => {
    let r = ((d - deg + 540) % 360) - 180;
    return r;
  };
  return (
    <div className="world-compass-strip" data-testid="world-compass-strip">
      {cardinals.map((card) => {
        const r = rel(card.deg);
        if (Math.abs(r) > 75 || card.deg % 90 !== 0) return null;
        return (
          <span key={card.deg} className="compass-cardinal"
            style={{ left: `${50 + (r / 75) * 48}%` }}>
            {props.lang === 'tr' ? card.tr : card.ar}
          </span>
        );
      })}
      {props.objectiveBearing !== null
        && Math.abs(rel(props.objectiveBearing)) <= 75 && (
        <span className="compass-objective" data-testid="compass-objective"
          style={{ left: `${50 + (rel(props.objectiveBearing) / 75) * 48}%` }}>
          ◆
        </span>
      )}
      <span className="compass-center">▼</span>
    </div>
  );
}

interface FullMapProps {
  heroX: number; heroZ: number; heading: number;
  visited: number[]; waypoint: MapPoint | null;
  lang: 'tr' | 'ar';
  onWaypoint: (p: MapPoint | null) => void;
  onTravelRegion: (n: number) => void;
  onClose: () => void;
  sites?: { x: number; z: number; icon: string; locked?: boolean }[];
  enemies?: EnemyPing[];
  objective?: MapPoint | null;
  /** Concentric lesson rings passed (player level). */
  ringsPassed?: number;
  /** Territory law context: travel = visited AND canTravelTo. */
  territoryCtx?: TerritoryCtx;
  /** Mastered/total rules per region number (pin detail card). */
  regionProgress?: Record<number, { mastered: number; total: number }>;
}

/** Pause-style full map: tap = waypoint, unlocked regions travel. */
export function FullMap(props: FullMapProps): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ scale: 1, ox: 0, oy: 0 });
  // Pin filters + selected pin (map grammar: pins first, detail card).
  const [pinFilter, setPinFilter] = useState({
    cities: true, sites: true, enemies: true,
  });
  const [selectedRegion, setSelectedRegion] = useState<number | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: number } | null>(null);
  const tr = props.lang === 'tr';
  // Fast travel only to regions actually visited (v2.3 farm closure).
  const visitedSet = new Set(props.visited);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const S = canvas.width;
    const px = (x: number) =>
      (((x + 340) / 680) * S - S / 2) * view.scale + S / 2 + view.ox;
    const pz = (z: number) =>
      (((z + 340) / 680) * S - S / 2) * view.scale + S / 2 + view.oy;
    // Painterly terrain (v3.4), reference-map grammar: bright
    // shining land, turquoise sea, organic relief, rivers, roads
    // and edge clouds — no hex/square tiles. Strong zoom samples
    // finer world detail, so detail grows instead of stretching.
    const worldAt = (sx: number, sy: number): [number, number] => {
      const bx = (sx - S / 2 - view.ox) / view.scale + S / 2;
      const by = (sy - S / 2 - view.oy) / view.scale + S / 2;
      return [(bx / S) * 680 - 340, (by / S) * 680 - 340];
    };
    const [minX, minZ] = worldAt(-80, -80);
    const [maxX, maxZ] = worldAt(S + 80, S + 80);
    drawDetailedTerrain(ctx, (x, z) => [px(x), pz(z)], {
      minX: Math.min(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxX: Math.max(minX, maxX),
      maxZ: Math.max(minZ, maxZ),
      hexRadius: Math.max(2.2, 15 / Math.pow(view.scale, 0.85)),
      visited: new Set(props.visited),
      detail: Math.min(1.6, 0.9 + view.scale * 0.16),
      roads: true,
      clouds: view.scale < 2.2,
    });
    // Concentric lesson rings around Main: unlocked territory is
    // named by current level HERE on the map (never in world).
    const passed = props.ringsPassed ?? 0;
    for (const ring of RINGS) {
      if (ring.radius > 300) break;
      ctx.beginPath();
      ctx.arc(px(0), pz(0), (ring.radius / 680) * S * view.scale,
        0, Math.PI * 2);
      const isCurrent = ring.index === passed;
      ctx.strokeStyle = ring.index < passed
        ? 'rgba(255,246,218,0.72)'
        : isCurrent ? '#ffd166'
        : ring.kind === 'review'
          ? 'rgba(255,209,102,0.5)' : 'rgba(7,22,51,0.42)';
      ctx.lineWidth = isCurrent ? 4.5 : ring.kind === 'review' ? 2.2 : 1.2;
      ctx.setLineDash(ring.kind === 'review' && !isCurrent ? [8, 6] : []);
      ctx.stroke();
      ctx.setLineDash([]);
      if (ring.index < 9 || isCurrent || view.scale >= 2.4) {
        const label = ring.kind === 'review'
          ? `↺1.L–${ring.lessonTo}.L` : `${ring.lessonTo}.L`;
        ctx.font = `900 ${isCurrent ? 25 : 19}px sans-serif`;
        ctx.lineWidth = 7;
        ctx.strokeStyle = 'rgba(7,22,51,.78)';
        ctx.strokeText(label, px(0), pz(-ring.radius));
        ctx.fillStyle = isCurrent ? '#ffe9a8' : '#ffffff';
        ctx.fillText(label, px(0), pz(-ring.radius));
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of pinFilter.cities ? REGIONS : []) {
      const seen = props.visited.includes(r.n);
      const x = px(r.x);
      const y = pz(r.z);
      if (x < -90 || y < -70 || x > S + 90 || y > S + 70) continue;
      // Territory rim over the shining land.
      ctx.beginPath();
      ctx.arc(x, y, (r.radius / 680) * S * view.scale, 0, Math.PI * 2);
      ctx.strokeStyle = seen
        ? 'rgba(255,246,218,.9)' : 'rgba(69,26,3,.55)';
      ctx.lineWidth = seen ? 3 : 2;
      ctx.setLineDash(seen ? [] : [7, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
      drawMapShield(ctx, x, y, 26,
        seen ? 'rgba(7,22,51,.94)' : 'rgba(55,48,38,.92)');
      ctx.fillStyle = '#fff6da';
      ctx.font = '900 26px sans-serif';
      ctx.fillText(seen ? String(r.n) : '?', x, y + 1);
      // Short place label with a dark halo, like the reference map.
      const rawName = tr ? r.nameTr : r.nameAr;
      const shortName = tr
        ? rawName.replace(/^\d+\.\s*/, '').replace(/\s*Bölgesi$/, '')
        : rawName.replace(/^المنطقة\s*\d+:\s*/, '');
      if (view.scale < 1.55) continue;
      ctx.font = `900 ${view.scale >= 2 ? 30 : 20}px sans-serif`;
      ctx.lineWidth = 8;
      ctx.strokeStyle = 'rgba(7,22,51,.82)';
      ctx.strokeText(shortName, x, y + (r.n % 2 ? 46 : -46));
      ctx.fillStyle = seen ? '#ffffff' : '#fef3c7';
      ctx.fillText(shortName, x, y + (r.n % 2 ? 46 : -46));
    }
    if (props.sites && pinFilter.sites) {
      for (const site of props.sites) {
        const x = px(site.x);
        const y = pz(site.z);
        if (x < -30 || y < -30 || x > S + 30 || y > S + 30) continue;
        ctx.globalAlpha = site.locked ? 0.45 : 1;
        drawMapShield(ctx, x, y, 23,
          site.locked ? 'rgba(55,48,38,.9)' : 'rgba(7,22,51,.9)');
        ctx.font = '26px sans-serif';
        ctx.fillText(site.locked ? '⭕' : site.icon, x, y + 1);
      }
      ctx.globalAlpha = 1;
    }
    ctx.font = `${S / 22}px sans-serif`;
    ctx.fillText('🏠', px(MAIN_ISLE.x), pz(MAIN_ISLE.z));
    ctx.fillText('⛩️', px(GATE_SITE.x), pz(GATE_SITE.z));
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${S / 30}px sans-serif`;
    ctx.fillText(props.lang === 'tr' ? 'KAPI' : 'البوابة', px(GATE_SITE.x), pz(GATE_SITE.z) - S / 20);
    ctx.font = `bold ${S / 34}px sans-serif`;
    if (tr) {
      ctx.fillText('SINAV', px(290), pz(-14));
      ctx.fillText('KITASI', px(290), pz(14));
    } else {
      ctx.fillText('قارة', px(290), pz(-14));
      ctx.fillText('الامتحان', px(290), pz(14));
    }
    if (props.waypoint) {
      ctx.font = `${S / 20}px sans-serif`;
      ctx.fillText('📍', px(props.waypoint.x), pz(props.waypoint.z));
    }
    if (props.objective && !props.waypoint) {
      ctx.font = `${S / 20}px sans-serif`;
      ctx.fillText('⚔️', px(props.objective.x), pz(props.objective.z));
    }
    if (props.enemies && pinFilter.enemies) {
      for (const enemy of props.enemies) {
        const alert = enemy.alert ?? 0;
        ctx.beginPath();
        ctx.arc(px(enemy.x), pz(enemy.z),
          Math.max(6, S / 70) * view.scale, 0, Math.PI * 2);
        ctx.fillStyle = alert >= 2 ? '#e63946'
          : alert === 1 ? '#ffb703' : 'rgba(230,57,70,0.55)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,15,32,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (alert >= 1) {
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${Math.max(10, S / 48)}px sans-serif`;
          ctx.fillText(alert >= 2 ? '!' : '?',
            px(enemy.x), pz(enemy.z) + 0.5);
        }
      }
    }
    // Hero arrow rotated by heading (0=south=down).
    ctx.save();
    ctx.translate(px(props.heroX), pz(props.heroZ));
    ctx.rotate(Math.PI - props.heading);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -11); ctx.lineTo(-7, 8); ctx.lineTo(7, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }, [props.heroX, props.heroZ, props.heading, props.visited,
    props.waypoint, props.sites, props.enemies, props.objective,
    tr, view, pinFilter]);
  const onTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if ((dragRef.current?.moved ?? 0) > 6) return; // was a pan
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * 960;
    const cy = ((e.clientY - rect.top) / rect.height) * 960;
    const bx = (cx - 480 - view.ox) / view.scale + 480;
    const by = (cy - 480 - view.oy) / view.scale + 480;
    const wx = Math.round((bx / 960) * 680 - 340);
    const wz = Math.round((by / 960) * 680 - 340);
    const pin = REGIONS.find((r) =>
      Math.hypot(r.x - wx, r.z - wz) < Math.max(18, r.radius));
    // Pin tap: detail card AND waypoint (GTA tap-to-mark law kept).
    if (pin) {
      setSelectedRegion(pin.n);
      props.onWaypoint({ x: pin.x, z: pin.z });
      return;
    }
    setSelectedRegion(null);
    props.onWaypoint({ x: wx, z: wz });
  };
  // Pinch zoom (v2.4): two pointers scale around their midpoint;
  // one pointer pans; a pinch/pan suppresses the tap-waypoint.
  const pointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{
    dist: number; scale: number; ox: number; oy: number;
    midX: number; midY: number;
  } | null>(null);
  const clampView = (v: { scale: number; ox: number; oy: number }) => {
    const scale = Math.min(8, Math.max(1, v.scale));
    const lim = 480 * (scale - 1) + 40;
    return {
      scale,
      ox: scale <= 1 ? 0 : Math.min(lim, Math.max(-lim, v.ox)),
      oy: scale <= 1 ? 0 : Math.min(lim, Math.max(-lim, v.oy)),
    };
  };
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const [a, b] = [...pointersRef.current.values()] as [
        { x: number; y: number }, { x: number; y: number }];
      pinchRef.current = {
        dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
        scale: view.scale, ox: view.ox, oy: view.oy,
        midX: (a.x + b.x) / 2, midY: (a.y + b.y) / 2,
      };
      if (dragRef.current) dragRef.current.moved = 999; // not a tap
    } else {
      dragRef.current = { x: e.clientX, y: e.clientY, moved: 0 };
    }
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const [a, b] = [...pointersRef.current.values()] as [
        { x: number; y: number }, { x: number; y: number }];
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const rect = e.currentTarget.getBoundingClientRect();
      const k = 960 / rect.width;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      // Zoom around the pinch midpoint (canvas coords), pan with it.
      const mx = ((midX - rect.left) / rect.width) * 960 - 480;
      const my = ((midY - rect.top) / rect.height) * 960 - 480;
      const ratio = dist / pinch.dist;
      const scale = Math.min(8, Math.max(1, pinch.scale * ratio));
      const applied = scale / pinch.scale;
      setView(clampView({
        scale,
        ox: mx - (mx - pinch.ox) * applied + (midX - pinch.midX) * k,
        oy: my - (my - pinch.oy) * applied + (midY - pinch.midY) * k,
      }));
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 6) {
      const rect = e.currentTarget.getBoundingClientRect();
      const k = 960 / rect.width;
      setView((v) => clampView(
        { ...v, ox: v.ox + dx * k, oy: v.oy + dy * k }));
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (pointersRef.current.size === 0) {
      // Keep dragRef.moved for the click that follows pointerup.
      window.setTimeout(() => { dragRef.current = null; }, 0);
    }
  };
  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * 960 - 480;
    const my = ((e.clientY - rect.top) / rect.height) * 960 - 480;
    setView((v) => {
      const scale = Math.min(8, Math.max(1,
        v.scale * (e.deltaY < 0 ? 1.28 : 1 / 1.28)));
      const applied = scale / v.scale;
      return clampView({
        scale,
        ox: mx - (mx - v.ox) * applied,
        oy: my - (my - v.oy) * applied,
      });
    });
  };
  const zoomBy = (factor: number) => setView((v) => clampView({
    ...v,
    scale: Math.min(8, Math.max(1, v.scale * factor)),
    ox: v.scale * factor <= 1 ? 0 : v.ox,
    oy: v.scale * factor <= 1 ? 0 : v.oy,
  }));
  const zoomTo = (scale: number) => setView((v) => {
    const next = Math.min(8, Math.max(1, scale));
    const applied = next / v.scale;
    return clampView({
      scale: next,
      ox: next <= 1 ? 0 : v.ox * applied,
      oy: next <= 1 ? 0 : v.oy * applied,
    });
  });
  return (
    <div className="world-fullmap" data-testid="world-fullmap">
      <div className="world-fullmap-head">
        <strong><MapIcon size={18} /> {tr ? 'Harita' : 'الخريطة'}</strong>
        <span>{tr
          ? 'İşaret koymak için dokun · Yakınlaştırmak için iki parmağını kullan'
          : 'اضغط لوضع علامة، واستخدم إصبعين للتكبير'}</span>
        <button type="button" data-testid="world-fullmap-close"
          onClick={props.onClose}><ArrowLeft size={17} /> {tr ? 'Oyuna dön' : 'ارجع إلى اللعبة'}</button>
      </div>
      <div className="map-canvas-wrap">
        <canvas ref={ref} width={960} height={960} onClick={onTap}
          onDoubleClick={() => zoomBy(1.8)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
          onWheel={onWheel} style={{ touchAction: 'none' }}
          data-testid="world-fullmap-canvas" />
        <div className="map-zoom-rail" data-testid="map-zoom-rail">
          <button type="button" data-testid="fullmap-zoom-in"
            aria-label={tr ? 'Yakınlaştır' : 'تكبير'}
            onClick={() => zoomBy(1.65)}>+</button>
          <input type="range" min={0} max={100} step={1}
            data-testid="fullmap-zoom-slider"
            aria-label={tr ? 'Yakınlaştırma düzeyi' : 'مستوى التكبير'}
            value={Math.round((Math.log(view.scale) / Math.log(8)) * 100)}
            onChange={(e) => zoomTo(
              Math.exp((Number(e.target.value) / 100) * Math.log(8)))} />
          <button type="button" data-testid="fullmap-zoom-out"
            aria-label={tr ? 'Uzaklaştır' : 'تصغير'}
            onClick={() => zoomBy(1 / 1.65)}>−</button>
          <span data-testid="map-zoom-level">
            {view.scale.toFixed(1)}×
          </span>
        </div>
      </div>
      <div className="chip-row map-filters" data-testid="map-filters"
        role="group" aria-label={tr ? 'Haritada göster' : 'إظهار على الخريطة'}>
        {([
          ['cities', '🏙️', 'Şehirler', 'المدن'],
          ['sites', '🏴‍☠️', 'Olaylar', 'الأحداث'],
          ['enemies', '🔴', 'Düşmanlar', 'الأعداء'],
        ] as const).map(([id, icon, labelTr, labelAr]) => (
          <button key={id} type="button"
            aria-pressed={pinFilter[id]}
            className={`filter-chip${pinFilter[id] ? ' on' : ''}`}
            data-testid={`map-filter-${id}`}
            onClick={() => setPinFilter((f) => ({ ...f, [id]: !f[id] }))}>
            {icon} {tr ? labelTr : labelAr}
          </button>
        ))}
        <button type="button" className="filter-chip"
          data-testid="map-jump-hero"
          onClick={() => {
            const scale = 3.2;
            setView({
              scale,
              ox: -(((props.heroX + 340) / 680 * 960) - 480) * scale,
              oy: -(((props.heroZ + 340) / 680 * 960) - 480) * scale,
            });
          }}>
          ◎ {tr ? 'Ben' : 'أنا'}
        </button>
        <button type="button" className="filter-chip"
          data-testid="map-jump-base"
          onClick={() => {
            const scale = 3.2;
            setView({
              scale,
              ox: -(((MAIN_ISLE.x + 340) / 680 * 960) - 480) * scale,
              oy: -(((MAIN_ISLE.z + 340) / 680 * 960) - 480) * scale,
            });
          }}>
          🏠 {tr ? 'Ana kamp' : 'القاعدة'}
        </button>
      </div>
      {selectedRegion !== null && (() => {
        const r = REGIONS.find((x) => x.n === selectedRegion);
        if (!r) return null;
        const prog = props.regionProgress?.[r.n];
        const travelable = visitedSet.has(r.n)
          && (!props.territoryCtx || canTravelTo(
            r.x, r.z + r.radius * 0.5, props.territoryCtx));
        return (
          <div className="map-pin-card" data-testid="map-pin-card">
            <strong>{r.n}. {tr ? r.nameTr : r.nameAr}</strong>
            <span>
              {visitedSet.has(r.n)
                ? (tr ? 'Keşfedildi' : 'تم اكتشافها')
                : (tr ? 'Henüz keşfedilmedi' : 'لم تُكتشف بعد')}
              {prog ? ` · 📚 ${prog.mastered}/${prog.total}` : ''}
              {' · '}{Math.round(Math.hypot(
                r.x - props.heroX, r.z - props.heroZ))}m
            </span>
            <button type="button" className="world-action"
              data-testid="map-pin-travel" disabled={!travelable}
              onClick={() => props.onTravelRegion(r.n)}>
              {travelable
                ? (tr ? 'Hızlı seyahat et' : 'سافر بسرعة إلى هنا')
                : (tr ? 'Kilitli: önce yürü ve keşfet'
                  : 'مقفلة: اذهب إليها ماشيًا واكتشفها أولًا')}
            </button>
            <button type="button" className="world-tool"
              data-testid="map-pin-waypoint"
              onClick={() => props.onWaypoint({ x: r.x, z: r.z })}>
              📍 {tr ? 'İşaret koy' : 'ضع علامة'}
            </button>
          </div>
        );
      })()}
      <div className="world-fullmap-legend" data-testid="world-fullmap-legend">
        <span data-testid="fullmap-territory">
          ⭕ {territoryName(props.ringsPassed ?? 0, props.lang)}
          {currentRing(props.ringsPassed ?? 0)
            ? '' : ''}
        </span>
        <span>🏠 {tr ? 'Ana Ada' : 'الجزيرة الرئيسية'}</span>
        <span>1–15 {tr ? 'Ders Şehirleri' : 'مدن الدروس'}</span>
        <span>⛩️ {tr ? 'Kapı' : 'البوابة'}</span>
        <span>📍 {tr ? 'İşaret' : 'العلامة'}</span>
        <span>❓ {tr ? 'Keşfedilmedi' : 'لم تُكتشف'}</span>
        <span>🏴‍☠️ {tr ? 'Olay yerleri' : 'أماكن الأحداث'}</span>
        <span>🔴 {tr ? 'Düşman' : 'عدو'}</span>
        <span data-testid="fullmap-surveyed">
          🧭 {tr ? 'Keşfedilen bölgeler' : 'المناطق المكتشفة'}: {props.visited.length}/15
        </span>
        <span>{tr ? 'Kesikli çizgi yönünü gösterir' : 'الخط المتقطع يدل على اتجاهك'}</span>
      </div>
      <div className="world-fullmap-travel">
        {REGIONS.map((r) => {
          const travelable = visitedSet.has(r.n)
            && (!props.territoryCtx || canTravelTo(
              r.x, r.z + r.radius * 0.5, props.territoryCtx));
          return (
            <button key={r.id} type="button"
              data-testid={`fullmap-travel-${r.n}`}
              disabled={!travelable}
              title={tr ? r.nameTr : r.nameAr}
              onClick={() => props.onTravelRegion(r.n)}>
              {travelable ? r.n
                : visitedSet.has(r.n) ? '⭕' : '🔒'}
            </button>
          );
        })}
        <button type="button" data-testid="fullmap-clear-waypoint"
          onClick={() => props.onWaypoint(null)}>
          📍✖
        </button>
      </div>
    </div>
  );
}
