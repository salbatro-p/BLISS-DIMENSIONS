# GTA map harvest — from `salbatro-p/All-Micro-Details-World`

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Deep search 2026-12-22 (GitHub connector, `search_code` / `get_file_contents` /
`list_commits`, default branch @ `67485779`). Verdict: **FOUND — twice.**
The repo contains a complete side-of-screen circular minimap that expands to a
full map (Godot production), and an earlier circular canvas minimap in the
legacy JS/HTML prototypes. It is simply not named "minimap/radar" in most
places: the production system is called the **Navigation Atlas / Field Atlas**,
which is why keyword searches for `minimap|radar|map_ui` nearly miss it.

## 1. Searches tried (repo-scoped `search_code`, total_count)

| Term | Hits | Term | Hits |
|---|---:|---|---:|
| `map` | 201 | `blip` | 0 |
| `hud` | 75 | `cartography` | 0 |
| `navigation` | 45 | `minimapa` | 0 |
| `marker` | 45 | `harita` | 0 |
| `objective` | 39 | `radar` | 0 |
| `pin` | 219 (mostly noise: pine/pinned) | `minimap` | 4 |
| `atlas` | 134 | `compass` | 26 |
| `waypoint` | 17 | `open_map` / `mini_rect` / `atlas_circle` | 2 / 2 / 1 |

Folders inspected by listing: repo root, `archive/` (README + v0.2 HTML),
`docs/` (133 files), `production/chapter1-godot/presentation/` (89 files),
`production/chapter1-godot/discovery/` (field guide/catalog — no map UI),
`production/chapter1-godot/expedition/`, plus legacy `game/` (v0.3 HTML),
`chapter1/` (JS spikes), `previews/`. There is no `legacy/` folder; the
legacy prototypes live in `archive/`, `game/` and `chapter1/`.

The 4 `minimap` hits are the tell: `field_compass.gd` ("A camera-relative
compass, **not a minimap**"), `ATLAS_REGIONAL_ZOOM.md` ("**Minimap** and
third-person camera behavior unchanged"), and `atlas_smoke.gd` (saves
`atlas-mini.png`, "minimap native screenshot").

## 2. Production system (Godot) — the real harvest

Core file: `production/chapter1-godot/presentation/navigation_atlas.gd`
(852 lines, 35.8 KB; latest commit touching it 2026-12-11 `407e56bc`).
Supporting: `presentation/atlas_circle.gdshader` (circular mask),
`presentation/atlas_tile_worker.gd`, `presentation/atlas_overview_worker.gd`,
`presentation/field_compass.gd`, `presentation/discovery_map_preview.gd`,
`expedition/field_bearing.gd`, `expedition/relay_field_chart.gd`,
`tests/atlas_smoke.gd`. Docs: `docs/NAVIGATION_UX_20261206.md`,
`docs/RELAY_FIELD_CHART.md`, `presentation/ATLAS_REGIONAL_ZOOM.md`.

### 2.1 Side minimap → tap/click expands to full map (exact pattern asked for)

- One `Control` (`NavigationAtlas`, full-rect, `MOUSE_FILTER_IGNORE` while
  mini) draws **both** states; a `full` bool switches rendering. The mini
  state is a **circular** map clipped by `atlas_circle.gdshader`
  (discard fragments outside radius in UV space), ringed with two arcs
  (dark 3 px + mint 1.6 px), caption under it:
  `TAB / ↓ ATLAS • Alt + click`, plus tracked-objective name + distance.
- **Expand on click:** in `chapter.gd`, holding **Alt** calls
  `atlas.focus_cursor(true)` (releases mouse capture, remembers prior mode);
  a left-click with `atlas.mini_rect.has_point(event.position)` calls
  `atlas.open_map()`. Keyboard **Tab** toggles (`atlas.toggle()`),
  gamepad **D-pad-down** opens; Tab/Esc/B/Start/D-pad-down close.
  On touch this maps 1:1 to "tap the minimap".
- **Placement is collision-aware, not fixed:** `mini_layout()` tries
  diameters 202 → 168 → 140 px at top offsets 24/210/250/300 on the
  **right edge** (`x = width − diameter − 24`), rejecting any candidate
  (plus 43 px caption reserve) that intersects a visible HUD panel
  (mission, vitals, tool, wildlife card, …). If nothing fits, no minimap.
- **North-up, player-centred:** `render_map(mini_rect, here(), 3.2·d/202, 0, false)`
  — angle fixed 0, so ≈63 m across at any diameter; the player arrow
  (mint triangle in dark disc) rotates with heading, `N` printed at top,
  adaptive scale bar (5–1000 m candidates, first ≥60 px) at bottom centre.
- Objective/waypoint marker is **clamped to the map edge** when off-view
  (GTA blip-at-rim behaviour), gold ring; route polyline if known,
  otherwise a **dashed bearing line** — the UI never fakes a path.

### 2.2 Full map ("FIELD ATLAS")

- Opens paused (`show_shell("pause")`; smoke test asserts tick + player
  position frozen), centred on player, zoom reset to 1.
- **Pan** drag / arrows / WASD-vector (45/zoom m·s⁻¹), **zoom** wheel
  cursor-anchored (×1.2), `+`/`−` and shoulder buttons centre-anchored
  (×1.25), range 0.0039–8.0 (regional view up to ~2048 m across, archipelago
  fit on `P`, island fit on `O`, recentre on `R`).
- **Click (drag < 6 px) sets waypoint** via exact inverse transform
  `screen_to_world`; `C`/Y clears; gamepad A sets waypoint at centre.
  Waypoint **persists in save state** (`atlas_waypoint=[x,z]`, round-trip
  tested) and overrides the automatic objective until cleared; guidance
  pins from quests (`set_guidance`) can suppress the manual waypoint.
- Right rail: legend (◆ Landmark / ◉ Waypoint / • Resource), key list,
  `Surveyed: N sectors`, `TRACKING <dist>`, and honesty labels
  `Terrain route` vs `Bearing only`, `Local obstacles unverified`,
  `View: N m across`. Footer explains solid = terrain estimate,
  dashed = bearing only.
- **Markers are drawn icons, not dots:** refuge = roof+door, camp = flame,
  workshop = bench, old arch, cave = diamond, resource = dot; each on a
  dark disc. Labels get **collision-avoiding placement** (6 candidate
  offsets, leader line, 28-char truncation, player/marker boxes reserved).
  Toggles: `F` resources (default off), `L` landmarks (default on).
  Cave/resource markers only appear if their 16 m sector was **seen**.

### 2.3 Terrain truth, fog, routing, performance

- Header law: *"Seed-derived topographic navigation. No second 3D camera,
  no fake roads."* The map image is baked from the **same height function
  as the world** (incl. player terrain edits): 257×257 px fine tile at
  1 m/px around the player (re-bake when centre drifts >64 m), hillshade
  grade, sand band at shoreline, 2 m contour darkening, relief colours.
- **Fog of exploration:** visited 16 m sectors recorded every 0.12 s into
  save (`atlas_seen`, cap 4096); unseen cells darkened (α .31) with a faint
  grid; regional zoom draws discovered sectors + coarser grid to bound cost.
- **Routing:** A* grid 129×129 at 2 m, walkable = above sea+0.25 m and
  slope <1.25 m/2 m; route recomputed only when player moved ≥4 m or goal
  changed; outside the fine grid or on solid cells → bearing only.
- **Async + budgeted:** tile/overview baked on worker threads
  (latest-request-wins ticket, serial fallback, never block a frame);
  main-thread install sliced to 1.5 ms (4.5 ms when full map open);
  coarse 33×33 preview (8 m/px) shown first, exact tile published over it,
  old textures retired in a bounded keep-alive list. Overview layer is
  multiscale (2–192 m sampling, 257/513 px) and explicitly
  *"not an authoritative routing graph"*.

### 2.4 Compass strip + bearing (separate, complementary)

`field_compass.gd` (216×40): camera-relative strip, ticks every 15°,
cardinal/intercardinal labels, centre caret, warm diamond objective marker
clamped at ±75° with a chevron when beyond. `field_bearing.gd` picks the
objective by progression state and formats `Title / 123m LEFT|RIGHT|AHEAD|
BEHIND` (NEARBY <2 m) — text and graphic derive from one measurement.
`discovery_map_preview.gd` is a third, small square survey preview
(65×65 heights, 128 m across, contour + hillshade, pin + dashed line,
edge-clamped pin, compass rose, 32 m scale bar) used in the field guide.
`relay_field_chart.gd`: optional replaceable/clearable chart pin that
"never starts the survey, records a bearing, or grants" anything.

## 3. Legacy JS/HTML prototypes

`archive/Wildhaven_Frontier_Rising_v02.html` (v0.2) and `game/index.html`
(v0.3, same code + cast blips) already had a **circular minimap**:
`<canvas id="map" width=108 height=108>`, CSS `position:absolute; right:15px;
bottom:18px; border-radius:50%`, redrawn every frame in the render loop.
North-up, player-centred, `scale=1.4 px/m` (≈77 m across), flat colours:
lake ellipse, trees/nodes 2 px squares, camps/shelters/ruin squares,
hostile animals, white heading triangle rotated by `-P.face`, `N` at top.
**No expand/full-map, no waypoint, no click handler** — and it is
`display:none` under `@media(pointer:coarse)`, i.e. hidden exactly on
touch devices (anti-pattern for a phone game). `chapter1/index.html`
(JS spike) has no map canvas at all.

## 4. Transfer recommendations for Math Universes

Math Universes already has `src/modes/MapHud.tsx` (circular heading-up
radar 128 px + compass strip + full map with tap waypoint/fast travel).
Harvest these deltas from All-Micro-Details-World, in priority order:

1. **Tap-to-expand is already the pattern — keep the contract, steal the
   details:** one component, two states, shared transform
   (`world_to_screen`/`screen_to_world` round-trip tested); full map
   pauses the world; drag-vs-tap threshold (6 px) so panning never
   accidentally sets a waypoint; waypoint persists in save and overrides
   the quest objective until cleared, with a visible Clear action.
2. **Honest guidance:** solid route only when a real path is computed
   (A* over walkable cells), dashed bearing otherwise, labelled as such
   (`Terrain route` / `Bearing only`). For Math Universes: dashed line to
   a Lesson City / bandit objective is fine; never draw a fake road.
   Edge-clamp the objective blip to the radar rim (both repos do this).
3. **Fog/seen sectors as memorisation pressure:** record visited cells
   (16 m sectors there; region/city cells here), darken unseen map,
   reveal resource/cave markers only in seen sectors, show
   `Surveyed: N sectors`. Fits the mastery-gate design: the continent
   beyond the sea can literally be un-surveyed until earned.
4. **Marker iconography + label collision:** shape-coded blips
   (flame=camp, roof=refuge, bench=workshop, diamond=cave) with
   dark-disc backing, legend rail, category toggles (resources off by
   default), and 6-offset label placement with leader lines. Map to:
   Lesson City, shop, ship/sea gate, bandit camp, companion, exam arena.
5. **Collision-aware minimap placement:** try shrinking diameters /
   alternate anchors against visible HUD panels instead of a fixed corner;
   reserve caption space (objective name + distance under the radar).
   Critical on the Galaxy M12 portrait/landscape HUD.
6. **North-up vs heading-up:** All-Micro-Details-World chose north-up
   radar + rotating player arrow + separate compass strip (better for
   learning a fixed world layout — good for memorising city positions);
   GTA/Math Universes radar is heading-up. Offer north-up as a setting,
   or switch: layout learning serves the memorisation goal.
7. **Terrain-true backdrop, cheaply:** bake the radar/full-map backdrop
   from the same height/region data as the 3D world (hillshade + contour
   darkening + shoreline sand), preview-coarse-then-refine, budgeted
   slices (≤1.5 ms/frame) — no second 3D camera, no per-frame full redraw
   of static terrain. Cache by centre-cell; re-bake on drift >¼ view.
8. **Compass strip spec:** 15° ticks, ±75° clamp, off-range chevron,
   numeric heading, one shared measurement for text + graphic,
   `Title / 123m LEFT` reading. Already close in `MapHud.tsx`; align
   thresholds (AHEAD ≤16°, BEHIND >150°, NEARBY <2 m).
9. **Do not copy:** hiding the minimap on coarse pointers (legacy),
   Alt+click as the only expand path (desktop-only; tap is primary here),
   and the full 0.0039-zoom archipelago machinery — Math Universes'
   world is bounded; fit-to-world + 3 zoom steps is enough.
10. **Tests to mirror:** `atlas_smoke.gd` checks — transform round-trip,
    open pauses world, waypoint survives save round-trip, clear removes
    persisted target, mini + full screenshots. Same five checks fit
    `MapHud.tsx` in Playwright.

## 5. Source index (all in `salbatro-p/All-Micro-Details-World`)

- `production/chapter1-godot/presentation/navigation_atlas.gd` — minimap + full atlas
- `production/chapter1-godot/presentation/atlas_circle.gdshader` — circular mask
- `production/chapter1-godot/presentation/atlas_overview_worker.gd` / `atlas_tile_worker.gd` — async multiscale bake
- `production/chapter1-godot/presentation/field_compass.gd` — compass strip
- `production/chapter1-godot/presentation/discovery_map_preview.gd` — square survey preview
- `production/chapter1-godot/expedition/field_bearing.gd` — objective choice + bearing text
- `production/chapter1-godot/expedition/relay_field_chart.gd` — optional chart pin
- `production/chapter1-godot/chapter.gd` — Alt+click / Tab / D-pad expand wiring
- `production/chapter1-godot/tests/atlas_smoke.gd` — map contract tests
- `docs/NAVIGATION_UX_20261206.md`, `docs/RELAY_FIELD_CHART.md`,
  `production/chapter1-godot/presentation/ATLAS_REGIONAL_ZOOM.md` — design notes
- `archive/Wildhaven_Frontier_Rising_v02.html`, `game/index.html` — legacy circular canvas minimap
