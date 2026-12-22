# Third-Party Notices

Math Universes reuses the following open-source building blocks.
All licenses are permissive (MIT / Apache-2.0 / ISC). No GPL/copyleft code.

| Package | Purpose | License |
|---|---|---|
| React + React DOM | UI framework | MIT |
| Vite | Build tool / dev server | MIT |
| TypeScript | Type system | Apache-2.0 |
| Capacitor (@capacitor/core, android, app, cli) | Android shell, back-button routing | MIT |
| KaTeX | Math rendering (fonts/CSS bundled locally, zero CDN) | MIT |
| mathjs | Safe AST expression parsing (no eval) | Apache-2.0 |
| Zustand | State management + persistence | MIT |
| Zod | Question-bank schema validation | MIT |
| framer-motion | UI animation / game feel | MIT |
| lucide-react | Icons | ISC |
| canvas-confetti | Celebration particles | ISC |
| Vitest | Unit/adversarial tests | MIT |
| SymPy (build-time only) | Question generation + verification | BSD-3-Clause |
| pytest (build-time only) | Bank tests | MIT |

The SM-2 spaced-repetition algorithm is implemented from Wozniak's published
pseudocode (canonical algorithm description, ~25 lines in `src/lib/sm2.ts`).

No third-party starter template was used: the project was scaffolded with the
official Vite `react-ts` template and the official Capacitor Android platform,
per the fail-fast rule in the build directive.
- @playwright/test 1.66.1 — Apache-2.0 (dev/E2E only, not shipped in APK)
