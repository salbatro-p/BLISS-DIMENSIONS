# Architecture — Math Universes (one screen)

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
