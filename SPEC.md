# Math Universes (codename: CalcForge) — SPEC

> Authored in-run on 2026-12-22: the target repository
> (github.com/salbatro-p/Maths-universes) was empty and contained no SPEC.md,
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
- Capacitor Android shell, package `com.albatros.mathuniverses`.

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
