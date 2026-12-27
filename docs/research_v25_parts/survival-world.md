# Survival + World — Open-Source Survey for Math Universes v2.5

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-23. Research only; no game code edited.
Stack assumed throughout: Three.js + React + Capacitor (Android WebView),
offline, zero permissions, Galaxy M12 (Exynos 850 / Mali-G52 MP1 or Helio P35
variant, 3–6 GB RAM, eMMC), third-person, clean near-empty play screen,
GTA-style side minimap, TR+AR, production-only memorization (flash → assemble
answer tile-by-tile, no MCQ), tokens = shop currency, XP = unspent hero power
lost by neglected review, sea = mastery gate, exam continent beyond it,
Map 1 = numbered lesson cities, 8 black stones from Map 15 Final War.

**How to read "literally what we take":** ideas/patterns/systems are not
copyrightable; code and assets are. For GPL/CC-BY-SA projects below, "take"
means *reimplement the pattern in our own TypeScript* unless explicitly said
"copy code/asset". Copying GPL code into the APK would make the combined
work GPL — do not do it without an explicit owner decision to license the
whole game GPL. Copying CC-BY-SA assets forces share-alike on derivatives
and attribution in THIRD_PARTY_NOTICES.md. Our existing law (free,
license-verified, harmonious assets only; no from-scratch assets, systems/code
are ours) already points the right way: steal systems, not code.

**M12 perf baseline:** WebView + Three.js is the bottleneck, not CPU logic.
Existing budget: ≤150 draw calls at spawn, instanced scatter, blob shadows,
dynamic resolution, fog culling. Every item below is judged against that:
pure-logic systems (needs, director, schedules, crafting graphs) are ~free;
anything adding per-frame entities, voxel meshing, or new draw calls is not.

---

## 1. Luanti (formerly Minetest) — the platform lesson

- **What it is:** C++ voxel *engine* (IrrlichtMt fork) + Lua games/mods,
  renamed Minetest → Luanti Oct 2024, still quarterly releases (5.17/5.18 in
  2026). Engine ships no game; ContentDB browser installs games/mods/texture
  packs in one click. Worlds ~62,000 nodes per axis, procedural mapgens,
  biomes/ores/decorations/schematics registered by games, emerge threads,
  SQLite world storage, server-side mods (join any server, mods come with it),
  Android client exists.
- **License:** engine LGPL-2.1-or-later; artwork generally CC BY-SA 3.0.
  Games vary: VoxeLibre GPL-3.0-or-later / CC-BY-SA-4.0 media, NodeCore MIT,
  Exile GPL-3.0-only / CC-BY-SA-3.0 media, Minetest Game LGPL-2.1-or-later.
  Sources: docs.luanti.org/about/luanti, en.wikipedia.org/wiki/Minetest.
- **Why it succeeds:** (1) Engine/game split — one binary, a thousand games;
  the community writes content, the core team writes plumbing. (2) Mods are
  data + small Lua, so contribution cost is tiny. (3) It runs on hardware
  Minecraft abandoned — schools, old laptops, cheap Android. (4) ContentDB
  kills install friction. Its weakness is the mirror: no default game means
  a new player can install it and find *nothing to do*.
- **Literally what we take:**
  1. **Registry pattern for world content.** Luanti games `register_node /
     register_biome / register_decoration / register_schematic`. Ours:
     a typed registry in `src/lib/` — `registerRegion`, `registerSite`,
     `registerFigure`, `registerPropScatter` — so a lesson city is *data*
     (palette, scatter table, site list, figure roster), not engine code.
     This is how Map 1 → 15 cities stops being 15 hand-built scenes.
  2. **Schematic stamps.** Luanti schematics paste a small authored structure
     into procedural terrain with rotation. Ours: authored POI stamps
     (camp, ruin, shrine, bandit ambush clearing, shop stall) placed by the
     director on terrain, rotated to face path/sea. Author once, reuse in
     every city with region palette swap.
  3. **Mapgen decoration rules, not mapgen.** Biome = temperature/humidity
     ranges + decoration density tables. Ours: per-region scatter tables
     (species, density, slope/height/water-distance predicates) driving the
     existing instanced scatter. Land says where you are before labels do.
  4. **Emerge/streaming discipline.** Generate/load in rings around player,
     unload behind, never generate on the frame you need it. Ours already
     fog-culls; formalize ring budgets (near: figures+colliders, mid:
     instanced props, far: terrain+silhouettes only).
  5. **Anti-lesson:** never ship an empty world. Luanti's #1 churn is
     "installed it, no game". Our title screen must drop the player into a
     directed first encounter in <60 s (companion tutorial already aims
     there — keep it mandatory-first-run, skippable after).
- **Integration cost:** registry + scatter tables = medium (refactor of
  `regions.ts`/`terrain.ts` data, no new rendering). Schematics = medium
  (stamp format + placement + collision). Streaming rings = low-medium.
- **M12 perf:** neutral-to-positive. Data-driven scatter *reduces* draw calls
  if it enforces instancing per species. No voxel meshing — do **not** take
  the voxel world itself; Three.js heightfield + instancing is cheaper in
  WebView than chunk meshing in JS.
- **Priority: P0 pattern, P3 code.** Highest-value structural lesson in this
  survey. NodeCore (MIT) is the only Luanti game whose code could be read/
  adapted with just attribution — see §1b.

### 1a. VoxeLibre (formerly MineClone 2) — the survival checklist

- **What:** Most-downloaded Luanti game; Minecraft-shaped survival: hunger,
  hostile night mobs, mining tiers, farming, enchanting, machines, music.
  GPL-3.0-or-later code, CC-BY-SA-4.0 media, beta but huge and playable.
- **Why it succeeds:** muscle-memory transfer. Players already know the loop
  (punch tree → tools → shelter before night → deeper tiers), so zero
  tutorial debt; depth arrives as *tiers of the same verbs*.
- **Take:** the **tier ladder shape**, mapped to math: wood/stone/iron/diamond
  = lesson-city tiers; each tier unlocks the same verbs at higher stakes
  (flash shorter, chain longer, modifiers stack). And **night as a clock
  with teeth**: night spawns pressure, bed/shelter skips it — our campfire/
  safe-zone + horror stalker is this, keep it legible. Do not take hunger
  bar, crafting grid, or block mining (competes with production verb).
- **Cost / perf / priority:** design-only, ~free. **P1** (tier ladder audit
  for cities 1–15).

### 1b. NodeCore — discovery without punishment (MIT)

- **What:** Luanti total conversion, MIT-licensed (ContentDB metadata).
  No mobs, no nightfall, no GUI crafting tables: you lay materials in the
  world and *discover* processes by experiment; abstract, zen, obstinate.
- **Why it succeeds:** it proves a voxel game can run on curiosity alone.
  Progress = understanding, gated by observation, not stats. That is
  *exactly* a memorization game wearing survival clothes.
- **Take:** (1) **In-world crafting = production.** NodeCore makes you place
  parts physically; we make you place tiles physically. Lean in: final
  placement of a rule could happen on a stone altar / gate mechanism in the
  world, not only in overlay — the world visibly changes when the rule is
  correct (gate opens, bridge rises, companion evolves). (2) **No-fail
  experimentation zones** (sandbox shrines where trying a rule costs
  nothing) before stakes encounters — formalizes zero-knowledge entry.
  (3) MIT code may be read for its process/discovery state machines with
  attribution; still reimplement in TS.
- **Cost / perf / priority:** altar-placement = medium (reuse encounter
  logic, new staging). Sandbox shrines = low. **P0–P1** — closest design
  cousin we have.

### 1c. Exile — harsh survival, readable causes

- **What:** Luanti hardcore wilderness survival (GPL-3.0-only code,
  CC-BY-SA-3.0 media, alpha, Luanti 5.10+): exhaustion, thirst, hunger,
  hypothermia/heatstroke, seasonal weather, erosion, water flowing through
  soil, primitive tech (thatch, kilns, smelters), shelter+fire+bed as the
  first-night puzzle.
- **Why it succeeds:** every death has a *named cause* the player can fix
  next run ("exhausted → hypothermia"), and shelter is functional, not
  decorative. Seasons make preparation a verb.
- **Take:** (1) **Named-cause failure.** When production fails, name the
  misconception (Error Hunter already does) and show the fix path — never
  bare "wrong". (2) **One shelter verb:** camp = rest + review + save +
  companion talk, placed by player at authored camp sites; night pressure
  makes camp placement a decision. (3) **Season = review season:** a slow
  world clock (e.g. "exam season approaches" as Final War nears) that
  changes scatter/palette and director intensity — preparation made visible.
  Do not take thirst/temperature sims; three extra bars would bury the
  clean screen and punish instead of teach.
- **Cost / perf / priority:** named-cause = low (copy + logic). Camp verb =
  medium. Season palette = low-medium. **P1.**

## 2. Terasology — modularity and the caretaker fantasy

- **What:** Java (LWJGL) voxel engine/game since 2011, MovingBlocks
  community. **Apache-2.0 code, CC BY 4.0 artwork** — the most permissive
  license in this survey. Gameplay split into independently-versioned
  modules (each its own repo under `modules/`): survival, crafting/trading,
  capture-the-flag, tower defence assembled from one engine. Stated goal:
  Minecraft look + Dwarf Fortress/Dungeon Keeper NPC-helper caretaker feel,
  deeper foundation systems (liquid flow, structural support, growth).
  Desktop only (Win/Mac/Linux, OpenGL 3.3, 4 GB RAM); hundreds of open
  issues; launcher + module downloads.
- **Why it succeeds (and where it stalls):** Apache-2.0 + module repos made
  it a beloved *teaching/contribution* platform (GSoC etc.). It stalls as a
  *game*: tech-demo gravity, no single finished loop, heavy runtime. Lesson:
  modularity without a flagship loop = a workshop, not a world.
- **Literally what we take:**
  1. **Module boundaries with contracts.** Our `src/lib/` pure-logic modules
     already mirror this; formalize: encounter modifiers, director, economy,
     companions each expose a small typed API + tests, world engine only
     renders. (Already mostly true — protect it in v2.5 refactors.)
  2. **Caretaker companions.** Terasology's minions/NPC societies that grow,
     trade, or turn hostile. Ours: companions per rule family who *need*
     review (fed by correct production, sicken on neglect — XP loss made
     visible as a creature, not a number). This is the emotional engine
     Palworld proves and Terasology designed first.
  3. **Apache-2.0 means code *can* be adapted** with attribution + NOTICE —
     but it's Java voxel code; nothing ports literally to TS/Three.js.
     Value is architectural, not code.
- **Integration cost:** companion-needs = medium (state in store, figure
  reactions). Module contracts = low (discipline, not code).
- **M12 perf:** companion state is logic-only; reactions reuse existing
  figure animation. Negligible.
- **Priority: P1** (caretaker companions), **P2** (contracts). Do not take:
  Java, voxel destructibility, liquid/structural sim.

## 3. Veloren — the living-world RPG (closest to our fantasy)

- **What:** Rust voxel action-adventure RPG, **GPL-3.0-or-later**, custom
  wgpu/Vulkan engine, pre-1.0 (0.18 in Jan 2026), multiplayer servers +
  single-player offline, ~1.6 GB. Procedurally generated *simulated* world:
  towns with NPCs/economies, airship routes between sites, dungeons/bosses,
  caves/mining, climbing/swimming/gliding, taming mounts, weapon-skill
  identity (no classes), day/night, hired NPC companions, in-game wiki +
  tutorial (0.18), two-way NPC dialogue.
- **Why it succeeds:** geography is the storyteller — a mountain is an
  obstacle, a launch point (glide), and a promise; towns are pauses with
  economies; travel itself is progression. Third-person, readable, joyful
  movement. It is the open-source proof that our target feel (BOTW × voxel
  × RPG) works without a studio.
- **Literally what we take:**
  1. **Site graph + travel routes.** Veloren towns/dungeons/airships = nodes
     and edges. Ours: lesson cities + encounter sites + boat/mount routes as
     an explicit graph the minimap/full map renders (GTA grammar) and the
     director routes ambushes along. Travel time becomes encounter pacing.
  2. **Hired companions with dialogue.** Recruit at cities, they follow,
     react, and teach (flash-teaching companion = hired guide). Two-way
     dialogue trees in TR/AR, short lines, no voice acting.
  3. **Weapon = identity → family = identity.** No classes; your "build" is
     which rule families you've mastered (companion roster + cosmetics).
     Album/mastery % is the character sheet.
  4. **Glide/climb/swim as one stamina system** (already in v2.4 plan —
     Veloren validates it) and **height as reward**: towers/ruins you climb
     for map reveal + a black-stone shard / lore, BOTW-style.
  5. **In-game wiki = rule album.** Veloren added it because players were
     lost; our album must be reachable in ≤2 taps from play, offline,
     searchable by family.
- **License:** GPL-3.0 — patterns only, no code/assets. Its community
  music/art is GPL too; do not harvest assets from it.
- **Integration cost:** site graph = low-medium (data + map rendering).
  Companion dialogue = medium (content TR/AR is the real cost). Tower
  reveal = medium (climb volumes from v2.4 plan + map state).
- **M12 perf:** graph/map = canvas, ~free. Companions capped (≤3 active
  figures with behavior trees; rest are album entries). No world simulation
  tick — fake aliveness with schedules-lite (see OpenMW), never Veloren's
  full sim.
- **Priority: P0** (site graph + travel pacing), **P1** (companions/wiki).

## 4. Vintage Story — CLOSED source; design donor only

- **What:** Commercial sandbox survival by Anego Studios (C#/OpenTK, own
  engine, bootstrapped long ago from public-domain ManicDigger, since
  rewritten). Majority of code is *source-available* on GitHub under a
  proprietary license — **not open source; do not copy code or assets.**
  Paid early access, single/multiplayer. Procedural biomes/rock strata,
  27-day seasons, climate by latitude, temporal stability, eldritch rifts/
  storms, metal-age progression via real techniques (pit kiln, prospecting,
  anvil forging, cementation furnace), clay voxel sculpting of molds,
  chisel building, husbandry, mechanical power.
- **Why it succeeds:** *process* is the content. Making a tool means
  performing its real steps in-world; temporal stability turns "sanity"
  into geography (stable/unstable areas, gear meter draining, Rust World
  at zero, storms every ~10–15 days); seasons + food spoilage make
  preparation the game. Uncompromising, but every system is legible.
- **Literally what we take (patterns only):**
  1. **Temporal stability → "forgetting field".** Areas far from mastered
     cities / deep in unreviewed territory drain a stability meter; at low
     stability, decoy tiles, glitch ambience, stalker spawns; restoring =
     correct production or returning to camp/city. This is FSRS decay made
     *spatial* — the single best idea in this survey for us. It must stay
     forgiving: drain warns long before it bites, never instant-fail,
     stolen-pool recovery applies.
  2. **Process crafting → process production.** Vintage Story makes you
     sculpt the mold voxel by voxel; we make you assemble the rule tile by
     tile. Stage big rules as multi-step processes (condition → statement →
     example) at altars/forges per family — same verb, deeper ritual.
  3. **Temporal storms → review storms.** Periodic world events (announced,
     telegraphed on map) where neglected rules attack in waves; surviving
     = chain production; loot = tokens + stability. Cadence tied to real
     FSRS due-count, not just game days.
  4. **Prospecting.** Reading surface signs to find buried ore → reading
     world signs (ruin glyphs, companion hints) to find hidden encounter
     sites/black stones. Exploration skill, not minimap-dot chasing.
- **Integration cost:** forgetting field = medium (field function over
  region mastery + HUD gear + director hooks; pure logic + shader/fog tint).
  Review storms = medium (director event + staging). Process altars =
  medium. Prospecting signs = low-medium (props + hints).
- **M12 perf:** field = one float per frame + fog/sky lerp; storms reuse
  encounter staging. Negligible if no new particle systems.
- **Priority: P0** (forgetting field), **P1** (storms, process altars).
  Explicitly **not** taken: code, assets, names, lore, hunger/spoilage sim.

## 5. OpenMW — engine recreation; the inhabited-world lesson

- **What:** Clean-room C++ reimplementation of Morrowind's engine,
  **GPL-3.0-or-later**, requires original Bethesda assets (ships none),
  0.51 in 2026, expanding to later Bethesda titles. Bullet physics,
  OpenAL-Soft, Lua scripting (sandboxed), OpenMW-CS editor, TES3MP
  multiplayer fork, distant land, modern third-person camera.
- **Why it succeeds:** it *preserves* a beloved world and removes friction
  (stability, 64-bit, mod handling, cross-platform). Content is king;
  engine is servant. Morrowind itself succeeds on inhabited places: NPC
  schedules, factions, hand-placed loot, directions instead of quest
  markers, alien biomes per region.
- **Literally what we take:**
  1. **Schedules-lite.** NPCs with day loops (market morning, campfire
     evening, sleep night) via waypoint + time table — cities feel inhabited
     for ~zero CPU. Figures already exist; add timetable data + walk-to.
  2. **Directions, not markers (optional mode).** "North past the twin
     pines" companion hints + landmark navigation, with GTA map as fallback.
     Mystery law needs this; child-simple law needs the fallback. Both.
  3. **Hand-placed secrets.** Morrowind loot is authored, not rolled.
     Black stones, cosmetics, lore tablets: hand-placed per city, never
     procedural drops. Discovery feels earned and is testable.
  4. **Save integrity discipline.** OpenMW's rigorous save format vs
     original corruption. Ours: versioned Zod store already; add save
     checksum + backup slot + migration tests before v2.5 content lands.
  5. **Editor mindset.** OpenMW-CS = content tool separate from engine.
     Ours: a dev-only site/city editor page (or JSON + preview) so cities
     are authored data, validated in CI — never hand-edited engine code.
- **License:** GPL-3.0 code — patterns only. Bethesda assets: never.
- **Integration cost:** schedules-lite = medium (waypoints per city).
  Hand-placed secrets = low (data). Save hardening = low-medium.
- **M12 perf:** schedules tick at 1 Hz for ≤20 figures, walk anim reuse.
  Negligible. Distant-land trick (low-res far silhouettes) = positive if
  adopted for sea/continent vista.
- **Priority: P1** (schedules, secrets, save hardening), **P2** (directions
  mode, editor).

## 6. Flare — data-driven discipline for a small team

- **What:** Free/Libre Action Roleplaying Engine: C++/SDL2 isometric 2D
  action-RPG engine, **GPL-3.0-or-later engine; Empyrean Campaign data
  GPL-3.0 + CC-BY-SA-3.0**. Engine/game split in separate repos; all game
  data in INI-style text files; Tiled maps; mods override by directory;
  translations first-class; Android build exists; 1.15 (2026) added
  procedural dungeon (Iron Labyrinth) + rarity tiers.
- **Why it succeeds:** a tiny team shipped a complete Diablo-like because
  *content is text*. Adding an item/enemy/quest is a diff, not a compile.
  Narrow scope ("single-player 2D action RPGs and nothing else") kept it
  finishable for 15+ years.
- **Literally what we take:**
  1. **Content-as-data, validated.** Encounters, figures, sites, shop,
     dialogue as typed JSON/Zod schemas (bank already does this — extend to
     world content). CI validates; a broken city fails build, not playtest.
  2. **Mod-override layering for ourselves:** base world → region pack →
     city pack, later overrides earlier. Lets Map 15/Final War reuse Map 1
     systems with overrides instead of forks.
  3. **Procedural dungeon = exam continent generator.** Iron Labyrinth
     pattern: seeded room-graph dungeon from authored room stamps. Perfect
     for post-sea exam continent / Final War arena variants — seeded,
     reproducible, testable, offline.
  4. **Rarity tiers for loot/cosmetics** with randomized bonuses → token
     shop + companion gear tiers; bonuses must never touch correctness
     (cosmetic + convenience only, accuracy law).
- **License:** GPL/CC-BY-SA — patterns only; do not copy Flare art/data
  (CC-BY-SA would share-alike our derivatives).
- **Integration cost:** schemas = low-medium. Seeded room-graph = medium.
- **M12 perf:** data loading at city entry, not per frame. Room-graph
  dungeons *reduce* open-world draw calls (enclosed rooms, culled).
- **Priority: P1** (content schemas), **P1–P2** (exam dungeon generator).

## 7. Cataclysm: Dark Days Ahead (CDDA) + Bright Nights — systems depth

- **What:** Turn-based survival roguelike, C++, **CC BY-SA 3.0 code+content**
  (1000+ contributors), persistent procedural world, scavenging/crafting/
  vehicles/base-building, hunger/thirst/morale/temperature/illness/mutations/
  bionics, NPC factions, JSON data-driven content + per-world mods, Android
  builds, daily experimentals. Fork **Bright Nights**: gameplay-over-realism
  rebalance, sci-fi lean, win condition, QoL; note its newer code moved to
  AGPL-3.0-only (2025) with CC-BY-SA-4.0 assets — license archaeology
  matters, check per-file before any reuse (we plan none).
- **Why it succeeds:** interlocking systems + JSON content = infinite
  emergent stories; community content velocity no studio can match. It also
  warns: steep learning curve, menu density, realism tedium — Bright Nights
  exists because DDA's simulation outran its fun.
- **Literally what we take:**
  1. **JSON-everything + per-world mod list** → our content schemas (§6)
     plus *difficulty presets as mod lists* (Gentle / Standard / Final War)
     toggling modifier sets, director intensity, field drain — one data
     file per preset, child-simple default.
  2. **Morale as a system.** CDDA morale from food/books/music. Ours:
     hero morale from companion care, campfire, variety of mechanics —
     buffs token gain / flash clarity, never gates correctness. Anti-grind:
     repeating one mechanic decays morale, rotating mechanics restores it
     (mastery law already requires ≥3 mechanics — morale makes it felt).
  3. **Persistent world, disposable runs.** CDDA world outlives characters.
     Ours: world/cities/companions persist; Final War attempts are runs
     that leave scars/trophies in the world. Failure writes history, not
     game-over screens.
  4. **Bright Nights lesson:** cut simulation that doesn't create decisions.
     Every proposed bar (hunger, thirst, temperature) must answer "what
     decision does this create that production doesn't already?" — if none,
     kill it. This is our scope razor for v2.5.
- **License:** CC BY-SA 3.0 (DDA) — patterns only; copying JSON content
  would share-alike it and import apocalypse tone we don't want.
- **Integration cost:** presets = low. Morale = low-medium (logic + HUD
  whisper, not a bar). Persistent scars = low (store flags + props).
- **M12 perf:** all logic. Negligible.
- **Priority: P1** (presets, morale, persistence), **P0 as a razor**
  (Bright Nights scope rule applied to every v2.5 feature).

## 8. UnReal World — CLOSED; and its open alternatives

- **What:** Iron Age Finland wilderness survival roguelike since 1992
  (longest-lived roguelike), Sami Maaranen / Enormous Elk, **closed source,
  proprietary** (old 3.71 freeware edition; current paid on Steam/GOG).
  Turn-based, procedural world, hunting/fishing/trapping/foraging, seasons
  with frostbite per body part, skills improve by use, villages/trade/
  rituals, open-ended "survive everyday life".
- **Why it succeeds:** authenticity + patience. No win condition; the
  reward is a life lived well (a cabin, stored food, winter survived).
  Skills-by-use means identity is biography.
- **Literally what we take (patterns only):**
  1. **Skills improve by use → family mastery by production.** Already our
     law; present it as biography: album shows *when/where* each rule was
     mastered (city, storm, Final War), not just %. Memory palace + life
     story.
  2. **Seasonal preparation loop** (see Exile §1c): gather in easy season,
     endure hard season. Map to study calendar: build mastery before
     exam season; world visibly prepares with you.
  3. **Rituals.** Small repeatable ceremonies (campfire recitation at dawn,
     gate offering of a mastered rule) that frame review as culture, not
     homework. Cheap staging, huge tone.
- **Open alternatives to actually study/reuse patterns from:** CDDA/Bright
  Nights (§7, CC BY-SA/AGPL), Exile (§1c, GPL), NodeCore (§1b, MIT),
  VoxeLibre (§1a, GPL). There is no open-source UnReal World clone of
  comparable depth; do not wait for one.
- **Cost / perf / priority:** biography album = low-medium. Rituals = low.
  **P2** (tone layer after P0 systems).

## 9. Godot OSS survival games — honest assessment

- **What:** Godot engine itself is **MIT** (no royalties, games are yours).
  But there is **no successful open-source Godot survival game** comparable
  to Luanti/Veloren/CDDA. What exists: MIT starter kits/templates (e.g.
  Godot Survival Core Lite: hunger/thirst, day/night, slot inventory,
  data-driven hand crafting, headless tests), jam games (day-gather/
  night-defend loops), multiplayer survivor.io demos, RL zombie prototypes.
  Godot's commercial survival hits (Brotato, Halls of Torment) are closed.
- **Why this matters:** Godot proves MIT + scene/node composition + headless
  testing is a great *production* model; it does not provide a survival
  design to harvest. Anyone claiming a "Godot survival reference game" is
  selling a template.
- **Literally what we take:**
  1. **Headless-testable pure logic.** Survival Core Lite's pitch — needs/
     inventory/crafting as pure systems with 48 headless tests — is exactly
     our `src/lib/` + vitest shape. Extend: every v2.5 system (field,
     morale, schedules, presets) lands with unit tests before staging.
  2. **Day-gather / night-defend loop** from jam games: day = explore/learn
     new rules (flash, gentle), night = defend camp by producing due rules
     (review waves). This maps FSRS new-vs-due onto the day cycle — see
     synthesis. Simple, child-readable, proven in miniature.
  3. **Scene composition for POIs:** stamp = composed scene with exported
     params (palette, figure, rule family). Same as Luanti schematics (§1),
     Godot vocabulary.
- **License:** MIT templates could be adapted with attribution, but they're
  GDScript; reimplement patterns in TS. Engine switch to Godot: **killed**
  for v2.5 — Three.js/Capacitor pipeline, bank, FSRS, TR/AR, and M12
  testing already exist; an engine migration would burn the version.
- **Cost / perf / priority:** tests discipline = low. Day/night loop =
  medium (director + lighting states exist in part). **P1** (loop),
  **P0 as process** (headless tests).

---

## Comparison table

| Project | License | Take (pattern) | Cost | M12 | Priority |
|---|---|---|---|---|---|
| Luanti | LGPL-2.1+ / CC BY-SA 3.0 | Registry, schematics, scatter tables, streaming rings | Med | + | **P0** |
| VoxeLibre | GPL-3.0+ / CC-BY-SA-4.0 | Tier ladder, night clock | Low | 0 | P1 |
| NodeCore | MIT | In-world production altars, no-fail shrines | Med | 0 | **P0–P1** |
| Exile | GPL-3.0 / CC-BY-SA-3.0 | Named-cause failure, camp verb, seasons | Low–Med | 0 | P1 |
| Terasology | Apache-2.0 / CC BY 4.0 | Caretaker companions, module contracts | Med | 0 | P1 |
| Veloren | GPL-3.0+ | Site graph/travel, hired guides, album-wiki, towers | Low–Med | 0/+ | **P0–P1** |
| Vintage Story | **Closed** (source-available) | Forgetting field, review storms, process altars, prospecting | Med | 0 | **P0–P1** |
| OpenMW | GPL-3.0+ | Schedules-lite, hand-placed secrets, save hardening | Low–Med | 0 | P1 |
| Flare | GPL-3.0+ / CC-BY-SA-3.0 | Content schemas, seeded exam dungeon, rarity | Low–Med | + | P1 |
| CDDA / Bright Nights | CC BY-SA 3.0 / AGPL-3.0+ | Presets, morale, persistent world; scope razor | Low | 0 | P1 / razor P0 |
| UnReal World | **Closed** proprietary | Biography album, rituals, seasonal prep | Low | 0 | P2 |
| Godot OSS survival | MIT (engine/templates) | Headless pure logic, day-learn/night-review loop | Low–Med | 0 | P1 / process P0 |

"+" = perf-positive, "0" = negligible. No project justifies copying code
into the APK; NodeCore (MIT) and Terasology (Apache-2.0) are the only ones
where adapted code would even be license-clean, and neither ports to TS.

## Brainstorm synthesis — v2.5 shape

**One sentence:** v2.5 makes *forgetting visible as geography* and
*review feel like survival*, without adding a single survival bar.

1. **The Forgetting Field (Vintage Story × FSRS).** World stability =
   function of regional mastery + due-count. Mastered cities glow stable;
   neglected frontiers drain the gear, tint fog, wake the stalker, seed
   decoys. Production restores stability on the spot. The player *sees*
   their memory as land. This unifies sea-gate, XP-loss, and director
   pressure into one readable system — and it is pure logic + fog lerp,
   M12-free.
2. **Day learns, night reviews (Godot jam loop × VoxeLibre night × CDDA
   morale).** Day: explore site graph, flash new rules at shrines/altars,
   gentle bandits. Dusk: return to camp/city or risk the field. Night:
   due-rule waves at campfire, companions fed by correct production,
   morale from variety. Dawn: stability report as world change (flowers/
   banners in stabilized streets), never a spreadsheet.
3. **Cities as data, world as graph (Luanti registry × Veloren sites ×
   Flare schemas).** Lesson city = JSON pack (palette, scatter, schematics,
   schedules-lite roster, hand-placed secrets, altar family). Site graph
   drives minimap, travel pacing, ambush routing, boat/mount routes.
   Map 15 Final War = same systems, override pack + storm preset.
   Exam continent = Flare-style seeded room-graph from authored stamps,
   so finals are reproducible and testable offline.
4. **Companions are the survival need (Terasology caretaker × Veloren
   hired guides × Palworld heart).** No hunger bar for the hero; hunger
   lives in companions who sicken when their family is neglected and
   flourish when produced. Care = review. Dialogue teaches (flash in
   character), album records biography (UnReal World): where/when each
   rule was mastered, which storm, which city.
5. **Production staged in-world (NodeCore × Vintage Story process).**
   Overlay remains for readability, but climax placement happens at
   altars/gates/forges: correct rule → bridge rises, gate opens, sea
   calms, black stone seats itself. The world is the progress bar.
   No-fail shrines teach; altars test; Final War judges.
6. **Presets + scope razor (CDDA/Bright Nights).** Gentle/Standard/Final
   War as data presets. Every feature must create a decision production
   doesn't already create, pass headless tests, and fit draw-call budget —
   or it is parked, however cool. Killed for v2.5: hunger/thirst/temp
   bars, voxel mining/building, crafting grids, engine migration,
   multiplayer, full world simulation, copied GPL/CC-BY-SA code/assets.
7. **Mystery with a safety net (OpenMW directions × prospecting).**
   Landmarks, glyphs, companion hints lead; GTA map catches. Secrets are
   hand-placed and named-cause failures teach the fix (Exile). Child-simple
   surface, AAA depth underneath — depth from systems interlocking
   (field × director × companions × morale × graph), not from more bars.

**Suggested v2.5 order:** (1) content schemas + city registry + site graph
(enables everything), (2) forgetting field + HUD gear, (3) day/night
director states + camp verb, (4) companion needs/dialogue + biography
album, (5) altar staging + shrines, (6) presets + save hardening +
headless tests throughout. Each step shippable, each testable without the
M12, none final until owner playtests on the M12 and says it grips him.

## Sources (accessed 2026-12-23)

- Luanti: https://docs.luanti.org/about/luanti/ ;
  https://en.wikipedia.org/wiki/Minetest ; https://libregamewiki.org/Luanti
- VoxeLibre: https://content.luanti.org/api/packages/Wuzzy/mineclone2/
- NodeCore: ContentDB metadata via search (MIT, Warr1024/nodecore)
- Exile: https://libregamewiki.org/Exile ; https://codeberg.org/Mantar/Exile
- Terasology: https://www.linuxlinks.com/terasology-super-extensible-voxel-based-game/ ;
  https://www.thewebisfree.com/listing/terasology/
- Veloren: https://www.linuxlinks.com/veloren-multiplayer-voxel-rpg/ ;
  https://www.thewebisfree.com/listing/veloren/
- Vintage Story (closed): https://en.wikipedia.org/wiki/Vintage_Story ;
  https://wiki.vintagestory.at/Game_Modes
- OpenMW: https://en.wikipedia.org/wiki/OpenMW ; https://en.uesp.net/wiki/OpenMW
- Flare: https://github.com/flareteam/flare-engine ;
  https://www.linuxlinks.com/flare/
- CDDA: https://github.com/CleverRaven/Cataclysm-DDA ;
  https://en.wikipedia.org/wiki/Cataclysm:_Dark_Days_Ahead
- Bright Nights: https://github.com/cataclysmbn/Cataclysm-BN ;
  https://roguebasin.com/index.php/Cataclysm:_Bright_Nights
- UnReal World (closed): https://en.wikipedia.org/wiki/UnReal_World ;
  https://roguebasin.com/index.php/UnReal_World
- Godot: https://github.com/godotengine/godot (MIT);
  Godot Survival Core Lite (MIT) via https://openclawaimac.github.io/godot-survival-core/
- Galaxy M12 variants: Exynos 850/Mali-G52 MP1 and Helio P35/PowerVR
  GE8320, 3–6 GB RAM (GSMArena/PhoneArena comparisons via search).

License statements above are summaries for planning, not legal advice;
verify per-file licenses before any code/asset reuse and record in
THIRD_PARTY_NOTICES.md.
