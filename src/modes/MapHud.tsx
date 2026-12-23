/**
 * GTA-style map system: circular heading-up radar, compass strip,
 * full-screen map with tap waypoint + fast travel. Canvas 2D drawn
 * from layout data only (perf-light, redraws on stats ticks ~2/s).
 * Fog of discovery: unvisited regions show as grey "?" until entered.
 */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Map as MapIcon } from 'lucide-react';
import { DISTRICTS } from '../lib/rules';
import { GATE_SITE, MAIN_ISLE, REGIONS } from '../lib/regions';

export interface MapPoint { x: number; z: number }

interface RadarProps {
  heroX: number; heroZ: number; heading: number;
  visited: number[]; waypoint: MapPoint | null;
  /** Tracked objective (waypoint overrides quest objective). */
  objective: MapPoint | null;
  caption: string;
  zoom: number; onToggleZoom: () => void; onOpenMap: () => void;
  lang: 'tr' | 'ar';
  /** Visible encounter sites (ring markers in world + dots here). */
  sites?: { x: number; z: number; icon: string }[];
}

export function Radar(props: RadarProps): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const { heroX, heroZ, heading, visited, waypoint, objective, zoom, sites } = props;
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
    ctx.fillStyle = '#1d4e5f'; // sea
    ctx.fillRect(0, 0, S, S);
    // North-up (Navigation Atlas contract): fixed orientation so the
    // player learns the world layout; player arrow rotates instead.
    const rot = (x: number, z: number): [number, number] => [
      c + (x - heroX) * scale, c + (z - heroZ) * scale,
    ];
    // Landmass blob (first map) + continent + channel.
    const land = (x0: number, z0: number, x1: number, z1: number,
      color: string) => {
      const [ax, ay] = rot(x0, z0);
      const [bx, by] = rot(x1, z0);
      const [cx2, cy2] = rot(x1, z1);
      const [dx2, dy2] = rot(x0, z1);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      ctx.lineTo(cx2, cy2); ctx.lineTo(dx2, dy2);
      ctx.closePath(); ctx.fill();
    };
    land(-330, -330, 205, 330, '#3f7d3a');
    land(245, -330, 335, 330, '#8a7a4a');
    land(205, -330, 245, 330, '#2a7fa8');
    // Regions (fog: grey ? until visited).
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of REGIONS) {
      const [x, y] = rot(r.x, r.z);
      if (x < -20 || y < -20 || x > S + 20 || y > S + 20) continue;
      const seen = visited.includes(r.n);
      ctx.beginPath();
      ctx.arc(x, y, Math.max(7, r.radius * scale), 0, Math.PI * 2);
      ctx.fillStyle = seen
        ? (DISTRICTS.find((d) => d.id === r.districtId)?.color ?? '#ffd166')
        : 'rgba(90,90,100,0.75)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(seen ? String(r.n) : '?', x, y);
    }
    // Encounter sites: small icon dots, chosen not stumbled into.
    if (sites) {
      ctx.font = '11px sans-serif';
      for (const site of sites) {
        const [x, y] = rot(site.x, site.z);
        if (x < 4 || y < 4 || x > S - 4 || y > S - 4) continue;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(10,15,32,0.72)';
        ctx.fill();
        ctx.fillText(site.icon, x, y + 0.5);
      }
    }
    // Main isle + Gate.
    const [mx, my] = rot(MAIN_ISLE.x, MAIN_ISLE.z);
    ctx.font = '13px sans-serif';
    ctx.fillText('🏠', mx, my);
    const [gx, gy] = rot(GATE_SITE.x, GATE_SITE.z);
    ctx.font = '16px sans-serif';
    ctx.fillText('⛩️', gx, gy);
    // Objective/waypoint blip clamped to rim (GTA behaviour) with a
    // dashed bearing line — honest guidance, never a fake route.
    const target = waypoint ?? objective;
    if (target) {
      const [tx, ty] = rot(target.x, target.z);
      const dx = tx - c;
      const dy = ty - c;
      const dist = Math.hypot(dx, dy);
      const maxR = c - 13;
      const bx = dist > maxR ? c + (dx / dist) * maxR : tx;
      const by = dist > maxR ? c + (dy / dist) * maxR : ty;
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(bx, by); ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
      ctx.font = '13px sans-serif';
      ctx.fillText(waypoint ? '📍' : '⚔️', bx, by);
    }
    // North marker fixed at top (north-up).
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('N', c, 11);
    ctx.restore();
    // Rim + player arrow (always pointing up = facing).
    ctx.beginPath();
    ctx.arc(c, c, c - 2, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Player arrow rotates with heading (0=south=down, PI=north=up).
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(Math.PI - heading);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(-7, 8);
    ctx.lineTo(7, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }, [heroX, heroZ, heading, visited, waypoint, objective, zoom, sites]);
  return (
    <div className="world-radar" data-testid="world-radar">
      <button type="button" className="world-radar-btn"
        data-testid="world-open-map" onClick={props.onOpenMap}
        aria-label={props.lang === 'tr' ? 'Harita' : 'الخريطة'}>
        <canvas ref={ref} width={128} height={128} />
      </button>
      <div className="world-radar-caption" data-testid="world-radar-caption">
        {props.caption}
      </div>
      <button type="button" className="world-radar-zoom"
        data-testid="world-radar-zoom" onClick={props.onToggleZoom}
        aria-label={props.lang === 'tr' ? 'Yakınlaştır' : 'تكبير'}>
        {zoom <= 60 ? '+' : '−'}
      </button>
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
        if (Math.abs(r) > 75) return null;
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
          ⚔️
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
  sites?: { x: number; z: number; icon: string }[];
}

/** Pause-style full map: tap = waypoint, unlocked regions travel. */
export function FullMap(props: FullMapProps): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ scale: 1, ox: 0, oy: 0 });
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
    ctx.fillStyle = '#1d4e5f';
    ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#3f7d3a';
    ctx.fillRect(px(-330), pz(-330), px(205) - px(-330), pz(330) - pz(-330));
    ctx.fillStyle = '#8a7a4a';
    ctx.fillRect(px(245), pz(-330), px(335) - px(245), pz(330) - pz(-330));
    ctx.fillStyle = '#2a7fa8';
    ctx.fillRect(px(205), pz(-330), px(245) - px(205), pz(330) - pz(-330));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const r of REGIONS) {
      const seen = props.visited.includes(r.n);
      ctx.beginPath();
      ctx.arc(px(r.x), pz(r.z), (r.radius / 680) * S, 0, Math.PI * 2);
      ctx.fillStyle = seen
        ? (DISTRICTS.find((d) => d.id === r.districtId)?.color ?? '#ffd166')
        : 'rgba(90,90,100,0.8)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `bold ${Math.max(11, S / 28)}px sans-serif`;
      ctx.fillText(seen ? String(r.n) : '?', px(r.x), pz(r.z));
    }
    if (props.sites) {
      ctx.font = `${S / 34}px sans-serif`;
      for (const site of props.sites) {
        ctx.fillText(site.icon, px(site.x), pz(site.z));
      }
    }
    ctx.font = `${S / 22}px sans-serif`;
    ctx.fillText('🏠', px(MAIN_ISLE.x), pz(MAIN_ISLE.z));
    ctx.fillText('⛩️', px(GATE_SITE.x), pz(GATE_SITE.z));
    ctx.fillStyle = '#ffd166';
    ctx.font = `bold ${S / 30}px sans-serif`;
    ctx.fillText('GATE', px(GATE_SITE.x), pz(GATE_SITE.z) - S / 20);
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
    props.waypoint, props.sites, tr, view]);
  const onTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if ((dragRef.current?.moved ?? 0) > 6) return; // was a pan
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * 640;
    const cy = ((e.clientY - rect.top) / rect.height) * 640;
    const bx = (cx - 320 - view.ox) / view.scale + 320;
    const by = (cy - 320 - view.oy) / view.scale + 320;
    props.onWaypoint({
      x: Math.round((bx / 640) * 680 - 340),
      z: Math.round((by / 640) * 680 - 340),
    });
  };
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    dragRef.current = { x: e.clientX, y: e.clientY, moved: 0 };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 6) {
      const rect = e.currentTarget.getBoundingClientRect();
      const k = 640 / rect.width;
      setView((v) => ({ ...v, ox: v.ox + dx * k, oy: v.oy + dy * k }));
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  };
  return (
    <div className="world-fullmap" data-testid="world-fullmap">
      <div className="world-fullmap-head">
        <strong><MapIcon size={18} /> {tr ? 'Harita' : 'الخريطة'}</strong>
        <span>{tr
          ? 'Dokun: işaret koy · Bölgeye hızlı git'
          : 'المس: ضع علامة · سافر بسرعة إلى منطقة'}</span>
        <button type="button" data-testid="world-fullmap-close"
          onClick={props.onClose}><ArrowLeft size={17} /> {tr ? 'Oyuna Dön' : 'عودة إلى اللعبة'}</button>
      </div>
      <canvas ref={ref} width={640} height={640} onClick={onTap}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        data-testid="world-fullmap-canvas" />
      <div className="world-fullmap-legend" data-testid="world-fullmap-legend">
        <span>🏠 {tr ? 'Ana Ada' : 'الجزيرة الرئيسية'}</span>
        <span>1–15 {tr ? 'Ders Şehirleri' : 'مدن الدروس'}</span>
        <span>⛩️ GATE</span>
        <span>📍 {tr ? 'İşaret' : 'العلامة'}</span>
        <span>❓ {tr ? 'Keşfedilmedi' : 'غير مكتشفة'}</span>
        <span>🏴‍☠️ {tr ? 'Olay yerleri' : 'أماكن الأحداث'}</span>
        <span data-testid="fullmap-surveyed">
          🧭 {tr ? 'Keşfedilen' : 'المكتشفة'}: {props.visited.length}/15
        </span>
        <span>{tr ? 'Kesikli çizgi: yön' : 'الخط المتقطع: اتجاه فقط'}</span>
        <button type="button" data-testid="fullmap-zoom-in"
          onClick={() => setView((v) => ({
            ...v, scale: Math.min(3, v.scale * 1.35) }))}>+</button>
        <button type="button" data-testid="fullmap-zoom-out"
          onClick={() => setView((v) => ({
            ...v, scale: Math.max(1, v.scale / 1.35),
            ox: v.scale / 1.35 <= 1 ? 0 : v.ox,
            oy: v.scale / 1.35 <= 1 ? 0 : v.oy }))}>−</button>
      </div>
      <div className="world-fullmap-travel">
        {REGIONS.map((r) => (
          <button key={r.id} type="button"
            data-testid={`fullmap-travel-${r.n}`}
            disabled={!visitedSet.has(r.n)}
            title={tr ? r.nameTr : r.nameAr}
            onClick={() => props.onTravelRegion(r.n)}>
            {visitedSet.has(r.n) ? r.n : '🔒'}
          </button>
        ))}
        <button type="button" data-testid="fullmap-clear-waypoint"
          onClick={() => props.onWaypoint(null)}>
          📍✖
        </button>
      </div>
    </div>
  );
}
