# TAKE LIST v2.5 — literally everything, adopted / rejected

Companion to `docs/RESEARCH_v25_oss.md`. Rule: **steal systems, not
code** — MIT/Apache/BSD/ISC/Zlib/Unlicense/CC0 copyable with notices;
GPL/LGPL/AGPL/MPL/CC-BY-SA study-only, reimplemented clean-room;
proprietary/NC rejected. Cost = money + integration effort. Perf =
Galaxy M12 budget shape. "v2.5" column: **ADOPTED** (built this
version), **KEPT** (already in, deepened), **DEFERRED** (priority kept
for later), **REJECTED** (reason given).

## AI / animation / companions

| Item | License | Literally taken | Cost | M12 perf | Priority | v2.5 |
|---|---|---|---|---|---|---|
| mistreevous BT | MIT | Decision runtime; reusable subtrees, blackboard, 5–10 Hz staggered tick | $0, in | µs/agent | P0 | KEPT+deepened |
| Utility scorer (IAUS) | technique, own code | Curves + compensation + hysteresis/dwell inside BT; enemy + companion actions | $0, ~1–2 d | trivial, 5 Hz | P0 | ADOPTED (`src/lib/brain.ts`) |
| Reynolds steering | algorithm; OpenSteer MIT ref | seek/arrive/flee/pursuit/wander/separation, prioritised forces | $0, ~1 d | trivial | P0 | ADOPTED (`src/lib/brain.ts`) |
| Yuka full dependency | MIT | — (behaviours reimplemented; navmesh only if interiors) | sync tax | — | Reject now | REJECTED (duplicate entity model) |
| Behavior3JS | MIT (AGPL editor) | Shared-tree/per-agent-blackboard idea only | migration | fine | Reject | REJECTED (duplicate) |
| GOAP libraries | ISC/MIT/Apache refs | Planner pattern for one boss later | 2–3 d | sub-ms on event | P2 | DEFERRED |
| FSM state vocabulary | pattern (DCSS/Cogmind) | sleep/wander/seek/flee/cornered/withdraw names + exits | $0 | free | P0 | ADOPTED (agent modes/utilities) |
| Perception/memory/shout/leash | pattern | Vision cone, hearing, lastSeen decay, shout wave, investigation, site leash | $0, 1–2 d | LOS capped 4 Hz | P0/P1 | ADOPTED (agents) |
| Director menace gauge | pattern (Alien) | Menace 0..1 pacing + breathing room | $0, 1 d | free | P1 | ADOPTED-lite (forgetting pressure + horror pacing; full gauge deferred) |
| Boids flocking | algorithm, own code | Instanced ambient flocks, predator scatter | $0, 0.5–1 d | 1 draw, ≤80 | P1 | DEFERRED |
| Dijkstra/influence maps | Brogue AGPL pattern | Arena heatmaps for packs/archers | $0, 1–2 d | 40×40 @4 Hz | P1 | DEFERRED |
| A*/navmesh | — | Teleport-fade instead | — | avoid per-frame | P2 | DEFERRED |
| KayKit anim clips | CC0 | Same-rig clip curation (already shipping KayKit) | $0 | mixer cap | P0 | KEPT (no new download this version) |
| Quaternius UAL 1/2 | CC0 (verify tier) | Swim/crawl/zombie subset, offline retarget+bake | $0, 1–3 d | baked = free | P1 | DEFERRED (no download/retarget risk in v2.5) |
| Quaternius creature packs | CC0 | Creatures with embedded clips (already in) | $0 | decimate | P1 | KEPT |
| Kenney animated chars | CC0 | Background crowds only if style matches | $0 | — | P2 | DEFERRED |
| CMU mocap | acknowledgment terms | At most 2–3 gestures | cleanup high | — | P2/Reject | REJECTED generally |
| Mixamo | Adobe terms | Nothing | legal risk | — | Reject | REJECTED (no raw redistribution) |
| Cascadeur | proprietary paid | Nothing | ~$19–49/mo | — | Reject | REJECTED |
| SkeletonUtils retarget | MIT (three addons) | Offline UAL→KayKit bake tool | $0 | zero runtime | P1 | DEFERRED with UAL |
| Other retargeters | MIT/Apache, immature | — | — | — | Reject | REJECTED |
| Two-bone IK (own) | math | Foot/hand planting hero+companion+boss | 0.5 d | ~free | P0 | DEFERRED (procedural overlays shipped; IK needs rig bone access QA) |
| three-ik dependency | MIT WIP | FABRIK understanding only | — | — | Reject dep | REJECTED |
| Procedural spider | MIT pattern | Gait wheel + planted feet → Denominator Spider staging (legs fold per correct simplification in overlay; world figure uses existing spider GLB + procedural bob/lean) | 2–3 d full | 1 creature | P1 | ADOPTED-lite (encounter + agent kind; full leg IK deferred) |
| Procedural life overlays | own code | Breathing, look-at/saccade, blink-scale, sway, squash, alert readability | 1 d | sine, <20 m | P0 | ADOPTED (hero+companions+agents) |
| Ragdoll | — | Fake: flinch+knockback+fall | — | Rapier cost | P2 | REJECTED for v2.5 |
| Companion brain v1 | patterns (Termagotchi/OpenPets MIT) | Utility follow, needs restored by review, TR/AR barks, journal, visible help | $0, 2–4 d | 1 skinned char | P0 | ADOPTED |
| LLM companion | — | Nothing | offline impossible | — | Reject | REJECTED |
| Brogue/DCSS/Cogmind code | AGPL/GPL/proprietary | Patterns only (above) | — | — | Study | REJECTED code |
| Echo Mimic encounter | own design | Sign-flipped echo, silence-moves horror, produce correction | content | overlay | P0 | ADOPTED |
| Asymptote Stalker | own design | 1/x approach, produce limit steps to hold it off | content | overlay+agent | P0 | ADOPTED |
| Denominator Spider | own design | Legs fold per correct simplification | content | overlay+agent | P0 | ADOPTED |
| Derivative Hound | own design | Pursuit prediction, derivative checkpoints slow it | content | overlay+agent | P0 | ADOPTED |
| Integral Golem / Matrix Wolves / Probability Moths / Function Serpent / Investigation Squad / Persuade Guard / Silent Library / Rival Racer | own designs | — | content each | varies | P1/P2 | DEFERRED |

## Survival + world

| Item | License | Literally taken | Cost | M12 perf | Priority | v2.5 |
|---|---|---|---|---|---|---|
| Luanti registry/schematics/scatter/streaming | LGPL/CC-BY-SA pattern | Data-driven regions/sites discipline (existing regions/terrain data kept) | med refactor | neutral+ | P0 pattern | KEPT-lite (no refactor churn; forgetting zones are data) |
| VoxeLibre tier ladder/night clock | GPL pattern | City tiers, night pressure | low | 0 | P1 | KEPT (existing) |
| NodeCore altars/no-fail shrines | MIT pattern | Zero-knowledge shrine staging | med | 0 | P0–P1 | KEPT (flash-first law) |
| Exile named-cause/camp/season | GPL pattern | Named misconception + camp review verb | low–med | 0 | P1 | KEPT-lite (companion bark names due rule) |
| Terasology caretaker companions | Apache/CC-BY pattern | Needs fed by review | med | negligible | P1 | ADOPTED (companion brain) |
| Veloren site graph/guides/wiki | GPL pattern | Travel pacing, album | low–med | 0/+ | P0–P1 | KEPT (existing sites/album) |
| Vintage Story forgetting field | closed, design only | FSRS decay spatial: zones/night, HUD+companion warning, review restores | med | 0 logic + fog/vignette | P0 | ADOPTED (`src/lib/forgetting.ts` + world/HUD) |
| OpenMW schedules/secrets/save | GPL pattern | Save hardening ideas | low–med | 0 | P1 | ADOPTED via save work |
| Flare schemas/exam dungeon | GPL pattern | Content schema discipline | med | + | P1 | DEFERRED |
| CDDA presets/morale/razor | CC-BY-SA/AGPL pattern | Scope razor | low | 0 | P1/razor P0 | ADOPTED as process |
| UnReal World tone | closed | — | — | — | P2 | DEFERRED |
| Godot survival templates | MIT pattern | Headless pure-logic tests | low–med | 0 | P1/P0 process | ADOPTED as process |

## Three.js tech

| Item | License | Literally taken | Cost | M12 perf | Priority | v2.5 |
|---|---|---|---|---|---|---|
| three core/addons patterns | MIT (assets per-file) | Instancing, merging, LOD, compile-on-load, fog rig | $0 | saves calls | P0 | KEPT+perf fixes |
| ecctrl | MIT | Floating-capsule ideas only | migration if dep | CPU | P2/P0 ideas | REJECTED dep, ideas KEPT |
| Rapier compat | Apache-2.0 | Character controller, capped dynamics | $0, in | WASM CPU | P1 cond. | KEPT |
| three-mesh-bvh | MIT | BVH raycast/LOS | $0 small dep | saves CPU | P0 candidate | DEFERRED (terrain-sample LOS already cheap; new dep + build hitch not justified this version) |
| Own pooled particles | own code | Capped instanced quads vocabulary | $0 | overdraw cap | P1 | KEPT (existing rain/points; no new system) |
| three.quarks / three-nebula | MIT | — | bundle | overdraw | P1/P2 | REJECTED for v2.5 (own first) |
| pmndrs/postprocessing | Zlib | At most one merged pass later | $0 | full-screen fill | P1 optional | REJECTED v2.5 (no bloom/heavy post law) |
| troika-three-text | MIT | Latin signage after Arabic proof | $0+fonts | 1 draw/label | P1 gated | DEFERRED (Arabic shaping unproven) |
| drei patterns | MIT (React) | AdaptiveDpr → vanilla scaler, preload/dispose | port ideas | saves fill | P2 study | ADOPTED pattern (existing ladder tightened) |
| Stylized water/terrain/grass | MIT demos; MPL ideas | Vertex colours, opaque water, capped instanced grass | $0 | 10–20 draws | P0 patterns | KEPT+culled harder |
| Astray maze | Unlicense | Labyrinth level idea | $0 | trivial | P1 | DEFERRED |
| HexGL files/audio | MIT+CC-BY-NC trap | Feel only | — | — | P2 study | REJECTED files |
| Trigger Rally code/assets | GPL + withheld content | Architecture ideas only | — | — | Reject | REJECTED |
| 0 A.D. code/art | GPL/CC-BY-SA | Data-driven/minimap thinking | — | over budget | Reject | REJECTED |
| Freeciv-web code | AGPL/GPL | Map readability ideas | — | — | Reject | REJECTED |

## UI / audio / quest / inventory / save / map / weather

| Item | License | Literally taken | Cost | M12 perf | Priority | v2.5 |
|---|---|---|---|---|---|---|
| Godot engine port | MIT | Patterns only | version-sized | — | Reject port | REJECTED |
| EasyRPG/Solarus | GPL-3.0 | Database/message-box grammar | — | nil | Study | REJECTED code |
| Ink/inkjs | MIT | Knot/variable model | bundle measure | CPU-light | P1 | DEFERRED (own journal/barks shipped; no new dep) |
| Yarn Spinner runtime | MIT core C# | Line-ID localization lesson | port cost | — | Reject runtime | REJECTED |
| Dialogic/Dialogue Manager | MIT pattern | Conditions read state, mutations explicit | — | nil | Study | ADOPTED pattern (barks/journal) |
| Kenney UI Pack | CC0 | 9-slice menu re-skin | 1–2 d | nil | P0 | DEFERRED (no asset download; CSS polish shipped instead) |
| One icon language | Lucide ISC / Kenney CC0 | Lucide HUD, Kenney world, emoji out of chrome | audit | nil | P0 rule | ADOPTED-lite (new UI Lucide/text; legacy emoji noted in review) |
| framer-motion | MIT, in | Menu/banner transitions, reduced-motion | $0 | CPU-light | P1 | KEPT |
| Settings/accessibility | own | Volume/mute, minimap mode persisted, sensitivity, quality | 2–3 d | nil | P0 | ADOPTED (minimap heading-up persisted + audio wired; text-size/reduced-motion deferred) |
| Tracker-first HUD | pattern | Forgetting/companion objective chip, tap opens review path | — | ≤4 Hz | P0 | ADOPTED-lite (forgetting chip) |
| zzfx | MIT, in | Combat/UI recipes | $0 | nil cached | Keep | KEPT |
| Web Audio spatialization | platform API | StereoPanner + distance gain, listener=hero heading, voice cap | 1–2 d | CPU-light | P0 | ADOPTED (`spatialCue` in sound.ts) |
| Procedural ambience | own | Wind/rain/sea/night layers by state | 2 d tuning | 3–5 nodes | P0 | ADOPTED (existing + forgetting/night states) |
| Generative music states | own | Day/night/encounter/title pads, ducking | 2–3 d | scheduled | P0 | KEPT+verified wiring |
| Kenney audio subsets | CC0 | Samples already in (21) | <2 MB | decode lazy | P1 | KEPT |
| Vocalization bleeps | pattern | Companion bark blip | — | CPU-light | P1 | ADOPTED-lite (bark cue) |
| ZzFXM / Howler | MIT | — | bundle | CPU-light | P2 | DEFERRED |
| Tone.js | MIT | Concepts only | ~400 KB | parse cost | Reject | REJECTED |
| Quest journal+tracker | own | Companion journal entries + forgetting objective | — | nil | P0 | ADOPTED-lite (journal in creatures panel) |
| Daily commissions | own | FSRS-due commissions | director hook | CPU-light | P1 | KEPT (existing quests) |
| Inventory/crafting/shards | MIT patterns | Shard-only staging tools design | 3–4 d | nil DOM | P1 gated | DEFERRED (misconception risk; needs design sign-off) |
| Save staged/backup/quarantine | MIT pattern | Temp→validate→promote, checksum, quarantine, warning | 1–2 d+tests | CPU-light | P0 | ADOPTED (verify+checksum+staged slot) |
| Capacitor Preferences mirror | MIT plugin | Mirror save to SharedPreferences | tiny plugin + cap sync | debounced | P0 | DEFERRED-native (see note below) |
| Save mirror without native risk | own | Second localStorage mirror slot + staged slot, newest-valid wins | — | CPU-light | P0 | ADOPTED |
| Export/import save string | own | Copy/share code | — | nil | P1 | DEFERRED |
| SQLite plugin | varies | — | native risk | — | Reject | REJECTED v2.5 |
| Heading-up minimap | own canvas | Rotate blips by heading, toggle persisted, full map north-up | 2 d | ≤15 Hz canvas | P0 | ADOPTED (existed; now persisted default heading-up) |
| Baked map base | own bake | Pre-rendered terrain base | build step | nil runtime | P0 | DEFERRED (canvas radar already cheap) |
| Fog-of-war discovery | pattern | Reveal by visiting | save set | nil | P1 | DEFERRED |
| Leaflet import | BSD-2 | Layer/CRS patterns only | 40 KB | pointless | Reject import | REJECTED |
| World clock palette | own | Dawn/noon/dusk/night lerp | 2 d | uniform | P0 | KEPT |
| Stars/moon, rain points, weather FSM | own | Points layers, staging-only effects | — | 1 draw each | P1 | KEPT-lite (stars/rain exist) |
| Cheap water shader | own | Scrolling normals+fresnel+shore foam | 2–3 d | 1 draw | P0 | KEPT (existing water; no reflective pass) |
| Reflective three Water | MIT | — | fps | extra target | Reject | REJECTED |
| simplex-noise / Ashima GLSL | MIT | Baked scatter variation | 2 KB | nil baked | P1 | DEFERRED (own noise exists) |
| Region identity | own+CC0 | Palette/prop/ambience per city | art time | nil–cheap | P0 | KEPT (existing) |
| Voxel streaming/erosion runtime | — | — | version-sized | risky | Reject | REJECTED |

**Preferences-mirror note (honest):** `@capacitor/preferences` is the
correct long-term mirror (survives WebView storage eviction), but adding
a native plugin in this version without a device/APK verification loop
risks a broken sync or permission surprise. v2.5 therefore ships the
staged/checksum/backup/quarantine/mirror-slot hardening in pure
TypeScript (fully unit-tested, zero native risk) and leaves the
Preferences plugin as the named next step with device verification.
Zero-permissions law is preserved either way (Preferences needs none).
