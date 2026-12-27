# Math Universes v2.5 — OSS research synthesis (all angles)

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-23. Sources: the four angle files in
`docs/research_v25_parts/` (ai-animation, survival-world, threejs-tech,
ui-audio-systems), `docs/PLAN_v24.md`, `docs/REVIEW_v24.md`. Licenses were
checked in those passes on 2026-12-23; re-verify the exact pack/version
before any future download. Nothing here is device-verified; the Galaxy
M12 remains the real test. Companion decision list:
`docs/TAKE_LIST_v25.md` (literally everything, adopted/rejected).

## The one law that governs every row

**Steal systems, not code.** Ideas, patterns, grammars and algorithms are
not copyrightable; code and assets are.

- **Copyable** (keep notices, record in `THIRD_PARTY_NOTICES.md`):
  MIT / Apache-2.0 / BSD / ISC / Zlib / Unlicense / CC0. CC-BY only with
  attribution recorded.
- **Study-only** (read for grammar, reimplement in our own TypeScript,
  never paste): GPL / LGPL / AGPL / MPL file-copyleft / CC-BY-SA.
  Pasting copyleft code into the APK would relicense the whole game —
  that is an owner product decision, never an accident. AGPL is the
  strongest trap (network use triggers it); "MIT repo" ≠ every file MIT
  (HexGL carries CC BY-NC headers in 9 files; Trigger Rally withholds
  content; three.js example *assets* are not all MIT).
- **Rejected as foundation:** proprietary/closed (Vintage Story,
  UnReal World, Cogmind, Cascadeur), Mixamo (royalty-free use but no raw
  redistribution, no ML training, terms can change — a liability in an
  extractable APK + possibly-public repo while CC0 covers the same
  verbs), LLM companions (offline, M12, deterministic fairness),
  Crystal AI (MIT LICENSE vs GPLv3 source headers — contradictory).

Owner laws every adoption must obey: production only (no MCQ in
memorization), accuracy/no misconceptions, zero-knowledge entry
(flash teaches before it demands), tokens = shop currency, XP = unspent
hero power lost only by neglected review, sea = mastery gate, 15 lesson
cities, Gate + 8 black stones, third-person child-simple surface, clean
near-empty play screen, GTA side map tap-to-expand, TR + AR (Fusha, RTL,
math LTR-isolated), offline, zero permissions, free license-verified
assets only, no from-scratch assets (systems/code are ours), M12 budget,
visual-review loop, nothing final until the owner's M12 playtest grips.

## M12 budget (the yardstick)

Galaxy M12: Exynos 850 (Cortex-A55 class), Mali-G52 MP1, 720×1600.
Budgets (estimates to prove on device, not measured fps): drawing buffer
≤ native, pixelRatio cap 1.5 adaptive down to 1.0; draw calls 60–120
target, 200 hard ceiling; visible triangles 80k–180k, 250k ceiling;
transparent overdraw ≤ ~1.5× screen; shadow map 1024² tight frustum or
blob shadows; textures ≤ ~64–96 MB resident, 512² typical; JS frame
work ≤ 6–8 ms; ~0 allocations/frame in hot loops. The biggest lever is
not a library: cap pixel ratio, cap draw calls, kill transparent
overdraw, one shadow cascade or blobs, chunked instancing + distance
culling. AI math is never the bottleneck — skinned meshes, mixers, draw
calls, fill and shadows are. Degrade in order: boids → figure mixer
rate → LOS rate → shadow → pixel ratio. Never degrade input/recall.

## Angle 1 — AI / animation / companions

Verdict: do not add a second AI framework.

- **mistreevous (MIT, already in)** — keep as the only decision runtime;
  deepen with reusable subtrees + shared blackboard, tick 5–10 Hz
  staggered. Behavior3JS (MIT, stale) rejected as duplicate; its
  AGPL editor never vendored.
- **Utility AI / IAUS** (Dave Mark's published technique, clean-room) —
  ~70–120 line own scorer *inside* mistreevous: response curves
  (linear/quadratic/logistic/logit/step), IAUS compensation
  `score + (1-score)(1-1/n)score`, hysteresis/commitment + dwell to stop
  flip-flopping. Biggest "alive, not scripted" upgrade per line. P0.
- **GOAP** — no maintained JS/TS library (wmdmark/goap-js ISC PoC,
  goap-minimal, Unity C# references). Pattern only, one boss later,
  own ~150-line planner. P2; rejected as general enemy brain.
- **FSM vocabulary** (DCSS/Cogmind states: sleep/wander/seek/flee/
  cornered/withdraw) inside BT blackboards. P0 as vocabulary, no lib.
- **Perception/memory/alert** (Yuka/DCSS/Cogmind patterns): vision cone
  + hearing radius + `lastSeenPos` decaying ~8 s, shout propagation with
  stagger, investigation point, leash radius per site. LOS raycasts
  capped (1/agent at 4 Hz ≤25 m, coarse colliders). P0/P1.
- **Director + menace gauge** (Alien: Isolation pattern): omniscient
  director only hints; fair body-brain must see/hear; menace rises near
  player + failing recall, drains in calm; breathing room when pinned.
  P1 horror layer.
- **Steering** (Reynolds/OpenSteer MIT reference; Yuka MIT): own
  seek/arrive/flee/pursuit/evade/wander/separation + prioritised force
  summing. Full Yuka dependency rejected (duplicates mistreevous +
  director, second entity model to sync); revisit only for navmesh if
  interiors arrive. Boids (own, spatial hash, ≤80 instanced) P1.
  Dijkstra/influence maps (Brogue CE AGPL — pattern only) P1 arena-only.
  A*/navmesh deferred P2 (teleport-fade kinder for companions).
- **Animation clips:** KayKit Character Animations (CC0, same rig, 161
  clips) first; Quaternius UAL 1/2 (CC0, swim/crawl/zombie/parkour)
  second, retargeted **offline** via three.js SkeletonUtils (MIT) and
  baked, never runtime-retargeted on M12. Kenney animated packs CC0 P2
  (style clash). CMU mocap (acknowledgment terms, not pure CC0) P2/
  reject generally. Mixamo rejected (above). Cascadeur rejected
  (proprietary, paid export).
- **IK/procedural:** analytic two-bone IK own code P0 (foot planting
  kills "sliding statue"); three-ik (MIT, WIP/inactive) reference only,
  own ~80-line FABRIK for tails/spider legs; procedural spider pattern
  (majidmanzarpour, MIT) simplified to 6 legs = Denominator Spider P1.
  Procedural life overlays (breathing, look-at with saccades, blink,
  sway, squash) P0 — sine math, disable beyond 20 m. Ragdoll rejected
  for v2.5 (fake with flinch + knockback + fall clip).
- **Companions:** needs decaying on hours scale, restored by reviewing
  together (feeding = recall session); mistreevous + utility + steering
  follow (arrive at offset, separation, catch-up sprint, teleport-fade
  if stuck); journal of formulas learned together; TR/AR barks tied to
  real state; evolution at mastery gates. Companion never gives the
  answer during graded recall — category hint after failure, explanation
  after attempt. Roles: scout/carrier/shield/mirror/coward/rival.
  OSS refs (Termagotchi MIT, OpenPets MIT, AI-tamago MIT) patterns only;
  no LLM companion. P0 (v2.2 verdict: companions unexplained).
- **Roguelike design gold, copyleft code:** Brogue (AGPL), DCSS
  (GPL-2.0+, tiles mostly CC0), Cogmind (proprietary), Alien director,
  F.E.A.R. GOAP. Law: few enemy types, each one readable verb + one
  counter that is a math production, interacting with terrain/each
  other — not HP sponges.
- **Creative encounters** (production, never MCQ): bandit flash-recite
  upgraded, Echo Mimic (repeats your formula with one sign changed;
  moves only while you are silent), Asymptote Stalker (approaches as
  1/x while you produce limit steps), Denominator Spider (each correct
  simplification folds a leg), Derivative Hound (pursuit prediction;
  produce derivative at checkpoints), Integral Golem, Matrix Wolves,
  Probability Moths, Function Serpent, Investigation Squad,
  Persuade-the-Guard, Companion Forgetting, Final War GOAP boss,
  Silent Library, Rival Racer. v2.5 ships the first four new kinds.

## Angle 2 — Survival + world

- **Luanti** (engine LGPL-2.1+, art CC BY-SA): registry pattern
  (`registerRegion/Site/Figure/PropScatter` — a lesson city is data),
  schematic POI stamps, biome scatter tables, streaming rings.
  Anti-lesson: never ship an empty world. P0 pattern, P3 code. No voxel
  meshing in WebView.
- **VoxeLibre** (GPL/CC-BY-SA): tier-ladder shape (city tiers unlock
  same verbs at higher stakes), night as a clock with teeth. No hunger
  bar/crafting grid/mining. P1.
- **NodeCore** (MIT — the one Luanti game readable with attribution):
  in-world production altars, no-fail experimentation shrines. P0–P1,
  closest design cousin.
- **Exile** (GPL/CC-BY-SA): named-cause failure, one camp verb
  (rest+review+save+talk), season = review season. No thirst/temp sims.
  P1.
- **Terasology** (Apache-2.0 code, CC BY 4.0 art — most permissive):
  module boundaries with contracts; caretaker companions (XP loss made
  visible as a creature). Java voxel code does not port. P1.
- **Veloren** (GPL-3.0+): site graph + travel pacing, hired guides,
  album-wiki, towers. P0 site graph, P1 companions/wiki. Patterns only.
- **Vintage Story** (closed/source-available — design donor only):
  **forgetting field** (temporal stability → FSRS decay made spatial:
  overdue rules manifest as zones/night pressure, review restores),
  review storms, process altars, prospecting. P0 forgetting field.
  No code/assets/names/lore, no hunger/spoilage sim.
- **OpenMW** (GPL-3.0+): schedules-lite, hand-placed secrets, save
  hardening. Bethesda assets never. P1.
- **Flare** (GPL/CC-BY-SA): content schemas, seeded exam dungeon,
  rarity. P1.
- **CDDA + Bright Nights** (CC BY-SA / AGPL): presets, morale,
  persistent world; P0 as a scope razor (systems depth must not bury
  the clean screen).
- **UnReal World** (closed) + open alternatives: tone layer P2.
- **Godot OSS survival** (MIT engine/templates): headless pure logic,
  day-learn/night-review loop. P1 loop, P0 as process. No engine port.

Synthesis shape for v2.5: registry/scatter data discipline, forgetting
field, caretaker companions as the survival need, site-graph travel,
named-cause failure, camp verb — all logic-cheap, no new draw-call
systems.

## Angle 3 — Three.js / WebGL tech

- **three.js core + addons (MIT code; example assets vary — check
  per-file):** InstancedMesh per species/chunk, BatchedMesh for mixed
  props, mergeGeometries for static city geometry, GLTFLoader +
  SkeletonUtils.clone, AnimationMixer crossfades, LOD, fog + hemi/dir
  rig, `renderer.compile()` during loading. Not: reflective Water,
  wholesale EffectComposer, MeshStandardMaterial everywhere, example
  HDRIs. P0 patterns.
- **ecctrl (MIT):** floating-capsule controller design ported vanilla;
  dependency rejected (requires R3F + react-three-rapier = React
  migration to move one character). P2 study / P0 ideas.
- **Rapier (Apache-2.0, already in as compat bundle):** keep for the
  character controller; dynamic bodies capped ≤~40, simplified
  colliders, sleeping, fixed step. Not trimesh cities/ragdolls.
- **three-mesh-bvh (MIT):** P0 candidate for static raycast/LOS/camera
  collision (firstHitOnly, shapecast capsule, serialized BVH). Not on
  skinned meshes. Deferred in v2.5 implementation if terrain-LOS
  already covers perception cheaply — see TAKE_LIST.
- **Particles:** own pooled instanced-quad system first (global alive +
  overdraw caps ≤300–600 soft particles); three.quarks (MIT) P1 only
  if authoring need proves it; three-nebula (MIT) P2 superseded.
- **Postprocessing (pmndrs, Zlib):** at most ONE merged cheap pass
  (vignette/grade/FXAA) at ≤ native buffer with OFF toggle; no bloom/
  SSAO/DOF/motion blur/HalfFloat on M12. v2.5: no bloom/heavy post
  (owner constraint) — fake glow with emissive + additive sprites.
- **troika-three-text (MIT):** Latin/digits signage only until Arabic
  shaping is proven on device; self-host fonts, disable CDN. Arabic
  stays in DOM (browser shaping correct for free). P1 gated.
- **drei (MIT, React):** patterns only — AdaptiveDpr/PerformanceMonitor
  → vanilla dynamic resolution scaler; preload/dispose manifest;
  Billboard/Trail/Sparkles/Float juice. Not transmission/reflection
  materials, CDN HDRIs, high-res ContactShadows. P2 study.
- **Water/terrain/grass (MIT demos; hex-map MPL-2.0 ideas only):**
  vertex-colour heightfield chunks, opaque stylized water (1 draw, no
  reflection target), instanced alphaTest grass capped 3k–8k tufts,
  seeded prefix-safe scatter tiers. P0 patterns, capped.
- **Astray (Unlicense):** maze generation + dark/one-light mood for a
  labyrinth city. P1 level type.
- **HexGL / Trigger Rally / 0 A.D. / Freeciv-web:** feel/systems study
  only; code/assets rejected (NC headers / GPL + withheld content /
  GPL+CC-BY-SA / AGPL+GPL).
- Bottleneck deaths: fill-rate (DPR+post+transparency), draw-call
  (per-prop meshes, shadow casters), CPU (brute raycasts, allocations,
  React state per frame), compile hitch (shader permutations mid-game),
  memory (2048² textures, undisposed chunks), license, offline (CDN
  fonts/decoders), Arabic shaping. Capacitor: hardware acceleration on,
  handle `webglcontextlost`, verify insets on real M12.

## Angle 4 — UI / audio / quest / inventory / save / map / weather

- **Engines:** Godot (MIT) patterns only, no port (would lose
  KaTeX/RTL/React UI). EasyRPG/Solarus (GPL-3.0) grammar only.
  Ink/inkjs (MIT) knot/variable model; Yarn Spinner (MIT core, C#)
  line-ID localization lesson, runtime rejected. Dialogic/Dialogue
  Manager (MIT GDScript) condition/mutation shape. COGITO/GDQuest/
  starters (MIT) inventory/menu/save patterns.
- **UI:** Kenney UI Pack (CC0) 9-slice menus P0; one icon language
  (Lucide HUD/system, Kenney in-world/menu, emoji nowhere in chrome)
  P0 rule; framer-motion (MIT, in) transitions P1; RPG-Maker message
  box grammar P0 with dialogue; settings/accessibility screen P0;
  tracker-first HUD P0. Reject diegetic-everything, radial >6,
  hover-dependent, drag-only inventory.
- **Audio:** zzfx (MIT, in) keep; raw Web Audio PannerNode/
  StereoPanner spatialization P0 (cap ~8–12 voices, steal oldest);
  procedural ambience (filtered noise + LFO: wind/rain/sea/crickets)
  P0; generative music states day/night/encounter/title/victory
  (pentatonic-safe pad+pluck, duck under overlay) P0 scoped; Kenney
  audio CC0 subsets P1; vocalization bleeps P1; ZzFXM (MIT) P2;
  Howler (MIT) P2 conditional on sampled loops; Tone.js (MIT)
  rejected (~400 KB DAW for pads+stingers). Rules: unlock on gesture,
  one AudioContext, persisted mute/volume, horror audio always paired
  with a non-audio telegraph.
- **Quest/dialogue:** own Ink-shaped data model (QuestDef stages/
  objectives/conditions/rewards, TR/AR line tables) P0 *or* inkjs —
  pick one; journal + tracker + map pin P0; daily commissions tied to
  FSRS due rules P1 (tokens only, XP law untouched). No quest may
  require an untaught answer, instant-fail, or reward "the answer".
- **Inventory/crafting:** re-skin to learning law or don't build.
  Gather = production only; crafted items never mint tokens/XP, answer
  a rule, or bypass the sea gate. Data/UI-separated inventory (COGITO
  pattern) P1, recipe-book UX (Luanti grammar) P1, shard-only crafting
  P1 design-gated, containers/equipment P2. Reject grinding, grid
  memorization, loot boxes, durability sinks.
- **Save:** WebView localStorage is evictable (Capacitor docs) — FSRS
  state is irreplaceable. `@capacitor/preferences` mirror (MIT,
  SharedPreferences) P0; staged write → validate (Zod+checksum) →
  promote, last-good backup, quarantine + TR/AR warning P0; Zustand
  persist (in) optional; idb-keyval (Apache-2.0, verify) P2; export/
  import save string P1; SQLite rejected for v2.5. Adversarial tests:
  corrupt/truncated/future-version.
- **Minimap:** own canvas heading-up + north-up toggle P0 (GTA grammar:
  side-fixed, tap expands, full map north-up, not mirrored by RTL);
  baked map base from heightfield P0; fog-of-war discovery P1;
  Leaflet (BSD-2) patterns studied, import rejected (40 KB for one
  canvas + transform).
- **Day/night/weather:** single world clock + palette keyframes P0;
  stars/moon Points P1; rain/snow Points box P1; weather state machine
  (staging effects only) P1; clouds P2; three.js Sky P2 conditional;
  dynamic sun shadows rejected unless device-proven. Night readable
  (ambient floor), no strobe.
- **Water/terrain:** cheap water shader P0; reflective Water rejected;
  simplex-noise (MIT) baked scatter P1; Ashima GLSL noise (MIT) P1;
  threex.terrain (MIT) pattern study; offline erosion/bake P1; region
  identity pass P0; runtime voxel streaming rejected. Height function
  is single source of truth; noise seeded + versioned.

## What v2.5 therefore builds (P0 selection)

Highest fun/feel per risk, all inside existing architecture:
forgetting field (FSRS decay spatial), enemy brain (utility inside
mistreevous BT + Reynolds steering + perception memory/shout/leash) with
4 new production encounters (Echo Mimic, Asymptote Stalker, Denominator
Spider, Derivative Hound), companion brain v1 (loose follow steering,
needs restored by review, TR/AR barks, journal, visible help),
procedural life overlays + alert readability, spatialized audio +
ambience/music states on zzfx/Kenney with settings wired, perf audit +
fixes (pixelRatio cap, instancing/culling worst offenders, allocation
removal; no bloom/heavy post), save safety (staged/backup/quarantine
verify + mirror without new native-plugin risk), UI polish +
persisted heading-up minimap. Everything else is listed with its
priority in `docs/TAKE_LIST_v25.md` and explicitly not claimed.

## Companion systems: Palworld/Pokemon grammar + OSS (follow-up)

Design law (owner, superseding always-following): companions are
stored in capsules/team UI and brought out when needed — combat,
work, ride, skill — AFTER passing a memorization test. Summon
charge is earned only by correct production; recall is free.

What Palworld/Pokemon do that reads as "professional" (studied as
design grammar only; no assets/code/names taken): capture moment
drama (sphere shake x3, burst, rarity reveal card), throw/release
arc with landing burst, partner skills that visibly change combat
(mount/glide/attack/elemental), base work assignments you can see
(station + output), feeding/bonding meters with gameplay payoff,
evolution stages with scale/badge change, personality/idle life,
team composition slots, rarity/shiny chase, breeding/fusion depth,
companion AI that fights beside you, and dense UI cards
(name/job/rarity/personality/bond/benefit in one glance).
OSS patterns: mistreevous (MIT) BT + own utility scorer for intent;
Reynolds steering (public-domain papers) for loose follow/separation;
FSRS (MIT) retrievability shape for needs/forgetting. No copyleft
code; KayKit/Quaternius CC0 models only.

v2.5 slice implemented: capsule storage + summon/recall (1 charge,
production-only), throw arc + burst ring in engine, capture/evolve/
fusion drama overlay (shake, rarity color, benefit line), partner
skill active in combat per job (guard knockback+break chase, sing
slow field, scout/gather decoy mark, craft/cook world help), team
3 slots UI, rarity (common/rare/epic/shiny 1/64 deterministic) +
personality, bond meter + feeding (1 ember, +12, high bond refunds
skill charge), base-work station cards, fusion cards with required
rules checklist, benefit card on first summon, tutorial loop
test -> summon blob -> mark/collect -> recall -> summon mushroom ->
extra flash. Honest gaps vs Palworld: no ride/glide partner skill
yet, no elemental attack animations, no breeding genetics (fusion
is rule-pair based), captured species share job behaviours, no
per-companion voice; content volume and mocap remain far below AAA.
