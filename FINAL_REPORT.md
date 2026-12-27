# FINAL REPORT — Math Universes (CalcForge)

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-22. Phases 0–6 executed in one autonomous run.

## Honest preliminaries
- The target repo `salbatro-p/Maths-universes` was **empty** (no SPEC.md), so
  `SPEC.md` was authored in-run from the owner's directive (Phase 0).
- Curriculum corrected mid-run to the student's real university program:
  **SUBÜ Mekatronik MAT111 / MAT112** (Mat2 topics from SUBÜ's official
  lecture notes TOC, 2021–2022 Bahar, via Scribd copy; Mat1 Sakarya/SUBÜ
  shared EBS lineage). No series, no multivariable, no integrals in Mat1.
- **No APK binary was compiled locally** (see Phase 6 blocker below). The
  `android/` project and CI workflow are complete so pushing to GitHub
  produces the installable APK.

## Reused open-source shortcuts (all permissive; details in THIRD_PARTY_NOTICES.md)
Official Vite react-ts scaffold (no third-party template — fail-fast rule),
Capacitor Android shell, KaTeX (locally bundled, zero CDN), mathjs AST
(no eval), Zustand, Zod, framer-motion, lucide-react, canvas-confetti,
procedural Web Audio sounds, canonical SM-2 from published pseudocode,
SymPy + pytest at build time, GitHub Actions Capacitor debug-APK workflow.
Licenses: MIT / Apache-2.0 / ISC / BSD-3-Clause only. No GPL.

## What was built
- **168 SymPy-verified problems**, 21 SUBÜ topics × 8 (Mat1 80, Mat2 88);
  mcq 62, numeric 64, expression 22, antiderivative 20; 84 Mode-C traps;
  8 `requiresAbsLog` antiderivatives; TR + AR (Fusha) prompts and solutions.
- **5 modes, none dropped:** Taktik Fırtınası; Calc-Chess Elo & Boss Arena
  with non-MCQ typed Finisher; The Ruthless Grader; Nemesis Engine (SM-2) +
  Reverse-Check; Ironman Final (AA–FF graded report).
- **Math verifier:** AST + numeric sampling, +C anti-cheat, ln|x| domain
  check, fuzz-safe rejections with bilingual feedback.
- TR/AR bilingual UI with RTL, thumb-zone math keypad (`inputmode="none"`),
  hardware back-button routing, zero Android permissions (INTERNET removed).

## Exact verification matrix (real terminal runs, 2026-12-22)
| Command | Result |
|---|---|
| `python3 tools/verify_bank.py` | PASS — 2159 checks, 0 fail; all 168 problems mathematically re-verified (168/168) |
| `python3 -m pytest tools/test_bank.py -q` | 177 passed, 0 failed |
| `npx vitest run` | 99 passed, 0 failed (93 verifier adversarial + 6 SM-2) |
| `npx tsc --noEmit` | PASS, 0 errors (strict) |
| `npm run build` | PASS, built in ~2.1 s (JS 1,571.72 kB / gzip 442.60 kB) |
| `npx cap sync android` | PASS (1 plugin: @capacitor/app) |
| Headless Chromium screenshots 360×800 + 720×1600 | 12 screenshots, 0 console/page errors (`qa-screenshots/`) |
| `./gradlew assembleDebug` (local) | **BLOCKED in this sandbox** — see below |

## Phase 6 blocker (documented after retry budget)
Local APK compilation was attempted seriously: Temurin JDK 21.0.13.1 and
Gradle 9.8.2 were downloaded directly (apt mirror unreachable through the
egress proxy), proxy system properties configured, existing Android SDK
(android-34/build-tools 34) reused. Every attempt failed identically at
Gradle daemon dispatch: `Could not dispatch a message to the daemon`
(broken pipe on 127.0.0.1) — a sandbox networking limitation, not a code
failure; the daemon itself starts and advertises correctly. Also note
Capacitor 9 targets compileSdk 37, newer than the local SDK 34.
GitHub Actions runners have JDK 21 + current Android SDK, so CI is the
reliable build path. Local JDK/Gradle downloads live in `tools/` and are
gitignored (not part of the repo).

## Verified vs. still needs device/CI testing
Verified here: bank correctness (SymPy), verifier adversarial behavior,
type safety, web build, layout at 360×800 and 720×1600, Arabic RTL,
zero console errors, offline-by-construction (no permissions, no CDN,
all assets bundled).
NOT verified: actual APK compilation (CI will prove it), installation and
touch feel on the Galaxy M12, hardware back button on device, airplane-mode
play on device, long-session performance. **His phone is the real test.**

## How to grab & install the APK (3 steps)
1. Push this project to `github.com/salbatro-p/BLISS-DIMENSIONS` (main branch).
2. Open the repo's **Actions** tab → latest *Build BLISS DIMENSIONS APK* run →
   download the `BlissDimensions-debug-apk` artifact.
3. Copy `BlissDimensions.apk` to the phone and install it
   (allow "install unknown apps" for the file manager if asked).

## v1.1.0 — 20-item improvement plan (2026-12-22)
All 20 items implemented (checklist in PROGRESS.md). Bank v2: 189 problems
(21 topics x 9; original 168 IDs stable + 21 diversity families), 95 traps
with named categories and paired valid variants, interval + scalar-or-DNE
kinds, method/hint/rubric/elo/modeTags on every item, deterministic
serialization with SHA-256 gate, dual JSON-Schema + strict-Zod contract.
Game: method-recognition phase, hint+retry, paired Grader, misconception
stats, deadline timers, Daily Session, haptics without VIBRATE permission
(navigator.vibrate only; @capacitor/haptics deliberately not used because
it merges the VIBRATE permission and would break zero-permission).
Exact verification (real runs): verify_bank TOTAL PASS 3574 FAIL 0,
math 189/189; pytest 203 passed; Vitest 122 passed; Playwright E2E
4 passed locally; tsc -b 0 errors; npm run build PASS; cap sync PASS;
screenshots 360x800 + 720x1600, 0 console errors.
Version bumped: versionName 1.1.0 / versionCode 2 (installs as update).
Still needs device/CI: APK compilation in CI, install-over-v1.0, touch,
back button, airplane mode and haptics feel on the Galaxy M12.

## v1.2.0 — Chain Reaction (survival memorization world)

Sixth mode: a rotating set of genuinely different games inside a
Minecraft/Palworld-style survival world (hero power, companion
creatures per rule family captured by mastery, gentle decay when
review is overdue — recoverable, never permanent). Games: Stadium
Orbit (Wydad-style tangent-release ordered collection, combo x1-x8,
referee pursuer), Space Shooter arena (tile-production casting),
Neon Rhythm (sin-cos-minus cycle, inner-beat chain trap), Error
Hunter elite arena (rebuild the fake cast, misconception named),
Dojo Swipe combos (family gesture + production), Boss speedrun
(checklist + composite phases), plus palace-map districts, rule
album (blank slots, honest mastery %), daily missions, campfire
teaching, earned-unlock rewards, and a per-district Grand Final
gauntlet chaining every game. NO multiple-choice anywhere:
zero-knowledge entry is worked-example demo -> guided tile
production -> free production; draft is an earned rotation, not a
pick. Verified mastery gate: >=3 spaced sessions + >=3 mechanics +
near-miss + condition; one success never counts as learned.
Rules dataset (31 primitives) SymPy-verified by tools/verify_rules.py
(62/62 instances) in CI. Engagement loops route only through correct
production: variable rewards, combo tension, collection completion,
creature leveling, daily expeditions, cliffhanger unlocks; no paid
mechanics, no energy timers, no FOMO loss, no shame.

## v2.0.0 — 3D survival world + encounters + economy (2026-12-22)
- [x] Manifest bridge: real CC0 pack (44 GLBs, 3,842,796 bytes +
  manifest.json) mapped hero/12 creatures/structures/composites/
  instanced scatter, bbox scale normalization, animation suffix
  matching, primitive fallback; GLB load proven headless
  (heroModel=glb, 38-43 glb entities at base, 94-119 draw calls).
- [x] World wired to store.world: companions (vitality/job/stage),
  buildings craft/upgrade/place, quests claim, weekly event, story
  teaser, night check, hero power, district locks, expedition ->
  Chain Reaction, event toasts, in-game CC0 credits (44 listed).
- [x] Very large map 420x420m, districts 128-166m, fast travel,
  boat-only mystery island.
- [x] 12 memorization encounters incl. bandit ambush flash-recite
  (parts flash/disappear repeatedly -> full tile production, stakes
  stolen into recoverable pool, first ambush gentle, no MCQ).
- [x] Economy: tokens+XP only from production/mastery/encounters/
  quests; stable/shipyard/shop, mounts with stamina, ships/sailing,
  cart/glider, cosmetics, creature gear, tiered prices + gates.
- [x] Version 2.0.0 / versionCode 4. Zero Android permissions.
- [ ] Galaxy M12 device test: install, fps, touch joystick/camera,
  riding/sailing feel, airplane mode — pending owner (not claimed).
Deferred: structure collision, M12 fps proof, separate route/idle
modes (represented in encounters/work), genetic breeding (fusion
unlock instead), primitive district huts/ruins/ghost preview.
Verification: verify_bank PASS 3574/0 (189/189 math), verify_rules
62/62, pytest 203, vitest 210, tsc -b clean, build PASS, cap sync
PASS (45 asset files in android assets), Playwright full suite
(arena 6 + world 5), screenshots 360x800 + 720x1600 day/night/panel/
ambush/shop/mounted in qa-screenshots/.

## v2.1.0 — XP is power, sea gate, exam continent, Lesson Cities (2026-12-22)

Owner design laws applied: XP is the hero's POWER, never currency;
tokens are the only spendable currency; the great sea crossing is a
mastery gate; beyond it, exam enemies; every visible model is a real
downloaded asset; first-map parts are Lesson Cities named after
their part of the lesson.

- **XP = POWER UI:** HUD/home/shop read derived `heroXp()` (xp/31000,
  level 1–20, mastered 28/31 sea progress bar, overdue decay warning
  + revenge-encounter count from `xpLossReimposes`). Shop level gates
  use power level. Store audit: legacy `store.xp` was never spendable
  but drove level/gates; it now stays in the save only for lossless
  migration (still incremented, never read for power) — documented in
  `src/lib/store.ts`. Tokens remain the only currency.
- **Sea gate wiring:** `engine.setSeaGate(seaGateCheck(heroXp,
  ownsShip).canCross)` (ship AND ≥28/31 mastered AND ≥90% XP);
  denial toast TR+AR (ship turns back, required mastered/XP shown,
  nothing lost, recoverable), region pill, 680m minimap (channel +
  continent + city dots + hero), honest compass (heading + continent
  bearing from the same measured state), route-focus objective line.
  POI per-kind handling with persisted claims (chest +10🪙, camp
  +5🪙, ruin/shrine/tower receipts, risk → encounter; continent
  camp/risk → exam wave). Small island hop stays open to any boat.
- **Far-continent exam waves UI:** landing on the continent (or a
  continent camp/risk POI) launches the next unclaimed of 6 seeded
  waves; zombie/predator/monster/giant/elf with icons + GLB asset ids
  in-world (`enemy-*` figures); each enemy is one bank production
  problem typed via ProblemView/Keypad/verifier (hideFeedback exam
  mode, NO MCQ), per-enemy timer, `gradeExamWave` AA–FF, tokens
  claimed ONCE per wave id (persisted `world.continent.claimedWaves`,
  schema-defaulted so pre-v2.1 saves migrate unchanged); FF routes
  wrong topics' rules back to due (toast + count). TR+AR.
- **Assets (audit §7):** TARGET_HEIGHT for all 32 new ids, enemy
  footprint cap, aliases mount-pony/vehicle-*/ship-*/cosmetic-hat/
  tree-snow/tree-dead/cactus/cloud/district-*, composite
  poi-ruin/poi-camp/district-gate; engine horse/glider/boat tiers/
  wizard hat/clouds/ghost/district dressing/POIs use GLBs (primitive
  only asset-less). **Cape gap (honest):** no redistributable model
  exists (docs/ASSET_AUDIT_v21.md §5) — primitive cape rendering
  REMOVED, shop description says invisible/collectible until a real
  model is found. In-game credits list all 76 models with CC-BY 3.0
  attribution for glider + wizard hat (Poly by Google).
- **Lesson Cities:** six first-map cities named after their lesson
  part (ids stable), gate signs (localized, banner colour = district
  colour), themed downloaded dressing, mayor/quest-giver NPC, city
  panel listing lesson part + rules taught + expedition. Quest/
  expedition/story/i18n text uses Lesson City naming.

  | id | TR | AR | Curriculum part | Mayor | Dressing GLBs |
  |---|---|---|---|---|---|
  | power-plains | Türev Şehri | مدينة الاشتقاق | MAT111 derivative rules (power/root/reciprocal) | ⚡ Usta Kuvvet | env-windmill, env-hut, env-banner |
  | trig-district | Trigonometri Şehri | مدينة المثلثات | MAT111 trig derivatives + identity | 🌊 Kaptan Sinüs | env-dock, env-bridge, env-tree-palm |
  | explog-tower | Üstel-Logaritma Şehri | مدينة الأس واللوغاريتم | MAT111 exp/log derivatives | 🗼 Bilge Logaritma | env-tower-guard, env-banner, env-torch |
  | structure-forge | Türev Yapıları Şehri | مدينة بنى الاشتقاق | MAT111 product/quotient/chain/implicit | 🔥 Demirci Zincir | env-bonfire, env-workbench-anvil, env-crate |
  | limit-gate | Limit Şehri | مدينة النهايات | MAT111 limits + L'Hôpital | 🚪 Bekçi Limit | env-castle-gate, env-ruin-arch, env-lantern |
  | integral-vault | Final Savaşı Şehri | مدينة حرب النهائي | MAT111 final (region 15); Math 2 beyond the Gate | ⚔️ Muhafız Final | env-temple, env-shrine, env-crystal |

- **Harvested beautiful details** (owner's All-Micro-Details-World,
  docs/ALL_WORLD_HARVEST.md; re-expressed, NO Godot code/assets
  copied; license catch documented there — no root LICENSE, Drive
  assets runtime_allowed:false, only Quaternius CC0 donor cleared):
  (1) procedural soundscape touches via sound.ts — surface footsteps
  (earth/shore/wade/stone), material-pitch pickup, quiet two-tone
  denied cue that never plays a reward; (2) hit→receive exact
  receipts (delta + running total) on materials/POI/encounter/exam
  toasts; (3) honest compass HUD; (4) route-focus objective line
  over the live world.
- **Test hook (documented, production-safe):** `?worldtest=sea`
  sails at the closed gate so denial is observable (engine still
  enforces it); `?worldtest=exam` opens the next exam wave overlay
  (answers still required, tokens still once-per-wave). No bypass,
  no reward minting.
- Version 2.1.0 / versionCode 5. Delivery APK name: MathUniverses210.apk.
- Deferred/honest gaps: cape model (above); Galaxy M12 fps/device
  proof pending owner; structure collision; enemy attack/death
  animation states in waves (idle figures only); city sign language
  updates on switch via rebuild (brief dressing re-swap); exam wave
  auto-launch on continent landing has a 25s post-wave cooldown.

- **15 regions + Gate (owner sketch/GATE law, same day):**
  main isle start -> 15 numbered Lesson City regions (MAT111 parts
  in logical order, grouped by the six cities, radius 14->34m and
  difficulty growing southward; numbered rings/labels in-world +
  minimap + region HUD + fast travel) -> region 15 Final War
  (southernmost, largest; 15 timed MAT111 production enemies in
  three armies, giant closer, AA-FF) -> exactly 8 black stones
  (once, persisted) -> Gate monument in the southern sea beyond
  region 15 (castle-gate wall/temple/arch/columns/banners/torches/
  dock+bridge staircase from downloaded GLBs; cosmic portal disc +
  glowing circuit lines are shader/line effects, documented; stones
  are downloaded env-resource-stone GLBs tinted black) -> socketing
  opens the Math 2 passage teaser (Math 2 content NOT built).
  Both keys required: seaReady power AND 8 stones (`gateCheck`).
  East continent waves remain post-sea application training; the
  Final War is the timed final. Integral rules are sealed Gate
  spells memorized for power; the Math 2 world is beyond the Gate.
  Test hooks: `?worldtest=final`, `?worldtest=gate` (same
  production-safe contract).

  | # | Region (TR) | Topic | City | Radius |
  |---|---|---|---|---|
  | 1 | Önbilgiler | preliminaries | Türev Yapıları | 14m |
  | 2 | Fonksiyonlar | functions | Trigonometri | 15m |
  | 3 | Limit | limits | Limit | 16m |
  | 4 | Özel Limitler | limits | Limit | 17m |
  | 5 | Süreklilik | continuity | Limit | 18m |
  | 6 | Türev Tanımı | derivative-definition | Türev | 19m |
  | 7 | Kuvvet Türevi | derivative-rules | Türev | 20m |
  | 8 | Trigonometri Türevi | derivative-rules | Trigonometri | 21m |
  | 9 | Üstel-Logaritma | derivative-rules | Üstel-Logaritma | 22m |
  | 10 | Türev Yapıları | derivative-rules | Türev Yapıları | 23m |
  | 11 | Kapalı-Parametrik | implicit-parametric | Türev Yapıları | 24m |
  | 12 | L'Hôpital | lhopital | Limit | 25m |
  | 13 | Ekstremum | extrema-optimization | Türev | 27m |
  | 14 | Eğri Çizimi | curve-sketching | Trigonometri | 29m |
  | 15 | Final Savaşı | MAT111 final war | Final Savaşı | 34m |
- **GTA-style map:** persistent circular radar at screen side
  (heading-up, player arrow, north marker, region/city/Gate/
  waypoint icons, fog-of-discovery "?" for unvisited regions,
  zoom toggle); tapping the radar itself expands the full-screen
  map (numbered regions 1-15, main isle, Gate south, sea channel/
  continent, legend, tap waypoint, zoom/pan, fast travel to
  unlocked regions); back returns to game. Compass strip on top
  with cardinals + objective marker. Canvas 2D, throttled redraws.
- **Navigation Atlas contracts transferred** (docs/GTA_MAP_HARVEST.md,
  owner's All-Micro-Details-World, re-expressed, no code copied):
  north-up side radar (~90m across, zoom to 220m), rotating player
  arrow, N at top, objective blip clamped to rim with dashed
  bearing line (honest guidance, no fake route), caption
  objective+distance under radar, tap radar expands full paused
  map, drag<6px tap sets persistent waypoint (saved, overrides
  objective, C clears, Tab toggles, Esc/back returns), fog from
  visited regions + surveyed N/15, legend, shape-coded markers.
  Legacy no-expand minimap anti-pattern avoided.

## v2.2.0 — visual overhaul + integration polish (2026-12-22)

Owner verdict on v2.1 visuals ("cluttered, ugly, not Palworld/
Minecraft level") drove a full visual-review loop (shoot → look →
fix → re-shoot, 5 rounds at spawn). Engine/UI workers landed the
overhaul (KayKit Forest + Quaternius MegaKit CC0 scatter, Poly Haven
PBR terrain/HDRI, wind grass cards, Rapier character-controller
collision, locomotion state machine, clean ~12% HUD, GTA radar);
integration polish then fixed what screenshots still showed:
companions shrunk (~0.55x) and anchored side-forward (never at the
hero's feet or between camera and hero, snap on fast travel,
camera-near shrink), hero cape/body/hood/mask tinted deep teal/navy/
gold via separable meshes, camera reframed (hero ~19% of frame
height, lower-third), spawn plaza dressed (market stall, workbench,
campfire, lantern/banner arch, path stones, flower beds, framing
trees, mountain silhouettes, worn path), region/city label sprites
shrunk with distance + view-axis + screen-edge fading (no giant
clipped pills), brighter blue sky with warm horizon + visible
stylized clouds (GLB cloud read as grey rocks — reverted), lighter
smaller grass cards with foreground size gradient.

Perf (headless SwiftShader, spawn, steady state): **114 draw calls /
~423k triangles** (was 242 / 608k before polish; e2e budget ≤150
unchanged). How: no quadrant chunking, fewer scatter variants,
distance culling (POI/decor 100m, district 165m), shadow gating
(only large near props cast; tree/megatree shadows via layer-1
near-field proxy instancing so the 1024 shadow map never rasterizes
the whole forest), label/marker fading, scatter count trims.

Full test matrix (2026-12-22, exact): vitest 239/239; verify_bank
PASS 3574/0 (189/189 math); verify_rules 62/62; tsc -b clean;
build PASS; cap sync android PASS; Playwright world suite 12/12
(fresh, seeded/returning, 720x1600, bandit ambush, shop pony+raft,
sea denial, exam wave, gate locked, final war, GTA map, Arabic RTL,
phone touch; config timeout raised 90s→300s for SwiftShader);
tools/matrix-probe.mjs ALL PASS (mode smokes storm/boss/grader/
nemesis/ironman/daily/chain, anim idle/walk/run/jump-airborne/ride/
swim, Rapier collision block+slide live, mastered sea crossing to
x>245.5 sailing, gate socket with 8 stones opens, 12 encounter
types + overlay, offline play with zero external requests).
Screenshots refreshed 360x800 + 720x1600 (hud/city/fullmap/exam/
gate/sea/menu/motion) and visually read.
NOT tested (honest): real Galaxy M12 fps/touch feel, APK install —
owner device test pending; no version is final until he playtests.

## v2.3.0 — title, tutorial, director, challenges, assets (2026-12-23)

Owner verdict on v2.2 ("no title screen, wrong character flashes,
two companions unexplained, no challenges/action — walking just
opens the memorization screen, formulas displayed wrongly") drove
a read-only multi-angle review first (docs/REVIEW_v23.md, 19
angles + 3 lenses; docs/AUDIT_v23_bugs.md root causes;
docs/RESEARCH_v23.md consolidated fun-loop/asset/OSS research),
then three build phases:

- **Math/save/economy fixes:** semantic encounter tiles (no invalid
  TeX fragments), per-rule condition tiles, KaTeX parse gate, RTL
  bidi isolation; save backup slot + corruption quarantine +
  tolerant schema (never silent wipe); catalogue = cooldown-gated
  training paying nothing; fast travel visited-only; `?worldtest`
  hooks compiled out of production.
- **Title/first-10-minutes:** animated title (Continue with save
  summary, New Game confirm, Settings language/quality/sound/
  sensitivity, How-to, Credits, training modes), loading splash
  that lifts only when the real GLB hero settles (primitive hero
  hidden, late GLB ignored — no character flash), hero preload
  behind title, Continue resumes persisted position/heading.
- **Director/challenges/companions/audio/controls:** movement-gated
  director (micro-beats 35–50s, full encounters 120–180s, all-12
  weighted pool, cooldown re-roll, pity, safe zones, visible sites,
  3.2s telegraph before overlay); 10 spatial challenge kinds for
  all 12 encounter types (spatial success only boosts partner
  charge — production alone mints); tutorial chain with companion
  guide; per-job companion abilities + partner skill charged only
  by correct production; codex; procedural music/ambience states;
  analog speed, sprint hysteresis, AR physical-side controls.
- **Assets (99 new, 5,974,413 bytes; pack 229 / 18,967,798):**
  KayKit skeletons, Quaternius spider/snake + animated sea life,
  Vuena cat/owl/pig, KayKit castle/watchtower/watermill/crypt and
  race/fishing/treasure props, 28 Kenney icons, 21 Kenney sounds.
  96× CC0 + 3× CC-BY (balloon/race flag/trophy), audit in
  docs/ASSET_AUDIT_v23.md, credits in-game (224/229 CC0 + 5 named
  CC-BY). Final integration wired enemy rotation across risk POIs
  and encounter figures, cat/owl/pig companion models, landmark
  city dressing, challenge-ring GLB props, animated sea decor and
  Kenney sample SFX with procedural fallback. Icons registered in
  manifest/credits, not wired (lucide stays the UI icon system).

Full matrix (2026-12-23, exact): verify_bank PASS 3574/0 (189/189
math); verify_rules 62/62; vitest 273/273 (13 files); tsc -b clean;
build PASS (dist 27 MB); cap sync android PASS, zero permissions;
offline grep: only namespace/license URLs in dist, no external
loads; asset audit: every disk file has a manifest entry with
matching sizeBytes, every GLB header valid (magic/version/length),
CC-BY attributions in notices + in-game credits; Playwright world
suite 14/14 (18.4m SwiftShader, draw calls ≤150 asserted) and
screenshot inspection in QA_REPORT v2.3.
NOT tested (honest): Galaxy M12 install/fps/touch/thermals/
airplane mode, APK binary, real-player comprehension/grip.
No version is final until the owner playtests on his M12.

## v2.4.0 — living enemies, movement suite, 77 lessons (2026-12-23)
See docs/PLAN_v24.md and docs/REVIEW_v24.md. APK MathUniverses240.apk, versionCode 8.

## v2.5.0 — forgetting field, brains, companions, rings (2026-12-23)
See docs/RESEARCH_v25_oss.md, docs/TAKE_LIST_v25.md,
docs/REVIEW_v25.md. versionCode 9. No APK binary built in this
run; no new dependency/asset. Galaxy M12 playtest pending —
nothing final until owner says it grips him.

## v2.6.0 — ring seal, why, summon combat, Palworld UI grammar (2026-12-23)
See docs/REVIEW_v26.md (19 angles + 3 lenses, bottleneck audit,
verification matrix), docs/PLAN_v26_ui_swim_physics.md,
docs/PLAN_v26_understand_summon.md, docs/AUDIT_v26_ring_escape.md.
Slice 1: ring territory sealed (verdict at every entry point),
rigidbody collision profiles, swim look. Slice 2: understanding-why
cards (108, verified) + summon as core combat. Slice 3: HUD corner
clusters + centre-band queue (no stacking), party/capsule bar,
equipped slot, persistent tab shell (Bag/Companions/Build/Quests/
Shop/Codex/Story/Options/Credits), bag grid, creature box 3-pane,
build categories + base workers, map filters/pin card, codex
next-unlocks ladder, pause that freezes the simulation, options,
deterministic capture readout (exact mastery %, no RNG) + shake
rehearsal naming the missing rule. versionCode 10. No APK binary
built in this run; no new dependency/asset in slice 3. Galaxy M12
playtest pending — nothing final until owner says it grips him.
