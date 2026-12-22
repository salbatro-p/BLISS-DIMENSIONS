# Asset Audit v2.2 — Visual Overhaul + Animation + Physics

Date: 2026-12-22. All new assets CC0 1.0, downloaded directly (itch.io
free-download flow, Poly Haven CDN, OpenGameArt), converted glTF→GLB
locally, textures capped ≤512px (bark/rock 256px). No login, no paid
assets, offline-bundled under `public/assets3d/`, zero permissions.

## New sources

| Source | License | Downloaded | Used |
|---|---|---|---|
| KayKit Forest Nature Pack 1.0 FREE (Kay Lousberg) https://kaylousberg.itch.io/kaykit-forest | CC0 (License.txt in zip) | 6.4 MB zip | 20 models: 11 trees (round/cube/umbrella/pine/bare), 4 bushes, 4 rocks, grass tuft. Shared 1024 atlas downscaled to 512 JPEG embedded per GLB. |
| Quaternius Stylized Nature MegaKit Standard https://quaternius.itch.io/stylized-nature-megakit | CC0 (itch page) | 104 MB zip | 19 cherry-picked: CommonTree 1/3/5, Pine 1/5, DeadTree 2, Bush Common/+Flowers, Fern, Flower groups 3/4, Grass Tall/Wispy, Mushroom Common, Rock Medium 1/2/3, Plant Big, Clover. Bark/rock textures 256 JPEG, leaf/flower alpha 512 PNG quantized. |
| KayKit Adventurers 2.0 FREE https://kaylousberg.itch.io/kaykit-adventurers | CC0 (License.txt in zip) | 13 MB zip | Rogue_Hooded hero (7,185 tris, 668 KB) with Rig_Medium General+MovementBasic clips merged in: Idle, Walk, Run, Jump, Fall, Land, Hit, Death, Interact, PickUp, Throw. Bone names match the character rig; channels remapped by name. |
| Poly Haven https://polyhaven.com | CC0 | HDRI 1K 1.44 MB + 5 PBR sets 1K | `kloofendal_48d_partly_cloudy_puresky` downscaled 512×256 (368 KB) for environment lighting only (visible sky stays stylized gradient + sun disc — photo sky clashed with KayKit palette). grass_ground, sand_01, rock_face, snow_02, grass_path_3 diffuse+normal at 512, softened/saturated, blended with biome vertex colours in terrain splat shader (not raw photoreal). |
| OpenGameArt grass cards | CC0 | 3 PNG | grassbushcc005/006, vegetation_grass_card_03 at 512, instanced cross-quads (~4,800) with wind sway, wrapping around hero. |

Per-asset ids, sizes, triangles, bbox, source URLs and license
evidence: `public/assets3d/manifest.json` (54 new entries,
5,179,042 bytes; pack total 130 assets / 12,996,594 bytes).

## Why these, honestly

- KayKit Forest trees are chunky/stylized and match the KayKit hero;
  336–988 tris each, so they carry the instanced scatter (330 trees).
- MegaKit trees are textured and fuller but 1,646–6,565 tris each —
  too heavy for scatter on Galaxy M12. Only ~30 instanced as "hero
  trees" near spawn/districts/paths; CommonTree_1 and DeadTree_2 are
  single decor placements.
- Kenney v2.0/v2.1 models remain for structures/POIs/creatures and as
  scatter fallback if the new pack is absent.

## Engine changes (src/world)

- Camera: dist 12.5→9.6, pitch 0.42→0.36, FOV 58→55, shoulder
  offset, critically-damped spring follow, sprint FOV kick.
- Hero 2.05 m, blob shadow kept under GLB hero + real shadow map
  (PCFSoft 1024, ±38 m, hero-follow snapped), fill/rim light,
  HDRI environment (intensity 0.34), ACES exposure 1.06,
  golden-hour default time (0.66), fog far 190→260.
- Terrain: MeshStandardMaterial splat shader (grass/sand/rock/snow
  weights per-vertex + dirt paths base→districts and base→sea shore),
  160 segments, receiveShadow.
- Water: MeshStandardMaterial, scrolling normal map, env reflection.
- Scatter: quadrant-chunked instancing (frustum/shadow culling),
  cast shadows trees/megatrees/rocks, decor/district/POI distance
  culling. Adaptive quality ladder: resolution → shadows off →
  grass off when fps stays low.
- No bloom/post chain: full-screen pass is the wrong spend on
  Mali-G52-class GPUs; grading via ACES/exposure/fog. Documented gap.

## Animation

Locomotion state machine: idle/walk/run/jump/fall/land/swim/ride +
one-shots hit/interact/pickup/throw/death, crossfade blending
(0.07–0.28 s), walk/run timeScale synced to ground speed
(anti foot-slide). Public API: `jump()`, `setSprint(bool)`,
`applyKnockback(x,z,power)`, `playHeroClip(name)`, `animState`,
`physicsReady`; canvas dataset exposes animState/physics/airborne/
speed/fps/drawCalls/triangles for tests.
Companions crossfade idle/walk with speed-synced rate; encounter
figures prefer attack clips where the GLB has them.
Gaps: no swim/ride clip exists in KayKit Rig_Medium and Quaternius
Universal Animation Library uses an incompatible rig, so swim/ride
reuse walk/idle with body pitch — named, not faked. No foot IK
(terrain-follow + stride sync instead); IK on a chibi rig at this
camera distance was judged low value vs. risk.

## Physics

Rapier 3D (`@dimforge/rapier3d-compat` 0.21.0, Apache-2.0):
kinematic character controller vs static colliders from scatter
trees/megatrees/rocks, POIs, district gates and player placements
(boxes for house/museum), sliding, autostep, slope angles.
Gravity/jump/land, slope speed factor, knockback decay, mount turn
rate + lean, boat buoyancy from 4-point wave sampling.
Terrain height/water/sea-gate stay analytic (single height function;
cannot fall through the world) — deliberate hybrid.
Cost: lazy code-split chunk 4,334.91 kB (gzip 1,669.90 kB) loaded
only when the world starts; non-compat rapier3d needs
vite-plugin-wasm (out of scope) and cannon-es (MIT) has no character
controller. If WASM init fails, movement degrades to v2.1 analytic
(no obstacle collision) and dataset physics="fallback".
package.json/package-lock updated (dependency only; version bump is
the UI worker's — coordinator merges).

## Open-source patterns learned from (clean-room, no code copied)

- Three.js examples: instanced scatter, PMREM environment,
  onBeforeCompile material extension, AnimationMixer crossfades.
- Rapier character-controller documentation (dimforge) for
  controller configuration; Apache-2.0.
- Stillwater-style shared height function (already in v2.1).
No GPL code used or copied.
