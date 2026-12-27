# 2-lesson vs Math Universes — deep comparative analysis

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-22. Method: every file of `salbatro-p/2-lesson` was read in full via the
GitHub connector (54 files, 72,165 bytes total) plus commit history; Math Universes
was compared from its local tree (`SPEC.md`, `FINAL_REPORT.md`, `QA_REPORT.md`,
`src/`, `tools/`, `src/data/bank_v1.json`). No file contents were fabricated; all
claims below cite the file they come from.

**License note:** 2-lesson has **no LICENSE file**. Therefore: ideas, patterns and
design decisions may be adopted; **no code may be copied** from it. Every
recommendation below is an idea to re-implement in our own code.

---

## 1. What 2-lesson actually is

It is a **second, independent implementation attempt of the exact same CalcForge
spec** (offline-first bilingual TR/AR Calculus I+II training game, 5 modes, SymPy
factory, Capacitor Android) — built in the opposite order from ours: **contracts and
verification first, game last**.

Evidence of maturity (honest, self-declared in its own docs):
- `README.md`: "Development baseline; not release-ready… No APK or verified question
  bank is available."
- `PROGRESS.md`: phases 1/7 passed, 3/7 active, 3/7 pending; only the timed
  Taktik prototype is verified; other modes and APK pending.
- Tree: 54 files. `src/` has exactly one screen (`main.tsx`, Taktik only) plus four
  pure logic modules. **No `android/` directory, no APK, no published bank**
  (`public/data/README.md`: "No question bank is published").
- But: a Python question factory that generates **414 preview records** in CI
  (138 base items + 276 grader variants, `scripts/math_factory/export_preview.py`,
  `test_export_preview.py`), a dual schema contract, a hardened answer checker,
  Playwright E2E in CI, and a CI run with **118/118 tests green**
  (37 Python + 79 Vitest + 2 Playwright, `FINAL_REPORT.md`, CI 51076295623).
- Commit history: small, logical, conventional commits (`feat: timed Taktik rounds
  with deterministic scoring and clock tests`, `fix: isolate unit and browser test
  runners`, `fix: pin supported Ubuntu runner for Chromium QA`), all on 2026-12-22,
  each fix traceable to a QA incident entry.

One-line verdict: **we shipped a complete game; they built a smaller, stricter
foundation.** Almost everything worth stealing is in their contracts, pedagogy data
model, and QA discipline — not in their (barely started) game.

---

## 2. Exhaustive positives inventory (every strength, however small)

### A. Pedagogy / learning design
1. **Method-selection as the core question type** (`src/main.tsx`, bank field
   `correct_method` + `method_options`): the player is asked "Yöntemi seç / اختر
   الطريقة" — choose the *method* (chain rule vs IBP vs partial fractions) before
   computing. This trains the exact skill that decides exam questions (recognizing
   the technique) and is fast enough for a 20-second round. Our Storm mode asks for
   answers; we never train method recognition as a first-class mechanic.
2. **Distractors are other real methods, bilingual** (`method_options[].tr/ar`):
   wrong options are plausible competing techniques, not random numbers — a wrong
   pick diagnoses a specific misconception.
3. **`rubric_steps`** (per item, TR+AR): the marking scheme is data, not prose —
   enables partial-credit feedback ("you chose u correctly, dv wrong") in a future
   Grader/Boss. Our bank has solution steps but no rubric.
4. **`hints[]`** (per item, TR+AR, shown on feedback in `main.tsx`): hint is part of
   the item contract, guaranteed present by schema (`minItems: 1`). Our items have
   no hint field; feedback can't coach.
5. **Trap taxonomy** (`trap_data.trap_category`: `sign`, `missing_chain_factor`,
   `substitution_factor`, `extra_variable_term`, `extra_constant` in
   `grader_all.py`): errors are *named categories* with bilingual reasons
   (`reason_tr/ar`) — this is a misconception database. Our traps have a bug line +
   generic explanation ("Bu satır hatalıdır…"), no category, so we cannot aggregate
   "you keep dropping the chain factor" statistics.
6. **Paired valid/flawed grader variants** (`grader_all.py`, `grader_variants.py`):
   every question gets exactly two worked solutions — one fully correct, one with a
   single injected error — identical except the final line (asserted in
   `test_grader_all.py`: `good.steps[:-1] == bad.steps[:-1]`). The player must
   sometimes answer "all steps valid", which kills the "there's always a bug"
   guessing strategy. Our Grader traps always contain a bug.
7. **Proof that the flaw is really a flaw** (`test_grader_all.py`): for each variant,
   SymPy checks `(delta != 0) == has_trap` where delta is the derivative difference
   (antiderivatives) or value difference. The trap is mathematically certified, not
   asserted. We verify our answers; we do not verify our trap lines are actually
   wrong.
8. **Per-item Elo** (`elo`, min 800, scaled by parameter in generators): difficulty
   is a rating on the same scale as the player, ready for Boss matchmaking. We have
   `difficulty: 1..3` only.
9. **`mode_tags`** per item: one bank item declares which of the 5 modes it serves;
   modes filter, never duplicate content. Our modes each re-derive suitability.
10. **Session design**: fixed 10-question session, summary screen, replay button,
    persistent best score (`main.tsx`, `PROGRESS.md` P03 acceptance list). A complete
    loop with an ending — good for daily habit. Our modes are more open-ended.
11. **Feedback shows the hint, not just right/wrong** (`main.tsx` feedback block):
    wrong/timeout immediately teaches. Timeout is its own result state with its own
    message ("Süre doldu / انتهى الوقت"), distinct from wrong.
12. **Bilingual everything at the data level**: prompts, methods, hints, rubric,
    solution steps, trap reasons — all TR+AR pairs enforced by schema. Nothing can
    ship untranslated.

### B. Content / question factory
13. **Layered generator chain with ID preservation** (`generate_ibp.py` →
    `generate_candidates.py` → `generate_extended.py` → `generate_more.py` →
    `generate_all.py` → `diversity.py`): each layer adds topic families, earlier IDs
    never change (`diversity.py` docstring: "preserve initial candidate IDs").
    Stable IDs = saved progress/SM-2 state never breaks when the bank grows.
14. **"Diversity" pass as an explicit step** (`diversity.py`): after coverage, a
    dedicated module adds *different mathematical families* (trig limit, telescoping
    series…) instead of more parameter clones — an anti-monotony gate. Our 168 are
    21 topics × 8, largely parametric families.
15. **Every generated answer carries its SymPy assert inline** (e.g.
    `assert s.simplify(s.diff(F,x)-f)==0` inside each generator): the proof travels
    with the family, and tests re-derive answers independently
    (`test_generate_*.py` recompute from the parameter, not from stored values).
16. **Deterministic bank serialization + SHA-256** (`export_preview.py`:
    `sort_keys=True, allow_nan=False`, prints `Preview SHA256`, test asserts
    `serialize() == serialize()`): the bank is a reproducible artifact; any change
    is a visible hash change. Our bank has no hash/reproducibility check.
17. **Preview vs release distinction**: `bank_preview.json` generated in CI and
    uploaded as the `verified-preview-bank` artifact; `public/data/README.md`
    refuses to call it published. Honest staging of content maturity.
18. **Sample components per domain component** (`generate_extended.py` partial
    fractions: 3 components — left of both poles, between poles, right — each with
    8 points): the ln|x| multi-component domain check is *data-driven per item*,
    exactly matching the spec contract. Our verifier handles abs-log, but sample
    points are not stored per component in the bank.
19. **Domain restrictions stated in the prompt** (`|x|<a` appended for trig-sub,
    `generate_all.py`): mathematically honest prompts.
20. **Answer-kind richness** (`answer-check.ts`): `scalar`, `scalar_or_dne`,
    `interval`, `converge_diverge`, `expression`, `antiderivative` — interval
    answers with open/closed endpoints and ±∞ handling, DNE answers for limits.
    Our checker covers numeric/mcq/expression/antiderivative only; no interval or
    DNE kind (both are real SUBÜ exam answer shapes: domain questions, limit DNE).
21. **Generator docstrings state maturity** ("First verified candidate family. Not a
    complete release bank."): nobody can mistake preview content for release content.

### C. Contracts / architecture
22. **Dual schema, two languages, one contract**: `bank.schema.json` (JSON Schema
    draft 2020-12) for Python + Zod `bank-schema.ts` for runtime, both `.strict()`
    / `additionalProperties: false`, both enforcing ≥120 items, topic enum,
    course↔topic prefix consistency (`.refine` in Zod, assert in `verify_bank.py`).
    Contract drift between factory and app is caught by `tests/contracts.test.ts` +
    `tests/test_contract.py`. We have Zod only, and our bank shape is looser
    (no strict mode, no min-count gate at runtime).
23. **Architecture on one screen** (`ARCHITECTURE.md`, 690 bytes): the whole pipeline
    in one paragraph, including the honesty clause "Numerical sampling is not proof
    of symbolic equivalence" and the non-goals list (no network/accounts/ads/
    analytics/CDN/dynamic execution/Python in APK). Ours is in SPEC.md but longer
    and less quotable.
24. **Pure logic modules, UI-thin**: `taktik.ts` (round state machine),
    `progression.ts` (persistence), `safe-math.ts`, `answer-check.ts` — all
    framework-free, all unit-tested without rendering. Our mode logic lives inside
    React components (`src/modes/*.tsx`), harder to test exhaustively.
25. **Deadline-based timer** (`taktik.ts`: `deadline = now + 20000`, `settle()`
    idempotent — `if (r.result !== null) return r`): no tick-counting drift, no
    double-scoring, timeout beats a late correct answer (tested at exactly
    19999/20000 ms). Our Storm timer should be audited against this.
26. **Hardened safe-math compiler** (`safe-math.ts`): length cap 512, AST node cap
    128, depth cap 24, function allowlist, arity checks, non-finite rejection,
    `Object.hasOwn` guard. A DoS/abuse boundary around mathjs parsing. Our verifier
    is fuzz-tested but has no complexity caps.
27. **Tolerance discipline** (`answer-check.ts`, schema): tolerance must be
    `0 < t ≤ 1e-5`, validated in schema, Zod, and checker; ≥8 distinct sample
    points required or the check refuses. Ours uses per-item tolerance 0.001 in
    places — 100× looser.
28. **Versioned, corruption-proof persistence** (`progression.ts`): Zod-validated
    `{version:1, best, sessions}`, corrupt/unknown-version/negative data silently
    resets to fresh, `save()` returns boolean and UI surfaces "Kayıt başarısız /
    تعذر الحفظ" (`role="alert"`). Our zustand persist has no schema validation or
    save-failure surfacing.
29. **Pinned everything**: exact versions in `package.json` (no `^`), pinned Python
    deps (`requirements.txt`: sympy==1.14.0…), pinned CI runner `ubuntu-24.04`
    (after a real Playwright/OS incident). Reproducible builds. Ours uses `^` ranges
    and `ubuntu-latest` — which already bit us (Node version, gradlew exec bit).
30. **`noUncheckedIndexedAccess: true`** in tsconfig — stricter than our strict mode.
31. **Haptics dependency declared** (`@capacitor/haptics`): tactile feedback planned
    as a first-class game-feel channel. We have sound + confetti, no haptics.
32. **Semantic color tokens** (`tailwind.config.cjs`: `arena`, `ink`, `trap` amber,
    `hit` green, `blunder` rose): colors named by game meaning (chess vocabulary:
    blunder!) — consistent feedback language across modes.
33. **Accessibility/testability hooks**: `aria-pressed` on language toggle,
    `role="status"`/`role="alert"`, `data-testid` on score/timer/methods/best —
    E2E tests query by role and testid, not fragile text. `min-height:44px` touch
    targets, `viewport-fit=cover`, `100dvh`, formula `direction:ltr` +
    `overflow-x:auto` inside RTL. Small, correct mobile details.
34. **KaTeX `trust:false`** explicitly (`main.tsx` Formula): XSS-safe rendering
    stated in code, not assumed.
35. **Storage/bank error states are designed UI** (loading, load-error, save-error,
    all bilingual) — failure is a screen, not a crash.

### D. Testing / QA / CI
36. **Playwright E2E in CI from day one** (`e2e/arena.spec.ts`): real browser, mobile
    viewport 360×800, plays a full 10-question session, reloads and asserts best
    score persisted, switches to Arabic and asserts `dir=rtl` + no horizontal
    overflow, screenshots as artifact. We have headless screenshots but no E2E
    gameplay tests in CI.
37. **Clock mocking for timer tests** (`page.clock.fastForward(21000)`): timeout path
    tested deterministically in the browser, no real waiting.
38. **QA incident log** (`QA_REPORT.md`): numbered incidents with CI run IDs, root
    cause, fix commit, and closure evidence — including the subtle one where a fix
    (src-only test filter) silently dropped 3 contract tests, caught and replaced
    with explicit exclusion. This is professional QA memory. Our QA_REPORT is a
    one-time audit, not a living incident log.
39. **PROGRESS tracker with acceptance criteria** (`PROGRESS.md`): phases with
    numbered acceptance items, each marked verified/partial/pending with evidence
    (test counts, CI IDs). Status is auditable, not vibes.
40. **CI least privilege + artifacts**: `permissions: contents: read`; uploads
    verified-preview-bank, browser-qa (always, even on failure), web-build.
    `if: always()` on QA artifacts means failures still produce evidence.
41. **Test-count honesty**: docs always cite exact counts per layer (37/79/2) and
    CI run IDs; "CI pending" stated when not yet run. Never claims unrun checks.
42. **Runner-isolation lesson encoded**: `vitest --exclude 'e2e/**'` in package.json
    so unit and browser runners can never discover each other's tests again.
43. **Contract tests on both sides** (`tests/test_contract.py` validates the schema
    itself with `Draft202012Validator.check_schema` and asserts topic count == 18;
    `tests/contracts.test.ts` asserts rejection of empty/incomplete banks).

### E. Docs / professionalism / naming
44. **Honest status everywhere**: README says not release-ready; FINAL_REPORT lists
    what remains outstanding; no inflated claims. (Same honesty standard we hold —
    they apply it to themselves in-repo.)
45. **Naming**: `math_factory` for the generator package, `arena` for the play
    surface, `trap/hit/blunder` color semantics, `eyebrow` UI label
    ("GELİŞTİRME ÖNİZLEMESİ / نسخة تجريبية" — the build labels itself a preview in
    the UI). App id `org.calcforge.app`.
46. **Small-file discipline**: largest source file is 5.9 KB (schema); logic modules
    0.7–2.7 KB. Everything readable in one sitting.

### Where we genuinely beat them (for balance)
- **Completeness**: 5 working modes vs their 1 partial mode; real APK built by CI
  (5.9 MB, delivered) vs no `android/` at all; 168 published verified problems vs
  414 *preview* records (of which 276 are grader variants of 138 base items, many
  parametric clones a=2..8).
- **Curriculum truth**: our 21 topics are the verified SUBÜ MAT111/MAT112 syllabus
  (no series, no polar, integrals only in Mat2). Their 18 topics include
  `m2_sequences_series`, `m2_power_taylor`, `m2_param_polar`, `m1_integrals_intro`
  — **not in his university's curriculum** (generic CalcForge spec topics).
- **Game feel/UX**: cosmic UI, framer-motion, confetti, procedural sound, thumb-zone
  keypad, typed answers, Elo bosses, SM-2 Nemesis, Ironman grading — none of which
  exists in 2-lesson beyond a method-choice list.
- **Verifier depth in play**: +C anti-cheat AST check and ln|x| domain handling are
  live in our game; theirs exists as library code not yet wired to any mode.
- **Content volume per topic**: 8/topic published vs their 7/topic preview families
  with heavier parameter-cloning.

---

## 3. Dimension-by-dimension comparison

| Dimension | 2-lesson | Math Universes | Edge |
|---|---|---|---|
| Pedagogy design | Method-recognition mechanic, rubric, hints, trap taxonomy, paired valid/flawed | Answer production, 5 modes, SM-2, Elo bosses | **Them** (data model) / Us (breadth) |
| Content depth | 138 base + 276 variants, parametric clones, wrong-curriculum topics | 168 published, SUBÜ-true topics | **Us** |
| Verification | Dual schema, deterministic hash, trap certification, tolerance ≤1e-5 | 2159 checks, 168/168 re-verified, fuzz tests | Tie, different strengths |
| Game mechanics | 1 timed mode, 10-Q sessions, streak/best | 5 modes, lives/combo/Elo/SM-2/Ironman | **Us**, clearly |
| UX/UI | Minimal arena, correct mobile details, a11y hooks | Rich cosmic UI, keypad, sound, motion | **Us** (feel) / Them (a11y details) |
| Architecture | Pure logic modules, strict contracts, pinned deps | Component-embedded logic, ^ ranges | **Them** |
| Testing/QA | E2E in CI, clock mocking, incident log, acceptance tracker | 99 Vitest + 177 pytest, screenshots, one-time QA | **Them** |
| Docs | ARCHITECTURE one-pager, PROGRESS, incident log, honest status | SPEC + FINAL + QA reports | **Them** (living docs) |
| CI/release | Least-privilege CI, artifacts, but **no APK** | CI builds real APK (after 2 fixes) | **Us** (shipped) / Them (hygiene) |
| Extensibility | Layered generators, stable IDs, mode_tags, elo | Monolithic gen_bank.py (1249 lines) | **Them** |
| Offline/mobile | Designed offline, haptics planned, no android/ yet | Zero permissions, APK on phone next | **Us** |

---

## 4. Improvement plan for Math Universes (prioritized, ideas only — no code copying)

Constraints respected throughout: offline, zero permissions, TR+AR, SUBÜ curriculum,
no GPL, no copied code (2-lesson has no license).

### P0 — high impact, low/medium effort
1. **Method-recognition round type** (from #1/#2). Add `methodOptions` +
   `correctMethod` (TR/AR) to bank items (generator-side, SymPy not needed — method
   is metadata), and a "Yöntemi seç" phase at the start of Storm rounds or as a
   Boss warm-up: 5 seconds to pick the technique, bonus points, then solve.
   Effort: bank schema + gen_bank metadata + one UI phase in `Storm.tsx`.
2. **Trap categories + misconception stats** (from #5). Add `trap.category` enum
   (`sign`, `missing_chain_factor`, `substitution_factor`, `extra_term`,
   `domain`, `constant`) + bilingual reason to bank; Grader feedback names the
   error; store per-category counters in zustand; Nemesis prioritizes categories
   the player falls for. Effort: schema + generator annotation + small UI.
3. **Paired valid/flawed Grader** (from #6/#7). Generate a correct-lines variant for
   each trap item; Grader sometimes shows a fully valid solution with a
   "all steps correct" option; extend `verify_bank.py` to certify trap lines are
   actually wrong (SymPy delta ≠ 0) and valid variants actually right.
4. **Hints + rubric in bank** (from #3/#4). Add `hintTr/Ar` (required, schema-gated)
   shown after first wrong attempt; `rubricSteps` for Boss Finisher partial credit.
5. **Playwright E2E in CI** (from #36/#37). Add `e2e/` with 3 specs: full Storm
   session, Arabic RTL + no-overflow at 360×800, timer timeout via clock mock;
   upload screenshots/report `if: always()`. We already have playwright-core.
6. **CI hygiene pack** (from #29/#40/#42): `permissions: contents: read`, pin
   `ubuntu-24.04`, pin Node 24 (already learned the hard way), upload QA artifacts
   on failure, exclude e2e from vitest.

### P1 — medium impact
7. **Dual contract**: publish `bank.schema.json` beside the Zod schema; pytest
   validates bank against JSON Schema; contract tests both sides; runtime bank
   parse `.strict()` with min-count gate (from #22/#43).
8. **Deterministic bank + hash**: sort_keys serialization, SHA-256 printed by
   verify step and stored in FINAL_REPORT; CI fails if bank changes without hash
   update (from #16).
9. **Answer kinds `interval` and `scalar_or_dne`** (from #20) for domain/limit
   topics; keypad gains interval/DNE input affordances.
10. **Safe-math complexity caps** (from #26): length/node/depth limits in
    `verifier.ts` before mathjs evaluation; adversarial tests for each cap.
11. **Persistence hardening** (from #28): Zod-validate persisted zustand state with
    version literal; corrupt state resets; save-failure toast bilingual.
12. **Deadline-timer audit** (from #25): refactor Storm/Boss timers to deadline +
    idempotent settle in a pure `src/lib/timer.ts` with boundary tests
    (19999/20000 ms style).
13. **Per-item Elo + mode_tags** (from #8/#9): replace/augment `difficulty` with
    `elo`; tag items per mode; Boss matchmaking uses item Elo.
14. **Haptics** (from #31): `@capacitor/haptics` (MIT) on correct/wrong/timeout —
    check it needs no Android permission (it uses VIBRATE on some setups — verify;
    if it adds a permission, make it optional or skip to keep zero-permission).

### P2 — polish / process
15. **Living docs**: `ARCHITECTURE.md` one-pager, `PROGRESS.md` acceptance tracker,
    QA incident log appended per CI failure (from #23/#38/#39).
16. **Diversity pass for bank v2** (from #14): new families per topic, not parameter
    clones; stable IDs preserved (from #13) — split `gen_bank.py` into layered
    family modules.
17. **Sample components in bank** (from #18): store per-component points for
    abs-log/domain items; verifier consumes them.
18. **A11y/testid sweep** (from #33): aria-pressed, role=status/alert, data-testid
    on score/timer/answers; semantic color tokens (trap/hit/blunder) in CSS.
19. **Pin dependency versions** (from #29) once the app stabilizes; add
    `noUncheckedIndexedAccess` (from #30) and fix fallout.
20. **Session framing** (from #10): optional 10-question "daily session" wrapper
    with summary + replay + best score across modes.

### What NOT to copy (brief cautions)
- Their topic list (series/Taylor/polar/integrals-in-Mat1) — wrong for SUBÜ.
- Parametric-clone inflation (a=2..8 same family) counted as content volume.
- Preview-bank-in-CI as a substitute for a published bank; fetch-at-runtime bank
  loading (`fetch('data/bank_preview.json')`) vs our bundled import (offline-safe).
- Single-file `main.tsx` UI, inline styles duplication (Tailwind + arena.css both
  styling body), unpinned `npm install` in CI (no lockfile committed — they have
  no `package-lock.json` in tree), tolerance 1e-5 everywhere may reject legitimate
  rounded answers in numeric mode — apply per-kind.
- No LICENSE: never copy their code or generated bank text; ideas only.

---

## 5. Executive summary

2-lesson is the same CalcForge idea built contract-first and left unfinished: one
timed mode, no APK, no published bank, wrong-curriculum topics — but with a
pedagogically richer data model (method recognition, rubric, hints, named trap
categories, paired valid/flawed grader variants with certified traps), stricter
contracts (dual schema, deterministic hashed bank, tolerance discipline, hardened
safe-math), and better QA process (Playwright E2E with clock mocking in CI, incident
log, acceptance tracker, pinned toolchain). Math Universes wins on completeness,
curriculum truth, game feel, and actually shipping. The highest-value steals are
the method-recognition mechanic, trap taxonomy with misconception stats, paired
valid/flawed Grader, hints/rubric in the bank, and E2E-in-CI — all implementable in
our stack without violating offline/zero-permission/TR+AR/SUBÜ constraints, as
ideas re-implemented in our own code (2-lesson has no license).
