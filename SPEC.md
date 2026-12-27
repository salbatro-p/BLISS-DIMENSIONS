# BLISS DIMENSIONS — SPEC

> Current identity since v3.0.0; formerly Math Universes (codename: CalcForge). Repository: `salbatro-p/BLISS-DIMENSIONS`. Historical sections below keep their original names/dates where they record past work.

> Authored in-run on 2026-12-22: the target repository
> (github.com/salbatro-p/BLISS-DIMENSIONS (formerly Maths-universes)) was empty and contained no SPEC.md,
> so this specification was written from the owner's directive before building.

## Mission
A fun, professional, fully offline Android game that takes the player to genuine
exam-level mastery (kısa sınav, vize, final) of Turkish university
**Matematik 1** and **Matematik 2**. Learning is the game loop: every mechanic
forces recall, error-hunting, or timed exam simulation — never passive reading.

## Curriculum (topic IDs) — SUBÜ Mekatronik, verified 2026-12-22
Source: MAT111 content (Sakarya/SUBÜ shared EBS lineage) and SUBÜ's official
MAT112 lecture notes (Mühendislik Temel Bilimleri Bölümü, Matematik Anabilim
Dalı, 2021–2022 Bahar; 14 topics — TOC via Scribd copy). SUBÜ Mat2 contains
NO sequences/series and NO multivariable calculus; they are omitted.

Matematik 1 (`mat1`, no integrals): `preliminaries` (number sets, equations,
inequalities), `functions` (types, domains, piecewise/abs/signum, even-odd,
inverse), `limits` (one-sided, squeeze, trig limits, indeterminate forms),
`continuity` (discontinuity types, IVT), `derivative-definition`,
`derivative-rules` (incl. chain, inverse/trig/inverse-trig/exp/log/hyperbolic,
higher-order + Leibniz), `implicit-parametric`, `lhopital`,
`extrema-optimization` (incl. differential approximation, engineering
optimization), `curve-sketching` (asymptotes, tangent/normal).

Matematik 2 (`mat2`): `indefinite-integrals`, `substitution-parts`,
`rational-integrals` (partial fractions), `trig-integrals`,
`irrational-integrals` (trig substitution), `definite-integrals` (Riemann,
FTC), `integral-derivative-mvt` (Leibniz rule, MVT, special functions),
`area`, `volume` (disk/shell), `arc-length-surface`, `improper-integrals`.

## Question bank contract (`src/data/bank_v1.json`)
- ≥120 problems (target ≥140), ≥6 per topic (target ≥7), generated and
  verified at build time with SymPy (`tools/gen_bank.py`, `tools/verify_bank.py`).
- Types: `mcq` (4 choices, 1 correct), `numeric`, `expression`,
  `antiderivative`. Every problem carries Turkish + Arabic (Fusha) prompt and
  solution steps. ≥50 problems carry a Mode-C `trap`: a 4-line worked solution
  with exactly one wrong line (`bugLine`).

## Math verifier contracts (`src/lib/verifier.ts`, pure TypeScript + mathjs AST)
- No `eval` / `new Function` anywhere. Parsing via mathjs; unknown symbols rejected.
- Expression equivalence: numeric sampling at multiple points with relative
  tolerance — never string matching.
- Antiderivative check: numeric derivative of the player's answer must match
  the derivative of the correct antiderivative at sample points.
- **+C anti-cheat (AST-level):** the constant `C` must appear exactly once, as a
  standalone top-level additive term with coefficient 1. `x^2`, `x^2+0*C`,
  `x^2+C*x`, `x^2+2*C` are all rejected with specific feedback.
- **ln|x| domain check:** when `requiresAbsLog` is set, the answer must contain
  `ln(abs(...))` structure and be defined/correct on negative sample points;
  bare `ln(x)` is rejected with domain feedback.
- Malformed input (`""`, `"(((x"`, `"1/0"`) returns a clean rejection, never throws.

## The 5 modes
1. **Taktik Fırtınası (Tactic Storm)** — 90-second MCQ sprint; combo multiplier,
   streak fire, 3 lives; speed + accuracy both scored.
2. **Calc-Chess Elo & Boss Arena** — chessboard campaign across topic bosses;
   Elo rating moves per battle; each boss ends with a non-MCQ **Finisher**
   (typed expression/antiderivative verified by the math verifier).
3. **The Ruthless Grader** — a worked solution is shown line by line; find and
   tap the single wrong line before time runs out; explanation follows.
4. **Nemesis Engine + Reverse-Check** — SM-2 spaced repetition resurrects every
   missed problem as a "nemesis" until mastered; Reverse-Check rounds show an
   answer and ask which problem it solves / verify by differentiating.
5. **Ironman Final** — full exam simulation: mixed mat1+mat2, fixed timer, no
   hints, no going back; graded report with per-topic breakdown at the end.

## UI / platform
- TR + AR bilingual UI, switchable at runtime; Arabic renders RTL.
- KaTeX locally bundled (fonts/CSS in the bundle, zero CDN, zero network).
- Portrait-first, thumb-zone custom math keypad (`inputmode="none"`),
  horizontal scroll for long equations, hardware back-button routing.
- Offline-first: no INTERNET permission needed; progress in local storage.
- Capacitor Android shell. Java namespace `com.albatros.blissdimensions`; legacy applicationId `com.albatros.mathuniverses` is deliberately retained so Android installs over the old app and preserves its save data.

## NON-GOALS
- No accounts, no cloud sync, no leaderboards, no ads, no analytics.
- No hand-typed unverified answers; no string-matching graders.
- No GPL/copyleft dependencies; permissive licenses only (see THIRD_PARTY_NOTICES.md).

## v2 additions (2026-12-22, 20-item improvement plan)
Bank version 2: 189 problems (168 original stable IDs + 21 diversity
families, 9/topic). Every item carries methodOptions/correctMethod (TR/AR),
hintTr/Ar, rubricStepsTr/Ar, elo, modeTags; traps carry category +
bilingual reason + paired validLinesTex (certified in verify_bank);
abs-log items carry sampleComponents. New answer kinds: interval,
scalar_or_dne. Dual contract (bank.schema.json + strict Zod), deterministic
serialization + SHA-256. Modes gain method-recognition phase (Storm, Boss
warm-up, Daily), hint+retry, paired valid/flawed Grader, misconception
stats, deadline timers, Daily Session. Ideas adopted from a comparative
review; all code re-implemented in our own style (no copied code).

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

## v2.0.0 — 3D survival world (2026-12-22)
Third-person Three.js world on a very large first map (420x420m,
districts 128-166m out, mystery silhouettes in fog, boat-only mystery
island), 44 CC0 GLB assets (Quaternius hero/creatures, Kenney env)
with primitive fallback, day/night + weather, virtual joystick +
camera drag/pinch, fast travel via district gates. Systems: creature
capture/evolution/hybrid fusion per rule family, gentle vitality
decay, crafting tree campfire->station->house->museum->gate with
grid placement, materials ONLY from correct production, FSRS
(ts-fsrs) scheduling with the verified-mastery gate unchanged,
seeded daily quests, weekly events, story chapters with cliffhanger
teasers, night-threat check. Memorization encounters (owner design):
bandit ambush — answer parts flash and disappear repeatedly, then
full recitation by tile production or tokens/insight are stolen into
a recoverable pool — plus merchant caravan, shrine of echoes, storm
shelter, herd stampede, ruins guardian (condition), festival
lanterns (rhythm), rival duel, lost traveler (teach), mimic chest
(near-miss), night wolves, wandering sage (faded). Economy: tokens +
XP only from correct production/mastery/encounters/quests; shop /
stable / shipyard with mounts (visible riding + stamina), ships
(sailing, island), cart/glider, cosmetics, creature gear; tiered
prices, level + district gates, silhouettes, no paid anything.
NO MCQ in the world/encounters; all prior modes keep working;
zero Android permissions, fully offline.
Deferred honestly: no structure collision (walk-through buildings),
fps unproven on Galaxy M12, route-game/idle represented inside
encounters/work rather than as separate modes, breeding is fusion
unlock (not genetic breeding), district huts/ruins remain primitive
silhouettes, ghost preview is primitive.

## v2.1.0 — Power, sea gate, continent, Lesson Cities (2026-12-22)
XP is power (derived, 31 rules x 1000, decay recoverable, level
1-20), never currency; tokens only. Sea gate: ship + >=28/31
mastered + >=90% XP; island hop open to any boat. Far continent:
6 seeded exam waves, production-only bank problems, per-enemy
timers, AA-FF, tokens once per wave id, FF routes rules back to
due. First map 680x680m, six Lesson Cities (ids stable) named for
their MAT111/MAT112 part, mayors, gate signs, themed GLB dressing,
city panels. All visible models downloaded (76 GLBs, 74 CC0 +
2 CC-BY credited); cape has no redistributable model — rendering
disabled, shop says so. Harvested micro-details re-expressed from
the owner's All-Micro-Details-World (no code/assets copied).

Gate: main isle -> regions 1..15 -> Final War -> 8 black stones -> Gate (seaReady power AND stones) -> Math 2 teaser only.

## v2.2.0 — Visual overhaul + polish (2026-12-22)
Downloaded-asset law unchanged (KayKit/MegaKit/Poly Haven CC0 added,
see docs/ASSET_AUDIT_v22.md). Spawn draw-call budget ≤150 measured
headless (114 achieved) via instancing, distance culling, shadow
gating and near-field shadow proxies. Companions anchor side-forward
at ~0.55x scale; region/city labels fade by distance and screen
edge; hero cloak tinted teal/navy. Full matrix in FINAL_REPORT.md
v2.2.0; M12 device proof still pending owner playtest.

## v2.3.0 — Title, tutorial, director, challenges, assets (2026-12-23)
Title screen is the entry (Continue only with a save, New Game
confirms over a save, Settings/How-to/Credits/training modes);
world reveals only when the GLB hero settles behind a loading
splash (no primitive flash, late GLB ignored). Tutorial chain
teaches move/companion/production/map in-world, skippable and
persisted; returning players never forced. Director invariants:
micro-beats every 35–50s of movement, full encounters every
120–180s, all 12 types in the walking pool, cooldowns re-roll,
pity after 2 failures, safe zones never ambush, 3.2s visible
telegraph before any overlay. Every encounter routes through a
spatial challenge first; spatial success never mints — correct
production alone mints tokens/materials/XP and charges the
partner skill. Encounter tiles are semantic TeX fragments with a
KaTeX parse gate; condition tiles are per-rule. Save: backup
slot, corruption quarantine, tolerant schema. Catalogue is
training (pays nothing, cooldown-gated); fast travel visited-
only; test hooks compiled out of production. Assets: 229 total
(224 CC0 + 5 CC-BY credited), downloaded-asset law unchanged.
M12 device proof still pending owner playtest.

## v2.4.0 — living enemies, movement suite, 77 lessons (2026-12-23)
See docs/PLAN_v24.md and docs/REVIEW_v24.md. historical APK MathUniverses240.apk, versionCode 8.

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
