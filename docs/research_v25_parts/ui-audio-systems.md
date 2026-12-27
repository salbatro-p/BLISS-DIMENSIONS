# Math Universes v2.5 — Research: UI/UX, Audio, Quest, Inventory/Crafting, Save, Minimap, Day/Night/Weather, Water/Terrain

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-23. Research only, no code changed. Nothing here is
device-verified; the Galaxy M12 remains the real test.

Stack assumed (v2.4 `package.json`): React 19 + Three.js 0.188 + Capacitor 9
Android WebView, Zustand, Zod, framer-motion, lucide-react, nipplejs,
mistreevous, zzfx already adopted. Owner laws assumed throughout:
production-only minting (no MCQ), tokens = shop currency, XP = unspent hero
power lost only by neglected review, sea = mastery gate, TR + AR (Fusha,
RTL correct, math LTR-isolated), offline, zero permissions, clean near-empty
play screen, GTA-style small map at the side tapped to expand, free
license-verified assets only, no from-scratch assets, M12 budget.

## 0. Verdict in one page

1. **Do not change engine.** Godot is MIT and proven (Brotato, Dome Keeper,
   Cassette Beasts, Buckshot Roulette), but porting a working React/Three/
   Capacitor game to Godot for v2.5 would burn the version on re-plumbing
   and lose KaTeX/RTL/React UI. Take Godot *patterns and MIT demo structure*,
   not the engine. Same for RPG Maker alternatives: EasyRPG and Solarus are
   GPL-3.0 — study their database/event/quest grammar, copy no code.
2. **The three cheapest large wins are audio place, quest legibility, and
   save durability** — all near-zero GPU: (a) raw Web Audio `PannerNode`
   spatialization + procedural ambience + music states on top of existing
   zzfx/Kenney CC0 sounds; (b) an Ink-shaped quest/dialogue data model
   (knots, variables, conditions) with a tracker HUD, whether or not inkjs
   itself is adopted; (c) Capacitor Preferences mirroring of the save,
   because WebView `localStorage` is evictable and Capacitor's own docs say
   so. A lost save is a lost semester of FSRS state; that outranks graphics.
3. **Reject heavy libraries that duplicate what we own:** Tone.js (~400 KB,
   a DAW) for a game that needs pads + stingers; Leaflet (40 KB gz) for a
   minimap that is one canvas and a transform; Howler unless sampled music
   loops arrive; three.js reflective `Water` (extra render target) on a
   Mali-G52-class GPU in a WebView.
4. **Inventory/crafting must be re-skinned to the learning law or not built.**
   The proven pattern (Luanti/VoxeLibre, Backpack Battles, COGITO) is
   gather → stack → combine → unlock. Here "gather" may only ever be
   production from memory, and a crafted item may never mint tokens/XP,
   answer a rule, or bypass the sea gate. Crafting = assembling *tools of
   review* (e.g. three verified rule-shards → a region charm that changes
   staging, never correctness). Anything else is a misconception machine.
5. **Weather/day-night/water/terrain: one clock, one palette lerp, one cheap
   shader each.** Instanced/Points rain, fog + hemisphere-light lerp, a
   scrolling-normal fresnel water plane, and offline-baked heightfield
   detail. No erosion simulation, no volumetric anything, no second render
   pass at runtime.

License rule for every row below: **MIT / Apache-2.0 / BSD-2 / ISC / CC0 =
copyable** (keep notices, record in `THIRD_PARTY_NOTICES.md`).
**GPL/LGPL/CC-BY-SA = study-only** — read for grammar, write our own code,
never paste. This matches the project's existing "no GPL/copyleft" notice.

M12 perf column key: **Nil** = no per-frame cost; **CPU-light** = event or
≤10 Hz work; **GPU-cheap** = one draw call / small shader, no extra pass;
**GPU-risky** = extra pass, big overdraw, or per-frame allocation — needs a
device fps/thermal check before adoption. All figures are budgets to verify
on device, not measurements.

Priority key: **P0** = v2.5 should not ship without it; **P1** = v2.5 if
scope allows; **P2** = later version; **Study** = pattern only, no adoption;
**Reject** = do not adopt, reason given.

---

## 1. Successful OSS games/engines — what their success actually proves

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| Godot engine + showcase games (Brotato, Dome Keeper, Cassette Beasts, Buckshot Roulette) | Multi-million-copy and award-level indie hits on a free MIT engine; Cassette Beasts proves a full RPG (quest/inventory/dialogue) ships from a 2-person team | Scene/node thinking translated to our component tree; HUD/menu/quest-tracker grammar; the confidence that systems grammar, not budget, is the gap. **Not** an engine port | MIT (engine). The games themselves are proprietary — no assets/code | $0; pattern study only | Nil | Study (Reject port for v2.5) |
| Ink games: 80 Days, Heaven's Vault, A Highland Song, Neo Cab | ~750k words of branching narrative in 80 Days; Ink scales from jam to commercial | Knot/stitch/divert/variable model for NPC + quest state; "dialogue remembers" (visit counts, day-dependent lines) | MIT (Ink, Inky, inkjs) | $0 | Nil–CPU-light | P1 (see §4) |
| Yarn Spinner games: Night in the Woods, A Short Hike, DREDGE, Venba, Lost in Random | Two IGF Seumas McNally Grand Prize winners used it; screenplay format writers actually finish | Speaker-tagged lines, per-line IDs for TR/AR localization, commands (`<<give>>`) separated from text. **Not** the runtime: core is C#/Unity-first, no first-class JS runtime for our WebView | MIT (core compiler; some packaged builds/add-ons paid — we would use neither) | $0 | Nil | Study (Reject runtime) |
| Luanti (ex-Minetest) + VoxeLibre/Mineclonia | Since 2010; 3,100+ ContentDB mods/games; the reference free gather/craft/build/survive loop, incl. Android | Inventory stacking rules, recipe-book UX (show recipe, grey missing inputs), day/night danger grammar, minimap-as-item idea | Engine LGPL-2.1-or-later; VoxeLibre GPL-3.0 + CC-BY-SA media | $0 | Nil (study) | Study only — copyleft, copy nothing |
| Veloren | Large Rust voxel action-RPG, steady releases since 2018, dungeons/bosses/loot tiers | Loot-tier + region-identity grammar; proof voxel RPG scope needs a team — a scope warning, not a template | GPL-3.0-or-later | $0 | Nil (study) | Study only |
| EasyRPG (Player/Editor) | Runs RPG Maker 2000/2003 games across desktop/mobile/web; active releases | RPG Maker's database/event grammar: switches + variables + common events = our quest flags; message-box + choice-list UX | Player/Editor GPL-3.0; liblcf MIT; RTP CC-BY-4.0 | $0 | Nil (study) | Study only (liblcf MIT but C++/format-specific — no use here) |
| Solarus | Zelda-like action-RPG engine + editor, Lua quests, many shipped quests | Quest-as-Lua-script separation; HUD hearts/rupees minimalism | GPL-3.0-or-later | $0 | Nil (study) | Study only |
| Dialogic 2 / Godot Dialogue Manager | The two standard Godot dialogue addons; Dialogue Manager is the RPG/system-heavy pick, Dialogic the visual-novel pick | Dialogue Manager's shape: plain-text lines, conditions read game state, mutations call game code — exactly our quest-flag shape. Dialogic's typewriter + portrait + choice-list presentation | Both MIT (GDScript — pattern transfers, code does not) | $0 | Nil | Study → P1 pattern for §4 |
| GDQuest A-RPG demo (`godot-make-pro-2d-games`) | Course-grade open demo: boss phases, inventory + shop, nested menus, save/load, floating life bars | Nested-menu structure, shop buy/sell between two inventories, life-bar-follows-entity-managed-by-UI | MIT (GDScript) | $0 | Nil | Study |
| COGITO (Godot immersive-sim template) | Widely used template: grid inventory (RE4-style), containers, interaction components, basic quest system, demo scenes | Inventory-logic/UI separation, container inventories (chest = inventory), combinable items | MIT (GDScript) | $0 | Nil | Study → P1 pattern for §5 |
| Small MIT Godot 4.6 starters (inventory/equipment, HUD theme, pause menu, JSON save/checkpoint, dialogue+quest tracker, shop+crafting) | Runnable F5 demos, zero addons, submitted to Godot Asset Library | Staged JSON save writes + checkpoint validation + backup recovery; quest-tracker HUD wiring; 9-slice HUD theme approach | MIT (GDScript) | $0 | Nil | Study → patterns for §5/§6 |

Sources: Godot MIT + hits
(https://oryn.dev/blog/games-made-with-godot); Ink MIT + games
(https://github.com/inkle/ink, https://www.hawkergame.com/articles/how-ink-drives-dynamic-dialogue);
Yarn MIT + games (https://www.gamedeveloper.com/programming/deep-dive-yarn-spinner);
Luanti/Veloren licenses (https://en.wikipedia.org/wiki/List_of_open-source_video_games,
https://www.thewebisfree.com/open-source-minecraft-alternatives/); EasyRPG
GPL-3.0/liblcf MIT (https://@github.com/EasyRPG); Dialogic/Dialogue Manager
MIT (https://storyflow-editor.com/blog/best-godot-dialogue-systems/);
GDQuest demo MIT (https://github.com/fueler/godot-make-pro-2d-games);
COGITO MIT (https://github.com/Boyquotes/Cogito); Godot starters MIT
(https://dev.to/yaotao3000/8-free-mit-godot-46-starter-templates-inventory-9-slice-hud-world-map-dialogue-3d-grid-4c47).

---

## 2. UI/UX systems

Current state (v2.3/v2.4 plan): clean play screen is right; menu is a debug
panel + systems spreadsheet; emoji+Lucide icon mix; no settings screen.
v2.5 UI work is therefore *behind* the HUD, not on it.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| Kenney UI Pack (870 PNG / 434 SVG, buttons, panels, sliders, checkboxes, 2 fonts, 6 sounds) | The default CC0 UI kit across jam/indie games; already our asset family (Kenney CC0 in v2.2/v2.3) | 9-slice panel/button/slider sprites for menus, shop, inventory slots, quest journal — one icon/panel language, kills the emoji mix in menus | CC0 1.0 | $0; ~1–2 days to re-skin menus; pick a subset (tens of KB) | Nil (static DOM/CSS or sprites) | **P0** |
| Kenney Game Icons (already partly adopted, 28 icons) + lucide-react (already in) | Both proven; Lucide ISC, Kenney CC0 | Rule: Lucide for HUD/system glyphs, Kenney for in-world/menu item icons, emoji nowhere in UI chrome | ISC / CC0 | $0; audit pass only | Nil | **P0** (rule, not purchase) |
| framer-motion (already in) | Standard React animation lib | Menu transitions, quest-complete banner, inventory drag ghost, damage/reward popups — with reduced-motion setting | MIT | $0 (already paid in bundle) | CPU-light; keep off the 3D frame path, transform/opacity only | P1 |
| Godot HUD/pause-menu starters (above) | Runnable MIT demos | Pause/settings menu structure: focus order, settings-as-signals, resource-bar theme tokens (HP/stamina/XP bars share one style) | MIT pattern | $0; design transfer | Nil | P1 |
| RPG Maker / EasyRPG message-box grammar | 25+ years of JRPG UX literacy; every player already knows it | Bottom dialogue box, name plate, typewriter reveal, ▼ continue prompt, choice list — for companions/NPCs; TR/AR text, math stays LTR-isolated inside | Grammar only (EasyRPG GPL-3.0 — no code) | $0 | Nil (DOM) | **P0** with §4 |
| Settings + accessibility screen (own build, pattern from Godot starters) | Every shipped Godot hit has one; we have none | Volume/mute, music/SFX split, minimap heading-up vs north-up, text size, reduced motion/flash, joystick side/size, language TR/AR | Ours | $0; ~2–3 days incl. save-schema migration | Nil | **P0** |
| Tracker-first HUD (quest tracker + objective distance) | Genshin/BOTW grammar; Godot dialogue-quest starter wires choices → live tracker | One tracked objective, icon + short TR/AR line + distance, tap to open journal; nothing else added to play screen | Pattern (MIT demos) | $0 | CPU-light (update ≤4 Hz or on change) | **P0** with §4 |
| Radix/shadcn-style headless primitives | Web-standard accessible menus/dialogs | Only if menu complexity outgrows hand-rolled React; verify exact package license at adoption time before any copy | Verify before adopt (not verified in this pass) | Bundle + learning cost | CPU-light | P2 / defer |

Anti-patterns to reject: diegetic-everything menus (slow on touch), radial
menus for >6 items, hover-dependent tooltips (no hover on M12 — tap-to-inspect
with a fixed detail pane, per the Godot inventory demo), drag-and-drop as the
*only* inventory verb (tap-select → tap-target must also work, RTL-safe).

---

## 3. Audio systems

Current state: procedural audio, no spatialization, no music, no ambience,
no mute/volume (v2.4 plan §2, rated P0 gap). zzfx already adopted; Kenney
Interface/RPG/Impact/Music Jingles CC0 already partly adopted (21 sounds).

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| zzfx (already in) | JS13K-standard tiny synth; <1 KB compressed, 20 params, MIT | Keep for UI ticks, tile placement, success/error stingers; pre-render buffers once, cache, never synth per frame | MIT | $0 (in) | Nil after precache | Keep |
| Raw Web Audio spatialization (`PannerNode`/`StereoPannerNode` + distance gain) | The platform standard every library wraps; three.js `PositionalAudio` is this | Distance/pan for figures, POIs, water, campfire, stalker; listener follows camera; cap simultaneous spatial voices (~8–12), steal oldest | Platform API, no license | $0; ~1–2 days | CPU-light (native audio thread) | **P0** |
| Procedural ambience (filtered noise + LFOs, own code) | Stillwater-style generative soundscapes prove scene-matched ambience from oscillators/filters alone | Wind (band-passed noise, slow LFO), rain (high-passed noise), sea (low-passed noise swell), night crickets (pulsed sine, sparse) — crossfade by biome/time/weather state | Ours (Web Audio) | $0; ~2 days tuning | CPU-light; 3–5 nodes total | **P0** |
| Generative music states (own code: pad + sparse pluck over a scale) | BOTW/Minecraft sparse-music grammar; Tone.js proves the model, we don't need the DAW | Day/night/encounter/victory states, crossfade on state change, pentatonic-safe so random notes never clash; duck under production overlay | Ours | $0; ~2–3 days | CPU-light; schedule ahead, no per-frame JS | **P0** (scoped) |
| Kenney audio packs: Interface Sounds (100), UI Audio (51), RPG Audio (51), Impact Sounds, Music Jingles | CC0, the jam-standard SFX library; already our family | Footsteps per surface, door/chest/coin/book, UI confirm/cancel, quest-complete jingle; decode once to `AudioBuffer`, sprite or individual small OGGs | CC0 1.0 | $0; subset only (target <2 MB) | Nil after decode; watch RAM, decode lazily per region | P1 |
| ZzFXM (tracker music on zzfx instruments) | JS13K songs in a few hundred bytes gzipped | Optional chiptune loops for title/shop if generative pad feels thin; song data is JSON we author | MIT | $0; tiny | CPU-light (renders buffer) | P2 |
| Howler.js | 22k stars, game-standard playback, sprites/fades/spatial plugin, ~7 KB gz core | Only if sampled music loops (CC0 OGG) replace generative music: sprite sheet + fade + format fallback in one API | MIT | $0; small bundle; last release 2023 (stable, not active) | CPU-light | P2 / conditional |
| Tone.js | The Web Audio music framework; Transport/synths/effects | Nothing literal — take the *concepts* (transport, lookahead scheduling) into own code | MIT | ~400 KB bundle, 5.4 MB unpacked — too much for pads+stingers | CPU-light but bundle/parse cost on M12 startup | **Reject** for v2.5 |
| Vocalization bleeps (Animalese-style per-letter blips) | Animal Crossing grammar; MIT web implementations exist | Companion/NPC typewriter blips, pitch per character; no voice acting (TR+AR doubles cost, already killed) | Pattern; verify any copied code's license first | $0 | CPU-light | P1 |

Rules: audio unlocks on first user gesture (autoplay policy); one master
`AudioContext`; mute/volume in settings (§2) persisted in save; production
overlay ducks music/ambience so recitation is never masked; stalker/horror
audio must have a non-audio telegraph too (photosensitivity/accessibility).

Sources: Howler/Tone MIT + sizes
(https://zairalabs.ai/guide/compare/howler-js-vs-tone-js/,
https://faun.dev/toolbox/howlerjs-vs-soundmanager-vs-tonejs/); zzfx MIT <1 KB
(https://github.com/KilledByAPixel/ZzFX); Kenney audio CC0
(https://github.com/tmhsdigital/free-game-dev-assets/blob/HEAD/catalog/audio/README.md).

---

## 4. Quest + dialogue systems

Current state: director pacing is good (micro-beats, encounter cadence,
grace, safe zones); what's missing is legible long-horizon goals — quest
journal, tracked objective, NPC memory. Quests must stage production, never
replace it: a quest objective is "produce rule X at place Y / for figure Z",
reward is staging/tokens per existing laws, never free XP.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| inkjs (JS port of Ink) | Ink proven at commercial scale (§1); inkjs zero-dependency, browser+Node, MIT | Runtime + compiled-JSON stories for companion/NPC dialogue and quest chains with variables/conditions/visit counts; external functions call director/economy; state serializes into save | MIT | $0; bundle is the cost — measure before adopting; authoring in Inky (MIT) | CPU-light (event-driven) | P1 — adopt if bundle acceptable, else next row |
| Ink-shaped own data model (knots/choices/conditions as TS data + Zod) | Same grammar, zero dependency; Dialogue Manager proves text+conditions+mutations is enough for RPGs | `QuestDef { id, stages[], objectives[], conditions, rewards }`, dialogue nodes with TR/AR line tables keyed by line ID (Yarn's localization lesson) | Ours | $0; ~3–5 days for engine+tracker+journal | CPU-light | **P0** (this or inkjs — pick one, not both) |
| Yarn Spinner | §1 hits | Line-ID localization table; speaker tags; commands separated from prose | MIT core, but C#/Unity-first | Porting cost, no JS runtime | — | Study / Reject runtime |
| Godot Dialogue Manager / Dialogic | §1 | Conditions read quest/inventory state; mutations are explicit game calls, never hidden side effects in text | MIT pattern | $0 | Nil | Study |
| Quest journal + tracker UI (own, Kenney panels) | Every reference game; Godot quest-tracker starter | Journal grouped by region/lesson-city, tracked objective on HUD (§2), map pin on expand (§7), completed = stamped, never deleted (mastery record) | Ours + CC0 art | $0 | Nil–CPU-light | **P0** |
| Daily/weekly commissions (Genshin grammar, director-fed) | Retention loop in every live RPG; our director already paces beats | 3 daily production commissions tied to FSRS due rules — review disguised as quest; reward tokens only, XP law untouched | Ours | $0; director hook | CPU-light | P1 |

Hard rules: no quest may require an answer the flash hasn't taught
(zero-knowledge entry); no timed quest may instant-fail; quest text TR+AR in
the same commit; a quest reward may never be "the answer" to a rule.

Sources: inkjs MIT zero-dependency (https://github.com/y-lohse/inkjs);
Ink vs Yarn MIT/localization (https://mythstead.com/blog/yarn-spinner-vs-twine-vs-ink).

---

## 5. Inventory / crafting systems

Current state: tokens/XP/insight economy exists; no item inventory. This is
the highest misconception-risk system in the survey: a naive Minecraft clone
would let gathering/crafting mint progress without production and break the
owner laws. Design constraint first, pattern second.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| Data/UI-separated inventory (Godot inventory demo; COGITO) | MIT demos; "inventory is a plain node with signals, any UI on top" | Item defs as data (id, icon, stack limit, rarity, TR/AR name/desc), inventory logic pure TS in Zustand, UI tap-select/tap-target + drag as enhancement, overflow returns "didn't fit" count | MIT pattern (GDScript) | $0; ~3–4 days | Nil (DOM grid, ≤~60 slots) | P1 |
| Recipe book UX (Luanti/VoxeLibre grammar) | The free crafting reference (§1) | Recipe list shows inputs, greys missing, one tap crafts if inputs present; no hidden recipes, no 3×3 grid memorization (that would compete with math memorization) | Grammar only (GPL — no code) | $0 | Nil | P1 with inventory |
| Backpack Battles lesson (Godot hit, inventory-as-game) | 100k copies in <2 days of Early Access; arrangement itself is gameplay | Limited satchel = choices matter; item adjacency/synergy only if it stages review (e.g. charm set bonus = longer flash), never correctness | Proprietary game; Godot MIT | $0 study | Nil | Study |
| Crafting inputs = verified rule-shards only | Our own law, no external precedent needed | Shards drop only from verified production (spaced, near-miss, condition — same bar as mastery); craft = combine shards into staging tools (flash extender, stalker lantern, boat sail, map ink); consumables never answer, never mint XP/tokens | Ours | Economy design + tests | Nil | P1, gated on design sign-off |
| Containers/chests (COGITO) | Template-standard | Chest = inventory with a lid animation + Kenney chest already in assets; loot = shards/tokens per production law, placed by director, not farmed | MIT pattern + CC0 art | $0 | Nil | P2 |
| Equipment/loadout (Godot starters) | MIT demos with stat totals + saved loadout | 3 slots max (tool/charm/mount gear), stats shown as staging effects in plain TR/AR, saved in save schema | MIT pattern | $0 | Nil | P2 |

Reject: free-form gathering (chop tree → wood) as a progression source —
it trains grinding instead of recall and needs animation/economy per verb;
grid-crafting pattern memorization; item rarity gambling/loot boxes;
durability/repair sinks (punishes the tight-budget player fantasy and adds
bookkeeping with no learning payoff).

Sources: Godot inventory MIT (https://codingquests.io/resources/godot-inventory-system);
COGITO MIT (https://github.com/Boyquotes/Cogito); Luanti/VoxeLibre (§1).

---

## 6. Save systems

Current state: versioned, Zod-validated schema with migrations (good);
silent-wipe fix (backup slot, quarantine, warn) already named a prerequisite
in v2.4 plan. The platform risk: Capacitor docs state WebView
`localStorage` must be considered transient — the OS reclaims it under
storage pressure; IndexedDB can also be evicted (iOS especially, Android has
persisted-storage API). FSRS + mastery state is irreplaceable; treat save
durability as P0.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| `@capacitor/preferences` mirror | Official Capacitor plugin; Android `SharedPreferences`, survives WebView storage eviction | Mirror the serialized save (or its critical core: mastery/FSRS/economy/settings) to Preferences on every save; on boot, newest valid of {localStorage, Preferences} wins; string values, JSON ourselves | MIT | $0; tiny plugin; `cap sync` | CPU-light (write on save events, debounced) | **P0** |
| Staged writes + backup slot + quarantine (Godot save starter pattern) | MIT demo: staged JSON writes, checkpoint validation, backup recovery | Write temp → validate (Zod + checksum) → promote; keep last-good backup; corrupt save quarantined + player warned in TR/AR, never silently wiped | MIT pattern | $0; ~1–2 days + tests | CPU-light | **P0** |
| Zustand `persist` middleware (already have Zustand) | Standard; partialize/version/migrate built in | Only if it replaces hand-rolled serialization cleanly; keep Zod gate after rehydrate; async storage = hydration cost, handle splash accordingly | MIT | $0 | CPU-light | P1 / optional |
| `idb-keyval` (IndexedDB) | Zustand docs' own example for custom storage | Only if save outgrows Preferences/localStorage (e.g. per-rule history); ~small, promise KV | Apache-2.0 (per registry summaries — verify LICENSE at adoption) | $0 | CPU-light, async | P2 / conditional |
| Export/import save string (own; compression lib only if verified) | Idle-game standard; protects against uninstall (Preferences cleared on uninstall) | Settings → copy/share a save code; import validates + migrates + confirms before overwrite; plain JSON+base64 first, compression only if size demands and license verified | Ours | $0 | Nil | P1 |
| SQLite plugin (Capacitor community) | Capacitor docs' recommendation for large/queryable data | Nothing now — our save is one document, not a database | Varies by plugin | Native dependency + migration risk | — | Reject for v2.5 |

Rules: every new state (quests, inventory, settings, weather clock) enters
via schema migration + defaults; save writes debounced and on
pause/background (`@capacitor/app` already in); test corrupt/truncated/
future-version saves adversarially, as the bank is tested.

Sources: Capacitor storage eviction + Preferences
(https://capacitorjs.com/docs/guides/storage,
https://raw.githubusercontent.com/ionic-team/capacitor-plugins/9fa6354a30cc1f2e92b56ddb10048723e08076e9/preferences/README.md);
Zustand persist + idb-keyval pattern
(https://zustand.docs.pmnd.rs/reference/integrations/persisting-store-data.html).

---

## 7. Minimap / full map systems

Current state: north-up canvas radar; owner law = GTA grammar, small map
fixed at the side during play, tap expands to full map showing everything.
v2.4 plan already keeps heading-up option. Leaflet is the pattern source,
not a dependency.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| Own canvas minimap, heading-up + north-up toggle | GTA grammar; our radar already renders | Rotate blips by camera heading (heading-up) or not; player arrow center, quest pin edge-clamped with distance, region tint under blips; redraw ≤10–15 Hz or on move, offscreen-cached terrain layer | Ours | $0; ~2 days | CPU-light (small canvas, cached base) | **P0** |
| Leaflet patterns: CRS.Simple, layers, markers, zoom levels | The leading OSS web map lib, ~40 KB gz, BSD-2; used for game/floor-plan maps via non-geographical CRS | Layer model (terrain base / POI / quest / player), fractional zoom on full map, marker clustering when zoomed out, pinch/pan inertia on expanded map — implemented in our canvas, not imported | BSD-2-Clause (library itself not adopted) | $0 study; importing = 40 KB + CSS + DOM markers | Import would be CPU-light but pointless | Study (Reject import) |
| Leaflet-MiniMap pattern (overview inset) | Standard Leaflet plugin | Inverse of our case (inset shows context rectangle) — confirms locator-rectangle UX for the expanded map: show play-view frustum box on full map | BSD-2-Clause pattern | $0 | Nil | P2 |
| Pre-rendered map base from heightfield (own, offline bake) | Every open-world game ships a painted map, not a live render | Bake terrain height/biome/sea/cities to a PNG (or tile pyramid if world grows) at build time; runtime only draws blips — zero 3D cost, works offline, harmonious with art direction | Ours (bake from own world data) | Build-step script | Nil at runtime | **P0** with minimap |
| Fog-of-war / discovery reveal (BOTW tower grammar) | BOTW/Genshin retention staple | Map reveals by visiting lesson-cities/towers; undiscovered = parchment + "?" — mystery law; never hides the tracked quest pin (frustration guard) | Pattern | $0; discovery set in save | Nil | P1 |

Rules: full map north-up always; minimap side fixed (not mirrored by RTL —
map is a physical object; test AR layout explicitly); icons = one language
(§2); tap targets ≥44 px; expanded map pauses or slows world (decide once,
document).

Sources: Leaflet BSD-2 + 40 KB (https://github.com/Leaflet/Leaflet,
https://github.com/Leaflet/Leaflet/blob/main/LICENSE); Leaflet-MiniMap BSD-2
(https://central.sonatype.com/artifact/org.webjars.bowergithub.norkart/leaflet-minimap).

---

## 8. Day/night + weather systems

Current state: day/night exists, rain exists visually; no weather *system*
(effects on play), regions share one biome look. One clock drives light,
sky, fog, ambience (§3), stalker (§1.3 modifiers), NPC/quest availability.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| Single world clock + palette keyframes (own) | Luanti/Veloren/BOTW all reduce to this | Time-of-day → lerp sun angle/color, hemisphere light, fog color/density, sky color; keyframes dawn/noon/dusk/night; save clock in save; encounters read phase | Ours | $0; ~2 days | Nil (uniform updates) | **P0** |
| three.js `Sky` (examples/jsm) | Official three.js addon, MIT, physical sky shader | Only if gradient sky looks cheap in review loop; it is one fullscreen-ish dome shader — measure fill cost at M12 resolution before adopting | MIT | $0; small import | GPU-cheap to risky (fill) — device-check | P2 / conditional |
| Stars/moon (Points + sprite, own) | Every day/night game | ~500–1,500 points, opacity by night factor, moon sprite on sun-opposite arc; no shader | Ours | $0 | GPU-cheap (1 draw call) | P1 |
| Rain/snow as Points in a camera-following box (own) | Standard cheap weather; voxelcraft-style biome weather proves readability | 1,000–3,000 points recycled in a box around camera, streak texture for rain; intensity by weather state; splash rings skipped | Ours | $0 | GPU-cheap (1 draw call, vertex update or shader offset) | P1 |
| Weather state machine (own; director-fed) | BOTW weather changes plans; Luanti mods prove state+effects separation | Clear/cloud/rain/storm/fog states with dwell times, transitions crossfade fog/light/ambience; effects are staging only (stalker bolder in fog, tiles refund in rain) — never correctness, never instant-fail | Ours | $0; design + tests | Nil | P1 |
| Clouds (instanced billboards or scrolling alpha plane) | Cheap-sky standard | Few large soft sprites drifting, tinted by clock; no volumetric, no shadow casting | Ours + CC0 sprite if needed | $0 | GPU-cheap; watch overdraw | P2 |
| Dynamic shadows following sun | AAA grammar | Only if already in budget; shadow map re-render per frame is the classic M12 killer — prefer baked/blob + light-angle fake | — | — | GPU-risky | Reject unless device-proven |

Accessibility: night must stay readable (min ambient floor), storm flashes
rate-limited/no strobe, weather never gates a required quest without an
alternative time/place.

---

## 9. Water / terrain systems

Current state: analytic terrain (cannot fall through world — keep), flat
water, pop-in inside fog range, one biome look. v2.5 = identity + surface
life, not new simulation.

| Item | Success proof | Literally take | License | Cost | M12 perf | Priority |
|---|---|---|---|---|---|---|
| Cheap water shader (own: scrolling normals + fresnel + depth-ish shore fade) | The mobile-standard fake; Stillwater proves GLSL water sells a scene | Two scrolling normal samples (CC0 texture or procedural), fresnel to sky color, shore foam by distance-to-height, sun glint; one plane, sea = mastery gate so it must look *inviting and impassable* | Ours | $0; ~2–3 days shader tuning | GPU-cheap (1 draw call, no pass) | **P0** |
| three.js `Water`/`Water2` (examples/jsm, reflective) | Official demos look great on desktop | Nothing literal for M12: reflection = second scene render | MIT | $0 but fps | GPU-risky (extra render target) | **Reject** on M12 |
| `simplex-noise` npm | 625k downloads/wk class; ~2 KB min+gz; voxel demos standard | Seeded fBm for region identity (vegetation density, rock scatter, shore variation), baked at load/build — not per frame; deterministic per seed for save/map consistency | MIT | $0; 2 KB | Nil if baked | P1 |
| Ashima/webgl-noise GLSL simplex | The canonical GLSL noise, MIT | In-shader variation (water sparkle, fog breakup, terrain tint) where a texture would repeat | MIT | $0; shader size | GPU-cheap if 1–2 octaves | P1 |
| threex.terrain (Perlin heightmap → PlaneGeometry, zone colors) | Old but clear MIT reference | Height-zone vertex coloring grammar (sand/grass/rock/snow by height+slope) for region identity without new textures | MIT (old three.js API — pattern only) | $0 study | Nil | Study |
| Offline erosion/bake (own build step; MIT erosion demos as reference) | Terrain-erosion engines prove hydraulic/thermal results; runtime cost is the problem | Bake once at build: heightfield detail, river/valley masks, splat/vertex colors, map base (§7), minimap tint — ship results, zero runtime sim | MIT references; our bake | Build time only | Nil at runtime | P1 |
| Region identity pass (palette/vegetation/props per lesson-city) | Genshin/BOTW navigation-by-land; v2.4 plan already Kept | Per-region fog/sky tint, ground tint, prop set from existing CC0 kits, ambience profile (§3) — land says where you are before labels do | Ours + CC0 | Art-direction time | Nil–GPU-cheap | **P0** |
| Runtime procedural terrain streaming / voxel meshing | Luanti/Veloren/voxelcraft prove it — with teams and native code | Nothing: our analytic terrain + authored cities is the correct scope; streaming chunks would eat v2.5 and the M12 | — | Version-sized | GPU/CPU-risky | Reject |

Rules: terrain height function stays the single source of truth (physics,
map bake, water shore, scatter all read it); any noise is seeded and
versioned so saves/maps never desync; pop-in fixed by fog-matched culling
distance before adding detail.

Sources: simplex-noise MIT ~2 KB (https://www.skypack.dev/view/simplex-noise);
three.js examples MIT incl. Sky/Water
(https://amix-design.com/tl/web-motion/lang_en/license.html);
threex.terrain MIT (https://github.com/jeromeetienne/threex.terrain);
Stillwater MIT generative terrain/water/audio
(https://github.com/RuHRabin/stillwater).

---

## 10. Consolidated v2.5 priority list

**P0 (ship-blocking value, near-zero GPU):**
1. Save durability: Capacitor Preferences mirror + staged writes/backup/
   quarantine + corrupt-save warning (§6).
2. Settings/accessibility screen incl. audio volumes, minimap mode, text
   size, reduced motion (§2).
3. Spatial audio + procedural ambience + generative music states on
   zzfx/Kenney CC0 (§3).
4. Quest/dialogue data model (own Ink-shaped or inkjs — decide by bundle
   measurement) + journal + tracker HUD + RPG-Maker message box (§4, §2).
5. Heading-up canvas minimap + baked map base, tap-to-expand full map (§7).
6. Kenney UI re-skin of menus + one icon language (§2).
7. World clock palette + region identity + cheap water shader (§8, §9).

**P1:** inventory + recipe book with shard-only crafting (design-gated, §5);
daily commissions; vocalization bleeps; Kenney footstep/foley subset;
stars/moon; rain/snow points + weather state machine; fog-of-war discovery;
simplex-noise scatter bake; save export/import string.

**P2:** ZzFXM title/shop loops; Howler if sampled loops arrive; containers/
equipment; clouds; three.js Sky if device-proven; idb-keyval if save grows.

**Reject:** Godot/RPG-Maker engine port; Yarn runtime; Tone.js; Leaflet
import; reflective three.js Water; runtime erosion/voxel streaming; dynamic
sun shadows without device proof; gathering/grinding progression; any
GPL/LGPL/CC-BY-SA code or asset copy (study-only, §1).

## 11. License verification summary

Verified in this pass from repo/registry/docs pages: Godot MIT; Ink/Inky/
inkjs MIT; Yarn Spinner core MIT; Dialogic MIT; Godot Dialogue Manager MIT;
GDQuest A-RPG demo MIT; COGITO MIT; small Godot starters MIT; zzfx MIT;
ZzFXM MIT (via zzfx ecosystem summaries); Howler MIT; Tone.js MIT; Leaflet
BSD-2-Clause; Leaflet-MiniMap BSD-2-Clause; Kenney UI/audio CC0 1.0;
`@capacitor/preferences` MIT; Zustand MIT (already in notices);
simplex-noise MIT; Ashima webgl-noise MIT; threex.terrain MIT; three.js +
examples MIT. Copyleft, study-only: EasyRPG Player/Editor GPL-3.0 (liblcf
MIT, RTP CC-BY-4.0), Solarus GPL-3.0, Luanti LGPL-2.1-or-later, VoxeLibre
GPL-3.0/CC-BY-SA, Veloren GPL-3.0. **Not verified in this pass — verify
LICENSE file at adoption time:** idb-keyval (summaries say Apache-2.0),
any Radix/shadcn package, any Animalese implementation, any compression
library for save strings. Every adoption still needs its notice added to
`THIRD_PARTY_NOTICES.md` in the same commit.
