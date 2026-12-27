# Math Universes v2.6 — Research B: Memorization + Understanding, and Summon Combat

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

> Status: research / design plan only. No code was changed for this document.
> Scope audited: `src/lib/lessons.ts` (77 lessons), `src/lib/rules.ts`
> (31 rules / 62 instances), `src/modes/Lessons.tsx`,
> `src/modes/Encounter.tsx`, `src/lib/encounters.ts`,
> `src/modes/ChainReaction.tsx`, `src/lib/chain.ts`,
> `src/lib/companions.ts`, `src/lib/world.ts`, `src/world/agents.ts`,
> `src/world/engine.ts`, `src/modes/World3D.tsx`, `src/lib/store.ts`,
> the problem bank (`src/data/bank_v1.json`, 189 problems), and SPEC.md laws.
>
> Owner laws respected throughout: production only, **no MCQ** in the
> memorization/understanding loop; accuracy and conditions intact;
> zero-knowledge entry; repetition until verified; TR + Fusha AR;
> KaTeX formulas; offline; child-simple surface; nothing final until the
> Galaxy M12 playtest says it grips.

---

## 0. Verdict in one page

Two gaps, one cure.

**Gap 1 — the game teaches *what*, almost never *why*.**
The memorization engine is genuinely strong: flash → produce tile by tile,
scaffold fading (recognition → completion → production → speed), due-first
directors, lookalike interleaving, condition tiles, and a verified-mastery
gate (≥3 spaced sessions + ≥3 mechanics + near-miss + condition). But the
explanation layer is one line deep everywhere:

- Each of the 31 rules has exactly one `whyTr`/`whyAr` line, and most of
  those lines **restate the rule** ("Üs öne iner, üs bir azalır" — the
  exponent comes down and decreases by one) or give a **mnemonic**
  ("narsist fonksiyon"), not a reason. Only a handful hint at a derivation
  (`tan = sin/cos`, `sqrt = x^(1/2)`, limit-exp = derivative definition).
- Each of the 77 lessons has a one-line "why this matters" plus 1–3 formula
  cards with one-line notes. The notes are often good (conditions are
  frequently stated), but there is no derivation sketch, no picture, no
  counterexample, no named misconception, and no check that the player
  understood anything. Cover-and-recite in the lesson sheet is unverified
  self-report.
- Encounters flash the answer's surface form and demand production. On
  failure they show the full answer — again the *what*, never the *why*.
  A wrong tile is counted, not diagnosed.
- The bank's `solutionSteps` / `hint` / trap explanations are templated
  ("İpucu: önce şu adımı düşünün — …", "Bu satır hatalıdır; doğru sonuç …")
  and the method phase is a 5-second MCQ. That is exam drilling, not
  understanding.
- The mastery gate can therefore be passed by pure pattern memory. A player
  can "master" the chain rule and still not know *why* the inner factor
  exists — which is exactly the knowledge that survives forgetting and
  transfers to unseen exam questions.

**Gap 2 — summoning is decoration; the hero's sword is the combat.**
Today the hero's melee (`engine.attack()`, 26 damage in an arc, 0.45 s
cooldown) is the only thing that reduces enemy HP. The partner skill
(`agents.partnerSkillFx`) deals **zero damage**: guard knocks back, sing
slows, scout/gather mark a decoy point, craft/cook do nothing in combat.
Summoning costs 1 charge and shows a companion that follows and reacts,
but no enemy requires a summon, no summon choice counters anything, and
correct production charges a utility button instead of powering an attack.
For a Palworld/Pokémon-shaped game, the creature grammar is present
(capsule, team of 3, jobs, bond, rarity, base work) but the creature
*combat* grammar (throw → it fights → you command its decisive skill →
switch to counter) is missing.

**The cure is the same mechanic seen from two sides:**

> **Correct production is the companion's attack. Understanding is what
> makes the attack strong, and the summon choice is what makes it land.**

Concretely for v2.6:

1. A **why-layer**: every rule and every lesson gets a structured why-card
   (intuition → derivation sketch → geometric meaning → condition rationale
   + counterexample → misconception + repair), in TR + Fusha AR, with KaTeX,
   verified like the bank is verified (KaTeX parse gate + SymPy step checks).
2. **Production-based understanding checks** (no MCQ): rebuild the
   derivation from tiles, produce the boundary condition, build the
   counterexample, repair the wrong line, produce the inverse, predict the
   sign/value then produce it, transfer to new numbers. These weave into
   teach → understand → produce → review without adding a lecture mode.
3. **Summon combat**: hero melee becomes interrupt/stagger/mark (it cannot
   finish shielded enemies); the summoned companion deals the decisive
   damage, and its damage is literally computed from the rule the player
   just produced (rule chips × family resonance × mastery × combo).
   Partner skills become finishers. Enemy archetypes and boss phases are
   designed so the *choice* of summon (family resonance × job counter) and
   mid-fight switching matter.

Everything below is the audit, the design, the content map for all
77 lessons + 31 rules, and a prioritized, file-level v2.6 slice.

---

## 1. Audit: where the WHY is missing

### 1.1 The teach flow as it exists today

There are four teach surfaces. None of them explains.

| Surface | What it does | What it never does |
|---|---|---|
| `Lessons.tsx` lesson sheet | One-line why-it-matters, 1–3 formula cards (KaTeX + one-line note), cover-and-recite toggle, mapped rule/problem ids listed as text, buttons into *general* Chain/Storm modes | No derivation, no picture, no example worked step by step, no misconception, no verified check; the mode buttons take no lesson focus, so "study this lesson" starts a general run |
| `Encounter.tsx` (16 encounter types) | Flash answer parts → disappear → produce full answer tile by tile; condition tile for some types/rules; creature staging (spider legs, asymptote distance…) | No why before, during, or after; failure shows the full answer only; wrong tiles are counted (`wrongAttempts`) but never diagnosed against the rule's misconception |
| `ChainReaction.tsx` | Scaffold 0→3 per rule, campfire teach beat, draft rotation, boss checklist, album | Campfire shows the one-line why + prompt, then tile production — the why is displayed, never used; scaffold 0 still shows a wrong answer to recognize against; `teachQuestion()` in `chain.ts` (pick the correct why among lookalike whys) is dead weight — an MCQ shape the UI no longer uses |
| Bank modes (Storm/Boss/Grader/Nemesis/Daily/ExamWave) | 189 problems with hint, solution steps, rubric, trap line; method-recognition MCQ (5 s); typed answers verified by `verifier.ts` | Steps/hints/trap explanations are templated, not explanatory; method phase trains recognition, which the owner's law excludes from memorization |

### 1.2 Quantified audit

- **Lessons:** 77 lessons, 173 formula cards (1–3 per lesson).
  Coverage derived from mappings: **6 full** (rules + problems),
  **39 partial**, **32 teach-only**. Only **22 of 31 rules** are mapped
  into lessons (the 9 integral rules are correctly gated behind Math 2);
  all **90 MAT111 bank problems** are mapped exactly once.
  So for 32 lessons the teach card is *all there is* — and the teach card
  is a summary, not a lesson.
- **Rules:** 31 rules, 62 instances, 6 families. Each rule carries:
  name (TR/AR), one-line why (TR/AR), chips, one misconception *category*
  (from a 6-value taxonomy: sign, missing_chain_factor,
  substitution_factor, extra_term, domain, constant), instances with
  tiles/distractors/wrong answers. The misconception is a label, not an
  explanation: nothing says what the wrong answer looks like, why it is
  tempting, or how to repair it.
- **Conditions:** condition tiles exist only for a subset
  (`CONDITION_BY_RULE` in `encounters.ts`: sqrt, reciprocal, tan, arcsin,
  trig-identity, ln, log-a, quotient, limit-sinx, plus `+C` rules), and
  only in encounter types with `conditionTile: true`. The *rationale* for
  the condition ("why must cos x ≠ 0?", "what breaks at x = 0?") is
  nowhere.
- **Mastery gate** (`chain.ts:isMastered`): ≥3 correct sessions,
  scaffold ≥2, ≥3 mechanics, near-miss passed, condition passed.
  Strong on retention, silent on understanding. `masteryFraction`
  (album %) likewise has no understanding component.
- **Progress display** (`lessons.ts:lessonProgress`): rule mastery if
  mapped, else shared topic accuracy, else "not started". A teach-only
  lesson can never move off 0% by studying it, because studying it
  records nothing.

### 1.3 The one-line whys, classified

Reading all 31 `whyTr` lines, they fall into four kinds:

1. **Restatement** (the rule said again in words): power, sum-multiple,
   product, quotient, chain, int-power, int-cos, ftc. These help recall
   the *form*; they cannot rebuild the rule if forgotten, and they cannot
   detect a wrong variant.
2. **Mnemonic / nickname**: exp ("narsist fonksiyon"), cos
   ("ko-fonksiyonlar eksi işaretlidir"). Memorable, but a mnemonic is a
   hook, not a reason — and "co-functions are negative" is itself a
   pattern that needs the unit circle to mean anything.
3. **Derivation hint** (the good seeds): sqrt (root = ½ power),
   reciprocal (1/x = x⁻¹), tan (sin/cos + quotient), trig-identity
   (unit circle), a-to-x (ln of base appears), log-a (change of base),
   limit-sinx (squeeze, radians), limit-exp (derivative definition),
   int-substitution (inner derivative present), int-parts (formula).
   These point at a *because*. They are one step of a 3-step derivation,
   with the other steps missing.
4. **Condition statement**: arcsin (domain), lhopital (only 0/0 or ∞/∞),
   int-reciprocal (|x| required), improper-p (p > 1). Correct and
   important, but stated as law, not explained: why does L'Hôpital fail
   without the indeterminate form? Why does ∫1/x need |x| while d/dx ln x
   needs x > 0?

Lesson whys have the parallel problem: they answer "why does this lesson
matter for the exam" ("Diskriminant kök sayısını söyler") rather than
"why is this true". Formula notes are the best current content — many
state conditions precisely (e.g. 2.7 ln|x|, 3.3 radians, 1.4 conditional
simplification x ≠ 1) — but a note is still an assertion. Nothing in the
game ever shows a claim *becoming* true.

### 1.4 What understanding would add (and memorization cannot)

- **Rebuildability.** If the formula is forgotten in the exam, a derivation
  sketch (3 steps) regenerates it. Pattern memory has no fallback.
- **Transfer.** Exam questions compose rules (chain inside product inside
  limit). Knowing *why* the inner factor exists is what lets a player
  recognize it inside a new costume.
- **Error detection.** The misconception taxonomy already names the six
  ways answers go wrong. Understanding content turns each label into a
  visible trap with a repair — which is also better game content
  (error-hunting elites, echo-mimic, mimic chest already stage this).
- **Condition discipline.** Most lost exam points are condition points
  (+C, |x|, domain, 0/0 check). A condition with a counterexample
  ("here is the exact x where it breaks") sticks; a condition as a
  footnote does not.
- **Honest mastery.** The owner's bar is "repetition until verified
  memorized". Adding one understanding check kind to the verified record
  makes "verified" mean *memorized and understood*, without weakening the
  existing gate.

Learning-science grounding (brief, since the repo already follows it):
retrieval practice + spacing are the backbone (already built);
worked examples help novices and must **fade** as expertise grows
(expertise reversal) — so why-cards must be full at first contact and
shrink to a ribbon, then to on-failure only; self-explanation and
comparing lookalike methods build conceptual knowledge — so checks ask
the player to *produce* the missing reason/step, not pick it;
interleaving forces method selection — already done via lookalikes, and
understanding checks should interleave the same way. The design below is
those four findings translated into this game's grammar, not a lecture
mode bolted on.

### 1.5 Summon/combat audit (current state)

- **Species = families.** 6 species (`world.ts:CREATURES`), one per rule
  family, each with a fixed job: ember-cub/power/gather,
  wave-serpent/trig/scout, crystal-owl/explog/sing,
  forge-boar/structure/craft, mist-lynx/limit/guard,
  amber-turtle/integral/cook. Plus 2 wild starters (blob/gather,
  mushnub/sing) and hybrid fusions (dual-family). Capture/evolution is
  driven by family mastery progress; vitality decays gently when reviews
  are overdue and recovers on review. This is a good Palworld-shaped
  roster — it just doesn't fight.
- **Partner state** (`companions.ts`): team of 3, one active, one
  summoned; charge 0–9, +1 per correct production, summon costs 1,
  partner skill costs 3, recall free, bond 0–100 (feeding + production),
  rarity/personality derived deterministically. The economy already
  obeys the law "charge only from correct production".
- **Partner skill today:** utility only (mark nearest event/sparkle,
  shield next ambush, extra flash round, open build menu, show reviews)
  plus zero-damage combat CC (knockback / slow / decoy). Craft and cook
  have no combat effect at all.
- **Enemies today:** 12 agent kinds with HP/speed/damage/vision and
  behaviour trees (brute, stalker, thief, splitter, shielded, mirror,
  horror, minion, echo-mimic, asymptote-stalker, denominator-spider,
  derivative-hound). They are well-staged misconceptions. But they die
  to hero melee (26 dmg; a brute at 90 HP is 4 swings), and their
  math identity (which rule counters them) is only expressed in the
  encounter overlay, not in the field fight.
- **Bosses today:** topic bosses in `Boss.tsx` are bank-problem HP bars
  (MCQ first, typed finisher); Chain boss is composite rule phases;
  Final War / exam waves are production problem sets. No boss requires
  a summon, a switch, or a partner skill.

Conclusion: v2.6 does not need new creatures, new currency, or new
enemies. It needs (a) damage to move from hero sword to companion,
(b) production to be the damage formula, (c) choice/switching to matter,
and (d) the why-layer to feed both learning and combat power.

---

## 2. Design laws for v2.6 (inherited + new)

Inherited, non-negotiable:

1. No MCQ in memorization/understanding. Every check is production:
   assemble tiles in exact order, type an expression the verifier checks,
   or build a counterexample/condition from tiles.
2. Accuracy: every formula, derivation step, condition, and
   counterexample is machine-verified before it ships (KaTeX parse +
   SymPy), exactly like rules and bank today.
3. Zero-knowledge entry: teach before demand; first contact is gentle;
   failure is recoverable, never debt, never shame, no streak punishment,
   no energy timers, no paid anything.
4. TR + Fusha AR for every player-facing string; formulas KaTeX, LTR,
   bidi-isolated; Arabic math terms follow the existing glossary style
   (جيب، جيب تمام، مشتقة، نهاية، مجال…).
5. Offline, zero permissions, M12 budget: no new heavy assets required
   for this slice; visuals are drawn (canvas/SVG/CSS) or reuse GLBs.
6. Tokens/XP/materials/charge only from correct production. Understanding
   checks are production, so they may mint — recognition never does.

New for v2.6:

7. **Why before form, once; form before why, after.** First contact with a
   rule/lesson: intuition + derivation, then production. Every later
   contact: production first, why only on lapse, near-miss, or a spaced
   understanding duel. (Fading worked examples; desirable difficulty.)
8. **The companion deals the decisive damage; production is its power.**
   Hero melee interrupts and marks; it cannot finish a shielded enemy.
   No production → no kill. No summon → no finish. Retreat always works.
9. **Choice is readable, not a hidden chart.** Summon counters are shown
   in child-simple language before the fight (family resonance + job
   counter), scouted by the scout companion, and never teach false math:
   resonance is labelled as game resonance; the math truth is the rule
   the player produces.
10. **Understanding is recorded, not assumed.** Passing an understanding
    check is a distinct, spaced, per-rule/per-lesson record. It feeds
    summon power in v2.6 and is proposed as a mastery-gate component in
    v2.7 (never retroactively un-mastering anyone).

---

## 3. The why-layer: content design

### 3.1 The five-layer why-card

Every rule and every lesson gets a why-card with five layers. A card is
complete only when all five exist in both languages. Each layer is short:
the whole card must be readable in 20–40 seconds on a phone, and each
layer must survive being shown alone (ribbon, failure repair, bark).

| # | Layer | Question it answers | Form | Budget |
|---|---|---|---|---|
| 1 | **Intuition** | What is happening, in one picture or sentence? | One sentence + one visual spec (drawn, animated if cheap) | ≤ 25 words / language |
| 2 | **Derivation sketch** | How does the formula become true? | 2–4 steps, each: KaTeX line + one-line "because" | ≤ 4 steps |
| 3 | **Geometric / physical meaning** | What does it look like / measure? | One sentence tied to the visual (slope, area, rate, approach…) | ≤ 25 words |
| 4 | **Condition + counterexample** | When does it hold, and what breaks outside? | Condition in KaTeX + rationale + one concrete breaking example | 1 condition, 1 counterexample |
| 5 | **Misconception + repair** | What wrong answer is tempting, why, and how is it fixed? | Wrong form (KaTeX) + why tempting + repair line | 1 trap per card |

Plus two small fields that make the card game-usable:

- **Rebuild path**: the 3-word route to regenerate the formula if
  forgotten (e.g. chain: "dış → iç → çarp" / "الخارج ثم الداخل ثم الجداء").
  This is what the companion barks and what the failure screen shows.
- **Exam cue**: how to recognize this rule inside a dressed-up question
  ("içinde fonksiyon olan fonksiyon görürsen…" / "إذا رأيت دالة داخل دالة…").

Worked example — rule `chain` (full card, both languages):

- Intuition TR: "İç fonksiyon hızı değiştirir; dış fonksiyon o hızla
  çalışır. Toplam hız, iki hızın çarpımıdır."
  AR: "الدالة الداخلية تغير السرعة، والدالة الخارجية تعمل بتلك السرعة،
  فالسرعة الكلية جداء السرعتين."
- Derivation: `y = f(g(x))`, set `u = g(x)` →
  `dy/dx = (dy/du)·(du/dx)` → `= f'(g(x))·g'(x)`.
  Because-lines: "u ara değişkendir" / "u متغير وسيط" ·
  "değişim oranları çarpılır" / "معدلات التغير تتضاعف" ·
  "iç çarpan g'(x) bu yüzden zorunludur" / "لذلك عامل الداخل لازم".
- Geometry: "İki dişli çark: iç çark 3 kat hızlı dönerse dış çark da
  3 kat hızlı döner." / "ترسان: إذا دار الداخلي أسرع بثلاث مرات دار
  الخارجي أسرع بثلاث مرات أيضا."
- Condition: `g` türevlenebilir `x`'te, `f` türevlenebilir `g(x)`'te.
  Counterexample: `d/dx |x|` at `x = 0` — inner corner, no derivative;
  the formula has nothing to multiply.
- Misconception: `d/dx sin(3x) = cos(3x)` (missing_chain_factor).
  Tempting because the outer derivative "looks complete". Repair:
  "İçeride 3x var; hız 3 kat, çarpan 3 yazılır: 3cos(3x)."
- Rebuild: "dış → iç → çarp". Exam cue: "fonksiyon içinde fonksiyon".

Worked example — rule `lhopital` (condition-led card):

- Intuition: "İki büyüklük de sıfıra (ya da sonsuza) gidiyorsa, yarışı
  hızları belirler: türevlerin oranı."
- Derivation sketch: near `a`, `f(x) ≈ f'(a)(x−a)`, `g(x) ≈ g'(a)(x−a)`
  (both zero at `a`) → ratio `≈ f'(a)/g'(a)` → limit of `f'/g'`.
  (Honest sketch, labelled as sketch; the rigorous proof is Cauchy MVT,
  named but not faked.)
- Geometry: two curves leaving the same point; the ratio of heights is
  the ratio of slopes.
- Condition: only `0/0` or `∞/∞`, `g' ≠ 0` near `a`, limit of `f'/g'`
  exists. Counterexample: `lim_{x→0} (x+1)/(x+2) = 1/2`, but blindly
  differentiating gives `1/1 = 1` — wrong, because it was never
  indeterminate. This counterexample is the single most valuable line
  on the card.
- Misconception: applying it to any fraction (domain category).
  Repair: "Önce belirsizliği kontrol et; yoksa kural yok."

Worked example — rule `int-reciprocal` (inverse-led card):

- Intuition: "1/x'in alanı logaritmadır; kuvvet kuralının boşluğu
  (üs −1) tam buradadır."
- Derivation: power rule would give `x^0/0` — division by zero, so the
  family has a hole; `d/dx ln|x| = 1/x` fills it (check by
  differentiating, both sides of 0).
- Geometry: area under `1/x` grows by equal amounts when x multiplies
  by equal factors — that is what a logarithm is.
- Condition: `ln|x| + C`, `x ≠ 0`; bare `ln x` is undefined for `x < 0`
  while `1/x` is perfectly defined there. Counterexample: `x = −2`.
- Misconception: `∫1/x dx = ln x + C` (domain) or forgetting `+C`
  (constant). Repair: "Mutlak değer ve +C birlikte yazılır."

### 3.2 Content tiers (so "all 77 + 31" is shippable)

Writing five deep layers × 108 cards at full quality in one version is
how quality dies. Three tiers, with completeness defined per tier:

- **Why-lite (all 77 lessons + all 31 rules, v2.6 mandatory):**
  intuition (1 sentence), condition + counterexample, misconception +
  repair, rebuild path, exam cue, and one understanding check.
  Derivation may be 2 steps. This tier alone closes the audit gap:
  every card explains, conditions, and traps.
- **Why-deep (31 rules + 24 flagship lessons):** full 3–4 step
  derivation, animated/drawn visual, second check kind (transfer or
  inverse). Flagship lessons are the exam spine: 2.4.4, 2.5.3, 2.6, 2.7,
  2.8, 3.1, 3.3, 4.1, 5.1, 5.2, 5.3.2, 5.3.3, 5.3.4, 5.3.5, 5.4, 6.1, 6.2,
  6.3, 6.4, 6.4.5, 6.5, 6.6, 7.0, 7.1.
- **Why-master (boss/gate content, v2.7):** proof sketch with named
  theorem, inverse/rebuild duel, error-hunt variant. For district
  bosses, Final War, and the sea gate.

Rollout order inside v2.6: rules first (they power combat), then
flagship lessons, then remaining lessons chapter by chapter
(5 → 3 → 6 → 2 → 4 → 7 → 1), because derivative/limit/application
chapters carry the final. Chapter 1–2 why-lite can be thinner on
derivation (definitions) and thicker on counterexample/misconception,
which is where preliminaries actually fail students.

### 3.3 Visuals: drawn, parametric, honest

No new GLB assets. Each why-card names a **visual kind** with parameters;
the UI draws it with SVG/canvas (crisp, tiny, offline, themeable):

`unit-circle` (sin/cos, identity, arcsin/arctan ranges) ·
`tangent-secant` (derivative definition, MVT, L'Hôpital slopes) ·
`slope-field-strip` (sign of f′, increasing/decreasing) ·
`area-rectangles` (integral as accumulation, FTC, improper tail) ·
`area-product` (product rule rectangle: `d(uv) = u dv + v du` as two
strips — the single best picture in calculus teaching) ·
`gear-ratio` (chain rule speeds) · `mirror-line` (inverse functions,
exp/log reflection) · `approach-arrows` (limits, one-sided, asymptote) ·
`zoom-corner` (|x| corner, continuity vs differentiability) ·
`compound-steps` (e limit, discrete → continuous) ·
`sign-table` (inequalities, extrema) · `graph-transform`
(shifts/scales) · `domain-bar` (intervals, conditions on a number line).

Rules for visuals: the picture must be *the same claim* as the formula
(dual coding, not decoration); animation, if any, is one parameter
sweeping (h → 0, angle rotating, rectangles refining) with a scrub or
auto-play ≤ 3 s; every visual has a text equivalent (the intuition
sentence) so nothing is picture-only. If a visual kind cannot be drawn
honestly for a card, the card ships without it rather than with a
misleading one — the schema makes `visual` optional, the QA checklist
makes "wrong picture" a blocking defect.

### 3.4 Data schema

New data file + loader, mirroring the bank pattern
(`src/data/bank_v1.json` + Zod in `types.ts` + `tools/verify_bank.py`):

- `src/data/why_v1.json` — authored content, deterministic serialization.
- `src/lib/why.ts` — Zod schema, parse, lookup maps
  (`RULE_WHY_BY_ID`, `LESSON_WHY_BY_ID`), tier/coverage derivation
  (like `coverageOf` in lessons: derived, never hand-claimed).
- `tools/verify_why.py` — SymPy + structural verification (see §3.5).

Schema sketch (TypeScript shape; Zod strict objects, unknown keys fail):

```ts
type Localized = { tr: string; ar: string };        // Fusha AR, length-capped
type TexLine   = { tex: string; because: Localized };

interface WhyCard {
  id: string;                    // rule id or lesson id ('chain', '5.3.3')
  kind: 'rule' | 'lesson';
  tier: 'lite' | 'deep' | 'master';
  intuition: Localized;
  derivation: TexLine[];         // 2..4 steps, each machine-checked
  geometry: Localized;
  visual?: { kind: VisualKind; params?: Record<string, number|string> };
  condition: {
    tex: string;                 // e.g. 'x\\ne 0', '\\cos x\\ne 0'
    rationale: Localized;        // why the condition exists
    counterexample: { tex: string; breaks: Localized };
  };
  misconception: {
    category: TrapCategory;      // reuse existing taxonomy
    wrongTex: string;            // the tempting wrong form
    tempting: Localized;         // why it looks right
    repairTex: string;           // corrected form
    repair: Localized;
  };
  rebuild: Localized;            // 3-word regeneration route
  examCue: Localized;            // recognition cue in exam costume
  checks: UnderstandingCheck[];  // 1 (lite) .. 3 (deep/master)
  verify: VerifySpec[];          // machine-checkable claims (see §3.5)
}

interface UnderstandingCheck {
  id: string;                    // 'chain-rebuild-1'
  kind: CheckKind;               // taxonomy in §4.1
  prompt: Localized;
  promptTex?: string;
  // Production payload — exactly one of:
  tiles?: { parts: string[]; distractors: string[] };   // exact-order assembly
  typed?: { check: Check; /* reuse bank CheckSchema */ };
  conditionTile?: string;        // must be produced, like encounters
  scaffold: 0 | 1 | 2;           // faded start level for this check
}
```

Design decisions baked into the schema:

- **Content is data, not code.** 108 cards × 2 languages in TypeScript
  would bloat `lessons.ts`/`rules.ts` and block Python verification.
  JSON + Zod + SymPy mirrors the proven bank pipeline.
- **Every claim carries its own verification spec.** A derivation step
  is not trusted because it reads well; it declares how to check it.
- **Length caps in schema** (intuition ≤ 160 chars/language, because
  ≤ 120, etc.) so cards stay phone-readable and translation stays Fusha
  and plain. Caps are enforced by Zod, not by reviewer vigilance.
- **No MCQ shape exists in the schema.** There is no `choices` field to
  misuse later. Tile checks reuse the encounter production contract
  (exact sequence, distractors are near-misses, order matters).
- **Tier is derived-checked:** a card claiming `deep` must have ≥3
  derivation steps, a visual, and ≥2 check kinds, or verification fails.

Player progress (save schema, defaulted so old saves parse):

```ts
understanding: Record<string, {   // key: rule id or lesson id
  seen: number;                   // why-card views (first-contact teach)
  checksPassed: string[];         // check kinds passed (distinct)
  correctSessions: string[];      // spaced sessions with a passed check
  lapses: number;
  lastAt: number;
}>
```

Derived states: `introduced` (seen ≥1), `understood` (≥2 check kinds
passed in ≥2 sessions — deliberately parallel to, but lighter than,
the mastery gate), `whyMastered` (master tier, v2.7). Understanding
never decays into punishment: lapses reschedule the check sooner and
make the companion bark the rebuild path; nothing is taken away.

### 3.5 Content generation + verification method (all 77 + 31)

Authoring 108 bilingual cards is a pipeline, not a writing sprint.
The pipeline reuses the repo's existing accuracy machinery:

1. **Seed from what exists.** Lesson why + formula notes + rule why +
   misconception category + condition tiles are extracted per card as
   the draft skeleton. Nothing already correct is rewritten for style.
2. **Draft per chapter/family** (human or LLM-assisted, same standard):
   fill the five layers using Appendix A (31 rules) and Appendix B
   (77 lessons) as the content map — each appendix row already names
   the intuition, derivation route, condition, trap, visual, and check
   kind, so drafting is expansion, not invention.
3. **Machine verification** (`tools/verify_why.py`, CI gate like
   `verify_rules.py` / `verify_bank.py`):
   - Schema + completeness: every rule id and lesson id has exactly one
     card; tier requirements met; TR and AR both present, length caps,
     no placeholder text, no Latin-script leakage in AR fields except
     math symbols.
   - KaTeX parse gate: every `tex`/`wrongTex`/`repairTex`/tile parses
     with `throwOnError` (same test pattern as `lessons.test.ts`).
   - SymPy step checks per `verify` spec: `identity` (simplify to 0),
     `diff` (differentiate and compare), `int` (differentiate the
     claimed antiderivative), `limit` (evaluate), `counterexample`
     (evaluate both sides at the breaking point and assert they differ
     or one is undefined), `condition` (assert the condition is exactly
     where the expression is defined, by sampling inside/outside).
     Steps that are definitions or named theorems are marked
     `definition`/`theorem` with the theorem named in both languages —
     the verifier asserts the marker exists; it never pretends to have
     proved a theorem.
   - Wrong-form check: `wrongTex` must actually be wrong (SymPy:
     not identically equal to `repairTex`), and `repairTex` must be
     right. A misconception card whose "wrong" form is accidentally
     correct is a blocking defect — this is the highest-risk content
     error and it is fully machine-checkable.
   - Check solvability: tile parts join to the stated answer; typed
     checks pass `verifier.ts` contracts; distractors are not equal to
     any part (no ambiguous tile).
   - No-MCQ lint: schema has no choices; additionally grep content for
     option-list shapes.
4. **Adversarial review pass** (separate from drafting): for each card,
   try to break it — find an x where the intuition misleads, a condition
   that is sufficient but stated as necessary, a derivation step that
   smuggles the conclusion, an Arabic term that is dialect or wrong
   (e.g. قاطع التمام vs the course's usage), a visual that implies a
   false claim. Findings fix the card or downgrade its tier.
5. **Owner spot-check:** flagship deep cards (chain, product, lhopital,
   int-reciprocal, 5.1, 3.3, 6.4.5) are shown in-game first; his verdict
   on tone/depth calibrates the rest. Nothing is called final before
   the M12 playtest, per standing law.
6. **Coverage honesty:** `whyCoverageStats()` derives lite/deep counts
   from data, shown in the Lessons header like existing coverage chips.
   A card that fails verification does not ship half-hidden; the build
   fails.

Bundle-size note: 108 cards × ~1.5 KB bilingual ≈ 160 KB JSON before
gzip — acceptable offline, and it can lazy-load with the Lessons screen
if the title-screen budget needs it. Measure, don't guess (QA gate).

---

## 4. Understanding checks: production, never MCQ

### 4.1 Check taxonomy (8 kinds)

Each kind produces something checkable. Tile kinds reuse the encounter
bank UI; typed kinds reuse `ProblemView`'s verifier + keypad.

| Kind | Player produces | Example | What it proves |
|---|---|---|---|
| `rebuild-derivation` | Derivation steps in exact order from tiles (+ near-miss step distractors) | chain: `u=g(x)` → `dy/du·du/dx` → `f'(g(x))g'(x)` | Can regenerate the rule |
| `boundary-produce` | The condition tile(s) for a given instance | `d/dx arcsin x` → produce `-1<x<1`; `∫1/x` → produce `ln\|x\|`, `+C` | Condition discipline |
| `counterexample-build` | A concrete breaking value/form from tiles or typed | "L'Hôpital'e uymayan kesri kur" → build `(x+1)/(x+2)` at `x→0` | Knows where it fails |
| `error-repair` | Replacement tile(s) fixing a wrong worked line | `d/dx sin(3x)=cos(3x)` → insert tile `3` | Misconception immunity |
| `inverse-produce` | The reverse operation's result | Given `∫… = sin(x²)+C`, produce the integrand `2x cos(x²)` | Bidirectional understanding |
| `predict-produce` | Sign/value prediction produced as tile, then full answer | "`f'` işareti?" produce `−`, then produce `f'` | Geometric/qualitative grasp |
| `transfer-instance` | Typed answer to a new-numbers instance (verifier-checked) | chain with `sin(5x)`, product with new pair | Transfer, not pattern match |
| `teach-back` | Explanation assembled from reason tiles in order | "İç çarpan neden var?" → `iç hız` + `dış hız` + `çarpılır` | Can explain (Feynman beat) |

Anti-MCQ guardrails: tile banks always contain near-miss distractors
from the misconception (so assembly is discrimination + production,
exactly like encounters); exact-order checking; no "pick the correct
explanation" anywhere — `teach-back` assembles the explanation, it does
not select it. The dead `teachQuestion()` MCQ shape in `chain.ts`
should be deleted in v2.6 so the codebase contains no MCQ teach path
to regress into (bank MCQ modes remain exam drilling, clearly separate;
see §4.4).

Scaffold fading per check kind, mirroring rule scaffold: first time,
derivation steps are shown and the last step is produced (faded worked
example, backward fading); second time, middle step missing; later,
full rebuild from tiles; mastered, timed transfer. Failure shows the
repair layer and reschedules — it never blocks the run.

### 4.2 The woven loop: teach → understand → produce → review

The loop is woven into existing surfaces; there is no new "study mode"
to avoid. Time budgets are design targets for QA, not timers on the
player.

**First contact with a rule** (new rule in Chain/encounter/city):
1. **See it** (≤ 15 s): why-card intuition + visual + derivation steps
   appear as a "scroll" the mayor/companion presents. Skippable after
   3 s, never skippable the first time before the visual plays — but
   also never longer than 15 s. Child-simple headline, depth below.
2. **Build it** (≤ 20 s): one faded understanding check
   (`rebuild-derivation` last-step, or `error-repair`).
3. **Use it**: the existing flash → produce encounter, unchanged.
   Success mints as today, plus records `introduced` + check result.

**Returning contact** (rule already introduced):
- Production first (flash → produce), why hidden. This is the desirable
  difficulty: retrieval before re-teaching.
- On lapse or near-miss tile: **just-in-time repair** — the
  misconception layer for *that* error appears (wrong form vs repair,
  one line each), then one `error-repair` check, then the rule is
  rescheduled soon (existing lapse behaviour). Failure becomes the
  teachable moment instead of a red flash.
- On success streaks: every Nth success (director-tuned, ~1 in 5, and
  always when a check kind is due spaced) an **understanding duel**:
  one check kind not yet passed for that rule, staged as the companion
  asking / the sage challenging / the mimic daring. Passing it is what
  charges the partner skill bonus (§5.4) — understanding literally
  powers the finisher.

**Lesson sheet** (redesigned sections, same screen):
`Why it matters` (existing) → `Why it is true` (intuition + visual +
derivation) → `When it breaks` (condition + counterexample) →
`The trap` (misconception + repair) → `Formulas` (existing cover-recite,
now *after* understanding) → `Prove it` (the lesson's check, playable
in-sheet) → focused practice buttons that finally pass a focus
parameter (lesson ruleIds/problemIds) into Chain/Storm/Encounter
instead of starting general runs. Progress chip gains an
understanding state (introduced / understood) beside coverage.

**Campfire** (Chain between waves): upgrades from "show why + produce"
to a rotating beat: rebuild-derivation, error-repair, or teach-back for
a due rule. It already grants a shield; keep that, add understanding
record. Campfire remains non-minting for materials (existing
`isProductionEvent` law) but may charge partner skill — see §5.4 for
the economy decision.

**Review** (due queue / forgetting field / companion journal): due
rules surface with their rebuild path as the bark; overdue rules stage
an understanding duel before the fog thickens further. The journal
gains a "why" stamp per family: rules understood / rules memorized,
shown separately so the player sees both kinds of progress honestly.

**Boss / gate**: pre-boss checklist (existing `BOSS_CHECKLIST`) becomes
produced, not tapped: each checklist item is a `boundary-produce`
micro-check for the boss's family. District boss phases (§5.6) include
one understanding phase. Final War stones require understood status in
the relevant family — proposed for v2.7 gate integration, staged in
v2.6 as power bonus only.

### 4.3 Why this does not slow the fun

- First-contact teach is capped (~35 s worst case, once per rule,
  31 rules ≈ 18 minutes spread across the whole game) and replaces
  today's unguided first failures, which cost more time.
- Returning play is *faster* than today in one respect: failure repair
  is one card + one check instead of repeated blind retries.
- Understanding duels replace some repetition volume: a passed duel is
  stronger evidence than another identical flash-produce, so the
  director can space the rule further (successive relearning with
  varied retrieval). Total productions to mastery should stay flat or
  drop; QA must measure productions-to-mastered before/after on a
  scripted learner profile and report honestly.
- Every why surface is diegetic: mayor scroll, companion question,
  sage challenge, mimic trap, campfire story. No textbook screens.
  The lesson sheet is the only "reading" surface and it is opt-in.

### 4.4 Boundary with bank MCQ modes

Storm/Boss method phase and bank MCQ items are exam-format drilling.
The owner's no-MCQ law governs memorization; v2.6 does not need to
delete exam drilling, but it must not let MCQ evidence mint
understanding, charge, or mastery. Concretely: method-phase success
never records understanding; bank solution steps gain a "why" link to
the mapped lesson/rule card (one tap from feedback to why-card) instead
of templated explanation growth. Long-term (v2.7 candidate): convert
method phase to `predict-produce` (produce the method's first step
tile) and retire MCQ from Boss warm-up. Flagged as owner decision,
not silently done.

---

## 5. Summon combat: the companion is the weapon

### 5.1 Grammar translation (Palworld / Pokémon → Math Universes)

| Grammar element | Palworld / Pokémon | Math Universes v2.6 |
|---|---|---|
| Throw to summon | Sphere throw, creature appears and fights autonomously | Existing capsule throw (`throwRelease`) + companion engages nearest marked enemy |
| Active skills | Creature's own moves on cooldown, auto or commanded | Family active skill auto-fires light hits; player production triggers heavy hits |
| Partner skill | Species-unique triggered ability, decisive | Job partner skill = finisher, charged by production, powered by understanding |
| Type matchup | Element chart, super-effective ×2 | Family resonance (same-family companion vs enemy shield) + job counter vs enemy behaviour — readable, scouted, never fake math |
| Switching | Switch to counter, costs tempo | Switch companion mid-fight: costs 1 charge or a tempo window; boss phases force it |
| Team building | Coverage across 6 slots | Team of 3 coverage across families/jobs; pre-boss scout report |
| Weaken → capture | Lower HP, throw sphere | v2.7: weaken with companion, produce its rule to capture |
| Base work | Pals work at stations | Existing work stations unchanged; combat is the field job |
| Fainting | Creature faints, switch or heal | Companion faints → capsule rest, no permadeath, no bond loss |
| Bond / rarity | Affection, shiny, IVs | Existing bond/rarity/personality feed small combat bonuses, never gate learning |

The crucial translation: in Palworld the player's gun is weak and the
Pal is strong; in Pokémon the trainer never attacks. Math Universes
today has it backwards (hero sword strong, companion decorative).
v2.6 flips it: **the hero is the trainer**. Hero verbs become move,
dodge, mark, interrupt, throw, switch, and — the trainer's real
weapon — produce the rule that powers the companion's strike.

### 5.2 Core combat loop (field skirmish)

1. **Telegraph.** Enemy pack is visible before aggro (existing alert
   system). Each enemy shows a shield icon = its family and a behaviour
   icon = its kind. Scout companion (or scout partner skill) reveals
   the recommended counter in plain language: "Kalkan: trigonometri.
   Dalga Yılanı güçlü vurur. Tazı hızlı: Koruyucu durdurur."
2. **Summon choice.** Player throws a capsule (existing UI/team).
   Choice matters on two axes (§5.3). Summoning the "wrong" companion
   is never a hard fail — damage is reduced, partner skill may whiff
   its counter bonus — but the right choice is visibly faster.
3. **Companion engages.** Summoned companion moves to the marked enemy
   and auto-attacks light hits on a cooldown (chip damage, stagger
   build-up). It does not kill shielded enemies alone; it holds them,
   exactly like a Pal holding aggro while the player acts.
4. **Production = heavy attack.** A production prompt opens in a
   slow-motion bubble (world slows, does not freeze, for field trash;
   full overlay freeze remains for elite/boss/duel encounters):
   flash parts → assemble tiles. **Each correct tile** = companion
   combo hit (small damage + stagger + charge tick). **Full correct
   production** = heavy strike: damage formula in §5.4, shield break
   progress, partner charge +1. Wrong tile = combo resets, enemy
   shakes off stagger; no HP punishment to the player beyond the
   enemy's normal attacks, which dodge/guard already handle.
5. **Partner skill finisher.** At 3 charge, player triggers the job
   partner skill (§5.5): decisive effect, ideally timed to a shield
   break or boss phase. Understanding-duel passes refund/bonus charge,
   tying §4 into combat power.
6. **Switch / recall / retreat.** Recall free (existing law). Switch
   to another team member costs 1 charge (or is free during a shield
   break — rewarding the break with a free counter-switch is a clean
   Pokémon-tempo beat). Retreat always works; enemies leash home
   (existing behaviour); stolen-pool stakes apply only to encounter
   overlays as today, not to field skirmishes.

Hero melee rework: damage 26 → chip (suggested 4) + strong stagger +
mark (marked enemy takes +resonance from companion). It interrupts
telegraphs, breaks thief escapes, and finishes *unshielded* minions.
It cannot reduce a shielded enemy below 1 HP — the companion must land
the finishing production strike. This is the mechanical sentence
"summoning is THE main way to defeat enemies", enforced by the HP
system rather than by tutorial text. Feel risk is real (see §7):
mitigate with generous stagger, hit-stop, and mark synergy so melee
still feels powerful — as a trainer's command, not a sword.

### 5.3 Counters: family resonance × job counter

Two readable axes, no 18×18 chart to memorize (the game already has
enough to memorize — the math).

**Axis 1 — Family resonance (offence).** Every enemy kind is assigned a
shield family (its math identity). A companion of the same family
deals resonance damage (×1.5) and breaks shield faster; neutral ×1.0;
the inverse family (derivative ↔ integral: power/structure/trig/explog
vs integral) deals ×0.7 but builds partner charge faster ("opposite
energy") so no choice is purely wrong. Resonance is presented as
"aynı aileden güçlü vurur" — a game rule, not a math claim. The math
claim is the produced rule itself, which is always true.

Suggested shield assignment (tunable): brute = power, stalker = trig,
thief = explog (steals the ln tile), splitter = structure,
shielded = structure (condition shield), mirror = trig (sign mirror),
horror = limit (approaches, never arrives — until it does),
minion = power, echo-mimic = trig, asymptote-stalker = limit,
denominator-spider = structure (quotient), derivative-hound = power
(reads your velocity = derivative). Bosses rotate shield families per
phase (§5.6).

**Axis 2 — Job counter (behaviour).** The six existing jobs become
combat roles with a named counter:

| Job | Combat role | Counters | Partner skill (finisher) |
|---|---|---|---|
| guard (mist-lynx) | Tank / interrupt | brute charge, hound pounce | **Aegis Slam**: knockback + break chase (existing CC) + heavy damage to marked enemy + shield for next ambush (existing utility kept) |
| scout (wave-serpent) | Marker / opener | stalker ambush, mirror decoy | **Weak-Point Mark**: reveals shield family + next production deals double shield break; marks nearest event (utility kept) |
| sing (crystal-owl) | Rhythm / control | splitter swarm, spider strafe | **Resonance Song**: slow field (existing) + each correct tile in next production echoes a bonus hit; extra flash (utility kept) |
| gather (ember-cub) | Thief-catcher / economy | thief tile-steal | **Snatch Back**: recovers stolen tile/tokens + damage; marks sparkles (utility kept) |
| craft (forge-boar) | Shield-breaker | shielded frontal block, spider denominator | **Forge Break**: shatters condition shield (next production needs no condition tile — wait, see ethics note) + heavy damage; opens build (utility kept) |
| cook (amber-turtle) | Sustain / night | horror, night wolves, attrition | **Campfire Feast**: heal hero + companion, clear fog pressure, show reviews (utility kept) |

Ethics/accuracy note on craft: a skill that *removes* the condition
requirement would teach skipping conditions. Instead Forge Break
*produces the condition tile as a free correct tile* only if the player
has previously passed that rule's `boundary-produce` check — the skill
rewards demonstrated understanding, it does not bypass learning.
Same principle everywhere: partner skills amplify demonstrated
knowledge; they never substitute for it. (Existing law: "A companion
never produces the answer" — v2.6 keeps it; the companion produces
*damage*, the player produces *math*.)

Hybrid companions (dual-family fusions) resonate with both families at
×1.3 — a reason to fuse, readable at a glance. Wild starters keep
their jobs (blob/gather, mushnub/sing) so day-one summon choice
already teaches the axis.

### 5.4 Damage + charge economy (numbers to tune, structure to keep)

Damage of a full correct production strike:

```
strike = rule.chips × resonance × masteryFactor × comboFactor
  resonance:     1.5 same family · 1.3 hybrid · 1.0 neutral · 0.7 inverse
  masteryFactor: 0.8 introduced · 1.0 producing · 1.15 understood · 1.3 mastered
  comboFactor:   1 + 0.1 × consecutive correct tiles (cap ×1.5)
```

Rule chips already exist (10–24). Sanity check against current enemy
HP: minion 22 HP ≈ one neutral strike with a mid rule (14 × 1.0) plus
companion chip hits, or one resonance strike. Brute 90 HP ≈ 3–4
productions (fewer with resonance + partner finisher) — a real fight,
not a swing spam. Boss phase HP should be tuned to 2–3 productions per
phase. Correct-tile combo hits: 2 damage each, stagger-focused.
Companion auto-attack: 3 damage / 2.5 s, cannot finish shielded
enemies (leaves 1 HP) — the kill always belongs to a production.

Charge economy (keep one currency, keep existing numbers where possible):

- Correct production: +1 charge (existing). Understanding-duel pass:
  +1 bonus. Correct-tile streak of 4+: +1 (cap once per production).
- Summon: 1 (existing law). Switch mid-fight: 1, free on shield break.
  Recall: free (existing). Partner skill: 3 (existing), bond ≥ level 3
  refunds 1 (existing `bondSkillRefund`).
- Charge cap 9 (existing) = at most 3 partner finishers banked;
  hoarding is bounded, spending is encouraged.
- Soft-lock guard: if charge is 0 and no companion is out, hero melee
  stagger + retreat always escapes; a "desperate production" prompt
  (any due rule, gentle flash) is offered by the companion bark so the
  player can always earn the 1 charge to summon. First summon of the
  tutorial remains scripted/free as today. No charge debt, ever.

What charge must never buy: answers, condition skips (except the
understanding-gated craft case above), mastery evidence, or exam-wave
passes. It buys *creature action*, which is the fantasy.

### 5.5 Enemy design requiring summons

Existing kinds, re-staged so each demands a summon decision:

- **Shielded**: frontal shield blocks hero melee entirely (existing
  `shieldBlocksHit`); only companion strikes (any angle) or
  dodge-through + production break it. Craft counters.
- **Splitter**: splits into minions on hero-melee damage; companion
  resonance strikes do not split it. Sing counters the swarm if it
  does split. Teaches: wrong tool makes it worse.
- **Mirror / echo-mimic**: copies hero heading, advances when hero is
  still; only a production with the true sign freezes it (existing
  staging) — now the freeze window is when the companion's heavy
  strike lands. Scout marks the real one.
- **Thief**: steals a tile/token and flees; hero melee catches it
  (existing) but only gather's Snatch Back recovers everything with
  bonus. Choice: chase yourself or summon the catcher.
- **Asymptote-stalker / horror**: approach decays while player
  produces; stopping production lets it arrive. Guard/cook sustain
  the long production. The fight *is* the limit definition.
- **Denominator-spider**: legs = denominator factors; each correct
  tile folds a leg (existing overlay staging, now in field); wrong
  tile regrows one. Craft/sing counter.
- **Derivative-hound**: predictive pursuit reads hero velocity;
  producing the derivative slows it (existing); guard interrupts the
  pounce. Movement + production together.
- **Brute**: charge telegraph; hero melee cannot interrupt, guard
  partner skill or a resonance production strike can.

Field packs (existing rotations of 2–3) should mix shield families so
one companion cannot resonate with everything — team coverage matters,
switching matters, and neutral damage remains viable so it never
hard-walls a player who bonded one favourite.

### 5.6 Boss design requiring summons

- **District bosses** (Chain boss phases + world gate bosses): phases
  rotate shield family; each phase demands (a) a production from that
  family, (b) one understanding check kind for the phase rule
  (boundary or error-repair), (c) a partner-skill window after shield
  break. Switching companions between phases is the intended verb;
  the scout report before the boss lists phase families in order
  (preparation is a Pokémon virtue; surprise is for the misconception
  trap inside each phase, not for the matchup chart).
- **Topic bosses** (`Boss.tsx`): keep bank problems as the damage
  source, but the finisher becomes a summon finisher: at ≤30 HP the
  boss shields and only a partner skill charged by correct answers +
  one typed production finisher (existing) ends it. MCQ warm-up
  evidence charges nothing (§4.4).
- **Final War (region 15, 8 black stones)**: 8 stones = 8 summon
  duels, each a family/misconception pairing (sign, chain factor,
  condition, domain, constant, substitution factor, extra term, +
  one mixed). Each duel: summon choice → production strikes →
  understanding phase → partner finisher. This makes the gate to
  Math 2 a demonstration of memorized + understood + summoned, which
  is the whole game in one exam. (v2.6 stages the duel structure for
  district bosses; Final War conversion can follow in v2.7 if scope
  demands — see slice priorities.)
- **Sea gate / continent**: unchanged gates; continent exam waves may
  optionally allow one companion assist (extra flash via sing) —
  never answer help. Flagged, not required.

### 5.7 Failure states (ethical, existing-law compliant)

- Companion HP reaches 0 → **faints to capsule**, rests, returns after
  the fight or at campfire. No permadeath, no bond loss, no rarity
  loss. The bark names the fix ("Kalkanı trigonometriydi; Dalga
  Yılanını dene") — failure teaches the counter.
- Hero HP 0 → existing soft respawn at base; stolen pool unchanged
  (encounter stakes only); field skirmish loss costs nothing but time.
- Production failure in combat → combo reset, enemy recovers stagger,
  repair card offered after the fight (not mid-swing). Pity: after 2
  failed productions on the same rule, flash rounds increase
  (existing director pity, extended to combat).
- Wrong summon choice → slower fight, never a wall; switch cost is
  low; scout report prevents blind choices after first meeting.
- Accessibility: slow-motion bubble duration scales with scaffold
  (new rule = slower), timers never gate field trash kills, and the
  overlay duel remains available as the untimed alternative path to
  the same rewards.

---

## 6. Prioritized v2.6 slice (implementable, file-level)

### 6.1 Priority cut

**P0 — the version is this, or it is not v2.6:**

1. Why-data pipeline: schema, loader, verifier, coverage stats.
2. Why-lite for all 31 rules + why-deep for the 31 rules' derivation/
   visual/checks (rules power combat; they go first and deepest).
3. Why-lite for all 77 lessons; why-deep for 24 flagship lessons.
4. Understanding checks: 4 kinds (`rebuild-derivation`,
   `boundary-produce`, `error-repair`, `transfer-instance`) + progress
   record + lesson-sheet integration + first-contact teach beat +
   failure repair beat.
5. Summon combat core: hero melee → chip/stagger/mark, companion
   auto-attack + production strike damage, shield families + resonance,
   job partner-skill finishers (damage versions), switch cost/free-on-
   break, faint-to-capsule, scout counter report.
6. Focused practice from lesson sheet (focus parameter into
   Chain/Encounter).
7. Tests + QA gates (§6.3). No P0 item ships without its gate.

**P1 — include if P0 lands early, in this order:**

8. Remaining check kinds (`counterexample-build`, `inverse-produce`,
   `predict-produce`, `teach-back`).
9. Understanding duels in director rotation + campfire upgrade.
10. District boss summon phases + pre-boss scout report.
11. Topic-boss summon finisher.
12. Animated visuals (parameter sweep) for deep cards; P0 ships static
    drawn visuals with the same spec.

**P2 — explicitly parked (do not start in v2.6):**

13. Capture-by-production (weaken → produce → capture) and roster UI.
14. Final War 8-duel conversion; mastery-gate integration of
    understanding (v2.7 decision with playtest data).
15. Method-phase MCQ → predict-produce conversion (owner decision).
16. New species, new enemy kinds, new assets. The roster is enough;
    depth comes from counters and why-content.

### 6.2 File-level plan

New files:

| File | Contents |
|---|---|
| `src/data/why_v1.json` | 108 why-cards (31 rule + 77 lesson), deterministic serialization + sha256 like bank |
| `src/lib/why.ts` | Zod schema, parse, `RULE_WHY_BY_ID` / `LESSON_WHY_BY_ID`, tier + coverage derivation, `understood` derivation |
| `src/lib/understanding.ts` | Pure check logic: build check plan from card + scaffold, exact-order tile checking (reuse encounter contract), due-kind selection, progress transitions |
| `src/lib/summonCombat.ts` | Pure combat math: shield families, resonance, strike damage, charge costs, counter report text keys, faint/switch rules — fully unit-tested, no Three.js |
| `src/components/WhyCard.tsx` | Card renderer: intuition, visual, derivation steps, condition/counterexample, trap/repair, rebuild ribbon; TR/AR, KaTeX via `Tex`/`MixedText` |
| `src/components/WhyVisual.tsx` | Drawn visuals by kind (SVG), parametric, text-equivalent labelled |
| `src/components/UnderstandCheck.tsx` | Check runner UI (tile assembly + typed via existing keypad/verifier) |
| `tools/verify_why.py` | SymPy + structural verification (§3.5), CI gate |
| `src/lib/__tests__/why.test.ts` | Schema, coverage = 31 + 77, KaTeX parse, tier rules, no-MCQ shape |
| `src/lib/__tests__/understanding.test.ts` | Check building, scaffold fading, progress transitions, spaced kinds |
| `src/lib/__tests__/summon-combat.test.ts` | Resonance matrix, damage formula, hits-to-kill table, charge economy, soft-lock guard |

Modified files (surgical, existing contracts preserved):

| File | Change |
|---|---|
| `src/modes/Lessons.tsx` | New sheet sections (why-true / breaks / trap / prove-it), understanding chip, focused practice buttons with focus param |
| `src/modes/Encounter.tsx` | Optional why-ribbon (first contact), failure repair card + error-repair check, result gains `understanding` outcome; flash/produce core untouched |
| `src/modes/ChainReaction.tsx` | Campfire beat upgrade; delete dead `teachQuestion` usage; first-contact teach beat for new rules |
| `src/lib/chain.ts` | Remove `teachQuestion`; mastery gate unchanged in v2.6 (understanding recorded separately) |
| `src/lib/companions.ts` | Partner-skill combat definitions per job (damage + counter + utility kept); summon/switch cost constants |
| `src/lib/encounters.ts` | Encounter result plumbing for understanding outcome; pity extension hook |
| `src/world/agents.ts` | Shield family per kind; companion strike damage entry point; auto-attack target holding; faint handling hooks. `partnerSkillFx` gains damage per job |
| `src/world/engine.ts` | Hero melee chip/stagger/mark; companion engage/auto-attack animation states; slow-motion bubble flag for field production; switch throw reuse |
| `src/modes/World3D.tsx` | Combat orchestration: telegraph counter report, summon/switch UI states, field production bubble, partner finisher trigger, faint/recall flow, why beats on first contact/failure |
| `src/lib/store.ts` | `understanding` record (defaulted), actions: record why view, record check result, switch companion with cost; save migration-safe defaults, no version bump |
| `src/lib/world.ts` | Creature combat stats derivation (family/job/stage → auto-attack, resonance); journal why stamps |
| `src/lib/i18n.ts` | New keys: why sections, check kinds, counter report, resonance, faint, switch, understood states (TR + Fusha AR) |
| `src/lib/director.ts` | Understanding-duel scheduling in encounter rotation (P1) |
| `src/modes/Boss.tsx` | Summon finisher at shield phase (P1) |
| `SPEC.md`, `README.md`, `FINAL_REPORT.md` | v2.6 section: laws, numbers, honest limits, M12 pending |

Explicitly untouched: bank data/schema, verifier contracts, FSRS
scheduling, mastery gate, economy prices, asset manifest, Android
permissions. If a P0 change seems to require touching these, stop and
re-plan — that is scope creep signalling itself.

### 6.3 Acceptance gates (QA, honest-report style)

- `tools/verify_why.py` green: 108/108 cards, all derivation steps,
  counterexamples, wrong-forms verified; print exact counts.
- `tools/verify_rules.py` + `verify_bank.py` still green (no regression).
- Unit tests: why coverage, check logic, combat math incl.
  hits-to-kill table for every enemy kind × resonance tier.
- E2E (Playwright, existing patterns): first-contact teach → check →
  produce flow; lesson sheet why sections + prove-it; summon → field
  fight → production strike kill; switch on shield break; faint →
  capsule → recall; AR RTL screenshots of why-card + combat HUD.
- Visual-review loop (owner law): shoot why-card, lesson sheet, field
  combat, boss phase in TR and AR; look; fix; re-shoot. Clean
  near-empty play screen preserved — combat HUD adds at most shield
  icon + charge pips + companion portrait.
- Performance: bundle delta measured; why JSON lazy-load decision from
  measurement; agent count unchanged (≤12); no per-frame allocations in
  companion auto-attack path.
- Learning honesty: scripted-learner simulation reports productions-
  to-mastered and time-to-first-kill before/after; if understanding
  beats lengthen the loop beyond budget, tune director frequency —
  do not claim benefit without the numbers.
- Device honesty: M12 install/fps/touch/grip remain untested until the
  owner playtests; the report says so plainly, item by item.

### 6.4 Implementation order (each step independently verifiable)

1. Schema + verifier + 3 flagship cards (chain, lhopital,
   int-reciprocal) end-to-end. *Gate: verify_why green on 3 cards.*
2. All 31 rule cards (Appendix A) + why.test coverage. *Gate: 31/31.*
3. WhyCard/WhyVisual/UnderstandCheck components + lesson sheet for
   flagship lessons. *Gate: screenshots TR/AR, visual loop.*
4. All 77 lesson cards (Appendix B), flagship deep. *Gate: 77/77,
   coverage stats honest.*
5. Understanding progress + store + first-contact/failure beats in
   Encounter/Chain. *Gate: e2e teach flow.*
6. summonCombat pure logic + tests (damage/charge/counters). *Gate:
   hits-to-kill table reviewed.*
7. Agents/engine combat: shield, companion engage, production strike,
   partner finishers, faint/switch. *Gate: e2e field fight.*
8. World3D orchestration + HUD + scout report. *Gate: visual loop,
   clean-screen check.*
9. P1 items in priority order, only after P0 gates pass.
10. Docs, final report with tested/untested itemization, APK naming
    law (`MathUniverses260.apk` shape) when a build is ordered.

---

## 7. Risks and owner decisions

1. **Hero melee nerf feel.** The biggest fun risk. If chip/stagger/mark
   feels weak, players will hate summon combat regardless of design
   purity. Mitigation: hit-stop, stagger generosity, mark synergy,
   minions still die to melee. Decision needed after playtest, not
   before: exact chip number is tuning, the 1-HP shield floor is law.
2. **Field production tempo.** Slow-motion bubble vs full freeze for
   trash fights. Bubble keeps the world alive (Palworld feel) but tile
   assembly under motion may frustrate on M12 touch. Ship bubble with
   scaffold-scaled slowdown; keep overlay duel as alternative; measure.
3. **Content volume vs quality.** 108 bilingual cards is the largest
   content lift since the bank. Tiering + pipeline + machine
   verification is the mitigation; cutting AR depth or condition
   counterexamples to save time would recreate the audit gap in a
   prettier shape. If scope must shrink, shrink deep-tier lesson count,
   never why-lite completeness.
4. **Understanding in the mastery gate.** Proposed v2.7, with data.
   Retroactively un-mastering rules would break trust; adding
   `understood` as a parallel badge + power bonus in v2.6 is the safe
   staging. Owner decides the gate change explicitly.
5. **MCQ boundary.** Bank/method MCQ remains exam drilling in v2.6,
   minting nothing. Converting method phase to production is a clean
   v2.7 candidate but touches Storm/Boss/Daily balance; owner decision.
6. **Arabic terminology.** Fusha math terms must match SUBÜ course
   usage where it exists and stay consistent across 108 cards
   (glossary file as part of why pipeline; adversarial review checks
   it). Dialect leakage is a defect, per standing language law.
7. **False-picture risk.** A wrong visual teaches faster than a wrong
   sentence. Visual kinds are parametric and reviewed against the
   claim; any card whose picture cannot be made honest ships text-only.

---

## Appendix A — Why-map for all 31 rules

Each row is the drafting brief for that rule's why-card: intuition /
derivation route, condition + counterexample, misconception, visual,
and first check kind. TR/AR card text is authored from these briefs
through the §3.5 pipeline; math claims below are the verification
targets.

| Rule | Intuition → derivation route | Condition + counterexample | Trap (category) | Visual · check |
|---|---|---|---|---|
| `power` | Area/volume scaling: `x^n` grows n-fold per relative x growth → binomial: `((x+h)^n−x^n)/h → nx^(n−1)` | Any real n needs x>0 for fractional n; `√x` at x<0 undefined in ℝ | `x^5 → x^4` exponent not brought down (extra_term) | area-rectangles · rebuild |
| `sum-multiple` | Independent contributions add; constant scales rate → limit of sum = sum of limits | Each term differentiable; `\|x\|+x` at 0 fails via first term | Dropping constant factor (extra_term) | slope-field-strip · transfer |
| `sqrt` | Root is ½ power → power rule with n=½ → `1/(2√x)` | x>0; at x=0 tangent vertical, derivative ∞/undefined | `2√x` reciprocal confusion (missing_chain_factor family) | tangent-secant · boundary |
| `reciprocal` | `1/x = x^(−1)` → power rule gives negative sign from exponent | x≠0; sign flips across asymptote | Missing minus (sign) | approach-arrows · error-repair |
| `sin` | Unit-circle height; slope of height is horizontal coordinate → limit definition + sin h/h→1 gives cos | Radians only; degrees introduce π/180 factor | `−cos x` sign (sign) | unit-circle · predict-produce |
| `cos` | Unit-circle horizontal coordinate decreases as angle grows → `−sin x`; minus is geometric, not mnemonic | Radians only, same factor trap | `+sin x` missing minus (sign) | unit-circle · error-repair |
| `tan` | Slope ratio sin/cos → quotient rule + identity → `sec²x = 1+tan²x` | cos x≠0; vertical asymptotes at π/2+kπ | `−sec²x` or `csc²x` (sign/lookalike) | unit-circle · rebuild |
| `arcsin` | Inverse of sin on restricted range; reflect slope → reciprocal slope `1/√(1−x²)` | −1<x<1 for derivative; endpoints vertical tangent | Confusing with arctan form (domain) | mirror-line · boundary |
| `arctan` | Inverse of tan; reciprocal slope `1/(1+x²)`, no root because tan slope is sec² | All ℝ; horizontal asymptotes ±π/2 are range, not domain | Root form from arcsin (domain) | mirror-line · inverse-produce |
| `trig-identity` | Point on unit circle: coordinates squared sum to radius²=1 → divide by cos² for `1+tan²=sec²` | Second form needs cos x≠0 | `sin²+cos²=sin 2x` style invention (extra_term) | unit-circle · counterexample |
| `exp` | Growth rate equals current size; e is the base making the constant 1 → limit definition with (e^h−1)/h→1 | All ℝ; e^x>0 always, never crosses axis | `xe^(x−1)` power-rule costume (extra_term) | compound-steps · transfer |
| `a-to-x` | Rewrite `a^x = e^(x ln a)` → chain rule leaves `ln a` factor; e is the only base with factor 1 | a>0; a=1 constant, a≤0 not real-exponential | `xa^(x−1)` or missing ln a (extra_term) | mirror-line · rebuild |
| `ln` | Inverse of e^x; reflect slope  e^y → reciprocal `1/x`; ln\|x\| extends to negative side | ln x: x>0; ln\|x\|: x≠0 — the pair must be taught together | `1/\|x\|` for ln\|x\| derivative (domain) | mirror-line · boundary |
| `log-a` | Change of base `log_a x = ln x / ln a` → constant denominator gives `1/(x ln a)` | x>0, a>0, a≠1 | `ln a / x` inverted factor (domain) | mirror-line · error-repair |
| `product` | Rectangle area: both sides grow → two strips `u'v + uv'` (best picture in the game) | Both differentiable; corner cases inherit factor failures | `u'v'` product of derivatives (extra_term) | area-product · rebuild |
| `quotient` | Ratio growth: numerator helps, denominator hurts → derive from product + reciprocal to explain minus and square | Denominator ≠0; removable vs asymptote distinction | Sign flip `vu'−uv'` reversed (sign) | area-product · error-repair |
| `chain` | Speeds multiply (gears) → `dy/dx = dy/du · du/dx`; inner factor is a speed, not decoration | Inner differentiable at x, outer at g(x); \|x\| corner counterexample | Missing inner factor (missing_chain_factor) | gear-ratio · rebuild |
| `implicit` | y is secretly a function of x; every y-term gets chain factor y′ → differentiate both sides, collect y′ | Need ∂F/∂y≠0 to solve for y′; vertical tangent points fail | `d/dx y² = 2y` without y′ (missing_chain_factor) | tangent-secant · error-repair |
| `limit-sinx` | Chord vs arc vs tangent squeeze → areas give cos x < sinx/x < 1 → 1 | Radians essential; in degrees limit is π/180 | Answer 0 by substitution (domain) | unit-circle · counterexample |
| `limit-e` | Compound interest with ever-finer periods → `(1+1/x)^x → e`; `(1+k/x)^x → e^k` | Form must match: exponent and reciprocal paired | Answer 1 ("1^∞=1") (extra_term) | compound-steps · predict-produce |
| `limit-exp` | This limit *is* the derivative of e^x at 0 → e^0=1; ln(1+x)/x is derivative of ln at 1 | Two-sided x→0, x≠0 in expression | Answer e or 0 (extra_term) | tangent-secant · inverse-produce |
| `lhopital` | Ratio of two vanishing quantities = ratio of speeds/slopes → linear approximation sketch, Cauchy MVT named | Only 0/0 or ∞/∞; `(x+1)/(x+2)` counterexample (§3.1) | Applying to any fraction (domain) | tangent-secant · counterexample |
| `int-power` | Reverse power rule: exponent up, divide by new exponent; derivative check proves it | n≠−1 (the hole filled by ln\|x\|); +C always | Forgetting +C (constant) | area-rectangles · inverse-produce |
| `int-reciprocal` | Power-family hole at n=−1 filled by logarithm; equal area per multiplication factor | ln\|x\|+C, x≠0; bare ln x fails for x<0 | ln x without abs (domain) | area-rectangles · boundary |
| `int-exp` | e^x is its own antiderivative; constant multiples scale | +C; e^(kx) needs 1/k (substitution preview) | `xe^x` (constant/extra) | compound-steps · transfer |
| `int-sin` | Reverse of cos derivative; sign flips because d/dx cos = −sin | +C; check by differentiating | `+cos x` sign (sign) | unit-circle · error-repair |
| `int-cos` | Reverse of sin derivative; no sign flip — asymmetry with int-sin is the lesson | +C | `−sin x` by false symmetry (sign) | unit-circle · predict-produce |
| `int-substitution` | Chain rule read backwards: inner derivative present ⇒ u = inner, du already there | Factor must match exactly up to constant; missing x factor cannot be invented | Missing 1/k factor, e^(3x)→e^(3x) (substitution_factor) | gear-ratio · rebuild |
| `int-parts` | Product rule read backwards: `∫u dv = uv − ∫v du`; choose u to simplify (polynomial/log first) | Boundary term sign; cyclic cases (e^x sin x) named as master tier | `(x+1)e^x` sign in second term (sign) | area-product · rebuild |
| `ftc` | Accumulation rate = current height: derivative of area-so-far returns integrand; variable upper limit needs chain factor | Integrand continuous at x; `d/dx ∫₀^(x²)` needs 2x factor | Integrating instead of returning integrand (extra_term) | area-rectangles · transfer |
| `improper-p` | Tail area finite iff decay fast enough; p=1 harmonic tail diverges like ln, p=2 tail =1 | p>1 converges on [1,∞); near 0 the inequality reverses (master note) | "Goes to 0 so area finite" for 1/x (domain) | area-rectangles · counterexample |

Family arcs the cards should make visible (companion journal / city
mayors tell these as one story each): power family = scaling;
trig family = unit circle rotation; explog family = mirror pair;
structure family = how rates combine; limit family = approach and
speed ratio; integral family = accumulation, derivative read backwards.
A player who can tell the family story can rebuild any member — that
is the understanding the summon resonance rewards.

---

## Appendix B — Why-map for all 77 lessons

Drafting brief per lesson: the core "why is this true / when does it
break" the card must answer, the visual kind, and the first check kind.
Flagship deep lessons (§3.2) are marked ◆. Existing lesson why/formula
notes seed the card; this map adds mechanism, counterexample, and trap.

### Chapter 1 — Temel Kavramlar (13)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 1.1 Kümeler | Inclusion-exclusion: overlap counted twice, subtract once; Venn regions are the proof | domain-bar · counterexample |
| 1.1.1 Kartezyen Çarpım | Ordered pairs = grid points; count multiplies because choices are independent; empty factor empties product | graph-transform · transfer |
| 1.1.2 Kuvvet Kümesi | 2^n because each element votes in/out independently; ∅ and A always included | domain-bar · rebuild |
| 1.2 Sayı Kümeleri | Nested sets; √2 ∉ ℚ is why ℝ must exist; division by zero excluded by definition | domain-bar · counterexample |
| 1.3 Aralıklar | Interval = distance statement; open/closed is endpoint membership, not decoration | domain-bar · boundary |
| 1.4 Özdeşlikler | Identities are area rearrangements; simplification is conditional (x≠1) or it lies | area-product · error-repair |
| 1.5 Denklemler | Solving = reversible moves; irreversible moves (squaring) create fake roots | sign-table · counterexample |
| 1.5.1 Birinci Dereceden | a≠0 is the whole theorem; a=0 splits into none/infinite | tangent-secant · boundary |
| 1.5.2 İkinci Dereceden | Completing the square derives the formula; Δ is the squared distance term deciding root count | area-product · rebuild |
| 1.5.3 Mutlak/Köklü Denklemler | Distance equation has two sides; squaring needs sign check first | domain-bar · error-repair |
| 1.6 Eşitsizlikler | Order preserved by addition, flipped by negative multiplication — number-line reflection | domain-bar · predict-produce |
| 1.6.1 Derece Eşitsizlikleri | Sign changes only at roots (continuity preview); test one point per interval | sign-table · transfer |
| 1.6.2 Mutlak Eşitsizlikler | \|x−a\|<r is a distance interval; >r is two rays — picture before algebra | domain-bar · counterexample |

### Chapter 2 — Fonksiyonlar (28)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 2.0 Giriş | Function = machine with one output per input; that uniqueness is the definition everything uses | graph-transform · counterexample |
| 2.1 Tanım/Görüntü | Domain restrictions come from denominators, roots, logs — each with a breaking x | domain-bar · boundary |
| 2.2 Grafik/Dikey Test | Vertical line test is uniqueness drawn; two intersections = two outputs | graph-transform · predict-produce |
| 2.3 Özel Fonksiyonlar | Named shapes are vocabulary; each special function earns its name by one property | graph-transform · transfer |
| 2.3.1 Sabit/Birim | Zero rate and unit rate: the two derivative anchors (0 and 1) | slope-field-strip · predict-produce |
| 2.3.2 Doğrusal/Kuadratik | Constant slope vs constant curvature; vertex form is completing the square drawn | tangent-secant · rebuild |
| 2.3.3 Mutlak Değer | Distance graph with corner at 0: continuous, not differentiable — the canonical counterexample | zoom-corner · counterexample |
| 2.3.4 Tam Değer/İşaret | Step functions: limits exist where values jump; signum at 0 teaches one-sided thinking | approach-arrows · boundary |
| 2.3.5 Parçalı | Pieces must agree at seams for continuity; check the seam, not the pieces | zoom-corner · error-repair |
| 2.3.6 Çift/Tek | Symmetry halves the work; even derivative is odd and vice versa (preview) | mirror-line · predict-produce |
| 2.3.7 Periyodik | Period = translation symmetry; sin/cos period 2π is one full circle | unit-circle · transfer |
| 2.3.8 Polinom/Rasyonel | End behaviour from leading term; rational breaks at denominator zeros (hole vs asymptote) | approach-arrows · boundary |
| 2.3.9 Köklü | Root undoes power on restricted domain; domain is the lesson | domain-bar · boundary |
| 2.4 İşlemler | Operations inherit domain intersections; division adds denominator≠0 | domain-bar · error-repair |
| 2.4.1 Toplama/Çıkarma | Heights add pointwise; graph addition is vertical stacking | graph-transform · transfer |
| 2.4.2 Çarpma/Bölme | Heights multiply; zeros/poles of quotient read from factors | graph-transform · counterexample |
| 2.4.3 Öteleme/Ölçekleme | Inside changes act horizontally and inversely — the most-missed sign/scale in the course | graph-transform · predict-produce |
| 2.4.4 Bileşke ◆ | Composition = machine feeding machine; domain is where inner output is legal input; non-commutative | gear-ratio · rebuild |
| 2.5 Birebir/Örten/Ters | Inverse exists iff no output is shared and none is missed (on stated sets) | mirror-line · counterexample |
| 2.5.1 Birebir | Horizontal line test; strictly monotone ⇒ one-to-one (sufficient, not necessary) | graph-transform · predict-produce |
| 2.5.2 Örten | Surjectivity depends on declared codomain — same formula, different verdict | domain-bar · counterexample |
| 2.5.3 Ters Bulma ◆ | Swap-and-solve is reflection algebra; f⁻¹ is not 1/f | mirror-line · inverse-produce |
| 2.5.4 Ters Grafik/Türev | Reflection across y=x swaps rise/run ⇒ reciprocal slope; f′(a)=0 breaks it | mirror-line · boundary |
| 2.6 Üstel ◆ | Constant relative growth; a>0, a≠1 conditions; horizontal asymptote y=0 | compound-steps · boundary |
| 2.7 Logaritmik ◆ | Log asks "which exponent?"; product→sum because exponents add; x>0 is non-negotiable | mirror-line · counterexample |
| 2.8 Trigonometrik ◆ | Unit circle generates all: identity, asymptotes, period, signs by quadrant | unit-circle · predict-produce |
| 2.9 Ters Trigonometrik | Restrict range to make invertible; arcsin/arctan ranges differ for a reason | unit-circle · boundary |
| 2.10 Hiperbolik | Exp-built twins of trig; identity sign flips (cosh²−sinh²=1); cosh derivative has no minus | mirror-line · error-repair |

### Chapter 3 — Limit (5)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 3.0 Giriş | Limit ignores the point, watches the approach; removable hole is the emblem | approach-arrows · counterexample |
| 3.1 Tanım/Tek Taraflı ◆ | Two-sided = both one-sided agree; ε-δ is a challenge-response game, stated honestly | approach-arrows · rebuild |
| 3.2 Limit Kuralları | Algebra of limits needs finite limits; quotient rule dies at denominator limit 0 | approach-arrows · boundary |
| 3.3 Özel Limitler ◆ | sinx/x (squeeze, radians) and e (compounding) generate derivative formulas | unit-circle · rebuild |
| 3.4 Sonsuzda/Sonsuz | ∞ is direction of growth, not a number; leading terms dominate ratios | approach-arrows · predict-produce |

### Chapter 4 — Süreklilik (2)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 4.0 Giriş | Pen-without-lifting intuition, then its limits (topologist's sine curve named, not faked) | zoom-corner · predict-produce |
| 4.1 Tanım/Türler ◆ | lim = value packs three conditions; IVT: sign change + continuity ⇒ root exists; three discontinuity kinds | zoom-corner · counterexample |

### Chapter 5 — Türev (12)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 5.1 Tanım ◆ | Difference quotient limit; secant slopes becoming tangent slope; \|x\| fails by disagreement | tangent-secant · rebuild |
| 5.2 Geometrik/Fiziksel ◆ | Slope = rate = velocity, one number three costumes; normal slope reciprocal-negative | tangent-secant · transfer |
| 5.3 Kurallar (giriş) | Rules are cached limit computations; linearity is why term-by-term works | slope-field-strip · predict-produce |
| 5.3.1 Sabit/Kuvvet/Toplam | Binomial derivation once, power rule forever; constant derivative zero because no change | area-rectangles · rebuild |
| 5.3.2 Çarpım/Bölüm ◆ | Rectangle strips (product); quotient from product+reciprocal explains minus/square | area-product · rebuild |
| 5.3.3 Zincir ◆ | Speeds multiply (§3.1 card); inner factor is a rate | gear-ratio · rebuild |
| 5.3.4 Trig/Ters Trig ◆ | Unit circle + reciprocal slope; radians condition; arcsin boundary | unit-circle · boundary |
| 5.3.5 Üstel/Logaritmik ◆ | e chosen so constant is 1; ln a factor for other bases; mirror pair | mirror-line · inverse-produce |
| 5.3.6 Hiperbolik | Differentiate exp definitions; sign pattern differs from trig and why | mirror-line · error-repair |
| 5.4 Kapalı ◆ | y depends on x; chain factor y′ on every y-term; collect and solve | tangent-secant · error-repair |
| 5.5 Parametrik | dy/dx = (dy/dt)/(dx/dt): rates cancel t; dx/dt=0 is vertical tangent warning | tangent-secant · boundary |
| 5.6 Yüksek Mertebe | Derivative of derivative: curvature/acceleration; Leibniz pattern preview | slope-field-strip · transfer |

### Chapter 6 — Türevin Uygulamaları (15)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 6.1 Artan/Azalan ◆ | Sign of slope = direction of travel; f′>0 on interval ⇒ increasing (MVT underneath) | slope-field-strip · predict-produce |
| 6.2 Kritik/Ekstremum ◆ | Interior extremum ⇒ horizontal tangent or corner; converse false (x³ at 0) | slope-field-strip · counterexample |
| 6.3 İkinci Türev/Bükeylik ◆ | Curvature sign; inflection needs concavity change, not just f″=0 (x⁴ trap) | slope-field-strip · counterexample |
| 6.4 Belirsiz/L'Hôpital ◆ | Indeterminate = race of speeds; condition first (§3.1 card) | tangent-secant · counterexample |
| 6.4.1 0/0 | Factor/cancel or L'Hôpital; hole value is limit, not function value | approach-arrows · transfer |
| 6.4.2 ∞/∞ | Dominant growth wins; ln x loses to x, x loses to e^x hierarchy | approach-arrows · predict-produce |
| 6.4.3 0·∞ / ∞−∞ | Rewrite as quotient before any rule; conjugate trick for differences | approach-arrows · rebuild |
| 6.4.4 Üslü Belirsizlikler | Take ln, solve exponent limit, exponentiate back; 1^∞ meets e | compound-steps · rebuild |
| 6.4.5 Koşullar/Tuzaklar ◆ | Non-indeterminate misuse, cycling L'Hôpital, g′=0 points: the trap catalogue | tangent-secant · error-repair |
| 6.5 Rolle/MVT ◆ | Somewhere slope equals average slope; Rolle is MVT with equal endpoints; hypotheses are load-bearing | tangent-secant · counterexample |
| 6.6 Optimizasyon ◆ | Model → domain → critical + endpoints → interpret; endpoints are where marks hide | sign-table · rebuild |
| 6.6.1 Kapalı Aralık | Continuous on closed interval attains extremes (EVT); candidate list is finite | sign-table · boundary |
| 6.6.2 Geometri Optimizasyonu | Constraint reduces to one variable; symmetry often optimal and provable by derivative sign | area-product · transfer |
| 6.6.3 İlişkili Oranlar | Chain rule in time: differentiate constraint w.r.t. t, rates relate | gear-ratio · transfer |
| 6.6.4 Diferansiyel/Yaklaşım | Tangent line approximates nearby values; error grows with curvature and distance | tangent-secant · predict-produce |

### Chapter 7 — Eğri Çizimleri (2)

| Lesson | Core why / breaking point | Visual · check |
|---|---|---|
| 7.0 Asimptotlar ◆ | Asymptote = limit statement, not "never touches" (curves may cross horizontal ones) | approach-arrows · counterexample |
| 7.1 Çizim Adımları ◆ | Checklist is dependency order: domain → intercepts → asymptotes → f′ sign → f″ sign → sketch | sign-table · rebuild |

---

## Appendix C — Content QA checklist (per card, blocking)

1. Intuition is true at the boundary cases, not just typical ones.
2. Every derivation step machine-verified or marked definition/theorem.
3. Condition is necessary *and* sufficient as stated, or wording says
   which direction holds.
4. Counterexample actually breaks (machine-evaluated).
5. Wrong form is actually wrong; repair form is actually right
   (machine-evaluated).
6. Visual depicts the same claim; parameter sweep cannot imply a
   false limit/sign.
7. TR plain and correct; AR Fusha, glossary-consistent, no dialect,
   math symbols bidi-safe; lengths within caps.
8. Check is production-only, solvable, unambiguous tiles, scaffold
   start appropriate; no MCQ shape anywhere.
9. Rebuild path really regenerates the formula in ≤4 steps.
10. Exam cue matches SUBÜ question costumes (kısa sınav / vize / final),
    no out-of-syllabus content (no series/Taylor/polar; no integrals
    in MAT111 cards beyond gated previews already in the game).

---

*End of plan. Next step if approved: implementation step 1 (§6.4) —
schema + verifier + three flagship cards — with its gate reported
before content volume begins.*
