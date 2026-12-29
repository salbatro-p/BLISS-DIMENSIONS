# BLISS DIMENSIONS

> Visual identity reference: `docs/BRAND_BLISS_DIMENSIONS.md` (v3.6.0; formerly Math Universes — same memorization, summon-combat and save doctrine). Public repository; CI builds `BlissDimensions.apk` on a standard GitHub-hosted runner.

A fun, fully offline Android game that builds exam-level mastery
(kısa sınav · vize · final) of **Matematik 1 + Matematik 2** —
curriculum matched to SUBÜ Mekatronik (MAT111 / MAT112).
Turkish + Arabic (Fusha) bilingual UI, RTL-aware.

## The modes (5 + Daily)
1. **Taktik Fırtınası** — 5s method-recognition phase, then 90-second sprint, combo, 3 lives.
2. **Calc-Chess Elo & Boss Arena** — chessboard of 21 topic bosses, Elo
   rating, non-MCQ typed **Finisher** verified by a real math verifier.
3. **The Ruthless Grader** — paired valid/flawed solutions: find the wrong line, or declare all steps valid. Errors are named by category.
4. **Nemesis Engine + Reverse-Check** — SM-2 spaced repetition resurrects
   every mistake until mastered; reverse rounds ask which problem an answer solves.
5. **Ironman Final** — 20-question mixed exam simulation, graded AA–FF report.
6. **Daily Session** — deterministic 10 questions/day, summary, replay, best score.

## Math engine
- 189 problems across 21 topics (bank v2), generated and re-verified with **SymPy**
  (`tools/gen_bank.py`, `tools/verify_bank.py` — 3574 checks, 0 failures,
  SHA-256 gated, dual JSON-Schema + Zod contract). Method options, hints,
  rubric steps, trap categories and per-item Elo on every problem.
- Typed answers graded by AST + numeric sampling (mathjs), never string
  matching: antiderivative **+C anti-cheat** and **ln|x| domain check** included.
- KaTeX bundled locally — zero CDN, zero network, no INTERNET permission.

## Develop
```bash
npm ci
npm run dev          # web preview
npx tsc -b           # typecheck (strict + noUncheckedIndexedAccess)
npx vitest run --exclude "e2e/**"   # 122 unit tests
npx playwright test  # 4 E2E specs at 360x800
python3 tools/verify_bank.py
python3 -m pytest tools/test_bank.py -q
npm run build && npx cap sync android
cd android && ./gradlew assembleDebug
```

## Get the APK
Push to GitHub → **Actions** tab → latest *Build BLISS DIMENSIONS APK* run →
download the `BlissDimensions-debug-apk` artifact → install on the phone.

See `SPEC.md`, `ARCHITECTURE.md`, `PROGRESS.md`, `QA_REPORT.md`,
`FINAL_REPORT.md`, `THIRD_PARTY_NOTICES.md`.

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

## v2.0.0 — 3D World
Third-person survival world: huge map, CC0 GLB hero/creatures/base
building, crafting, quests, story, bandit-ambush memorization
encounters (+11 more types), tokens/XP economy with stable, shipyard
(boat-only island), mounts and cosmetics. Materials/tokens only from
correct production. See SPEC.md v2.0.0 and FINAL_REPORT.md.

## v2.1.0 — XP is power + sea gate + exam continent + Lesson Cities
680x680m first map with six Lesson Cities named after their lesson
part (Türev / Trigonometri / Üstel-Logaritma / Türev Yapıları /
Limit / İntegral Şehri), each with mayor, gate sign and themed GLB
dressing. XP is hero power derived from verified mastery (never
spent; tokens are the only currency). The great sea crossing needs
a ship AND ≥28/31 rules mastered at ≥90% power; beyond it the far
continent's zombie/predator/monster/giant/elf exam waves (typed
production, AA–FF, tokens once per wave). 76 downloaded GLBs
(74 CC0 + 2 CC-BY Poly by Google, credited in-game). See
FINAL_REPORT.md v2.1.0 and docs/ASSET_AUDIT_v21.md.

Gate law: 15 numbered MAT111 regions southward from the main isle; region 15 Final War awards 8 black stones; socketing them at the southern-sea Gate (power + stones both required) opens the Math 2 passage teaser.

## v2.2.0 — visual overhaul
KayKit Forest + Quaternius MegaKit CC0 vegetation, Poly Haven PBR
terrain/HDRI lighting, wind grass, Rapier collision, animated
locomotion (idle/walk/run/jump/swim/ride), clean minimal HUD with
GTA-style radar, dressed spawn plaza, small side companions, teal
hero cloak. Spawn budget measured headless: 114 draw calls.

## v2.3.0 — title, tutorial, director, challenges
Animated title screen with Continue/Settings/How-to/Credits,
loading splash with hero gate (no character flash), first-10-
minutes tutorial chain with companion guide, encounter director
(micro-beats + telegraphed encounters, all 12 types), 10 spatial
challenge kinds before the flash→produce overlay, companion jobs
+ partner skill (charged only by correct production), codex,
procedural music/ambience + Kenney CC0 sample SFX, analog
controls. 99 new licensed assets (skeletons/spider/snake, cat/
owl/pig companions, animated sea life, castle/watchtower
landmarks, race/fishing props, icons, sounds); pack total 229
assets, 224 CC0 + 5 CC-BY credited in-game. Save backup +
corruption quarantine; catalogue training pays nothing; fast
travel visited-only. See docs/REVIEW_v23.md (incl. re-check),
docs/RESEARCH_v23.md, docs/ASSET_AUDIT_v23.md.

## v2.4.0 — living enemies, movement suite, 77 lessons (2026-12-23)
See docs/PLAN_v24.md and docs/REVIEW_v24.md. historical APK MathUniverses240.apk (formerly Math Universes), versionCode 8.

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
