# Math Universes v2.5 — OSS Three.js / WebGL Games & Tech Survey

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

**Date:** 2026-12-23 · **Stack assumed:** Three.js + Capacitor (Android WebView), offline APK, vanilla JS unless stated
**Target device:** Samsung Galaxy M12 — Exynos 850, Mali-G52 MP1, 720×1600, 90 Hz panel (specs via search result below)
**Rule honoured:** research only. No game code edited. Nothing here is device-verified; every perf number is a budget/estimate to prove on the M12, not a measured fps claim.

---

## 0. Executive verdict (read this first)

**Adopt (P0):** Three.js core + addons patterns (InstancedMesh/BatchedMesh, GLTFLoader, SkeletonUtils, BufferGeometryUtils), three-mesh-bvh for static collision/raycast, stylized opaque water + vertex-colour terrain + capped instanced grass (shader patterns, not whole demos), pooled instanced particles (own thin system first; three.quarks only if authoring need proves it).

**Adopt conditionally (P1):** Rapier (only if v2.5 truly needs dynamic bodies/vehicle/boat physics — otherwise capsule-vs-BVH/heightfield is cheaper), troika-three-text (Latin/digits/signs only until Arabic shaping is proven; self-host fonts), pmndrs/postprocessing (one merged cheap pass at reduced resolution, or none).

**Study patterns, do NOT adopt as dependencies (P2):** ecctrl, drei, three-nebula. Reason is architectural, not quality: ecctrl/drei require React Three Fiber; migrating a working vanilla Capacitor game to React to get a controller is the most expensive possible way to buy a capsule controller. Port their *ideas* (floating capsule, shape-cast grounding, slope/step handling, camera damping, adaptive DPR) into vanilla code.

**Study only / reject code & assets:** Astray (Unlicense — the one exception: code may be taken), HexGL (MIT repo but CC BY-NC headers in 9 files + separately-licensed audio — take feel, not files), Trigger Rally Online (GPL-3.0 code, content explicitly not licensed for redistribution), 0 A.D. web (GPL-2.0-or-later code, CC BY-SA 3.0 art/audio), Freeciv-web (AGPL-3.0 client, GPL server). Copyleft code pasted into Math Universes would relicense the game; that is a product decision, never an accident.

**The single biggest M12 lever is not a library.** It is: cap pixel ratio, cap draw calls, kill transparent overdraw, one shadow cascade or fake blob shadows, and chunked instancing with distance culling. Every item below is judged against that.

---

## 1. M12 performance budget (the yardstick for every item)

Galaxy M12: Exynos 850 (Cortex-A55 class CPU), Mali-G52 **MP1** (single-core Mali — entry GPU), 720×1600 display. Source: https://www.phonearena.com/phones/compare/Samsung-Galaxy-M12,Samsung-Galaxy-A03s,Nokia-C110/phones/11575,11813,12151

Derived budgets (estimates, to validate with `renderer.info` + on-device fps overlay):

| Budget | Target (30 fps stable, 60 in light scenes) | Hard ceiling | Why |
|---|---|---|---|
| Drawing buffer | ≤ 720×1600 native; prefer pixelRatio cap 1.25–1.5 over CSS size | Never DPR 2–3 uncapped | 720×1600 = 1.15 Mpx. Each full-screen pass re-shades all of it. Mobile WebGL guidance: cap DPR ~1.5, render-scale down for fill-heavy scenes — https://www.mysimulator.uk/content/tutorials/mobile-webgl-optimization.html |
| Draw calls / frame | **60–120** | 200 | A55 CPU + WebView JS: each call is JS + driver overhead. Mid-range phone guidance ~150–400; M12 is below mid-range, so budget under it. |
| Visible triangles | **80k–180k** | 250k | Mali-G52 MP1 vertex throughput; skinned/grass triangles count double (shadow pass). |
| Transparent overdraw | ≤ ~1.5× screen area total | 2× | TBDR tile memory + blending is the classic Mali killer: particles, grass alpha, water, fog planes, glow sprites all stack. |
| Shadow map | 1024², tight frustum, only hero casters; or blob shadows | 2048² | Shadow pass re-draws casters: doubles their draw calls + triangles. |
| Texture memory | ≤ ~64–96 MB resident, 512² typical, 1024² max, KTX2/ETC2 if pipeline allows | — | Shared RAM with WebView; ASTC support must be checked on device, ETC2 is the safe Android baseline. |
| JS frame work | ≤ 6–8 ms | 12 ms | Leaves GPU + compositor room inside 33 ms (30 fps). Physics + animation + AI + GC all share this. |
| Allocations/frame | ~0 in hot loop | — | GC pauses in WebView read as hitches. Pool vectors/particles. |

**Capacitor/WebView warnings:** hardware acceleration must stay on (software rendering = single-digit fps); handle `webglcontextlost` (backgrounding) with reload/rebuild; verify viewport/insets on the real M12 rather than trusting `viewport-fit=cover`. Background: https://chipi.github.io/orrery/docs/rfc/RFC-018

**Quality scaling (take from drei's AdaptiveDpr/PerformanceMonitor pattern, implement vanilla):** rolling frame-time average → step pixelRatio 1.5 → 1.25 → 1.0, then grass/particle density, then shadow off. Never scale gameplay/physics.

---

## 2. Summary table

| # | Item | License (verified 2026-12-23) | Cost | M12 cost shape | Priority |
|---|---|---|---|---|---|
| 1 | three.js examples/addons | MIT (code); example assets vary | $0 | Depends entirely on which example | **P0 patterns** |
| 2 | ecctrl | MIT | $0, but React migration | CPU physics, ~0 draw calls | P2 study / port ideas |
| 3 | Rapier + demos | Apache-2.0 | $0 | WASM bundle + CPU step | P1 conditional |
| 4 | three-mesh-bvh | MIT | $0 | CPU saved; build-time cost | **P0** |
| 5 | three-nebula | MIT | $0 | Overdraw + CPU update | P2 (prefer quarks/own) |
| 6 | three.quarks | MIT | $0 | Batched; overdraw still applies | P1 if VFX authoring needed |
| 7 | pmndrs/postprocessing | Zlib (based on MIT three.js code) | $0 | Full-screen fill per pass | P1, one cheap pass max |
| 8 | troika-three-text | MIT | $0 | 1 draw/label, SDF atlas | P1 with Arabic caveat |
| 9 | drei patterns | MIT | $0, but React | Varies; some helpers are traps | P2 study |
| 10 | Water/terrain/grass demos | MIT (named repos); MPL-2.0 hex-map | $0 | Fill + instanced triangles | **P0 patterns, capped** |
| 11 | Astray | Unlicense (bundled libs keep theirs) | $0 | Tiny | P1 take maze idea/code |
| 12 | HexGL | MIT repo; CC BY-NC file headers; audio CC BY 3.0/PD | $0 | Low-poly, bloom-era | P2 study feel only |
| 13 | Trigger Rally Online | GPL-3.0 code; content not redistributable | $0 | Heightfield terrain + vehicle sim | Reject code/assets; study |
| 14 | 0 A.D. (web port) | GPL-2.0-or-later; art/audio CC BY-SA 3.0 | $0 | Far above M12 budget as-is | Reject; study systems |
| 15 | Freeciv-web | AGPL-3.0 client; GPL server | $0 | Turn-based, low GPU | Reject code; study map/UI |

---

## 3. Item-by-item

### 3.1 three.js examples & addons — mrdoob/three.js

- **Source / license:** https://github.com/mrdoob/three.js/ — MIT License. **Trap:** example *models/textures/audio* are not all MIT; some are non-commercial. Code yes, assets check per-file or use own/CC0.
- **Why it succeeded:** it is the canonical, maintained reference for the exact renderer we ship. Every addon (loaders, controls, postprocessing, physics bridges) is tested against core, so patterns don't rot. Hundreds of single-file examples = fastest way to steal a *technique* without a dependency.
- **Literally take (patterns/addon modules, tree-shaken):**
  - `InstancedMesh` + per-instance colour for trees/rocks/grass tufts/coins — one draw call per species per chunk.
  - `BatchedMesh` (core since ~r159) for many different low-poly props sharing one material — one draw call, per-object frustum culling.
  - `BufferGeometryUtils.mergeGeometries` for static city geometry (walls, roofs) per chunk/material.
  - `GLTFLoader` + `SkeletonUtils.clone` for skinned characters; Draco/KTX2 loaders **only** if asset pipeline actually emits those formats (decoder WASM/JS is bundle + init cost; offline = self-host decoders, no CDN).
  - `AnimationMixer` crossfades; `LOD` objects for hero props; fog + hemisphere/directional light rig from examples.
  - Physics example structure (`physics_rapier_*`) as integration reference if Rapier is adopted — note the stock Rapier addon loads from CDN at runtime, which violates offline; bundle `@dimforge/rapier3d-compat` instead.
- **Do not take:** `Water`/`Ocean` examples with planar reflection render targets, `EffectComposer` chains copied wholesale, `MeshStandardMaterial` everywhere with env maps, example HDRIs/textures without license check.
- **Cost:** $0. Bundle: core three is the price already paid; each addon imported adds KBs — import named modules, never `three/examples/jsm` wholesale.
- **M12 perf:** instancing turns e.g. 500 trees from 500 draw calls into ~5. Triangles unchanged (instancing saves calls, not vertices) — LOD + culling save triangles. Fill: standard material + shadows + fog is fine; transmission/reflection materials are not.
- **Priority:** **P0.** This is the foundation; v2.5 quality comes from using core correctly.
- **Bottleneck warnings:** (1) material/program count — every unique shader permutation compiles on first sight (hitch); pre-compile with `renderer.compile()` during loading screen. (2) `MeshStandardMaterial` + many lights: keep 1 directional + hemisphere, bake/emissive the rest. (3) Shadow-casting instanced meshes re-draw in shadow pass.

### 3.2 ecctrl — pmndrs/ecctrl

- **Source / license:** https://github.com/pmndrs/ecctrl/blob/HEAD/readme.md — MIT. Physics-driven character/vehicle/drone/custom-gravity controllers for React Three Fiber + Rapier; ShapeCast character controller, touch controls, animation states.
- **Why it succeeded:** it solves the exact hard part of third-person games — a *floating capsule* that hovers on a spring, shape-casts for grounding, handles slopes/steps/moving platforms, and feels good without full rigid-body character chaos. Vehicle/drone variants reuse the same ideas.
- **Literally take:** the *design*, reimplemented vanilla (~200–400 lines): capsule hover spring + damping, downward shape/ray cast for ground distance & slope normal, max-slope slide, step-up allowance, velocity-based turning with `damp` smoothing, camera follow with lag + collision pull-in, animation state from speed/grounded. If the project ever moves to R3F, adopt the package itself then.
- **Do not take:** the dependency today. It requires three ≥0.184-class + R3F 9 + react-three-rapier (version floors per its README badges) — i.e. React + reconciler + Rapier to move one character.
- **Cost:** $0 license; integration cost is the real price: full-stack migration (days–weeks + regression risk) vs porting ideas (hours).
- **M12 perf:** controller itself ~0 draw calls, negligible triangles/fill; cost is Rapier stepping + shape casts on CPU (see 3.3). React reconciler adds JS overhead per state change — keep per-frame data out of React state if ever adopted.
- **Priority:** **P2 study / P0 ideas.** Character feel is a v2.5 headline; buy it with a port, not a migration.
- **Bottleneck warnings:** floating-capsule tuning is feel-critical (spring stiffness vs step height vs slope); budget playtest iterations on M12 touch controls, not desktop keys. ShapeCast against trimesh colliders every frame is the CPU hot spot — collide against simplified colliders (capsules/boxes/heightfield), never render meshes.

### 3.3 Rapier (JS/WASM) + demos

- **Source / license:** Apache-2.0 (Dimforge). Evidence: https://firekeeper.ponderloft.com/licenses/ (Rapier @dimforge/rapier3d-compat, Apache-2.0) and three.js vehicle-controller example lineage noted at https://mazha.harisvsulaiman.com/vendor/RAPIER-NOTICE.txt
- **Why it succeeded:** deterministic, fast Rust physics compiled to WASM; character controller, vehicle controller, joints, sleeping, CCD; first-class JS bindings. The demos (vehicle, character, stacks) prove browser physics at 60 Hz on desktop.
- **Literally take (only if adopted):** `@dimforge/rapier3d-compat` bundled offline (WASM inlined — no CDN fetch); fixed-timestep accumulator (60 Hz physics, render interpolation optional); static colliders as heightfield + cuboids/capsules; dynamic bodies only for gameplay objects (crates, balls, boat, mounts); sleeping enabled; `world.step()` once per tick, sync transforms from bodies.
- **Do not take:** trimesh colliders for whole cities, ragdolls, destructible stacks, or physics for decoration. Do not adopt Rapier *just* for character grounding — BVH/heightfield capsule (3.4) does that cheaper.
- **Cost:** $0. Bundle: compat build embeds WASM (order ~1–2 MB class — measure actual APK delta before committing; do not quote from memory). Init time on A55: measure cold start.
- **M12 perf:** 0 draw calls/triangles/fill directly. CPU: tens of active bodies + simple colliders ≈ fine; hundreds of contacts or trimesh shape-casts = frame killer. Keep active dynamic bodies ≤ ~40, broadphase-friendly layout, sleep aggressively.
- **Priority:** **P1 conditional.** Adopt when a v2.5 feature list contains real dynamics (pushable blocks, boat buoyancy-lite, vehicle/mount, physics puzzles). Otherwise defer — every WASM MB and CPU ms must earn its place.
- **Bottleneck warnings:** (1) version pinning matters — behaviour changes between releases (e.g. convex-hull resting issues reported in newer versions); pin exact version, test settle behaviour. (2) Determinism ≠ free: fixed step + interpolation code is ours to write. (3) Character controller + moving platforms + slopes still needs tuning on top of Rapier.

### 3.4 three-mesh-bvh — gkjohnson/three-mesh-bvh

- **Source / license:** MIT. https://hysenlabs.com/projects/gkjohnson-three-mesh-bvh and package metadata https://npm.io/package/three-mesh-bvh (README claim: 500 rays vs 80k-polygon model at 60 fps on desktop-class hardware — treat as relative, not M12, evidence).
- **Why it succeeded:** turns three.js raycasting from O(triangles) into tree traversal; adds shapecast (swept shapes), closest-point queries — i.e. collision for characters against real level geometry without a physics engine.
- **Literally take:** `MeshBVH` on merged static chunk geometry; `raycaster.firstHitOnly = true` for ground/camera casts; shapecast capsule for character collision (the classic three-mesh-bvh character-controller example pattern); precompute BVH at build/load, serialize/deserialize instead of rebuilding per session; worker generation if build hitches.
- **Do not take:** BVH on skinned/morphing meshes (not dynamic — separate SkinnedMeshBVH exists, API younger); per-prop BVHs where a box/capsule test suffices.
- **Cost:** $0, small JS dependency.
- **M12 perf:** saves CPU massively vs brute raycast; 0 draw calls/triangles/fill. Memory: BVH typed arrays per chunk — budget it, dispose chunks on unload. Build time for big merged geometry can hitch: build during loading, per chunk, or ship serialized.
- **Priority:** **P0.** Best value-per-byte in this survey for a third-person world: ground snapping, camera collision, interaction picking, enemy line-of-sight.
- **Bottleneck warnings:** many geometry groups = many BVH roots = slower queries — merge by material first. Local-vs-world space mistakes are the classic bug; wrap queries in one helper. BVH is collision *queries*, not dynamics — no stacking/pushing without extra code (that's Rapier's job, 3.3).

### 3.5 three-nebula — creativelifeform/three-nebula

- **Source / license:** MIT. https://hysenlabs.com/projects/creativelifeform-three-nebula (emitters/initializers/behaviours, JSON system definitions, optional WebGPU entry — irrelevant on M12 WebView; use WebGL path).
- **Why it succeeded:** declarative particle systems (fire/smoke/stars) defined in JSON, engine beside three.js rather than patched into it; long-lived, many examples.
- **Literally take:** only if JSON-authored effects are wanted: 2–3 hero effects (campfire, magic burst, level-up) with hard particle caps. Otherwise take the *vocabulary* (emitter rate, lifetime, size-over-life, colour-over-life) for our own pooled system.
- **Do not take:** sprite-heavy smoke/fire at desktop counts; per-particle objects without pooling.
- **Cost:** $0.
- **M12 perf:** draw calls small if batched per system; **fill is the cost** — additive/alpha sprites stack overdraw fast. Cap: ≤ ~300–600 alive soft particles on screen total, small screen size, no full-screen smoke. CPU update per particle in JS — keep counts low.
- **Priority:** **P2.** Superseded for our case by three.quarks (batched renderer, editor) or a 150-line pooled `Points`/instanced-quad system we control fully.
- **Bottleneck warnings:** transparent sorting + overdraw + GC from behaviour objects; test worst case (camera inside the effect) not the pretty angle.

### 3.6 three.quarks — Alchemist0823/three.quarks (particle alternative)

- **Source / license:** MIT. https://hysenlabs.com/projects/alchemist0823-three-quarks (batched renderer keeps many emitters in few draw calls; visual editor exists).
- **Why it succeeded:** Unity-Shuriken-like authoring (curves, bursts, trails) with batched rendering — VFX artists can iterate without code; high npm adoption.
- **Literally take (if VFX authoring becomes the bottleneck):** runtime only, effects authored in editor and shipped as data; global alive-particle budget enforced in code regardless of authored values.
- **Cost:** $0; bundle larger than hand-rolled — measure.
- **M12 perf:** draw calls ~1 per batch/material — good. Triangles trivial (quads). Fill identical physics to 3.5: overdraw budget still rules. Trails = extra geometry, cap segments.
- **Priority:** **P1 conditional.** Default v2.5: own pooled instanced-quad particles (sparks, leaves, dust, splash, confetti) — full control, zero dependency, predictable M12 cost. Switch only if effect count/complexity explodes.
- **Bottleneck warnings:** editor-authored values tuned on desktop will silently exceed M12 fill budget; clamp at load.

### 3.7 Postprocessing — pmndrs/postprocessing (+ three.js built-in)

- **Source / license:** Zlib; original code based on mrdoob/three.js contributors under MIT. https://github.com/pmndrs/postprocessing
- **Why it succeeded:** merges many effects into one `EffectPass` shader instead of one full-screen pass per effect — the only sane way to do bloom+vignette+tonemapping together; mature effect library (Bloom, SMAA, SSAO, DOF, chromatic aberration…).
- **Literally take (maximum):** ONE merged pass: vignette + subtle colour grade/tonemapping + FXAA-or-SMAA *if* aliasing at capped pixel ratio is unacceptable. Render composer at ≤ native buffer, ideally 0.75× with upscale. Bloom only as selective, low-res, thresholded glow for magic/gate moments — or fake it with emissive + additive sprite halos (cheaper, art-directable).
- **Do not take:** SSAO, DOF, motion blur, god rays, HalfFloat HDR buffers on M12. Never mix pmndrs EffectComposer with three/addons EffectComposer (incompatible buffers).
- **Cost:** $0.
- **M12 perf:** each pass = full-screen fill: at 720×1600 that's 1.15 M fragment invocations per pass before overdraw; HalfFloat doubles bandwidth. Draw calls +1–5, triangles +2/pass — irrelevant; **fill/bandwidth is everything** on Mali. One cheap merged pass ≈ acceptable; three passes ≈ frame budget gone.
- **Priority:** **P1, optional.** Ship v2.5 with a quality toggle: post ON (one pass) / OFF (direct render). Default by measured frame time on M12.
- **Bottleneck warnings:** composer disables default MSAA path — aliasing tradeoff must be judged on device at real pixel ratio. Tone mapping/colour space double-application is the classic washed-out bug; set pipeline once, screenshot-test.

### 3.8 troika-three-text

- **Source / license:** MIT. https://protectwise.github.io/troika/troika-three-text/ (SDF text, font parsing + atlas generation in worker, glyphs patched into three materials).
- **Why it succeeded:** crisp text at any distance/angle, depth-tested in-world (occluded correctly, unlike DOM/CSS2D), shared glyph atlas makes many labels cheap; the standard for in-scene labels in R3F/drei (`Text`).
- **Literally take:** in-world signs, city names, floating damage/score numbers, formula plaques **in Latin/digits** — 1 draw call per label, billboarded or fixed, distance-culled, pooled. Self-host font files; **disable default CDN font resolution** (offline APK).
- **Do not take / critical caveat — Arabic:** complex shaping (joining, ligatures, bidi reordering) is exactly where SDF text libraries historically break. Math Universes is TR+AR: **Arabic strings and mixed AR+formula lines must be proven on device before any reliance**, otherwise Arabic stays in DOM HUD (browser shaping is correct for free) and troika handles Latin/digit signage only. Formulas: isolate LTR runs; never let bidi reorder symbols.
- **Cost:** $0 + font files (subset fonts to glyphs used; full Arabic font can be MBs).
- **M12 perf:** triangles = 2/glyph (a 20-char label = 40 tris) — trivial. Draw calls = labels visible; cap visible labels ≤ ~20, cull by distance/frustum. Fill: SDF alpha edges, small screen area — fine unless giant close-up text. Worker atlas generation avoids frame hitches; pre-warm glyphs during loading.
- **Priority:** **P1** for signage/numbers; **blocked for Arabic** until shaping test passes.
- **Bottleneck warnings:** atlas memory grows with unique glyphs/font sizes; one font, one weight, subset. Text sync (`sync()` callbacks) is async — handle pop-in during loading screen.

### 3.9 drei patterns — pmndrs/drei

- **Source / license:** MIT. https://github.com/pmndrs/drei (helpers for react-three-fiber; uses three-stdlib).
- **Why it succeeded:** it codified the pmndrs scene vocabulary — every R3F project stopped rewriting cameras, loaders, staging, and perf helpers. Its *catalogue* is a checklist of solved problems even for vanilla projects.
- **Literally take (patterns, reimplemented vanilla):**
  - `AdaptiveDpr` / `PerformanceMonitor` → our dynamic resolution/density scaler (§1).
  - `useGLTF` + preload → asset manifest with explicit preload/dispose per city chunk.
  - `Environment`/staging → one baked lighting rig + fog + background gradient (no HDR download).
  - `Billboard`, `Trail`, `Sparkles`, `Float` → cheap juice: billboarded icons, ribbon trails (capped segments), ambient sparkle points, idle bobbing.
  - `Html` occlusion lessons → keep HUD in DOM, project 3D anchors manually for the few labels that need it; DOM is for HUD, not world labels.
  - `Instances`/`Merged` → confirms instancing/batching strategy (3.1).
- **Do not take:** drei itself (React), `MeshTransmissionMaterial`/`MeshReflectorMaterial` (render-target fill traps), `Environment` presets (CDN HDRIs — offline + license + size), `ContactShadows` at high res (extra render pass; blob shadow texture is cheaper).
- **Cost:** $0; adoption cost = React migration, rejected (see 3.2).
- **M12 perf:** pattern-dependent; the perf helpers *save* fill, the material helpers *spend* it. Judge each ported pattern by §1 budgets.
- **Priority:** **P2 study.** Read its docs as a menu; port 4–6 patterns.
- **Bottleneck warnings:** drei examples are tuned for desktop marketing pages (DPR 2, transmission, reflections). Copying their *look* without their budget is how M12 fps dies.

### 3.10 WebGL water / terrain / grass demos

Representative verified sources:
- boona13/threejs-grass-water-shaders — MIT, stylized grass (InstancedMesh) + water plane extracted from a Tiny-Glade-inspired game: https://github.com/boona13/threejs-grass-water-shaders/commit/935a21cbc48bd5d0fe6b282af0c13bb533ea10b2
- cortiz2894/stylized-components — MIT, anime water (Voronoi cel + ripples) + instanced grass/flowers with trampling: https://github.com/cortiz2894/stylized-components
- gunyakov/three-hex-map — **MPL-2.0** (file-level copyleft — study, don't paste files), instanced terrain/water/grass/trees, one draw call per layer, chunked 10×10: https://@github.com/gunyakov/three-hex-map
- matthew-kissinger/threejs-field-grass — MIT, one instanced draw per grass layer, deterministic scatter, quality tiers: https://@github.com/matthew-kissinger/threejs-field-grass

- **Why they succeeded:** stylization beats simulation on weak GPUs. Flat colours, vertex wind, fresnel rim, foam edges, and instancing read as "lush" at a fraction of realistic water/grass cost. Chunking + one-draw-per-layer is the recurring architecture.
- **Literally take:**
  - **Terrain:** CPU-baked heightfield chunks (64×64 or 96×96 segments/chunk ≈ 8k–18k tris/chunk, 4–9 chunks visible), vertex colours by height/slope (grass/sand/rock/snow) — zero splat textures, zero extra passes. `computeVertexNormals()` once; analytic `heightAt(x,z)` for placement/grounding. Flatten pads under cities.
  - **Water (sea gate!):** single plane/chunk, custom shader: depth-ish colour gradient by distance-to-shore baked in vertex colour or shore mask texture, scrolling normal-ish sparkle (procedural, no normal map fetch storm), fresnel to sky colour, animated foam edge. **Opaque or alpha≈0.9**, no reflection/refraction render targets, no planar mirror. 1 draw call.
  - **Grass:** instanced cross-quads/tufts, `alphaTest` (not transparent sorting), vertex-shader wind bend, colour variation per instance, density falloff + hard distance fade (scale-to-zero in shader). Cap **3k–8k tufts visible** (≈ 12k–32k tris) near player only; flowers as sparse second instanced layer.
  - **Scatter:** deterministic seeded placement sampled from height function, slope/height masks, prefix-safe quality tiers (low tier = first N instances — no reshuffle pop).
- **Do not take:** GPU wave simulation render targets, Voronoi water at full res without profiling, 100k+ blade fields, grass shadow casting, transparent layered water.
- **Cost:** $0 (MIT repos; hex-map MPL-2.0 = ideas only).
- **M12 perf:** terrain+water+grass done this way ≈ 10–20 draw calls, 40k–80k tris, fill dominated by water plane area + grass alpha overdraw (alphaTest still shades discarded fragments — keep tufts small on screen, fade early).
- **Priority:** **P0 patterns.** This is the visual identity of Map 1 / sea / continent; it must be stylized-cheap, not realistic-expensive.
- **Bottleneck warnings:** (1) grass overdraw when camera is low inside the field — worst case test. (2) Shader `onBeforeCompile` patches break across three versions — prefer `ShaderMaterial`/node-free custom shaders we own, pin three version. (3) Terrain chunk seams/normals at borders — share edge heights, compute normals with border sampling.

### 3.11 Astray — wwwtyro/Astray

- **Source / license:** **Unlicense** (public domain dedication); bundled Three.js MIT, Box2dWeb zlib, jQuery MIT, KeyboardJS BSD. https://github.com/wwwtyro/Astray
- **Why it succeeded:** tiny complete game (2012): recursive-backtracker maze, Box2D physics ball, one dynamic light, readable in one sitting. Proof that constraint + mood beats scope.
- **Literally take:** maze generation algorithm (recursive backtracker / growing tree) for a Math-Universes labyrinth city/dungeon; grid→walls-as-boxes construction merged into one geometry; "dark + one warm light + glowing exit" mood recipe. Code may legally be copied (Unlicense) — still rewrite to modern three, don't ship r49-era code.
- **Cost:** $0.
- **M12 perf:** trivial — merged walls 1–few draw calls, <10k tris, fill dominated by darkness (cheap). Modern version: instanced wall blocks + fog.
- **Priority:** **P1** as a level-type (maze city / bandit labyrinth), not as engine.
- **Bottleneck warnings:** 2D physics pretending to be 3D is fine for a ball, wrong for a character — use BVH capsule (3.4) for hero, keep maze logic.

### 3.12 HexGL — BKcore/HexGL

- **Source / license:** repo MIT, **but** 9 source files carry pre-2015 CC BY-NC 3.0 headers and audio is CC BY 3.0 / public domain per-file. https://github.com/marginsystems/HexGL and licence analysis https://games.8bu.dev/games/hexgl/
- **Why it succeeded:** 2012 proof WebGL could feel AAA: speed sensation from camera FOV kick, chase-cam lag, boost pads, shield scrape feedback, bloom-era glow, tight track design — on low-poly geometry.
- **Literally take:** *feel* patterns only — FOV/speed lines/shake on boost, chase camera spring, checkpoint/lap structure for a mount/boat race mini-mode, HUD minimalism. No files, no audio, no textures (NC trap + ancient three r50dev code).
- **Cost:** $0 to study; copying files risks NC violation if game ever monetizes.
- **M12 perf:** its scene shape (one track, low tris, few materials) is M12-friendly; its bloom post chain is not (see 3.7 — fake glow).
- **Priority:** **P2 study** for mount/boat race feel.
- **Bottleneck warnings:** license archaeology is the warning: "MIT repo" ≠ every file MIT. Same check applies to every asset pack we ever import.

### 3.13 Trigger Rally Online — CodeArtemis/TriggerRally

- **Source / license:** GPL-3.0 for source code only; **content explicitly not licensed for redistribution**. https://games.8bu.dev/games/trigger-rally/ (desktop original: GPL family, per-file data licenses vary).
- **Why it succeeded:** full rally sim in browser: heightfield terrain from elevation data, custom vehicle physics (gears, suspension), ghost racing, track editor, IndexedDB persistence — all client-side three.js.
- **Literally take:** *architecture ideas* — heightfield terrain + analytic ground height for vehicle grounding, checkpoint/ghost structure, editor-as-data (track = JSON) thinking for lesson-city layout data. **No code, no tracks, no assets** (GPL + content withholding).
- **Cost:** $0 to study; code adoption would GPL the game.
- **M12 perf:** heightfield + one vehicle is cheap; its editor/online baggage is not relevant. Vehicle sim CPU in JS is fine for one vehicle.
- **Priority:** **Reject code/assets; P2 study** if mount/vehicle mode is built.
- **Bottleneck warnings:** custom two-part license is a trap for "open source = free to copy" assumptions. Verify per-repo, per-folder, per-file — as done here.

### 3.14 0 A.D. (incl. unofficial web/WASM port)

- **Source / license:** code GPL-2.0-or-later; art/audio CC BY-SA 3.0. https://sourcequest.games/games/0ad/ and licence text https://trac.wildfiregames.com/browser/ps/trunk/LICENSE.txt?rev=28031
- **Why it succeeded:** complete RTS with original engine (Pyrogenesis), data-driven entities, formations, AI, modding — decades of systems design in the open.
- **Literally take:** *systems thinking* only — data-driven unit/entity definitions (JSON stats → behaviour) for enemies/companions, minimap design (relevant to our GTA-style map: fog, icons, ping), tech-tree/progression gating analogies for lesson cities. **No code/assets** (GPL + ShareAlike).
- **Cost:** $0 to study.
- **M12 perf:** as-is, orders of magnitude over budget (hundreds of skinned units, pathfinding). Nothing performance-shaped transfers directly; the *data-driven* shape does.
- **Priority:** **Reject; P2 study** for minimap/data design.
- **Bottleneck warnings:** WASM port existence ≠ mobile viability. Don't let "it runs in a browser" imply "it runs on M12".

### 3.15 Freeciv-web — freeciv/freeciv-web

- **Source / license:** client AGPL-3.0, C server GPL. https://github.com/freeciv/freeciv-web (Three.js WebGL 3D client + 2D isometric client).
- **Why it succeeded:** full Civilization-like game in browser, multiplayer, longturn/async play, dual 2D/3D clients over one rules engine.
- **Literally take:** *ideas* — tile/world map readability, city-as-node progression on a world map (our lesson cities + sea gate are structurally a civ map), turn/async persistence patterns. **No code** (AGPL network copyleft is the strongest trap in this list).
- **Cost:** $0 to study.
- **M12 perf:** turn-based map rendering is cheap; irrelevant as a perf reference for third-person action.
- **Priority:** **Reject code; P2 study** for world-map/progression UX.
- **Bottleneck warnings:** AGPL obligations trigger on network use, not just distribution — never paste "just one file".

---

## 4. Recommended v2.5 tech stack (decision list)

1. **Renderer:** three.js pinned version, WebGL2, pixelRatio cap 1.5 with adaptive scaler to 1.0, `powerPreference: 'high-performance'`, antialias judged vs post pass on device.
2. **World:** chunked heightfield terrain (vertex colours), merged static geometry per chunk/material, InstancedMesh species, BatchedMesh props, distance culling + LOD, fog as draw-distance mask.
3. **Collision/character:** three-mesh-bvh shapecast capsule (ecctrl-inspired floating controller, vanilla), heightAt() fast path on terrain.
4. **Physics:** none by default; Rapier compat bundled **only** behind a feature flag if dynamic bodies ship.
5. **Water/grass/sky:** custom stylized shaders (§3.10), gradient sky dome + fog, fake glow sprites; no render-target effects.
6. **Particles:** own pooled instanced-quad system, global alive + overdraw caps; three.quarks only on proven authoring need.
7. **Text:** DOM HUD (AR+TR correct shaping); troika for Latin/digit world signage after offline-font + Arabic tests.
8. **Post:** optional single merged pmndrs pass (vignette/grade/FXAA) with OFF toggle; no bloom/SSAO/DOF by default.
9. **Assets:** GLTF, merged/instanced, 512² textures typical, subset fonts, self-hosted decoders/fonts — **zero CDN at runtime** (offline law).
10. **Licence hygiene:** THIRD-PARTY-NOTICES in APK/repo listing every adopted item above with its license; per-file check for any example/pack asset; copyleft (GPL/AGPL/MPL/CC-BY-SA/NC) = study-only unless product decision says otherwise.

## 5. Bottleneck warnings — consolidated (the ways v2.5 dies on M12)

1. **Fill-rate death:** uncapped DPR + post passes + transparent particles/grass/water stacking. Mitigate: §1 budgets, adaptive scaler, worst-case camera tests.
2. **Draw-call death:** per-prop meshes, per-label meshes, shadow casters. Mitigate: instancing/batching/merging, label caps, blob shadows.
3. **CPU death:** brute raycasts, trimesh physics, per-frame allocations, React state per frame. Mitigate: BVH, simplified colliders, pooling, vanilla loop.
4. **Compile/hitch death:** shader permutations + BVH builds + atlas generation mid-gameplay. Mitigate: loading-screen pre-compile/pre-warm, serialized BVH.
5. **Memory death:** 2048² textures, un-disposed chunks, full fonts/HDRIs. Mitigate: texture budget, dispose on chunk unload, subset/self-host.
6. **License death:** NC headers (HexGL), withheld content (Trigger Rally), AGPL/GPL paste (Freeciv/0 A.D.), example assets (three.js). Mitigate: §4.10, per-file verification before import — as modelled in this survey.
7. **Offline death:** CDN fonts/decoders/HDRIs (troika default, drei presets, Rapier addon). Mitigate: bundle everything, airplane-mode test.
8. **Arabic death:** SDF text shaping/bidi corrupting AR or formulas. Mitigate: DOM for AR, troika gated by shaping test, LTR-isolated formulas.

## 6. Verification notes

- Licenses above were checked via web search on 2026-12-23 against repo/package/licence pages linked per item; star counts/versions in sources are snapshots, not relied upon.
- M12 specs (Exynos 850 / Mali-G52 MP1 / 720×1600) from PhoneArena comparison linked in §1. If his unit is a different regional variant, re-check GPU before locking budgets.
- All fps/triangle/draw-call figures are **budgets and estimates**, not measurements. Proof requires: renderer.info overlay + frame-time graph on the physical M12, worst-case scenes (grass field low camera, sea shore, city centre, particle burst), airplane mode, 10-minute thermal soak.
