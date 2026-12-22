# FINAL REPORT — Math Universes (CalcForge)

Date: 2026-12-22. Phases 0–6 executed in one autonomous run.

## Honest preliminaries
- The target repo `salbatro-p/Maths-universes` was **empty** (no SPEC.md), so
  `SPEC.md` was authored in-run from the owner's directive (Phase 0).
- Curriculum corrected mid-run to the student's real university program:
  **SUBÜ Mekatronik MAT111 / MAT112** (Mat2 topics from SUBÜ's official
  lecture notes TOC, 2021–2022 Bahar, via Scribd copy; Mat1 Sakarya/SUBÜ
  shared EBS lineage). No series, no multivariable, no integrals in Mat1.
- **No APK binary was compiled locally** (see Phase 6 blocker below). The
  `android/` project and CI workflow are complete so pushing to GitHub
  produces the installable APK.

## Reused open-source shortcuts (all permissive; details in THIRD_PARTY_NOTICES.md)
Official Vite react-ts scaffold (no third-party template — fail-fast rule),
Capacitor Android shell, KaTeX (locally bundled, zero CDN), mathjs AST
(no eval), Zustand, Zod, framer-motion, lucide-react, canvas-confetti,
procedural Web Audio sounds, canonical SM-2 from published pseudocode,
SymPy + pytest at build time, GitHub Actions Capacitor debug-APK workflow.
Licenses: MIT / Apache-2.0 / ISC / BSD-3-Clause only. No GPL.

## What was built
- **168 SymPy-verified problems**, 21 SUBÜ topics × 8 (Mat1 80, Mat2 88);
  mcq 62, numeric 64, expression 22, antiderivative 20; 84 Mode-C traps;
  8 `requiresAbsLog` antiderivatives; TR + AR (Fusha) prompts and solutions.
- **5 modes, none dropped:** Taktik Fırtınası; Calc-Chess Elo & Boss Arena
  with non-MCQ typed Finisher; The Ruthless Grader; Nemesis Engine (SM-2) +
  Reverse-Check; Ironman Final (AA–FF graded report).
- **Math verifier:** AST + numeric sampling, +C anti-cheat, ln|x| domain
  check, fuzz-safe rejections with bilingual feedback.
- TR/AR bilingual UI with RTL, thumb-zone math keypad (`inputmode="none"`),
  hardware back-button routing, zero Android permissions (INTERNET removed).

## Exact verification matrix (real terminal runs, 2026-12-22)
| Command | Result |
|---|---|
| `python3 tools/verify_bank.py` | PASS — 2159 checks, 0 fail; all 168 problems mathematically re-verified (168/168) |
| `python3 -m pytest tools/test_bank.py -q` | 177 passed, 0 failed |
| `npx vitest run` | 99 passed, 0 failed (93 verifier adversarial + 6 SM-2) |
| `npx tsc --noEmit` | PASS, 0 errors (strict) |
| `npm run build` | PASS, built in ~2.1 s (JS 1,571.72 kB / gzip 442.60 kB) |
| `npx cap sync android` | PASS (1 plugin: @capacitor/app) |
| Headless Chromium screenshots 360×800 + 720×1600 | 12 screenshots, 0 console/page errors (`qa-screenshots/`) |
| `./gradlew assembleDebug` (local) | **BLOCKED in this sandbox** — see below |

## Phase 6 blocker (documented after retry budget)
Local APK compilation was attempted seriously: Temurin JDK 21.0.13.1 and
Gradle 9.8.2 were downloaded directly (apt mirror unreachable through the
egress proxy), proxy system properties configured, existing Android SDK
(android-34/build-tools 34) reused. Every attempt failed identically at
Gradle daemon dispatch: `Could not dispatch a message to the daemon`
(broken pipe on 127.0.0.1) — a sandbox networking limitation, not a code
failure; the daemon itself starts and advertises correctly. Also note
Capacitor 9 targets compileSdk 37, newer than the local SDK 34.
GitHub Actions runners have JDK 21 + current Android SDK, so CI is the
reliable build path. Local JDK/Gradle downloads live in `tools/` and are
gitignored (not part of the repo).

## Verified vs. still needs device/CI testing
Verified here: bank correctness (SymPy), verifier adversarial behavior,
type safety, web build, layout at 360×800 and 720×1600, Arabic RTL,
zero console errors, offline-by-construction (no permissions, no CDN,
all assets bundled).
NOT verified: actual APK compilation (CI will prove it), installation and
touch feel on the Galaxy M12, hardware back button on device, airplane-mode
play on device, long-session performance. **His phone is the real test.**

## How to grab & install the APK (3 steps)
1. Push this project to `github.com/salbatro-p/Maths-universes` (main branch).
2. Open the repo's **Actions** tab → latest *Build Math Universes APK* run →
   download the `Math-Universes-debug-apk` artifact.
3. Copy `Math-Universes-debug.apk` to the phone and install it
   (allow "install unknown apps" for the file manager if asked).

## v1.1.0 — 20-item improvement plan (2026-12-22)
All 20 items implemented (checklist in PROGRESS.md). Bank v2: 189 problems
(21 topics x 9; original 168 IDs stable + 21 diversity families), 95 traps
with named categories and paired valid variants, interval + scalar-or-DNE
kinds, method/hint/rubric/elo/modeTags on every item, deterministic
serialization with SHA-256 gate, dual JSON-Schema + strict-Zod contract.
Game: method-recognition phase, hint+retry, paired Grader, misconception
stats, deadline timers, Daily Session, haptics without VIBRATE permission
(navigator.vibrate only; @capacitor/haptics deliberately not used because
it merges the VIBRATE permission and would break zero-permission).
Exact verification (real runs): verify_bank TOTAL PASS 3574 FAIL 0,
math 189/189; pytest 203 passed; Vitest 122 passed; Playwright E2E
4 passed locally; tsc -b 0 errors; npm run build PASS; cap sync PASS;
screenshots 360x800 + 720x1600, 0 console errors.
Version bumped: versionName 1.1.0 / versionCode 2 (installs as update).
Still needs device/CI: APK compilation in CI, install-over-v1.0, touch,
back button, airplane mode and haptics feel on the Galaxy M12.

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
