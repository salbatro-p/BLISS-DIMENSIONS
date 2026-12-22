# Progress / acceptance tracker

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
