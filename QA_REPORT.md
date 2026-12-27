# QA Report — Phase 5 Self-Critique (strict professor + pro mobile gamer)

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-22. Reviewer mindset: applied-math professor + mobile gamer.

## 1. Security / code audit
- `grep -rnE "eval\(|new Function|https?://|TODO|@ts-ignore" src/` →
  clean except one comment mentioning the ban itself; scaffold SVG assets
  (vite/react logos) removed. No external URLs, no CDN.
- KaTeX rendered with `trust: false`, `throwOnError: false` (XSS-safe).
- mathjs AST parsing with symbol/function whitelist; assignments/accessors rejected.
- TypeScript `strict` on, `tsc --noEmit` exit 0, no `@ts-ignore`, no `any` spam.
- AndroidManifest: INTERNET permission removed (0 permissions) — offline by construction.

## 2. Bank spot-check (20 random problems, seed 42)
Manually recomputed all 20: improper integral π/2 ✓, one-sided-limit
difference 3−1=2 ✓, inequality (−2,1] ✓, differential approx √4.1≈2.025 ✓,
L'Hôpital limits 1/2 and 0 ✓, squeeze x²sin(1/x)→0 ✓, (1+2/x)^x→e² ✓,
volume π(e²−1)/2 ✓, ∫tan²x = tan x − x + C ✓, domain [2,∞) ✓,
log₂(x−1)=3 → x=9 ✓, implicit dy/dx = −1/6 at (1,2) ✓, F'(x)=2x³ for
F=∫₀^{x²}t dt ✓, semicircle arc length π ✓, area 4/3 ✓, IVT root in (1,2) ✓,
area under sin = 2 ✓, derivative-definition limit 6 ✓, ln x / x → 0 ✓.
Trap lines inspected: exactly one wrong line, `bugLine` matches the bug.
TR wording exam-realistic; AR Fusha correct.
Full-bank machine verification: `verify_bank.py` re-verified all 168
problems mathematically (PASS 168 / FAIL 0; 2159 total checks).

## 3. Verifier fuzzing (in Vitest suite, 99 tests)
Fuzz set `"", "   ", "(((x", "x^^2", "1/0", "x+", "()", "sin(", "y+1",
"foo(x)", "x=2", "2**x", "ln()", "x^", "////"` — all rejected cleanly,
no throws, as both expression and antiderivative.
+C cheats `x^2`, `x^2+0*C`, `x^2+C*x`, `x^2+2*C`, `x^2-C`, `sin(C)+x`,
`(x+C)^2` rejected with specific reasons; `ln(x)+C` rejected when ln|x|
required; equivalent forms (`(x+1)^2` ≡ `x^2+2x+1`, `-ln(abs(1/x))+C`)
accepted — sampling, not string matching.
**Bug found & fixed during QA:** mathjs `traverse` visits a FunctionNode's
name SymbolNode, so `sqrt(2)` was falsely rejected as unknown symbol
(17 test failures). Fixed by skipping the `fn` path; suite then 99/99.

## 4. Mobile layout (headless Chromium screenshots, `qa-screenshots/`)
- 360×800 and 720×1600 (Galaxy M12): home, Storm, Storm feedback, Grader,
  Boss board, Boss board in Arabic RTL — **zero console/page errors**.
- Bottom thumb-zone keypad, `inputmode="none"` on answer field.
- Long equations: horizontal scroll inside prompt/choice/trap containers.
- Hardware back button: Capacitor listener routes to home, exits only from home.
- Arabic mode flips to RTL; math stays LTR inside KaTeX blocks.

## 5. Known limitations (honest)
- Bundle is ~1.4 MB JS (mathjs + KaTeX); acceptable offline, code-splitting
  is a future optimization, not a correctness issue.
- Nemesis due-filter uses a 60 s grace window so freshly-missed problems can
  be reviewed immediately in the same session (deliberate game-feel choice;
  SM-2 intervals still govern graduation).
- Physical-device behavior (install, back button, airplane mode, touch
  latency on Galaxy M12) is NOT yet verified — the phone is the real test.

## v1.1 QA (2026-12-22)
- verify_bank.py: 189 problems, math re-verified 189/189, TOTAL PASS 3574 FAIL 0
  (incl. trap paired-valid/flawed certification, hash gate, method/hint/
  rubric/elo/modeTags/sampleComponents checks). Bank SHA-256 in
  src/data/bank_v1.sha256.
- pytest: 203 passed (incl. JSON-Schema contract + rejection tests).
- Vitest: 122 passed (99 original + 23 v2: timer boundaries 19999/20000ms,
  complexity caps, interval/DNE, contract rejection, persistence).
- Playwright E2E local: 4 passed (daily full loop, Arabic RTL no-overflow
  360x800, clock-mocked storm timeout, grader all-valid).
- tsc -b (strict + noUncheckedIndexedAccess): 0 errors. Note INC-03:
  previous `tsc --noEmit` at root checked nothing; fixed.
- Screenshots refreshed 360x800 + 720x1600 incl. method phase; 0 console errors.
- AndroidManifest: still 0 permissions (haptics via navigator.vibrate only).
- Not verified: physical device (install/update, touch, airplane mode).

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

## v2.1.0 verification (2026-12-22)
- verify_bank: TOTAL PASS 3574 FAIL 0 (math 189/189)
- verify_rules: 62/62 instances, 31 rules, fails=0
- pytest tools/test_bank.py: 203 passed (venv + jsonschema)
- vitest: 238 passed (9 files)
- tsc -b: clean; build: pass (chunk warning only)
- cap sync android: pass, 76 GLBs in android assets
- Playwright full: 15 passed + 1 radar-caption intercept failure,
  fixed (pointer-events), fresh test re-run green. World 10 tests
  incl sea denial, exam wave, gate locked, final war, GTA map.
- NOT device-verified: Galaxy M12 is the real test.

## v2.2.0 verification (2026-12-22)
Visual-review loop at spawn (5 screenshot rounds): companions
0.55x side-forward, hero teal/navy tint + lower-third framing,
dressed plaza vista, label sprites distance/edge-faded, blue sky +
warm horizon + clouds, lighter grass. Perf headless steady state:
114 draw calls / ~423k tris at spawn (budget ≤150, assertion
unchanged; was 242/608k). Matrix: vitest 239/239, verify_bank
3574/0, verify_rules 62/62, tsc clean, build + cap sync PASS,
Playwright world 12/12 (timeout 300s for SwiftShader), matrix
probe ALL PASS (modes, anim states, collision block+slide,
mastered sea crossing, 8-stone gate socket, encounters, offline
zero external requests). Untested: M12 fps/touch, APK install.

## v2.3.0 verification (2026-12-23)
- verify_bank: TOTAL PASS 3574 FAIL 0 (math 189/189, 21 topics × 9)
- verify_rules: 62/62 instances, 31 rules, fails=0
- vitest: 273/273 (13 files) incl. director cadence simulation
  (beat ≤60s moving, encounters 120–180s, idle = nothing, safe
  zones, cooldown re-roll, pity, all-12 pool), tutorial chain,
  companion partner-skill charge-only-on-production, KaTeX parse
  gate for every encounter part/bank/prompt/fullAnswer, save
  backup/quarantine.
- tsc -b: clean; build: PASS (dist 27 MB, chunk warning only);
  cap sync android: PASS; AndroidManifest: zero permissions.
- Offline: dist JS/CSS/HTML contain only w3.org/react.dev/
  json-schema namespace strings — no external loads; all fetches
  are bundled assets3d files.
- Assets: 229 manifest entries = 229 disk files, sizeBytes match,
  all GLB headers valid; +99 assets / 5,974,413 bytes in v2.3
  (96 CC0 + 3 CC-BY, credited in notices + in-game).
- Screenshots inspected by eye: title TR/AR + Continue, settings
  AR, HUD AR (RTL mirrored, formulas LTR), ambush formula surface
  TR, chain AR formula, challenge telegraph, companions panel,
  new-assets contact sheet, loading/after-loading hero.
- Playwright world suite: 14/14 passed (18.4m, SwiftShader;
  fresh/seeded/720/bandit-training/shop/sea-denial/exam/gate/
  final-war/GTA-map/Arabic-RTL/touch/tutorial/challenge-
  telegraph). Draw-call budget ≤150 at spawn asserted in-suite.
- QA find fixed after suite: encounter figures spawned behind
  the hero (camera side, occluding him in telegraph shot) —
  now surround his front; castle/watchtower/balloon moved into
  the spawn vista. Targeted re-run: challenge + fresh.
- NOT device-verified: Galaxy M12 is the real test.
- Hero first-frames probe (tools/hero-frames.mjs, production
  build): loading splash → heroReady=1/heroModel=glb in every
  captured frame, never primitive; same hooded hero throughout,
  dressing streams in around him (pop-in of decor remains).
  Spawn draw calls 142–148 headless (budget ≤150, was 114 in
  v2.2 — v2.3 decor ate most of the headroom; watch on M12).
  Production dist contains no `worldtest` string.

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
