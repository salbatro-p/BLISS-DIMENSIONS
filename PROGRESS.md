# Progress / acceptance tracker

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

## v1.0 (2026-12-22) — verified
- [x] 168 SymPy-verified problems, 21 SUBÜ topics (verify 2159 PASS)
- [x] 5 modes, TR+AR, offline, zero Android permissions
- [x] CI-built APK delivered (run #32 green after 2 fixes, see QA log)

## v1.1 / bank v2 (2026-12-22) — 20-item improvement plan
- [x] P0.1 Method-recognition phase (Storm/Boss/Daily, 5s, bonus)
- [x] P0.2 Trap categories + misconception stats (Grader/Nemesis/home)
- [x] P0.3 Paired valid/flawed Grader + trap certification in verify_bank
- [x] P0.4 Hints + rubric in bank; hint retry; Boss Finisher partial credit
- [x] P0.5 Playwright E2E in CI (4 specs, 360x800, clock mocking)
- [x] P0.6 CI hygiene (least privilege, ubuntu-24.04, Node 24, artifacts)
- [x] P1.7 Dual contract (JSON Schema + strict Zod, contract tests both sides)
- [x] P1.8 Deterministic bank + SHA-256 gate
- [x] P1.9 Interval + scalar-or-DNE answer kinds (+ keypad affordances)
- [x] P1.10 Safe-math complexity caps (length/nodes/depth/arity)
- [x] P1.11 Persistence hardening (versioned, validated, save-failure toast)
- [x] P1.12 Deadline timers everywhere (pure timer.ts, boundary tests)
- [x] P1.13 Per-item Elo + mode_tags (Boss matchmaking, mode filtering)
- [x] P1.14 Haptics via navigator.vibrate (no VIBRATE permission added)
- [x] P2.15 Living docs (this file, ARCHITECTURE.md, QA incident log)
- [x] P2.16 Diversity layer: +21 new families, stable IDs, layered modules
- [x] P2.17 Sample components in bank, consumed by verifier
- [x] P2.18 A11y/testid sweep + semantic color tokens (trap/hit/blunder)
- [x] P2.19 Exact dependency pins + noUncheckedIndexedAccess (fallout fixed)
- [x] P2.20 Daily Session (10 questions, summary, replay, best score)
- [ ] Device test on Galaxy M12: install v1.1.0 over v1.0, touch, back
      button, airplane mode, haptics feel — pending owner.

## QA incident log
- INC-01 CI run #30: Capacitor CLI requires Node >=24, workflow had 22.
  Fix: node-version 24. Closed by run #31 reaching Gradle step.
- INC-02 CI run #31: `./gradlew: Permission denied` (web upload dropped
  exec bit). Fix: `chmod +x gradlew` in workflow. Closed by run #32 green.
- INC-03 v1.1: root `tsc --noEmit` checked nothing (`files: []`); real
  errors hid behind it. Fix: typecheck script + CI now run `tsc -b`;
  noUncheckedIndexedAccess fallout fixed in bank/verifier/Daily/Nemesis.
- INC-04 v1.1: relative `$id` in bank.schema.json broke $ref resolution
  on older jsonschema. Fix: removed `$id`; contract test green.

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

## v2.1.0 — integration (2026-12-22)
- [x] XP=power HUD/shop gates, sea-gate wiring + denial toast,
  region/compass/minimap/objective, POI claims persisted.
- [x] Exam-wave overlay (typed production, AA-FF, once-per-wave
  tokens, FF routes rules back), continent landing auto-launch.
- [x] 32-asset GLB integration (heights/aliases/composites/engine
  swaps), cape primitive removed (honest gap), 76 credits + CC-BY.
- [x] Lesson Cities: names/mayors/signs/dressing/city panel.
- [x] Harvest details: footsteps/pickup pitch/denied cue, exact
  receipts, honest compass, objective line.
- [x] Version 2.1.0 / versionCode 5; E2E sea denial + exam flow.
- [ ] Galaxy M12 device test (owner) — not claimed.
- [x] 15 regions + Gate monument + Final War + 8 stones + Math 2 teaser.

## v2.2.0 — visual overhaul + integration polish (2026-12-22)
- [x] KayKit/MegaKit CC0 scatter, PBR terrain, HDRI, grass cards,
  Rapier collision, locomotion states, clean HUD, GTA radar.
- [x] Integration polish: companions small side-forward, hero tint,
  lower-third camera, dressed spawn vista, label fading, sky/clouds,
  grass gradient. Spawn 114 draw calls / ~423k tris headless.
- [x] Full matrix: vitest 239, bank 3574/0, rules 62/62, Playwright
  world 12/12, matrix probe ALL PASS, screenshots 360+720 read.
- [ ] Galaxy M12 device test (owner) — not claimed.

## v2.3.0 — review, title/tutorial/director, assets, integration (2026-12-23)
- [x] Read-only review: 19 angles + 3 lenses, bug audit, fun-loop
  research, asset audit (docs/REVIEW_v23.md + re-check section,
  docs/AUDIT_v23_bugs.md, docs/RESEARCH_v23.md).
- [x] Math tiles semantic + parse gate, RTL isolation, save
  backup/quarantine, catalogue/travel holes closed.
- [x] Title/Continue/settings/howto/credits, loading hero gate,
  tutorial chain, director + 10 challenge kinds, companion jobs/
  partner skill, codex, music/ambience, analog controls.
- [x] 99 assets added + wired (enemy rotation, cat/owl/pig
  companions, landmarks, challenge props, sea life, sample SFX);
  icons registered in manifest/credits only.
- [x] Matrix: bank 3574/0, rules 62/62, vitest 273, tsc/build/
  cap sync PASS, offline zero-external, screenshots inspected.
- [ ] Galaxy M12 device test (owner) — not claimed.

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

## v3.0.1 — BLISS DIMENSIONS public repo + CI (2026-12-27)
- Repository renamed to `salbatro-p/BLISS-DIMENSIONS` and made public.
- Complete current-code rename; historical docs retain the former name
  only as a documented historical record. Save migration preserves
  legacy slots; `applicationId` intentionally unchanged to protect saves.
- CI run 52171357726 succeeded on commit `80b483c` after fixing the
  contextual world chip being intercepted by the party HUD.
- Artifact `BlissDimensions-debug-apk` (23,540,537 bytes) was produced.
- Galaxy M12 install/playtest remains the final verdict; not claimed.

## v3.1.0 — side notice drawer HUD (2026-12-28)
- User screenshot: tutorial card covered centre like a newspaper.
  All writing moved to flashing-tab side drawer; centre clear.
- HUD reordered to identity image corners; portrait + landscape.

## v3.2.0 — detailed hex terrain map + strong zoom (2026-12-28)
- Replaced flat rectangle/circle map painting with deterministic
  vivid hex terrain in both side minimap and full map.
- Gold lesson territories, diamond shields, short labels, rivers,
  roads, coast/forest/desert/rock/snow relief and edge clouds.
- Strong zoom 1.0x-8.0x via pinch, wheel, double-tap, buttons and
  vertical slider; level-of-detail hexes shrink as zoom rises.
- GTA tap-to-expand, waypoint, pin card and travel rules preserved.
- Toast priority queue: sea-gate denial (required 28/31) jumps
  ahead of queued story/normal notices without discarding them;
  fixes the CI sea-gate E2E failure.

## v3.3.0 — UI/UX + art overhaul (2026-12-29)
- One enamel/gold material system: clipped ceremonial panels, diamond studs,
  angled buttons, circular gold-ring action arc (primary largest), hotbar
  tray with EXP crown, portrait medallion + BLISS GRADUATE nameplate.
- Compass: cardinal letters only (two-letter labels overlapped/clipped).
- World grade: saturated daylight palette, exposure/hemi raised; hero tint
  corrected to brand (hood teal-blue, mask deep teal, low emissive).
- Campus vista flanked by existing CC0 medieval houses + red/blue flags;
  floating-island/crystal backdrop from existing CC0 decor. No new assets.
- Doctrine unchanged: production memorization, summons primary, side drawer,
  GTA map 8x zoom, rings/sea gate. Galaxy M12 verdict pending.

## v3.4.0 — summon tray + painterly ring map (2026-12-29)
Owner correction: summon cards no longer protrude or repeat the
generic summon label. Integrated bottom skill tray titled
"رفقاء الاستدعاء" / "Çağrı Yoldaşları", each companion named.
Map terrain repainted as bright shining organic land (no hex or
square tiles), concentric lesson rings from Main restored as the
organising structure, 8x zoom preserved. Research principle:
painterly palette + contour/relief + landmarks + readable labels
only at useful zoom (Zelda/Genshin map grammar, own art).

## v3.5.0 — landscape gameplay + reference summon tray (2026-12-29)
Owner correction: summon companions still floated above the buttons
in portrait. After Play the game now locks sensor-landscape via a
native Capacitor orientation plugin (title/menus portrait, leaving
the world returns to portrait; portrait shows a rotate hint while
the lock engages). HUD rearranged to the reference landscape
grammar: portrait medallion + bars top-left, currency pills
top-centre, round minimap medallion top-right, quest tab under it,
joystick bottom-left, round action arc bottom-right, and the
"رفقاء الاستدعاء" tray flush with the bottom edge centre screen
with EXP crown, named companion slots and the partner skill seated
inside the tray frame (no oval card above it). E2E asserts tray
bottom-flush/centred and skill-inside-tray at 800x360 + 915x412.
Also in v3.5.0 (owner follow-ups same night): bright ground lines
removed — region/site/challenge/base flat rings deleted, lesson-ring
boundary is now physical rune stones, no neon ribbons over scenery.
Rigidbody fixes: placement colliders replay after Rapier init (race
ghosting), grounded landing on collider tops, Y hit detection,
12 substeps, kinematic body sync once, foot capsule matches 2.05 m
hero, slope/step angles aligned with climb law, analytic obstacle
push-out while Rapier loads. TEMPORARY developer stages button
(🛠️ المراحل) in HUD: every ring/region/sea/continent/gate stage
bypasses as if done (tutorial, mastered rules, territory, partner,
tokens/ship, stones/gate for all) with teleport, no exams — remove
when development completes.

## v3.6.0 — large landscape map, collapsible summon tray, no Play flash (2026-12-30)
Owner report on v3.5.0 phone screenshots: tapped full map was small
and badly laid out in landscape; pressing Play flashed half blue /
half white. Full map in landscape is now a large map filling the
screen height with a compact side rail (title/return, pin filters,
legend, travel numbers) and the zoom rail on the map edge; portrait
layout unchanged. Summon companions follow the owner's suggestion:
only the «رفقاء الاستدعاء» title shows at the bottom, tapping it
raises the tray (named companions + partner skill) smoothly, tapping
again lowers it. Play transition: navy window/WebView/body
backgrounds (native + web), a navy entry cover painted before
rotation that fades only once the landscape viewport is stable, and
the 3D world chunk preloads during idle time on the title screen so
Play does not stall on load/compile. E2E asserts collapsed title-only
tray, smooth rise to bottom-flush, entry cover gone, and landscape
map canvas >=330px at 800x360. Not device-verified: Galaxy M12
decides rotation feel and touch.


## v3.7.0 — companions actually fight (2026-12-30)
Owner report: early companions were too weak to help kill enemies
and had no role; replace/repair any useless summon creature. Audit
found auto-attack was 3 damage every 2.5s, only vs fully-alerted
enemies within 18m, invisible, and shielded enemies could never be
finished by it. Now starter auto-combat is 9 base damage every 1.5s
(range 28m), smart targeting (attacking/marked/tile-thief/low-HP
first), shield-pool break then companion can finish, job effect on
every hit and empowered 4th hit (guard knockback, scout mark, sing
slow, gather tile recovery, craft shield shred, cook heal), visible
bolt + damage number, scaling by evolution stage/bond/family/job
counter, production strike +6..16 companion bonus, tile hit 2->6.
All 12 summonables have a named combat role in
SUMMON_COMBAT_ROLES: starters replaced as helper-only (green drop =
front-line striker, mushroom = slowing controller) and hybrids get
distinct jobs/families instead of defaulting to gather/guard; tray
and creature detail show combat stat/role. Tests prove starter kills
a minion unaided in <=3 hits, breaks shield then finishes a thief,
and every summonable deals >=14 best-counter / >=9 vs minion.
Acquisition is now explained visibly in the open summon tray and at
the top of the creatures panel (family production -> 15% joins,
40%/70% evolves, hybrid from two parents + two mastered rules;
wrong 100% detail text corrected). Not device-verified: Galaxy M12
decides feel.
Lesson flow (owner order): every encounter rule first TEACHES the
lesson well (why + full why-card + step-by-step worked answered
example from a different instance) and stays there with no timer
until the player presses Skip; only then a quick answered example
of the current question flashes (1.6s), then part flashes, then
production. E2E asserts teach-first/no-auto-advance/Skip/quick.

## v3.8.0 — quest tab, back layers, rotation cover, plain language (2026-12-30)
Owner screenshots: quest tab glued to the right edge where the phone
back gesture lives (tapping it exited the app), and the Play
transition still split half light-blue / half dark with the logo
bottom-left. Quest tab + drawer now sit 58px inside the gesture
edge, fully rounded. Android back (and Escape) closes ONE layer per
press — dev stages, map, panel, menu, quest drawer, summon tray,
placing — and is swallowed during encounter/exam; only with nothing
open does back navigate. Rotation cover is now a NATIVE Android
overlay added to the decor view before rotating (MATCH_PARENT,
emblem centred in both orientations, safety auto-hide); JS hides it
only after the landscape width is stable across frames. The old
in-WebView cover painted only the portrait-width half — that was
the split screen.
Language audit (owner: guidance language difficult, sometimes
incomprehensible/wrong): tutorial rewritten step-by-step in plain
Arabic + Turkish; invented terms replaced everywhere — أنتج/الإنتاج
and üret/üretim -> اكتب من ذاكرتك / ezberden yaz, الرموز -> العملات,
البصيرة -> نقاط المعرفة, التعويذة -> القاعدة, الحملة -> المهمة,
تبويب -> قسم, يعلم -> يضع علامة على; grammar/diacritic fixes
(فتحتَ الصندوق, جارٍ تحميل, اشترِ, جهّز, طوّر, امشِ, غطِّ),
Moroccan maths wording (مجموعة التعريف, النقطة), Western digits
standardized, GATE label localized, map guidance clarified.
CI alignment fixes: Arabic E2E expects the plain-language title
عالم النجاة; portrait quest drawer shrinks for the 58px gesture
inset instead of covering the centre (x >= 64px at 360px wide);
v2.6 E2E asserts one-layer-per-press (panel -> menu -> HUD).
Not device-verified: Galaxy M12 decides gesture, rotation, touch.
