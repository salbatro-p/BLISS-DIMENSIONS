# Third-Party Notices

BLISS DIMENSIONS reuses the following open-source building blocks.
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
| ts-fsrs 5.4.2 | FSRS spaced-repetition scheduling | MIT |
| Three.js 0.188.0 | 3D world engine (WebGL) | MIT |
| Rapier 3D (@dimforge/rapier3d-compat 0.21.0) | Character-controller physics (lazy WASM chunk) | Apache-2.0 |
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

## 3D assets (public/assets3d/) — CC0 1.0 + 2× CC-BY 3.0

74 of the 76 bundled 3D models are CC0 1.0 (public domain dedication,
https://creativecommons.org/publicdomain/zero/1.0/): free for personal,
educational and commercial use; attribution is not legally required and is
given here as credit. The two exceptions are CC-BY 3.0 (attribution
required, given below). Per-asset source URLs and license evidence are
recorded in `public/assets3d/manifest.json` (checked 2026-12-22); the
v2.1 audit is in `docs/ASSET_AUDIT_v21.md`.

- **Quaternius** (https://quaternius.com) — CC0. Hero "Hooded Adventurer",
  the creature companions (Dragon, Ghost, Mushroom King, Cactoro, Yeti,
  Frog, Dino, Green Blob, Mushnub, Armabee, Goleling from the *Ultimate
  Monsters* pack; Fox, Wolf and Horse from *Ultimate Animated Animals*),
  the far-continent enemies (Zombie, Demon, Giant, Elf from the *Ultimate
  Animated Character Pack*), boats/ship/dock (*Pirate Kit*), and
  environment dressing (hut, ruin column/arch, guard tower, castle gate,
  crystal, cloud, bridge, cactus, snow pine, banner, windmill, temple,
  mountain group, torch, bonfire). Obtained from the author's Poly Pizza
  uploads (https://poly.pizza/u/Quaternius), each model page stating
  "CC0 1.0" / "Public Domain (CC0)"; the Elf pack page states License
  CC0 (official Drive download was quota-blocked, GLB taken from a
  converted mirror whose file embeds "CC0 1.0 … By Quaternius").
- **Kenney** (https://kenney.nl) — CC0. Environment props from the
  *Nature Kit*, *Survival Kit*, *Fantasy Town Kit* and *Pirate Kit*
  (trees, rocks, campfire, chest, fences, workbenches, tent, house
  walls/roofs, market stall, cart, shipwreck, etc.). Each kit page
  states "CC0 License".
- **Kay Lousberg / KayKit** (https://kaylousberg.itch.io) — CC0. Shrine,
  Grave and Tree Dead Large Deco, from the author's Poly Pizza uploads
  (https://poly.pizza/u/Kay%20Lousberg), each model page stating
  "CC0 1.0".
- **Poly by Google** — **CC-BY 3.0**
  (https://creativecommons.org/licenses/by/3.0/), attribution required:
  "Hang glider" (https://poly.pizza/m/4WmEAyjrvW5) and "Wizard hat"
  (https://poly.pizza/m/7VVumyY7L_u), via Poly Pizza. These two models
  are used unmodified except for format-level optimization (prune/
  dedupe); no endorsement is implied. This attribution must also appear
  in the in-game credits.

Models were optimized for the offline APK (unused/duplicate animation
clips stripped, textures capped at 512px and embedded, glTF-Transform
prune/dedupe/resample; the Elf's meshopt/quantization decoded; no
geometry compression remains, plain GLTFLoader loads every file).
No Mixamo, CC-BY-SA, GPL or NC assets are used.

## v2.2 additions (all CC0 1.0)

- **Kay Lousberg / KayKit** — Forest Nature Pack 1.0 FREE (trees,
  bushes, rocks, grass) and Adventurers 2.0 FREE (Rogue Hooded hero +
  Rig_Medium animations), https://kaylousberg.itch.io — CC0 per
  License.txt in each pack.
- **Quaternius** — Stylized Nature MegaKit (textured trees, bushes,
  flowers, ferns, rocks, mushrooms), https://quaternius.itch.io — CC0.
- **Poly Haven** — HDRI sky (environment lighting) and PBR ground
  textures (grass/sand/rock/snow/path), https://polyhaven.com — CC0.
- **OpenGameArt** — CC0 alpha grass/vegetation cards
  (grassbushcc005, grassbushcc006, vegetation_grass_card_03).

Full audit: docs/ASSET_AUDIT_v22.md. Per-asset records in
public/assets3d/manifest.json.

## v2.3 additions (96× CC0 1.0 + 3× CC-BY 3.0)

- **Kay Lousberg / KayKit** (https://kaylousberg.itch.io) — CC0, free
  tiers only: Skeletons 1.1 (Warrior/Mage/Minion + Rig_Medium
  animations), Dungeon 1.1 (gold chest, coins, key, banners),
  Platformer 1.0 (race flags, finish sign, star), Halloween Bits
  (crypt, jack-o-lantern, lantern post, orange pine), Holiday Bits
  (snowman, present), Fantasy Weapons Bits (sword/shield/staff),
  RPG Tools Bits (map, journal, pickaxe, magnifying glass),
  Resource Bits (gold nuggets), Medieval Builder 1.0 (castle,
  watchtower, watermill, house).
- **Vuena** (https://vuena.itch.io/blocky-pets-free) — CC0 1.0 free
  samples only: animated cat, owl and pig companions.
- **Quaternius** (https://quaternius.itch.io) — CC0: LowPoly Animated
  Fish (3 fish, shark, dolphin, whale) and Animated Easy Enemies
  (spider, snake), FBX converted to GLB locally; fishing rod, lure
  and bucket of fish via the author's Poly Pizza uploads.
- **Kenney** (https://kenney.nl) — CC0: Game Icons (28 white icons),
  Interface Sounds, RPG Audio, Impact Sounds and Music Jingles
  (21 sounds total).
- **CC-BY 3.0** (https://creativecommons.org/licenses/by/3.0/),
  attribution required, used unmodified except format-level
  optimization, no endorsement implied — this attribution must also
  appear in the in-game credits:
  - "Hot air balloon" by Poly by Google
    (https://poly.pizza/m/7Fej0Jd3_Di)
  - "Race Flag" by Zsky (https://poly.pizza/m/sOBfmF9nEY)
  - "Trophy" by Casey Tumbers (https://poly.pizza/m/6Xu7mttjodo)

Full audit: docs/ASSET_AUDIT_v23.md. Per-asset records in
public/assets3d/manifest.json.

## v2.4 open-source libraries (adopted, not reinvented)

- **mistreevous** — MIT — behavior trees driving enemy AI.
- **nipplejs** — MIT — floating multitouch virtual joystick.
- **zzfx** — MIT — procedural sound effects synthesis.

## v2.5
No new runtime dependency and no new downloaded asset was added.
Systems (utility scoring, Reynolds steering, FSRS-shaped decay,
Palworld/Pokemon companion grammar, concentric rings) are
clean-room implementations of published patterns/design grammar;
existing mistreevous/zzfx/Kenney/KayKit/Quaternius notices stand.

## v2.6.0 (2026-12-23)
Slice 3 adds no dependency and no asset. Interface layout grammar
(HUD corner clusters, tab shell, party/box/detail, inventory grid,
capture readout flow) is a clean-room implementation of published
design patterns with original text/icons; no third-party names,
artwork or assets are used. Why-card data is original content
generated by tools/gen_why.py.
