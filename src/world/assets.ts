/**
 * Optional GLB asset pipeline. Everything degrades gracefully: no
 * manifest, a 404, or a broken GLB simply leaves the primitive in place.
 * Manifest: /assets3d/manifest.json (see types.parseManifest — the real
 * v2.0 CC0 pack is bridged there: bbox scale normalization, species ->
 * creature aliases, composite house/museum/gate/station structures).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { parseManifest, type AssetEntry, type AssetManifest } from './types';

const manifestCache = new Map<string, Promise<AssetManifest>>();

/**
 * Fetch + cache the bundled manifest. Assets ship inside the APK, so
 * the manifest is cached hard (no `no-cache` revalidation on the
 * critical path — AUDIT Bug 1 aggravator) and shared by preload,
 * engine and credits within a session.
 */
export function fetchManifest(url: string): Promise<AssetManifest> {
  let pending = manifestCache.get(url);
  if (!pending) {
    pending = (async (): Promise<AssetManifest> => {
      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) return {};
        const raw: unknown = await res.json();
        return parseManifest(raw, url);
      } catch {
        return {}; // offline / missing manifest is a normal state
      }
    })();
    manifestCache.set(url, pending);
  }
  return pending;
}

export interface LoadedModel {
  group: THREE.Group;
  animations: THREE.AnimationClip[];
}

const loader = new GLTFLoader();
const cache = new Map<string, Promise<LoadedModel | null>>();

function normalizedGroup(
  scene: THREE.Object3D, entry: AssetEntry, scaleMul = 1,
): THREE.Group {
  const group = new THREE.Group();
  if (entry.center) {
    // Place bbox center-x/z and min-y at the holder origin (grounded).
    scene.position.set(-entry.center[0], -entry.center[1], -entry.center[2]);
  }
  // v2.2: real shadow map — GLBs cast+receive; standard materials get
  // a moderated HDRI response so the env light does not wash colours.
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material)
        ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (std.isMeshStandardMaterial) std.envMapIntensity = 0.55;
      }
    }
  });
  group.add(scene);
  group.scale.setScalar((entry.scale ?? 1) * scaleMul);
  group.rotation.y = entry.rotationY ?? 0;
  group.position.y = (entry.yOffset ?? 0) + (entry.hover ?? 0);
  return group;
}

/**
 * Load (and cache) a GLB, normalized: bbox scale/centering/hover from
 * the manifest bridge. Composite entries assemble cloned parts; a part
 * that fails to load is skipped, never fatal.
 */
export function loadModel(entry: AssetEntry): Promise<LoadedModel | null> {
  let pending = cache.get(entry.url);
  if (!pending) {
    if (entry.parts && entry.parts.length > 0) {
      pending = Promise.all(entry.parts.map(async (p) => {
        const model = await loadModel(p.entry);
        if (!model) return null;
        const clone = cloneModel(model);
        // Part transform replaces the entry's own placement: keep the
        // normalized inner group, re-scale/rotate/offset the wrapper.
        const wrapper = new THREE.Group();
        wrapper.add(clone);
        wrapper.position.set(p.offset[0], p.offset[1], p.offset[2]);
        wrapper.rotation.y = p.rotationY ?? 0;
        if (p.scaleMul && p.scaleMul !== 1) {
          wrapper.scale.setScalar(p.scaleMul);
        }
        return wrapper;
      })).then((wrappers) => {
        const ok = wrappers.filter((w): w is THREE.Group => w !== null);
        if (ok.length === 0) return null;
        const group = new THREE.Group();
        for (const w of ok) group.add(w);
        return { group, animations: [] };
      }).catch(() => null);
    } else {
      pending = loader.loadAsync(entry.url)
        .then((gltf) => ({
          group: normalizedGroup(gltf.scene, entry),
          animations: gltf.animations,
        }))
        .catch(() => null);
    }
    cache.set(entry.url, pending);
  }
  return pending;
}

/**
 * Clone a loaded model for another entity (SkeletonUtils so skinned
 * rigs clone correctly; geometry/materials stay shared and cheap).
 */
export function cloneModel(model: LoadedModel): THREE.Group {
  return skeletonClone(model.group) as THREE.Group;
}

/**
 * Pick an animation clip by suffix. Author prefixes are stripped
 * ("CharacterArmature|Idle" -> "idle") and exact suffix matches win,
 * so "idle" never resolves to Idle_Sword / Flying_Idle when a plain
 * Idle exists, and "flying_idle" is reachable explicitly.
 */
export function pickClip(
  clips: THREE.AnimationClip[], names: string[],
): THREE.AnimationClip | null {
  const suffix = (c: THREE.AnimationClip) =>
    (c.name.split('|').pop() ?? c.name).toLowerCase();
  for (const name of names) {
    const want = name.toLowerCase();
    const exact = clips.find((c) => suffix(c) === want);
    if (exact) return exact;
  }
  for (const name of names) {
    const want = name.toLowerCase();
    const hit = clips.find((c) => suffix(c).startsWith(`${want}_`)
      || suffix(c).endsWith(`_${want}`));
    if (hit) return hit;
  }
  for (const name of names) {
    const hit = clips.find(
      (c) => c.name.toLowerCase().includes(name.toLowerCase()));
    if (hit) return hit;
  }
  return null;
}

/**
 * Warm the manifest + hero GLB caches from the title screen so
 * Continue/New Game reveals the real hero immediately, with no
 * primitive flash and no swap (AUDIT Bug 1 fix 4).
 */
export async function preloadHeroAssets(
  manifestUrl = `${import.meta.env.BASE_URL}assets3d/manifest.json`,
): Promise<boolean> {
  const manifest = await fetchManifest(manifestUrl);
  const hero = manifest.hero;
  if (!hero) return false;
  return (await loadModel(hero)) !== null;
}
