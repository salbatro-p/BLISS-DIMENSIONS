/**
 * Stylized primitive stand-ins for every entity. The world is fully
 * playable with zero downloaded assets; GLBs from the manifest swap in
 * over these when present (see assets.ts / engine.ts).
 * Shared geometries/materials keep draw calls and memory low.
 */
import * as THREE from 'three';
import type { StructureKind } from './types';

const matCache = new Map<string, THREE.MeshLambertMaterial>();
export function lambert(color: string): THREE.MeshLambertMaterial {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    matCache.set(color, m);
  }
  return m;
}

function box(w: number, h: number, d: number, color: string,
  x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  mesh.position.set(x, y, z);
  return mesh;
}
function ball(r: number, color: string, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, 12, 10), lambert(color));
  mesh.position.set(x, y, z);
  return mesh;
}
function cone(r: number, h: number, color: string,
  x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), lambert(color));
  mesh.position.set(x, y, z);
  return mesh;
}
function cyl(rt: number, rb: number, h: number, color: string,
  x = 0, y = 0, z = 0, seg = 10): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, seg), lambert(color));
  mesh.position.set(x, y, z);
  return mesh;
}

/** Soft round blob shadow (cheaper than a shadow map on Mali-G52). */
export function blobShadow(radius: number, opacity = 0.32): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 20),
    new THREE.MeshBasicMaterial({
      color: '#10240f', transparent: true, opacity, depthWrite: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.04;
  mesh.renderOrder = 1;
  return mesh;
}

export interface HeroRig {
  group: THREE.Group;
  /** Swing limbs by walk phase (radians); no-op-ish when idle amp=0. */
  animate: (phase: number, amp: number, bob: number) => void;
}

/** Capsule/box hero: cloak, hood, scarf, staff with glowing orb. */
export function buildHero(): HeroRig {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.34, 0.62, 4, 10), lambert('#3b6ea5'));
  body.position.y = 0.85;
  group.add(body);
  const belt = cyl(0.36, 0.38, 0.14, '#8a5a2b', 0, 0.72, 0);
  group.add(belt);
  const head = ball(0.3, '#f2c79b', 0, 1.62, 0);
  group.add(head);
  const hood = cone(0.42, 0.62, '#2c5282', 0, 1.92, -0.04);
  hood.rotation.x = 0.18;
  group.add(hood);
  const scarf = cyl(0.3, 0.34, 0.18, '#ffd166', 0, 1.38, 0);
  group.add(scarf);
  // Eyes (front = +Z of the group; engine rotates group to heading).
  group.add(ball(0.045, '#1c1c28', -0.11, 1.66, 0.27));
  group.add(ball(0.045, '#1c1c28', 0.11, 1.66, 0.27));

  const mkLimb = (x: number, y: number, color: string, len: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const limb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, len, 3, 8), lambert(color));
    limb.position.y = -len / 2 - 0.08;
    pivot.add(limb);
    group.add(pivot);
    return pivot;
  };
  const armL = mkLimb(-0.46, 1.24, '#3b6ea5', 0.42);
  const armR = mkLimb(0.46, 1.24, '#3b6ea5', 0.42);
  const legL = mkLimb(-0.18, 0.52, '#334155', 0.34);
  const legR = mkLimb(0.18, 0.52, '#334155', 0.34);

  // Staff in right hand with emissive orb.
  const staff = new THREE.Group();
  staff.position.set(0, -0.55, 0.06);
  staff.add(cyl(0.035, 0.045, 1.5, '#7c4a21', 0, 0.35, 0, 7));
  const orb = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#ffe9a3' }),
  );
  orb.position.y = 1.18;
  staff.add(orb);
  armR.add(staff);
  group.add(blobShadow(0.55));

  return {
    group,
    animate: (phase, amp, bob) => {
      const swing = Math.sin(phase) * 0.75 * amp;
      armL.rotation.x = swing;
      armR.rotation.x = -swing * 0.55; // staff arm swings less
      legL.rotation.x = -swing;
      legR.rotation.x = swing;
      body.position.y = 0.85 + bob;
      head.position.y = 1.62 + bob;
      hood.position.y = 1.92 + bob;
      scarf.position.y = 1.38 + bob;
    },
  };
}

/** Round rule-creature: body, belly, ears/horns, tail, big eyes. */
export function buildCreature(color: string): THREE.Group {
  const group = new THREE.Group();
  const body = ball(0.42, color, 0, 0.5, 0);
  body.scale.set(1, 0.92, 1.05);
  group.add(body);
  const belly = ball(0.3, '#fff7e6', 0, 0.42, 0.2);
  belly.scale.set(0.85, 0.9, 0.7);
  group.add(belly);
  group.add(cone(0.13, 0.34, color, -0.24, 0.95, 0));
  group.add(cone(0.13, 0.34, color, 0.24, 0.95, 0));
  group.add(ball(0.09, '#ffffff', -0.16, 0.62, 0.36));
  group.add(ball(0.09, '#ffffff', 0.16, 0.62, 0.36));
  group.add(ball(0.045, '#1c1c28', -0.16, 0.62, 0.44));
  group.add(ball(0.045, '#1c1c28', 0.16, 0.62, 0.44));
  const tail = cone(0.14, 0.5, color, 0, 0.45, -0.48);
  tail.rotation.x = -1.1;
  group.add(tail);
  group.add(ball(0.13, color, -0.22, 0.1, 0.22));
  group.add(ball(0.13, color, 0.22, 0.1, 0.22));
  group.add(blobShadow(0.45));
  return group;
}

/** Emoji/text sprite on a canvas texture (district icons, 💤, ?). */
export function textSprite(text: string, size = 1.6, bg?: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (bg) {
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(64, 64, 58, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.font = '72px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  sprite.scale.set(size, size, 1);
  return sprite;
}

/** Wide pill label sprite (Lesson City gate signs). UI marker, not a model. */
export function labelSprite(text: string, color = '#ffd166'): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(18,11,51,0.88)';
    ctx.beginPath();
    ctx.roundRect(6, 22, 500, 84, 42);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, 256, 66, 470);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false,
  }));
  sprite.scale.set(7.2, 1.8, 1);
  return sprite;
}

export function buildStructure(kind: StructureKind): THREE.Group {
  const g = new THREE.Group();
  switch (kind) {
    case 'house': {
      g.add(box(3.4, 2.2, 3, '#e8dcc3', 0, 1.1, 0));
      const roof = cone(2.9, 1.7, '#b3543f', 0, 3.05, 0, 4);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1, 1, 0.88);
      g.add(roof);
      g.add(box(0.8, 1.5, 0.1, '#7c4a21', 0, 0.75, 1.53));
      g.add(box(0.7, 0.7, 0.1, '#ffe9a3', -1.05, 1.35, 1.53));
      g.add(box(0.7, 0.7, 0.1, '#ffe9a3', 1.05, 1.35, 1.53));
      g.add(box(0.45, 1.1, 0.45, '#9a8f7d', 1.1, 3.3, -0.6));
      break;
    }
    case 'campfire': {
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        g.add(ball(0.22, '#8d8d99', Math.cos(a) * 0.85, 0.14, Math.sin(a) * 0.85));
      }
      for (let i = 0; i < 3; i++) {
        const log = cyl(0.09, 0.09, 1.1, '#7c4a21', 0, 0.16, 0, 7);
        log.rotation.z = Math.PI / 2;
        log.rotation.y = (i / 3) * Math.PI;
        g.add(log);
      }
      const flame = cone(0.42, 1.15, '#fb8500', 0, 0.75, 0, 8);
      flame.name = 'flame';
      (flame.material as THREE.MeshLambertMaterial).emissive =
        new THREE.Color('#cc5500');
      g.add(flame);
      const core = cone(0.24, 0.8, '#ffd166', 0, 0.68, 0, 8);
      core.name = 'flame-core';
      g.add(core);
      break;
    }
    case 'station': {
      // Workbench / crafting station with a floating rule-rune.
      g.add(box(2.2, 0.18, 1.1, '#8a5a2b', 0, 0.95, 0));
      for (const [x, z] of [[-0.95, -0.4], [0.95, -0.4], [-0.95, 0.4], [0.95, 0.4]] as const) {
        g.add(box(0.16, 0.95, 0.16, '#6e4520', x, 0.48, z));
      }
      g.add(box(0.55, 0.4, 0.55, '#5b8e7d', -0.6, 1.24, 0));
      g.add(cyl(0.2, 0.26, 0.5, '#c3a6ff', 0.55, 1.3, 0, 8));
      const rune = textSprite('∫', 0.9);
      rune.name = 'rune';
      rune.position.y = 2.2;
      g.add(rune);
      break;
    }
    case 'fence': {
      for (const x of [-1, 0, 1]) {
        g.add(box(0.14, 1.05, 0.14, '#8a5a2b', x, 0.52, 0));
        g.add(cone(0.13, 0.22, '#8a5a2b', x, 1.15, 0, 4));
      }
      g.add(box(2.3, 0.13, 0.08, '#a06a35', 0, 0.82, 0.05));
      g.add(box(2.3, 0.13, 0.08, '#a06a35', 0, 0.4, 0.05));
      break;
    }
    case 'museum': {
      // Pavilion: stall counter, posts, striped roof, stored-rule crates.
      g.add(box(3.6, 1.0, 1.6, '#8a5a2b', 0, 0.5, 0.6));
      for (const [x, z] of [[-1.9, -1.2], [1.9, -1.2], [-1.9, 1.4], [1.9, 1.4]] as const) {
        g.add(cyl(0.09, 0.09, 3.1, '#6e4520', x, 1.55, z, 7));
      }
      const roof = cone(3.1, 1.5, '#7b2d8b', 0, 3.85, 0.1, 4);
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1, 1, 0.72);
      g.add(roof);
      g.add(box(0.8, 0.8, 0.8, '#a06a35', -2.4, 0.4, -0.4));
      g.add(cyl(0.42, 0.48, 0.95, '#8a5a2b', 2.4, 0.48, -0.4, 9));
      const rune = textSprite('∑', 1.0);
      rune.name = 'rune';
      rune.position.y = 2.5;
      g.add(rune);
      break;
    }
    case 'gate': {
      // Knowledge gate: two stone pillars, lintel, glowing ring.
      for (const x of [-2.6, 2.6]) {
        g.add(cyl(0.45, 0.6, 4.4, '#b8b2a4', x, 2.2, 0, 9));
        g.add(ball(0.52, '#ffd166', x, 4.65, 0));
        g.add(box(1.3, 0.5, 1.3, '#a89f8d', x, 0.25, 0));
      }
      g.add(box(6.4, 0.55, 0.9, '#b8b2a4', 0, 4.55, 0));
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.7, 0.14, 9, 28),
        new THREE.MeshBasicMaterial({ color: '#2ee6a8' }),
      );
      ring.position.y = 2.3;
      ring.name = 'gate-ring';
      g.add(ring);
      break;
    }
    case 'chest': {
      g.add(box(1.1, 0.62, 0.75, '#8a5a2b', 0, 0.31, 0));
      const lid = cyl(0.38, 0.38, 1.1, '#a06a35', 0, 0.62, 0, 10);
      lid.rotation.z = Math.PI / 2;
      lid.scale.set(1, 1, 0.98);
      g.add(lid);
      g.add(box(0.2, 0.34, 0.08, '#ffd166', 0, 0.52, 0.4));
      g.add(box(1.14, 0.1, 0.79, '#5e3d1a', 0, 0.6, 0));
      break;
    }
  }
  g.add(blobShadow(kind === 'house' || kind === 'museum' ? 2.6 : kind === 'gate' ? 3.2 : 1.1, 0.25));
  return g;
}

/** District gate: two pillars, torus arch, floating icon, ground ring. */
export function buildGate(color: string, icon: string, locked: boolean): THREE.Group {
  const g = new THREE.Group();
  const pillarColor = locked ? '#4a4a58' : '#e8dcc3';
  for (const x of [-2.3, 2.3]) {
    g.add(cyl(0.42, 0.55, 4.6, pillarColor, x, 2.3, 0, 9));
    g.add(ball(0.5, locked ? '#55555f' : color, x, 4.85, 0));
    g.add(box(1.25, 0.5, 1.25, pillarColor, x, 0.25, 0));
  }
  const arch = new THREE.Mesh(
    new THREE.TorusGeometry(2.3, 0.3, 9, 22, Math.PI),
    lambert(locked ? '#55555f' : color),
  );
  arch.position.y = 4.6;
  g.add(arch);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(3.1, 3.55, 36),
    new THREE.MeshBasicMaterial({
      color: locked ? '#6b6b78' : color, transparent: true,
      opacity: 0.75, side: THREE.DoubleSide, depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  ring.name = 'gate-ring';
  g.add(ring);
  const sprite = textSprite(locked ? '?' : icon, 1.9, locked ? '#33333f' : color);
  sprite.name = 'gate-icon';
  sprite.position.y = 7.6;
  g.add(sprite);
  if (locked) {
    // Mystery silhouette: dark translucent fog cone swallowing the gate.
    const fog = new THREE.Mesh(
      new THREE.ConeGeometry(5.2, 11, 18, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#23233a', transparent: true, opacity: 0.42,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    fog.position.y = 5.5;
    fog.name = 'mystery-fog';
    g.add(fog);
  }
  return g;
}

/** Ruin POI: broken columns + fallen lintel + glowing rune stone. */
export function buildRuin(color: string): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.4, 0.5, 3.1, '#b8b2a4', -1.5, 1.55, 0, 9));
  g.add(cyl(0.4, 0.5, 1.7, '#a89f8d', 1.5, 0.85, 0.3, 9));
  const lintel = box(3.6, 0.45, 0.8, '#b8b2a4', -0.2, 3.35, 0);
  lintel.rotation.z = -0.1;
  g.add(lintel);
  const fallen = cyl(0.38, 0.38, 1.8, '#a89f8d', 0.4, 0.4, 1.4, 9);
  fallen.rotation.z = Math.PI / 2;
  fallen.rotation.y = 0.5;
  g.add(fallen);
  const stone = box(0.8, 1.15, 0.35, '#6b7280', 0, 0.58, -0.6);
  stone.rotation.x = -0.12;
  g.add(stone);
  const rune = textSprite('∑', 0.85, color);
  rune.name = 'rune';
  rune.position.set(0, 1.75, -0.6);
  g.add(rune);
  g.add(blobShadow(2.1, 0.25));
  return g;
}

export function disposeObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = (mesh as THREE.Mesh).material as
      THREE.Material | THREE.Material[] | undefined;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of mats) {
      // Shared lambert cache materials survive; dispose the rest.
      if (![...matCache.values()].includes(m as THREE.MeshLambertMaterial)) {
        const withMap = m as THREE.MeshBasicMaterial;
        if (withMap.map) withMap.map.dispose();
        m.dispose();
      }
    }
  });
}

/** Stylized primitive horse (mount fallback / pony): trot-animated. */
export function buildHorse(color = '#8a5a2b'): {
  group: THREE.Group; animate: (phase: number, amp: number) => void;
} {
  const group = new THREE.Group();
  const body = ball(0.62, color, 0, 1.05, 0);
  body.scale.set(0.85, 0.85, 1.55);
  group.add(body);
  const neck = box(0.34, 0.85, 0.42, color, 0, 1.55, 0.85);
  neck.rotation.x = -0.55;
  group.add(neck);
  const head = box(0.34, 0.4, 0.78, color, 0, 1.92, 1.18);
  head.rotation.x = 0.35;
  group.add(head);
  group.add(cone(0.09, 0.3, color, -0.14, 2.18, 0.95));
  group.add(cone(0.09, 0.3, color, 0.14, 2.18, 0.95));
  const mane = box(0.12, 0.9, 0.3, '#4a2f16', 0, 1.62, 0.68);
  mane.rotation.x = -0.55;
  group.add(mane);
  const tail = cone(0.16, 0.85, '#4a2f16', 0, 1.05, -1.0);
  tail.rotation.x = 0.7;
  group.add(tail);
  group.add(box(0.72, 0.16, 0.8, '#c0392b', 0, 1.5, -0.05)); // saddle
  const legs: THREE.Group[] = [];
  for (const [x, z] of [[-0.3, 0.62], [0.3, 0.62], [-0.3, -0.62], [0.3, -0.62]] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.95, z);
    const leg = cyl(0.1, 0.08, 0.95, color, 0, -0.48, 0, 7);
    pivot.add(leg);
    group.add(pivot);
    legs.push(pivot);
  }
  group.add(blobShadow(1.15, 0.3));
  return {
    group,
    animate: (phase, amp) => {
      legs.forEach((leg, i) => {
        leg.rotation.x = Math.sin(phase + (i % 2 === 0 ? 0 : Math.PI)) * 0.55 * amp;
      });
      body.position.y = 1.05 + Math.abs(Math.sin(phase)) * 0.07 * amp;
    },
  };
}

/** Primitive boat: hull, mast, sail (raft = no sail). */
export function buildBoat(withSail = true, big = false): THREE.Group {
  const g = new THREE.Group();
  const s = big ? 1.7 : 1;
  const hull = box(1.7 * s, 0.7 * s, 3.6 * s, '#7c4a21', 0, 0.35 * s, 0);
  g.add(hull);
  const bow = cone(0.85 * s, 1.5 * s, '#8a5a2b', 0, 0.4 * s, 2.3 * s, 4);
  bow.rotation.x = Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.scale.set(1, 1, 0.55);
  g.add(bow);
  g.add(box(1.9 * s, 0.18 * s, 3.8 * s, '#a06a35', 0, 0.75 * s, 0));
  if (withSail) {
    g.add(cyl(0.07 * s, 0.09 * s, 3.4 * s, '#6e4520', 0, 2.2 * s, 0.2 * s, 7));
    const sail = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9 * s, 2.2 * s),
      new THREE.MeshLambertMaterial({ color: '#fff7e6', side: THREE.DoubleSide }),
    );
    sail.position.set(0, 2.5 * s, 0.28 * s);
    sail.name = 'sail';
    g.add(sail);
    const flag = box(0.55 * s, 0.32 * s, 0.04, '#c0392b', 0.3 * s, 3.95 * s, 0.2 * s);
    g.add(flag);
  }
  return g;
}
