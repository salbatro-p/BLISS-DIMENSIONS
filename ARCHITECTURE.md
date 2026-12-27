# Architecture — BLISS DIMENSIONS (one screen)

> Current identity since v3.0.0; formerly Math Universes. Repository: `salbatro-p/BLISS-DIMENSIONS`.

Pipeline: `tools/gen_bank.py` (+ layered `bank_enrich.py` pedagogy metadata,
`bank_diversity.py` new families) → SymPy-verified, deterministically
serialized `src/data/bank_v1.json` (SHA-256 in `bank_v1.sha256`, dual
contract: `bank.schema.json` for Python + strict Zod for runtime) →
bundled import (offline-safe, never fetched) → React modes
(Storm/Boss/Grader/Nemesis/Ironman/Daily) over pure logic modules
(`verifier.ts` mathjs AST + numeric sampling, `timer.ts` deadline settle,
`sm2.ts`, `store.ts` versioned Zod-validated persistence) → Capacitor
Android shell, zero permissions, CI builds the APK.

Honesty clause: numerical sampling is not proof of symbolic equivalence;
the bank's answers are SymPy-proven at build time, the runtime verifier
only grades player input.

Non-goals: no network, accounts, ads, analytics, CDN, dynamic code
execution, Python in the APK, series/multivariable topics (not in the
SUBÜ MAT111/MAT112 curriculum).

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

## v2.0.0 — world architecture
`src/world/` engine (terrain/noise/primitives/assets/engine) renders
only; `src/lib/world.ts` systems + `src/lib/encounters.ts` director +
`src/lib/economy.ts` shop are pure logic persisted in store v4
(migration seeds FSRS + retro-captures; economy/encounter fields
default safely). Manifest bridge in `src/world/types.ts` maps the
real CC0 pack (bbox scale normalization, species->creature aliases,
composite house/museum/gate/station, instanced scatter variants,
animation suffix matching) with graceful primitive fallback.
Draw-call budget <=150 at spawn (HUD-proven in E2E), blob shadows,
dynamic resolution, fog culling. Encounter overlay
(`src/modes/Encounter.tsx`) is flash->produce; stakes resolve in the
ledger (stolen pool recoverable). Mounts/ships/cosmetics render in
engine; island is terrain-level deep-water ringed.
