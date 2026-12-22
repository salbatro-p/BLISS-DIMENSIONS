# Asset Audit v2.1 — no hand-made visible models

Date: 2026-12-22. Scope of this change: `public/assets3d/` (32 new GLBs +
manifest additions), `THIRD_PARTY_NOTICES.md`, this audit. No engine/UI
code was edited here; §7 is the exact integration list for the engine/UI
agents.

**Owner rule applied:** everything visible exists as a free asset on the
internet — search well and find it. A missing model is a search failure,
not a reason to hand-make or give up early. Procedural code may shape
layout (heightfield, placement, instancing); visible dressing is real
downloaded models.

## 1. Result in one paragraph

v2.0 already swapped GLBs in for the hero, companions, placed structures,
POI chests, base decor and instanced scatter — but district huts/gate/
crystal, POI ruins, the build ghost, pony/glider, all boats, island
dressing, clouds and cosmetics were still primitive/from-scratch, and
there were no far-continent enemy models at all. This change adds
**32 downloaded GLBs (3,974,756 bytes added, under the 4 MB budget)**:
5 far-continent enemies (zombie, wolf predator, demon monster, giant,
elf), horse, hang glider, 3 boat tiers, wizard hat, and 21 environment
pieces for districts/biomes/continent (hut, ruin column+arch, shrine,
guard tower, castle gate, crystal, cloud, dock, bridge, cactus, dead
tree, snow pine, grave, banner, windmill, temple, mountain group,
torch, bonfire, shipwreck). 30 are CC0 1.0; 2 (glider, wizard hat) are
CC-BY 3.0 Poly by Google with attribution recorded. One honest gap
remains: a redistributable low-poly **cape** (see §5). Pack total is now
**76 assets, 7,817,552 bytes**.

Art-family harmony: Quaternius flat-colour low-poly is the spine (hero,
creatures, enemies, most env — same author as v2.0), Kenney env as in
v2.0, KayKit shrine/grave/dead-tree (same flat low-poly family, one
small gradient texture), Poly by Google glider/hat (flat colours).
All files load with plain `GLTFLoader` — no Draco/Meshopt decoder
(the elf's meshopt/quantization was decoded during optimization).

## 2. Placeholder audit (v2.0 code → replacement)

"Already GLB" = v2.0 swapped a downloaded model in after load; the
primitive only showed during load / on load failure. Integration must
still hide/remove those primitives so they are never the visible model
(see §7.4).

| # | Placeholder (where) | v2.0 state | Replacement asset id / action |
|---|---|---|---|
| 1 | District huts (box + cone roof, `engine.rebuildDistricts`) | primitive only (FINAL_REPORT deferred) | **`env-hut`** ×2 per district (tint/scale variants) |
| 2 | District gate (cyl pillars + torus arch, `primitives.buildGate`) | primitive only | **`env-castle-gate`** + **`env-ruin-column`** pair + **`env-banner`**; keep icon sprite + ground ring (UI markers) |
| 3 | District crystal (octahedron) | primitive only | **`env-crystal`** (tint per district colour) |
| 4 | District/base plaza disc + ring | flat ground marking | Keep as ground decal/UI marking (not a model); dress edge with `env-banner`/`env-torch` |
| 5 | Build ghost preview (`engine.setGhost`, primitive structure, translucent) | primitive only (deferred) | **No new asset needed:** clone the real structure GLB (`structure-house/campfire/station/fence/chest/museum/gate` composites) and apply the existing translucent material override + ring |
| 6 | Encounter figures (`engine.showFigures`) | GLB creatures, primitive creature on missing key | Keep; add enemy keys for ambush/risk: `enemy-zombie`, `enemy-predator`, `enemy-monster`, `enemy-giant`, `enemy-elf` (all animated: idle/walk/run/attack/death/hit) |
| 7 | Bandit ambush figures | creature GLBs (no humanoid bandit) | `enemy-elf` (Shoot_OneHanded/Punch) + `enemy-zombie` as ambush cast; optional extra `Orc` candidate in §6 (budget-excluded) |
| 8 | Glider wing (pink box on primitive horse) | primitive only | **`vehicle-glider`** (real hang glider, CC-BY 3.0); hero hangs under frame, no horse |
| 9 | Pony/horse mount (`primitives.buildHorse`) | primitive only | **`mount-horse`** (animated Idle/Walk/Gallop/Eating/Death) |
| 10 | Cart mount | already GLB (`env-cart`) | keep |
| 11 | Creature mounts (fox/dragon) | already GLB | keep |
| 12 | Boat: raft tier (`primitives.buildBoat(false)`) | primitive only | **`vehicle-raft`** (wooden rowboat) |
| 13 | Boat: sailboat tier (`buildBoat(true)`) | primitive only | **`vehicle-sailboat`** |
| 14 | Boat: galleon tier (`buildBoat(true,true)`) | primitive only | **`vehicle-ship`** (3-mast sail ship) |
| 15 | Hero fallback (capsule hero) | GLB hero swaps in; primitive until load/failure | Keep GLB; hide primitive until load resolves (never show capsule as the hero) |
| 16 | Companion fallback (round creature) | GLB creatures swap in | Same: hide primitive until load resolves |
| 17 | Placed structures house/campfire/station/fence/chest/museum/gate | GLB composites swap in | Keep; hide primitive child until swap (initial-flash fix) |
| 18 | POI chest | GLB chest swaps in (`swapPoiChests`) | Keep |
| 19 | POI ruin (`primitives.buildRuin` columns/lintel) | primitive only ("ruins stay primitive") | **`env-ruin-column`** ×2 (one scaled/tilted) + **`env-ruin-arch`** + `env-crystal`/`env-torch`; keep rune sprite |
| 20 | POI shrine (v2.1 kind) | new kind, no model yet | **`env-shrine`** + `env-torch` pair |
| 21 | POI tower (v2.1 kind) | new kind, no model yet | **`env-tower-guard`** (+ `env-banner`) |
| 22 | POI camp (v2.1 kind) | new kind, no model yet | `env-tent` (existing) + **`env-bonfire`** + `env-crate`/`env-barrel` (existing) + `env-banner` |
| 23 | POI risk (v2.1 kind) | new kind, no model yet | Enemy group (`enemy-*`) + `env-grave`/`env-tree-dead`/`env-torch` dressing |
| 24 | Mystery island ruin + chest | primitive, never swapped | `env-ruin-arch` + `env-ruin-column` + `env-chest` (existing) + **`env-shipwreck`** on shore + `env-tree-palm` (existing) |
| 25 | Campfire flame cones over GLB pit | effect cones (fire) | Keep as fire effect, or use **`env-bonfire`** logs + flame effect; the pit/logs are a real model either way |
| 26 | Fences (placed + base line) | already GLB (`env-fence`, `env-fence-doorway`, `env-fence-gate`) | Keep |
| 27 | Trees/rocks/bush/mushroom/grass/flower scatter | already GLB instanced | Keep; add biome variants §4: `env-tree-pine-snow`, `env-tree-dead`, `env-cactus`, `env-mountain` |
| 28 | Base signpost pole | GLB signpost swaps in, primitive hidden | Keep |
| 29 | Base decor (tent/cart/barrel/crate/lantern/chest/…) | already GLB | Keep; add `env-well`-style props only from §6 candidates if budget allows later |
| 30 | Clouds (flattened spheres, instanced) | primitive only | **`env-cloud`** instanced (same instancing path as scatter) |
| 31 | Sky dome, sun/moon balls, stars, rain, water, terrain mesh | rendering/particles/heightfield | Not models — procedural layout/rendering is allowed; visible dressing on them is GLB |
| 32 | Blob shadows, gate rings, text/emoji sprites, HP-style markers | UI/effects | Keep (interface, not world models) |
| 33 | Wizard-hat cosmetic (cylinder + cone) | primitive only | **`cosmetic-wizard-hat`** (CC-BY 3.0) |
| 34 | Cape cosmetic (plane) | primitive only | **GAP** — no redistributable low-poly cape found after multi-library search (§5); remove cape cosmetic or swap slot to a downloaded shield/backpack later (§6) |
| 35 | Creature collar/armor gear | badge sprite only, no model | No model in this pack (budget); candidates in §6 |
| 36 | Far-continent enemies | did not exist | **`enemy-zombie`, `enemy-predator` (wolf), `enemy-monster` (demon), `enemy-giant`, `enemy-elf`** — all real downloaded animated models |
| 37 | Far-continent dressing | did not exist | `env-tree-dead`, `env-cactus`, `env-grave`, `env-banner`, `env-torch`, `env-bonfire`, `env-tower-guard`, `env-shrine`, `env-dock` (landing) |
| 38 | Sea crossing / shores | water + primitive boat | `env-dock` both shores + `env-bridge` (river/short spans) + boat tiers above |

## 3. New assets (32) — source + license per model

Sizes are the shipped (optimized) GLB bytes. Bbox is world-space
`[x,y,z]` size as authored (node transforms applied, same method as the
v2.0 manifest — verified byte-identical bbox on hero/fox/tree).
"Target height" is the recommended `TARGET_HEIGHT` value for the
manifest bridge (world metres); where footprint matters more than
height, the resulting width/length is noted. Animation names in the
file keep author prefixes; suffixes are listed here.

| id | file | bytes | tris | license | source (title — author) | animations (suffix) | bbox size | target height (m) |
|---|---|---:|---:|---|---|---|---|---|
| `enemy-zombie` | `enemies/zombie.glb` | 457,044 | 7,822 | CC0 1.0 | [Zombie — Quaternius](https://poly.pizza/m/VlXjG0N8Eg) | Death, HitReact, Idle, Idle_Attack, Punch, Run, Walk | [1.888, 1.362, 0.683] | 1.8 |
| `enemy-predator` | `enemies/predator-wolf.glb` | 327,748 | 1,962 | CC0 1.0 | [Wolf — Quaternius](https://poly.pizza/m/P1gU3Qkr9r) | Attack, Death, Gallop, Idle, Walk | [1.065, 2.681, 5.553] | 1.0 |
| `enemy-monster` | `enemies/monster-demon.glb` | 358,204 | 6,712 | CC0 1.0 | [Demon — Quaternius](https://poly.pizza/m/LnfIziKv4o) | Death, HitReact, Idle, Punch, Run, Walk | [4.656, 3.12, 2.32] | 2.2 |
| `enemy-giant` | `enemies/giant.glb` | 233,080 | 3,812 | CC0 1.0 | [Giant — Quaternius](https://poly.pizza/m/BldaiPtyJa) | Attack, Death, HitRecieve, Idle, Run, Walk | [5.605, 3.92, 2.025] | 3.4 |
| `enemy-elf` | `enemies/elf.glb` | 307,744 | 2,594 | CC0 1.0 | [Elf — Quaternius](https://quaternius.com/packs/ultimatedanimatedcharacter.html) | Defeat, Idle, Punch, RecieveHit, Shoot_OneHanded, Walk | [158.177, 200.0, 84.457] | 1.8 |
| `mount-horse` | `mounts/horse.glb` | 365,852 | 2,182 | CC0 1.0 | [Horse — Quaternius](https://poly.pizza/m/qvTrSG9pZF) | Death, Eating, Gallop, Idle, Walk | [1.407, 4.824, 5.676] | 1.8 |
| `vehicle-glider` | `vehicles/glider.glb` | 14,512 | 384 | CC-BY 3.0 | [Hang glider — Poly by Google](https://poly.pizza/m/4WmEAyjrvW5) | — | [7.999, 1.553, 3.371] | 0.9 (width ≈4.6 m) |
| `vehicle-raft` | `vehicles/raft-boat.glb` | 13,060 | 224 | CC0 1.0 | [Boat — Quaternius](https://poly.pizza/m/5UEl54KsuC) | — | [4.669, 2.01, 9.011] | 0.8 (length ≈3.6 m) |
| `vehicle-sailboat` | `vehicles/sailboat.glb` | 56,776 | 1,020 | CC0 1.0 | [Sail Boat — Quaternius](https://poly.pizza/m/BgSZXwmm7k) | — | [0.403, 0.855, 0.989] | 2.8 |
| `vehicle-ship` | `vehicles/ship.glb` | 211,548 | 3,938 | CC0 1.0 | [Sail Ship — Quaternius](https://poly.pizza/m/cIzO4MBPqI) | — | [1.695, 3.85, 6.375] | 6.5 (length ≈10.7 m) |
| `cosmetic-wizard-hat` | `cosmetics/wizard-hat.glb` | 17,360 | 768 | CC-BY 3.0 | [Wizard hat — Poly by Google](https://poly.pizza/m/7VVumyY7L_u) | — | [5.106, 3.355, 5.131] | 0.55 |
| `env-hut` | `env/hut.glb` | 94,476 | 1,724 | CC0 1.0 | [Hut — Quaternius](https://poly.pizza/m/wxi3kAu5ey) | — | [1.464, 0.768, 1.175] | 3.2 |
| `env-ruin-column` | `env/ruin-column.glb` | 29,668 | 548 | CC0 1.0 | [Column — Quaternius](https://poly.pizza/m/wLubNpOTX4) | — | [1.304, 4.072, 1.304] | 3.6 |
| `env-ruin-arch` | `env/ruin-arch.glb` | 102,524 | 2,950 | CC0 1.0 | [Arch Round — Quaternius](https://poly.pizza/m/B9QABewqLv) | — | [3.092, 3.533, 0.491] | 3.8 |
| `env-shrine` | `env/shrine.glb` | 36,140 | 360 | CC0 1.0 | [Shrine — Kay Lousberg](https://poly.pizza/m/Qq8M5LSXQ2) | — | [1.099, 1.789, 1.099] | 1.6 |
| `env-tower-guard` | `env/tower-guard.glb` | 23,216 | 416 | CC0 1.0 | [Guard Tower — Quaternius](https://poly.pizza/m/sbaM8I229r) | — | [1.494, 3.837, 1.494] | 6.5 |
| `env-castle-gate` | `env/castle-gate.glb` | 145,800 | 2,064 | CC0 1.0 | [Castle Gate — Quaternius](https://poly.pizza/m/tKTchdiQzV) | — | [1.976, 0.737, 0.333] | 3.4 (width ≈9.1 m) |
| `env-crystal` | `env/crystal.glb` | 32,944 | 590 | CC0 1.0 | [Big Crystal — Quaternius](https://poly.pizza/m/pf5lzmgr2J) | — | [1.476, 1.655, 1.482] | 2.6 |
| `env-cloud` | `env/cloud.glb` | 27,188 | 480 | CC0 1.0 | [Cloud — Quaternius](https://poly.pizza/m/KdFNOVn1Gf) | — | [2.972, 1.632, 1.85] | 9.9 (width ≈18 m, instance) |
| `env-dock` | `env/dock-long.glb` | 92,096 | 1,688 | CC0 1.0 | [Dock Long — Quaternius](https://poly.pizza/m/bN9Oz3niNm) | — | [9.213, 7.803, 21.688] | 2.9 (length ≈8 m) |
| `env-bridge` | `env/bridge.glb` | 72,376 | 2,880 | CC0 1.0 | [Small Bridge — Quaternius](https://poly.pizza/m/j4KsIuJYnq) | — | [6.938, 2.617, 2.638] | 2.6 (span ≈6.9 m) |
| `env-cactus` | `env/cactus.glb` | 23,744 | 416 | CC0 1.0 | [Cactus — Quaternius](https://poly.pizza/m/HsEJgRLQWX) | — | [0.342, 1.411, 1.002] | 1.6 |
| `env-tree-dead` | `env/tree-dead.glb` | 66,240 | 1,496 | CC0 1.0 | [Tree Dead Large Deco — Kay Lousberg](https://poly.pizza/m/ZuvSMavX9P) | — | [2.302, 5.417, 1.614] | 5.5 |
| `env-tree-pine-snow` | `env/tree-pine-snow.glb` | 94,540 | 1,695 | CC0 1.0 | [Pine Tree with Snow — Quaternius](https://poly.pizza/m/17vQv2X5rh) | — | [1.254, 3.343, 1.393] | 6.0 |
| `env-grave` | `env/grave.glb` | 32,260 | 323 | CC0 1.0 | [Grave — Kay Lousberg](https://poly.pizza/m/znGrV0V80y) | — | [2.0, 2.129, 1.0] | 1.1 |
| `env-banner` | `env/banner.glb` | 33,724 | 564 | CC0 1.0 | [Banner — Quaternius](https://poly.pizza/m/svYG8KZxjq) | — | [2.361, 3.799, 0.219] | 3.4 |
| `env-windmill` | `env/windmill.glb` | 123,588 | 1,714 | CC0 1.0 | [Windmill — Quaternius](https://poly.pizza/m/WUbU1Nct2W) | — | [1.336, 1.611, 0.942] | 7.5 |
| `env-temple` | `env/temple.glb` | 291,092 | 5,412 | CC0 1.0 | [Temple — Quaternius](https://poly.pizza/m/CE2Mn7lh6A) | — | [2.191, 4.329, 2.191] | 9.0 |
| `env-mountain` | `env/mountain-group.glb` | 57,520 | 717 | CC0 1.0 | [Mountain Group — Quaternius](https://poly.pizza/m/a52gSEEq8X) | — | [3.575, 2.445, 2.463] | 12 (backdrop) / 7 (scatter) |
| `env-torch` | `env/torch.glb` | 22,824 | 386 | CC0 1.0 | [Torch — Quaternius](https://poly.pizza/m/Gq38E7hFZw) | — | [0.278, 1.151, 0.438] | 1.8 |
| `env-bonfire` | `env/bonfire.glb` | 29,448 | 602 | CC0 1.0 | [Bonfire — Quaternius](https://poly.pizza/m/Azj9hJwwwG) | — | [0.407, 0.112, 0.362] | 0.5 (width ≈1.8 m) |
| `env-shipwreck` | `env/shipwreck.glb` | 180,420 | 3,170 | CC0 1.0 | [Ship Wreck — Kenney](https://poly.pizza/m/4qia78IBmZ) | — | [28.502, 59.208, 80.492] | 10.3 (length ≈14 m) |
Optimization applied (same recipe family as v2.0): duplicate/unused
animation clips stripped (zombie/wolf/horse shipped with the same clip
set twice — prefixed + unprefixed; enemies keep
idle/walk/run-or-gallop/attack/death/hit, elf keeps
idle/walk/punch/shoot/defeat/hit), then prune/dedupe/resample via
glTF-Transform, no geometry compression, textures ≤512px embedded.
The elf additionally had EXT_meshopt_compression + KHR_mesh_quantization
decoded so no decoder is needed at runtime.

License verification: every Poly Pizza model page was fetched and its
embedded `Licence` field read (`CC0 1.0` for 30 models, `CC-BY 3.0` for
glider + wizard hat) — not inferred from search snippets. The elf's
pack page (quaternius.com) states License CC0; see §5 for its download
path. Per-asset evidence strings are in `manifest.json`
(`licenseEvidence`), credits in `THIRD_PARTY_NOTICES.md`.

## 4. World dressing by biome and district (all downloaded models)

Existing v2.0 scatter (tree/oak/pine/palm, bush, mushroom, grass,
flower, rock ×2) plus the new pieces cover every biome in
`terrain.classifyBiome` and every district theme. Instancing-friendly:
all env pieces are static, single/few-material, ≤5.4k tris (most <2k).

| Biome / place | Dressing (asset ids) |
|---|---|
| beach / shore | `env-tree-palm`, `env-dock`, `env-shipwreck`, `vehicle-raft`, `env-rock-large` |
| meadow | `env-tree-default`, `env-tree-oak`, `env-bush`, `env-flower-red`, `env-grass-large`, `env-windmill`, `env-hut`, `env-fence` |
| forest | `env-tree-pine-tall`, `env-mushroom-group`, `env-bush`, `env-tree-dead` (clearings), `env-torch` (paths) |
| dry-grass / far continent | `env-cactus`, `env-tree-dead`, `env-grave`, `env-banner`, `env-rock-tall`, `env-bonfire` |
| rock / highland | `env-mountain`, `env-rock-large`, `env-rock-tall`, `env-crystal`, `env-ruin-column` |
| snow | `env-tree-pine-snow`, `env-rock-tall`, `env-crystal` |
| sky / weather | `env-cloud` (instanced, replaces sphere clouds); rain/stars stay particles |
| power-plains ⚡ | `env-windmill`, `env-banner`, `env-crystal`, `env-hut` |
| trig-district 🌊 | `env-dock`, `env-bridge`, `vehicle-sailboat`, `env-tree-palm` |
| explog-tower 🗼 | `env-tower-guard` (tall), `env-banner`, `env-crystal` |
| structure-forge 🔥 | `env-workbench-anvil` + `env-workbench` (existing), `env-bonfire`, `env-torch`, `env-crate`, `env-barrel` |
| limit-gate 🚪 | `env-castle-gate`, `env-ruin-arch`, `env-ruin-column`, `env-banner`, `env-lantern` (existing) |
| integral-vault 🏦 | `env-temple`, `env-shrine`, `env-crystal`, `env-chest` (existing) |
| far continent (exam waves) | `enemy-zombie/predator/monster/giant/elf` at camp/risk POIs; `env-tree-dead`, `env-grave`, `env-cactus`, `env-torch`, `env-banner`, `env-dock` landing |
| mystery island | `env-ruin-arch`, `env-ruin-column`, `env-shipwreck`, `env-tree-palm`, `env-chest` |

## 5. Hard searches — what was tried (search-failure discipline)

Libraries searched per model: Poly Pizza (per-model licence field),
Quaternius pack pages, Kenney kit pages, KayKit (itch + Poly Pizza
author uploads), OpenGameArt, itch.io free packs, plus web search for
CC0/permissive GLB sources. Synonyms tried per slot are listed where
the first term failed.

- **Elf** (hardest): Poly Pizza `Elf/Elven/Elf Archer/Female Elf/Fairy/
  Druid` — no Quaternius elf upload (only unrelated results).
  OpenGameArt elf/dark-elf are **CC-BY-SA 3.0** (rejected: copyleft).
  KayKit has no elf. itch: Standout7 LOWPO elf pack is CC0 but free
  tier is FBX-only (GLB is paid); Grigory_Petrov "Elf Archer Lyra" is
  royalty-free with unclear redistribution terms; Vuena blocky elf is
  in the paid pack. **Found:** Quaternius *Ultimate Animated Character
  Pack* contains `Elf` and its pack page states **License CC0** — but
  the official Google Drive download returned "Quota exceeded" on
  2026-12-22. Alternate mirror used (documented in manifest): a
  converted GLB of the same model (2,594 tris, page states CC0 1.0,
  file embeds `asset.copyright: CC0 1.0 … By Quaternius`). Retry the
  official Drive file later if provenance purism is wanted; the model
  and licence are the same.
- **Giant / troll / ogre**: Poly Pizza `Ogre/Troll/Giant/Orc` —
  Quaternius **Giant** (CC0, animated Attack/Death/Hit/Idle/Run/Walk)
  chosen; joney_lol Ogre not needed.
- **Predator**: `Wolf/Bear` — Quaternius **Wolf** (CC0, Attack/Gallop)
  chosen over Poly-by-Google bears (CC-BY, static).
- **Zombie**: Quaternius Zombie CC0 chosen; Quaternius "Animated
  Zombie" is **CC-BY 3.0** (rejected in favour of CC0).
- **Glider**: `Glider/Hang Glider/Paraglider/Delta Wing/Wingsuit/Kite`
  across Poly Pizza/Kenney/Quaternius/KayKit — the only real hang
  glider is Poly by Google **CC-BY 3.0** (permissive, attribution
  recorded). No CC0 hang glider found.
- **Wizard hat**: same — Poly by Google **CC-BY 3.0**; J-Toastie witch
  hat also CC-BY. No CC0 wizard hat found (Quaternius Wizard is a full
  character, hat not separate).
- **Cape — GAP**: Poly Pizza `Cape/Cloak/Scarf` has only a
  "Completionist Cape [Runescape]" (CC-BY by uploader, but a derivative
  of Jagex's design — IP risk, rejected). OpenGameArt capes are 2D/LPC.
  itch HHG capes are free-with-credit but licence forbids
  sharing/re-uploading the models themselves (incompatible with a
  public repo bundling the GLB). Mint CC0 cape is 1.1 MB / 19,906 tris
  realistic-style (breaks harmony + budget). **Recommendation:** drop
  the cape cosmetic, or re-skin the slot as a downloaded shield/
  backpack (§6). Do not keep the primitive plane.
- **Hut**: three Quaternius huts compared visually; closed hut with
  door (`wxi3kAu5ey`) chosen over A-frame shelters.
- **Ruin**: `Ruin/Column/Pillar/Arch` — Quaternius Modular Ruins
  column + arch (CC0) chosen; Google-Data-Arts ruined houses are
  CC-BY and off-family.
- **Raft**: Quaternius "Raft" is a yellow inflatable (off-family);
  wooden rowboat "Boat" chosen for the raft tier instead.
- **Dead tree**: Quaternius dead trees are 2.5 MB textured (rejected);
  KayKit Tree Dead Large (CC0, 66 KB) chosen.

## 6. Verified candidates NOT included (budget / licence / IP)

Available for a later pack if budget is raised; each was licence-checked
on its model page on 2026-12-22 unless noted.

| Candidate | Source | Licence | Why excluded |
|---|---|---|---|
| Orc (bandit figure) | https://poly.pizza/m/5vO2YJsPEf | CC0 1.0 | ~340 KB after strip — budget |
| Blacksmith (forge building) | https://poly.pizza/m/bV52eTG1Aj | CC0 1.0 | 654 KB even optimized — budget |
| Fantasy House / Stable | https://poly.pizza/m/BH2XHWUNmF | CC0 1.0 | ~407 KB — budget (hut + house composite cover it) |
| Tower (explog) | https://poly.pizza/m/iuMDwgTRMU | CC0 1.0 | budget; guard tower covers POI/district |
| Well | https://poly.pizza/m/QlqncKYxXb | CC0 1.0 | budget |
| Cannon (camp defence) | https://poly.pizza/m/J15vlPVvKK | CC0 1.0 | budget |
| Backpack (cosmetic slot) | https://poly.pizza/m/2g9Jm7kvIU | CC0 1.0 | budget (cape-slot alternative) |
| Shelter A-frame (camp) | https://poly.pizza/m/4MJWbyd6vw | CC0 1.0 | budget |
| Animated Zombie | https://poly.pizza/m/jkrEvQZb8J | CC-BY 3.0 | CC0 zombie preferred |
| Witch (figure) | https://poly.pizza/m/QBEOV9ZUT8 | CC-BY 3.0 | not needed |
| HHG capes (itch) | https://hyperhollowgames.itch.io/hhg-3d-models-capes | free-with-credit, no redistribution | licence vs public repo |
| Completionist Cape | https://poly.pizza/m/4bSdFtCi1Xp | CC-BY 3.0 (uploader) | Runescape derivative IP risk |
| Elf / Dark Elf (OpenGameArt) | https://opengameart.org/content/elf-game-ready-and-animated | CC-BY-SA 3.0 | copyleft |

## 7. Integration list for engine/UI agents (exact)

### 7.1 Manifest bridge (`src/world/types.ts`, not edited here)
- Add `TARGET_HEIGHT` entries from §3 (all 32 ids). Without them the
  bridge defaults to 1.2 m — wrong for temple/tower/ship/elf (elf bbox
  height is 200 units; default would make it 1.2 m only by luck of
  normalization, but giant/temple/ship would shrink to toys).
- Footprint cap currently applies only to `creature-*` ids; extend to
  `enemy-*` (monster/giant bbox width 4.7/5.6) or rely on target
  heights above (already chosen with footprint in mind).
- Aliases to add: `poi-ruin` → composite(column, arch, crystal),
  `poi-shrine` → `env-shrine`, `poi-tower` → `env-tower-guard`,
  `poi-camp` → composite(tent, bonfire, crate, banner),
  `district-hut` → `env-hut`, `district-gate` → composite(castle-gate,
  column×2, banner), `district-crystal` → `env-crystal`,
  `mount-pony` → `mount-horse`, `vehicle-glider` (already the id),
  `ship-raft/sailboat/galleon` → `vehicle-raft/sailboat/ship`,
  `cosmetic-hat` → `cosmetic-wizard-hat`, scatter variants
  `tree-snow` → `env-tree-pine-snow`, `tree-dead` → `env-tree-dead`,
  `cactus` → `env-cactus`, `cloud` → `env-cloud`.
- `decor-*` auto-alias only covers `env-*` ids; new env pieces get
  `decor-hut`, `decor-shrine`, etc. for free. Enemy/mount/vehicle/
  cosmetic ids are addressable directly by id (bridge registers every
  manifest id).

### 7.2 Engine swaps (`src/world/engine.ts` / `primitives.ts`)
1. District huts → `env-hut` clones; gate → castle-gate composite;
   crystal → `env-crystal` tinted per district.
2. POI ruin/shrine/tower/camp/risk → §2 rows 19–23; island → row 24.
3. Ghost → clone of the real structure GLB with translucent override
   (row 5); delete primitive ghost path.
4. Mounts: pony → `mount-horse` (Gallop/Walk/Idle by speed); glider →
   `vehicle-glider` alone (hero raised under frame; wing box and
   glider-horse deleted).
5. Ships: `setShip` tiers → `vehicle-raft` / `vehicle-sailboat` /
   `vehicle-ship` by owned tier (needs tier passed, not just speedMul).
6. Clouds → instanced `env-cloud` (replace sphere InstancedMesh).
7. Cosmetics: hat → `cosmetic-wizard-hat`; cape → remove (gap §5) or
   re-slot; delete primitive hat/cape meshes.
8. Encounter/continent figures → `enemy-*` keys with
   idle/walk/run/attack/death/hit suffix mapping (elf attack =
   `Shoot_OneHanded` or `Punch`, death = `Defeat`, hit =
   `RecieveHit` [sic, author spelling]; giant clips have a triple
   `EnemyArmature|` prefix — suffix matching already handles it).

### 7.3 UI / economy
- Shop mount `pony` assetKey → `mount-horse`; `glider` assetKey →
  `vehicle-glider`; ship items get assetKeys above.
- In-game credits must list all 76 models and **must** include the
  CC-BY attribution: "Hang glider and Wizard hat by Poly by Google,
  CC-BY 3.0" (legal requirement, not optional credit).
- Encounter director: far-continent waves use `enemy-*` figureKeys.

### 7.4 Primitive visibility rule
Primitives may remain in code as load-failure insurance only if they
are **never visible** in normal play: hide hero/companion/structure
primitive children until the GLB swap resolves (currently they flash
visible during load), and delete the primitive-only builders once
their GLB paths land (hut/gate/crystal/ruin/horse/boat/hat/cape/cloud).

## 8. Validation (real runs, 2026-12-22)

- Manifest JSON parses; 76 assets; `totalBytes` 7,817,552 equals the
  sum of `sizeBytes`; every file exists, starts with GLB magic
  `glTF`, and its on-disk size equals `sizeBytes` (script check, 0 bad).
- Added bytes: 3,974,756 (< 4 MB budget). Licences: 74× CC0 1.0,
  2× CC-BY 3.0.
- `gltf-transform validate` on new enemy/vehicle GLBs: clean except
  wolf `SKIN_SKELETON_INVALID`, which is present identically in the
  original download and in the already-shipped v2.0 fox (authoring
  quirk Three.js loads fine) — not introduced by optimization.
- Bbox method calibrated against v2.0 manifest: recomputed hero/fox/
  tree bboxes match the recorded values exactly.
- Thumbnails of hut/giant/demon/zombie/wolf/horse/glider/boats/shrine/
  temple/gate/tower/arch/column/dead-tree/snow-pine/windmill/dock/
  bridge/shipwreck/cloud visually checked against their titles.
- NOT verified here: in-engine rendering, animation playback, Galaxy
  M12 fps with the new models — engine integration + device test are
  the next step (his phone is the real test).
