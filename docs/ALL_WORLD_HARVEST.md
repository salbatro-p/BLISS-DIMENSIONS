# All-Micro-Details-World harvest — for Math Universes v2.1

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Source: owner's own private repo `salbatro-p/All-Micro-Details-World` (WILDHAVEN
Chapter I, Godot 4 / GDScript), inspected 2026-12-22 at ref
`6748577907511f7570f6dd60cc56bbcd5769dd04`. Reuse is the owner's instruction;
provenance is noted per item. This is an **incomplete** world — the harvest
below deliberately mines its beautiful details and working micro-systems even
where the systems around them are unfinished, and says plainly where a thing
is only a design doc or an unverified candidate.

Target context: Math Universes v2.1 — third-person 3D survival memorization
game, Three.js/Capacitor, Galaxy M12, first map ~680 m with districts/POIs, a
sea gate, a far continent with exam enemies, **CC0-only rule for visible
models**.

---

## 1. Repo structure summary

| Path | What it is |
|---|---|
| `README.md`, `AGENTS.md` | WILDHAVEN Chapter I: third-person survival + science-driven rebuilding; Anfa emerges after 10 years in an underground library; nature-only chapter, no human NPCs. One active branch (`main`), one game (Godot). |
| `production/chapter1-godot/` | The only canonical game project. `chapter.gd` alone is 125 KB; plus `state.gd` (21 KB), `asag.gd`/`asag_ui.gd`, and ~20 subsystem folders (below). Verified on Godot 4.7.2/Windows, Quadro P1000. |
| `production/chapter1-godot/presentation/` | The gold mine for micro-details: `hud.gd` (33 KB), `front_end.gd` (71 KB), `navigation_atlas.gd` (35 KB), `grove.gd` (24 KB), `soundscape.gd`, `coastal_weather.gd`, `ground_detail.gd`, `palette.gd`, shaders (`water`, `painterly`, `foliage`, `first_light_sky`, `coastal_review_surface` 14 KB), 68 original SVG icons. |
| `…/art/` | `p01` (reference meshes, OBJ, 3 LODs), `p02` (world kit: 195 files, ~12.7 MB of glTF+bin, 3 LODs per prop), `p03` (Quaternius CC0 donor + Anfa reviews), `p04` (mountain calibration JSON), `shore_finish/` (15 GLBs, ground-dressing scatter). |
| `…/fauna_atlas/` | 291-species catalog (`catalog.json` 318 KB, 213 living + 78 extinct), `hero_assets/batch01…batch39` of generated GLB creatures, procedural creature builders (`creature.gd`, `extended_creature.gd`, `anatomy_mesh.gd`), field-encounter observer. |
| `…/wildlife/` + `wildlife/ecosystem/` | Boar/deer rigs, decision kernel (perception/needs/predation), groups+tracks, streaming, population director, authored LOD. |
| `…/flora/` | 92-entry botanical catalog (85 KB JSON) + 92 original SVG icons, growth ledger, specimen geometry, terrain suitability, farm. |
| `…/discovery/` | 829 KB discovery/invention catalog + field guide (visual encyclopedia, specimen studio). |
| `…/frontier/`, `basin/`, `campaign/`, `expedition/`, `geology/`, `construction/`, `settlement/`, `fieldcraft/`, `traversal/`, `physics/`, `opening/` | World geography/archipelago, tidal basin + water ledger + rainworks, authored campaign sites (lantern headland, quartz lookout, stone relay, shore span, camp garden), wind survey/field calibration, strata, field builder, works ledger, gather actions, mountain climb/contact motion, loose props/ocean motion, daybreak opening. |
| `docs/` | ~120 design/review docs + `docs/design/` (overworld, ASAG, world core, PMWS) + `docs/evidence/` (100+ real gameplay screenshots + perf JSON). Unusually honest: almost every doc states what is *not* verified. |
| `chapter1/`, `game/`, `archive/`, `previews/` | Frozen legacy browser prototypes (JS: `core.js`, `asag.js`, `engineering.js`, `industry.js`, `checkpoint.js`, `terrain-volume.js`) and HTML previews. Historical, not the current game. |
| `assets/registry.json` + `assets/reference/` | Registry of 32 large binaries kept in a **private Google Drive**, not in git. Reference SVGs/webp in-repo. |
| `data/` | Policy JSON (`world-core-policy`, `asag-policy`, `production-gates`), ASAG materials/examples. |
| `tests/`, `tools/`, `production/…/tests/` | ~110 Godot test scripts + Python QA runners (`native_qa.py`, isolated-save campaign gate). |

**No root LICENSE file.** The repo is private and owner-authored; the only
third-party license file found is the Quaternius CC0 text (below).

---

## 2. Beautiful details (the dedicated section)

Small touches worth transferring even though the surrounding game is
unfinished. Each with its source path in the donor repo.

### Ambience & atmosphere
1. **Passing coastal squalls** (`presentation/coastal_weather.gd`,
   `docs/ENVIRONMENT_NATIVE_20261205.md`): weather derived from *earned
   gameplay time* (menus freeze it) — cloud drift/cover, directional-light
   attenuation, haze, foliage gusts, wet-surface darkening, and a bounded
   220-particle local rain emitter that is suppressed under roofs, hidden by
   reduced-motion, and never breaks shelter/underwater lighting profiles.
   Presentation only, no saved state. → Perfect template for Math Universes
   district weather that can't corrupt saves or punish menu time.
2. **Wet surfaces + rain rings** (same doc): rain/tide darken surfaces and
   lower roughness; water has analytic wave normals, dielectric shading and
   local rain rings while physics/tide stay authoritative. → Cheap Three.js
   shader/material tweaks; huge perceived quality at the sea gate.
3. **Procedural soundscape, zero audio files** (`presentation/soundscape.gd`,
   11 KB): deterministic synthesized PCM — indoor/outdoor ambience, three
   acoustic footstep bands (earth/shore/wade/swim) with 3-clip variant banks
   (no per-step synthesis, no random pitch), breath/oxygen warning with
   hysteresis (no alert flapping when bobbing at the surface), landing,
   material-specific pickup pitch, craft reward vs. a quiet two-tone
   *denied* cue that never plays a reward. → Port the *recipes* to WebAudio;
   fits offline/zero-permission and APK size. This is one of the single most
   transferable artifacts in the repo.
4. **Painterly palette + shader language** (`docs/ART_DIRECTION.md`,
   `presentation/palette.gd`, `painterly.gdshader`): deep ink `#10192C`,
   mineral teal `#477E70`, moss `#638D69`, brass `#D5AA65`, amber `#F1CF90`,
   violet `#AE76D0`, cobalt `#797BD2`; cooler shadows / warmer highlights,
   procedural surface breakup, stronger rim, distance haze; triangular/
   clipped architecture, asymmetric weathering, clustered foliage, purposeful
   negative space, foreground/mid/background layering, visible paths, fog
   layers. Accent color identifies a system but is never the only signal.
   → Adopt as the district color-coding law (one accent per math district,
   always paired with shape/icon).
5. **Ground dressing as bounded scatter** (`presentation/ground_detail.gd` +
   `art/shore_finish/`): woodland litter, coastal shingle, ruin spall, camp
   shavings, workshop apron — non-interactive, no physics, no saved
   entities, 3 LODs each, batched. The *idea* "the ground remembers what
   happened here" (shavings at a workbench, spall under a ruin) is the
   micro-detail. → Scatter formula-rune litter / chalk dust near study
   stations, shells at the dock, etc.
6. **Distance-filtered micro-relief + bounded foliage** (environment doc):
   grass/fern visible ≤38 m, shale ≤55 m, opaque dither fade, near/far canopy
   sharing identical instance transforms, wind-expanded bounds. → Directly
   the M12 performance pattern: same transforms, swap geometry by distance.
7. **Distant terrain/ocean horizon** (same doc): draw-batched distant terrain
   sampling the *same* deterministic heights (no horizon mismatch), ≤1,064
   tiles in 4×4 sectors, generation spread across frames with a 1.5 ms
   budget; ocean visual extent 600 m. → For the 680 m map + far continent:
   the far shore must be visible, cheap, and height-consistent — this is
   exactly that recipe.
8. **Branching crowns & needle sprays** (`presentation/grove.gd`,
   `botanical_canopy.gd`, `foliage.gdshader`): broadleaf crowns from curved
   individual leaves on branching boughs; conifers from overlapping bent
   needle sprays with runtime-generated two-channel needle art; placement,
   IDs, RNG streams and trunk collision unchanged when art improved.
   → Adapt as instanced leaf-card clusters; keep the "art swap never moves
   gameplay" rule.

### Micro-interactions & feedback
9. **Hit → break → receive, three legible states** (`docs/HARVEST_FEEDBACK.md`,
   `fieldcraft/gather_actions.gd`): confirmed contact makes cut geometry +
   staged marker (1/3 while the tree stands); a cancelled/blocked swing
   grants nothing; finishing hit swaps in a low solid stump, animates the
   canopy away (authored effect, skipped under reduced motion), commits the
   reward **once**, and shows an exact receipt (`+6 Wood / 8 in pack`) whose
   total tracks real inventory even if spent while visible. → The template
   for every Math Universes verb: strike a rune-stone / answer a gate —
   wind-up is never a hit, receipt is exact, no double reward.
10. **Committed-interaction HUD cue** (`docs/GAME_FEEL_UX_20261206.md`): a
    segmented strike counter + material illustration appears *only* when the
    target is valid and in reach; count read from committed marks; reticle
    flashes warm on impact; target loss clears the cue. Craft success vs.
    rejection are visually and audibly distinct. → Chain Reaction answers:
    show committed chain length only on a valid target; wrong answer gets
    the denied cue, never a reward sound.
11. **Truthful survival feedback** (`docs/SURVIVAL_FEEDBACK_UX_20261206.md`):
    three original pictograms, compact vitals, one persistent priority
    warning (no flashing) that clears when resolved; consumption preview and
    receipt show *actual capped* recovery, not nominal max; full-food /
    full-hydration consumption is refused rather than wasted.
    → Stamina/focus/food in Math Universes must never lie or waste.
12. **Lantern Crossing: construction as visible consequence**
    (`docs/LANTERN_CROSSING.md`, `campaign/shore_span.gd`): a broken upper
    crossing with the lower route still open; translucent unwalkable preview
    shows footprint + price (4 wood + 1 fiber); after paying, a real 6 m deck
    supports the player — no warp, no quest reward, no gate change;
    idempotent, recorded in a persistent per-site ledger, omitted rather
    than overwriting a conflicting prior build. → *The* pattern for
    player-built bridges/ramps between districts and toward the sea gate.
13. **Camp garden loop** (`docs/CAMP_WATER_TO_FOOD.md`, `campaign/camp_garden.gd`):
    one berry bed, three contextual actions (drink / plant 1 water+1 berry /
    collect), empty→seedling→fruiting drawn from the same counters, growth
    on active ticks only (menus/pause don't advance it), harvest consumed
    once, quest water is ordinary water (no quest-only items).
    → Base farming in Math Universes, verbatim loop, reskinned.
14. **Optional route choices, never forced quests** (`README.md`,
    `docs/EXPEDITION_FOCUS_REVIEW.md`): Field Kit route choice (tools / food
    / coast) overrides the automatic objective; bearings point to the nearest
    *missing* supply; a sealed arch can be inspected for a clue derived from
    actual player state; HUD notices expire after 7 visible UI seconds.
    → District guidance that respects a student who wants to grind one rule.
15. **First-ten-minutes sightline** (`docs/LANTERN_HEADLAND.md`,
    `presentation/first_shore.gd`, `opening/daybreak.gd`): narrow opening
    reveals a broad view, a pale ruin, layered distant terrain — the world
    frames where to go before any tutorial text; authored trail to a layered
    arch. Title screen is framed against the *actual* 3D world, not a
    picture. → Spawn vista: districts + sea gate + far continent silhouette
    in one framed shot.
16. **Compass strip + honest bearing** (`docs/NAVIGATION_UX_20261206.md`,
    `presentation/field_compass.gd`): camera-relative strip, 15° ticks,
    cardinal labels, numeric heading; text and graphic derive from the same
    measured angle/distance; wildlife warning (original paw SVG, distinct
    border) stays visible even when optional guidance is off.
    → Exam-enemy warning must survive "hints off".
17. **Idle attention + backpack stitching** (`docs/CHARACTER_GAME_FEEL_20261207.md`):
    low-amplitude head-only idle that fades on walk/action/crouch/swim;
    decorative backpack panel/straps/pocket stitching, ten non-shadow meshes,
    no collider, no inventory implication. → Companion/hero aliveness for
    almost zero cost; decoration explicitly barred from implying mechanics.
18. **Tracks & session observations** (`wildlife/ecosystem/GROUPS_AND_TRACKS.md`):
    fixed 48-slot pooled track-cue quads, expire in 30 s, terrain-validated,
    cleared on encounter end; observations listed in the field guide for the
    session only, not fake "facts" in the save. → Creature/companion trails
    and near-miss footprints near exam enemies.
19. **Specimen studio / field guide as a place** (`discovery/README.md`,
    `presentation/discovery_atlas.gd` 23 KB, `asag_ui.gd`): searchable
    encyclopedia with three information depths, animated in-engine specimen
    on its own offscreen stage, card honestly labels itself a visual model.
    → The rule album / bestiary: rotate a companion or a rule-crystal in a
    studio view; depth 1 = rule, 2 = conditions/traps, 3 = proof sketch.
20. **ASAG knowledge gates** (`docs/design/ASAG_HYBRID_APPROVED.md`,
    `data/design/asag-policy.json`): theory index → foundational evidence →
    application → mastery/automation; evidence is per-property; automation
    only after mastery; diagnosable repair instead of binary failure; no
    XP-only gates, no mandatory written exams. → This *is* the Math
    Universes mastery gate (≥3 spaced sessions + ≥3 mechanics + near-miss +
    condition) in another skin — validates the design and gives vocabulary:
    a wrong answer should diagnose *which* property failed (trap taxonomy).

---

## 3. Systems / ideas inventory

- **Survival**: thirst/hunger/fatigue/temperature/weather/wounds/spoilage/
  shelter targets (`docs/GAME_DESIGN.md`); implemented slice: berries+water,
  camp, kiln (feed/charge/authorize/unload/repair verbs), dive/swim with air
  + hysteresis warning, sneak, sprint, variable jump (tap vs hold), pushable
  crate, mantle/crouch-under-roof, mountain climb with exhaustion + IK
  contact (`traversal/`, `physics/loose_props.gd` 21 KB).
- **Crafting/building**: recipes need known principle + materials + tool tier
  + workshop + energy; placement ghost, snap, terrain support, undo, repair,
  dismantle; `construction/field_builder.gd` (22 KB) + `build_ledger.gd`;
  modular ceramic/stone build set in icons (wall/floor/roof/stairs/ramp/door/
  window/fence/column/deck/foundation/tank/pump/processor/drive…).
- **World**: deterministic seeded archipelago, delta persistence (only
  changes saved), chunk streaming, authored landmarks, resource renewal,
  distant simulation on a shared gameplay clock, **no wall-clock/app-closed
  catch-up** (`docs/design/WORLD_CORE_APPROVED.md`, `PMWS.md`,
  `data/design/world-core-policy.json`). Seed solvability guaranteed
  (essentials/landmarks always present). Gateway = mysterious two-way arch,
  state preserved on return — a direct cousin of the sea gate.
- **Quests/guidance**: deliberately *no* forced quest chain; optional route
  focus, bearings, inspectable sealed sites, relay chart → wind survey →
  cistern chain (`expedition/`, `campaign/stone_relay.gd`,
  `quartz_lookout.gd`, `lantern_headland.gd`). Nine civilization ages from
  primitive survival to gateway (`docs/design/CHAPTER_I_OVERWORLD.md`).
- **Creatures**: campaign boar/deer; ecosystem decision kernel (activity
  windows, perception with caller-supplied line-of-sight, needs/stamina,
  threat-sensitive shared state, defensive warning, conditional predation,
  distance-based tick intervals, local steering) for deer/boar/fox/raven/
  otter (`wildlife/ecosystem/`); groups capped at 3 with cohesion/separation;
  291-species atlas with honest nulls (only 4 species have verified
  life-history data; extinct = fossil/archive first, never magically alive).
- **Flora/farming**: 92 species, deterministic growth, temperature/moisture/
  light gating, five visible stages, repeat harvest, validated
  snapshot/restore, real agronomy timing kept separate from game ticks,
  null = "not verified yet" (`flora/`).
- **Geology/discovery**: strata (`geology/strata.gd`), quartz vein targeting,
  829 KB discovery catalog, geological portrait pack, 4K procedural vector
  surface maps (`presentation/discovery_materials/`).
- **UI**: ink/mint/paper (later ink/gold) panels, keyboard-focus treatment,
  FOV/sensitivity/invert/audio/HUD-scale/reduced-motion settings applied live,
  subtitles/remapping/high-contrast/non-color telegraphs as accessibility
  targets, Field Kit dashboard/stations/portrait, technology atlas, title/
  pause/controls/settings/checkpoint UX docs (`docs/*_UX_20261206.md`).
- **Persistence/QA**: alternating validated checkpoint files, separate save
  per expedition, migrations + input validation, isolated-save native QA
  runner, ~110 test scripts, evidence screenshots + perf JSON per feature,
  "no gate is certified merely by merging". The QA *culture* is itself a
  transferable system for M12 verification honesty.
- **Legacy JS** (`chapter1/*.js`, ~55 KB): ASAG/engineering/industry/
  checkpoint/terrain-volume logic in plain JavaScript — the only code in the
  repo that could be read/ported line-by-line into a Three.js codebase
  without an engine translation layer. Frozen/historical; treat as reference.

## 4. Assets present (formats / licenses)

**In-repo, owner-generated (procedural/original), no third-party pixels
claimed:**
- `art/p02/` world kit — 105 glTF + 72 `.bin` (~12.7 MB total), 3 LODs each:
  oak/pine tree+crown, berry shrub, fern, reed clump, salt grass, limestone/
  shale rock, quartz outcrop, coastal slab, driftwood bundle, masonry block,
  ruin arch segment, ruin wall, camp shelter/hearth/flame, field kiln,
  workshop bench, supply crate, weathered hatch, terrain tile + 10 rock-
  expansion pieces (cliff buttress, coast stack, wavecut, fault pillar,
  flint shard, frost split, moss boulder, quartz ridge/vein, river cobble,
  tilted strata). Gate doc: **all approval flags false**, not enabled in
  campaign, batch-level LOD, needs profiling. Provenance: original
  procedural generation per manifests; no explicit license file in `p02`.
- `art/shore_finish/` — 15 GLBs (5 dressing types × 3 LODs, 160–1,056 tris),
  manifest states: *"Original generated mesh data; no external inputs"*,
  status `UNAPPROVED_STAGING`.
- `art/p01/meshes/` — OBJ reference kit (field axe parts, folded canvas…),
  3 LODs.
- `fauna_atlas/hero_assets/batch01…39` — generated GLB creatures (batch01:
  10 big cats, ~10–15k tris, 22 joints, 5 clips, ~330–470 KB each, vertex
  pigment, smooth-union sampled mesh, status `NOT_VERIFIED`, no PBR/fur).
  FIELD_ENCOUNTERS mentions 140 skinned candidates + 151 procedural-profile
  fallbacks. Heavy for M12 as-is; quality unverified.
- Icons: 68 presentation SVGs + 92 flora SVGs, all original/generated
  (some flora cultivars share silhouettes).
- Reference art: `assets/reference/` palette/power-pipeline/world-regions
  SVGs, cast/ensemble thumbnails, one 869 KB opening webp; evidence JPGs in
  `docs/evidence/`. Concept/reference only.
- Shaders (`.gdshader`): water, painterly, foliage, sky, tidal surface, bank
  ink, creature skin, botanical/specimen surfaces, atlas circle, menu chart,
  impact edge, cloth. Godot shading language — ideas portable, code not.
- Catalogs/data: discovery 829 KB, fauna 318 KB + art profiles 115 KB,
  flora 85 KB, archipelago reference 73 KB, ecosystem species/world
  deployment JSON. Owner-curated; some fields explicitly unverified/null.

**Third-party, license-checked:**
- `art/p03/quaternius_donor.glb` (741 KB) — Quaternius Universal Base
  Characters, **CC0 1.0**, license text in-repo
  (`art/p03/QUATERNIUS-LICENSE.txt`); 8,483 verts, 14,318 tris, 65 joints,
  textures stripped, matte jade, no clips, isolated from gameplay. This is
  the *only* asset in the repo that already satisfies the Math Universes
  CC0-visible-model rule with paperwork in hand — and it is a base body,
  not a finished hero.

**Not usable / not cleared:**
- `assets/registry.json`: all **32** Drive-held assets have
  `runtime_allowed: false` — concept portraits (owner-supplied, likeness not
  cleared), Anfa sculpt/rig/motion reviews (GLB/BLEND/ZIP, private review
  only), Coastal Art Kit v1.0/v1.1 (original 7 meshes + 9 painterly maps;
  v1.1 owner-authorized for *private canonical WILDHAVEN development only*,
  public/shipping approval withheld). None may be lifted into Math
  Universes under its CC0 rule without a fresh owner clearance decision —
  and even then they would not be "CC0", they'd be owner-licensed originals,
  which the current rule as stated does not cover. Flag for owner decision;
  do not assume.
- No root LICENSE; owner code/design reuse is by his instruction for this
  harvest, not a public license.

## 5. Reusable vs adaptable vs not usable

**Directly reusable (data/design, minimal translation):**
- Palette + art-direction law; icon SVGs (68+92) as UI/album art (original,
  tiny); catalog *schemas* (flora/fauna/discovery JSON shapes, honest-null
  convention); policy JSON patterns; soundscape *recipes* re-implemented in
  WebAudio; feedback contracts (hit/break/receive, truthful receipts,
  denied-vs-reward cues); QA/evidence conventions.
- Quaternius donor GLB (CC0, paperwork present) — as a rig reference/base
  only; needs clothes/face/clips before it could be a visible hero.

**Adaptable (port the system, rewrite the code):**
- Squall weather, wet surfaces, rain rings, water normals (GLSL rewrite).
- Ground-dressing scatter + LOD-by-distance with shared transforms
  (InstancedMesh); deterministic scatter planner with road/footprint
  reservations, biome/slope/moisture filters, same-layer no-overlap radius
  cap (`art/p02/scatter_plan.gd` design) — ideal for dressing 680 m of
  districts without hand-placing everything.
- Lantern-Crossing buildable-span pattern; camp-garden loop; optional route
  focus + bearings; compass strip; tracks pool; idle-attention; decision
  kernel for companions/exam enemies (perception, needs, warning, tick
  throttling by distance); delta persistence + no-wall-clock-catch-up save
  law; ASAG evidence-gate vocabulary for mastery.
- `p02`/`shore_finish` meshes: glTF/GLB loads in Three.js as-is
  *technically*, but see license note — original-procedural with no license
  file and approval flags false. Usable only if owner explicitly clears
  them as owner-original assets *and* relaxes/clarifies the CC0-only rule;
  otherwise treat as shape reference and regenerate equivalents. Sizes also
  need M12 budgeting (12.7 MB kit; pick LOD1/LOD2, few pieces).

**Not usable:**
- All GDScript/Godot scenes/shaders as code (engine-bound); Anfa/character
  Drive assets and concept portraits (likeness/rights, runtime not allowed);
  Coastal Art Kit binaries (private WILDHAVEN-only clearance); hero-asset
  creature GLBs as visible models (unverified quality, ~0.4 MB and 10–15k
  tris each, no license file — fails both CC0 paperwork and M12 budget;
  use only as silhouette/behavior reference); WILDHAVEN canon/lore/cast
  (Anfa, Riven, Titan, Mechanist, Sultan) — Math Universes keeps its own
  identity; legacy HTML prototypes as a game.

## 6. Top 10 transfers, ranked for Math Universes v2.1

1. **Procedural soundscape recipes → WebAudio** (`presentation/soundscape.gd`).
   Zero files, offline, tiny; footsteps by surface, pickup pitch by material,
   reward vs denied, breath hysteresis. Integration: one `audio.ts` module,
   deterministic clip banks generated at boot; mute/volume respected.
2. **Hit → break → receive feedback contract** (`docs/HARVEST_FEEDBACK.md`,
   `GAME_FEEL_UX`). Integration: every gather/answer verb gets committed-mark
   counter, exact receipt tracking real totals, once-only reward, reduced-
   motion variant. This is game-feel backbone.
3. **Coastal squalls + wet world** (`coastal_weather.gd`, environment doc).
   Integration: gameplay-time weather clock frozen in menus; light/haze/
   foliage-gust/wet-darkening + bounded rain particles, roof suppression.
   Makes the sea gate feel alive; presentation-only, save-safe.
4. **Lantern-Crossing buildable spans** (`docs/LANTERN_CROSSING.md`).
   Integration: translucent preview + price → real walkable deck/bridge,
   idempotent site ledger, lower route always open. Player-built shortcuts
   between districts; materials earned by answering.
5. **Deterministic scatter planner + ground dressing** (`art/p02/scatter_plan.gd`
   design, `ground_detail.gd`, `shore_finish` manifest pattern).
   Integration: seed-driven, chunk-independent placement reserving paths/
   POI footprints, slope/moisture/biome filters, InstancedMesh LODs,
   non-interactive/no-save dressing that tells stories (chalk dust, shells,
   spall). Regenerate meshes or get owner clearance — do not ship the GLBs
   under the CC0 rule as-is.
6. **First-vista sightline + title-in-world** (`LANTERN_HEADLAND.md`,
   `first_shore.gd`). Integration: spawn framing districts + sea gate + far
   continent in one shot; menu over the live scene. Mystery/excitement in
   the first ten seconds.
7. **Optional route focus + honest compass/bearings** (`EXPEDITION_FOCUS_REVIEW`,
   `NAVIGATION_UX`). Integration: player picks a rule/district focus;
   bearings to nearest missing need; exam-enemy warning independent of
   hints-off. Guidance without a forced quest chain.
8. **Camp garden + truthful survival receipts** (`CAMP_WATER_TO_FOOD.md`,
   `SURVIVAL_FEEDBACK_UX`). Integration: base bed with drink/plant/collect,
   active-time growth, capped-recovery previews, no wasted consumption,
   no quest-only items. The cozy base loop.
9. **Field-guide / specimen studio + ASAG evidence gates** (`discovery/`,
   `asag_ui.gd`, ASAG hybrid doc). Integration: rule album with 3 depths,
   rotating specimen stage, per-property evidence and diagnosable failure
   (which trap fired) feeding the mastery gate.
10. **Creature decision kernel + tracks** (`wildlife/ecosystem/`,
    `GROUPS_AND_TRACKS.md`). Integration: perception/needs/warning/predation
    states, distance-throttled ticks, group cap 3, pooled expiring tracks —
    for companions that feel alive and exam enemies that telegraph fairly
    on an M12 budget. Silhouettes from CC0 sources, not the atlas GLBs.

Honest bottom line: the repo's transferable wealth is **design contracts,
micro-feedback, ambience recipes, palettes/icons/catalog schemas, and
placement/persistence laws** — not drop-in models. Under the CC0-only rule,
exactly one visible model (the Quaternius base body) comes with paperwork;
everything else beautiful here must be re-expressed, regenerated, or
explicitly cleared by the owner as an exception. That is still a rich haul:
items 1–4 alone would visibly raise Math Universes' game feel.
