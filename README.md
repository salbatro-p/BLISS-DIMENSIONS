# Math Universes (CalcForge)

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
Push to GitHub → **Actions** tab → latest *Build Math Universes APK* run →
download the `Math-Universes-debug-apk` artifact → install on the phone.

See `SPEC.md`, `ARCHITECTURE.md`, `PROGRESS.md`, `QA_REPORT.md`,
`FINAL_REPORT.md`, `THIRD_PARTY_NOTICES.md`.
