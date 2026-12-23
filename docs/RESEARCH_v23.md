# RESEARCH v2.3 — consolidated summary

Date: 2026-12-23. This file consolidates the three v2.3 research
streams so a future session reads one page first, then dives into
the source doc it needs. It adds no new claims; every number below
is copied from its source doc or re-measured in the final QA pass.

| Stream | Source doc | What it decided |
|---|---|---|
| AAA fun loops | `docs/RESEARCH_v23_funloops.md` | Title/Continue, tutorial chain, companion verbs, cadence director |
| Asset hunt | `docs/ASSET_AUDIT_v23.md` | 99 new CC0/CC-BY assets, 5,974,413 bytes, per-asset manifest evidence |
| Bug audit | `docs/AUDIT_v23_bugs.md` | Root causes + fix plans for hero flash, walking→overlay only, equation order |
| Full review | `docs/REVIEW_v23.md` | 19 angles + 3 lenses, defect list, re-check section appended at integration |
| OSS harvests (prior) | `docs/ALL_WORLD_HARVEST.md`, `docs/GTA_MAP_HARVEST.md` | Micro-details + radar/atlas contracts, re-expressed, no code copied |

## 1. Fun loops (RESEARCH_v23_funloops.md)

Reference class: Palworld / Minecraft / BOTW / Genshin first-10-
minutes, Left 4 Dead director cadence, Halo "30 seconds of fun",
companion-design space (ACM Mindtrek 2021). Honesty note from the
source: cadence seconds are design targets derived from secondary
summaries, not measurements of the reference games.

Transferable cores adopted in v2.3:

- **First 10 minutes:** control within seconds → one verb taught by
  doing → visible reward → reward unlocks next verb → long-term
  promise shown early (title vista + promise strip, tutorial chain
  look→move→companion→flash/produce→ring, handbook claims).
- **Cadence:** something every 30–60 s, not a fight every 30 s.
  Director invariants: micro-beats every 35–50 s of movement, full
  encounter at least every ~60 s of movement, per-type cooldowns
  re-roll instead of stalling, pity rule after consecutive failures,
  safe zones (plaza/cities/campfire) never ambush.
- **Companions as verbs:** scout/guard/sing/gather/craft/cook jobs,
  partner skill charged only by correct production (never answers),
  react/intercept/warn visibly in encounters.
- **Title/UX:** Continue first when a save exists, New Game confirms
  over a save, Settings/How-to/Credits panels, loading splash lifts
  only when the real hero is settled.
- **Not transferred:** energy/resin gating, gacha, paid mechanics,
  FOMO/shame — against owner law. Pacing only.

## 2. Assets (ASSET_AUDIT_v23.md)

99 assets added, 5,974,413 bytes (budget ≤6 MB); pack total 229
assets / 18,967,798 bytes. 96× CC0 1.0 + 3× CC-BY 3.0 (hot-air
balloon by Poly by Google, race flag by Zsky, trophy by Casey
Tumbers — credited in `THIRD_PARTY_NOTICES.md` and in-game credits;
with the two v2.1 CC-BY models the in-game note now reads
224/229 CC0 + 5 named CC-BY).

Groups: KayKit skeletons (Warrior/Mage/Minion, Rig_Medium clips
merged), Quaternius spider/snake + animated fish/shark/dolphin/
whale, Vuena CC0-sample cat/owl/pig companions, KayKit castle/
watchtower/watermill/medieval house/crypt/lantern-post/orange pine/
snowman landmarks, race/fishing/treasure/quest props, 28 Kenney
UI icons, 21 Kenney OGG sounds. Textures ≤512 px, no geometry
compression, plain GLTFLoader.

Searched and honestly rejected (details in audit): Sketchfab
(download 401 without OAuth), CGTrader/TurboSquid (account +
royalty-free terms, not CC0/CC-BY), Poly Haven models + ambientCG
(photoreal style clash, heavy), OpenGameArt (inconsistent vs
KayKit/Kenney), Quaternius Cute Fish Drive pack (download failed
twice, substituted), Kenney Racing Kit (DAE-only), paid tiers of
every pack (not touched).

Final-integration wiring (this pass): enemy variety rotates across
risk POIs and encounter figures (bandits = skeleton minion/mage,
guardian/duel = skeleton warrior, mimic/night = spider/snake);
cat/owl/pig become the mist-lynx/crystal-owl/forge-boar companion
models; castle/watchtower/watermill/house/crypt join city dressing
+ spawn-vista landmarks; challenge rings plant their GLB prop
(finish sign, fishing bucket, gold chest, watchtower…); animated
sea life + camp pig run swim/idle clips; Kenney samples layer over
procedural SFX with fallback. Registered-but-not-wired: 28 UI icons
(lucide remains the UI icon system; swapping it is churn without
player gain) and a few quest props (sword/shield/staff/pickaxe/
present/key/coin/lure/star/trophy/race-flag/green+yellow flags/
banner-red is wired via shrine challenge) — all in manifest +
credits, available to future beats.

## 3. OSS / engine building blocks

Permissive only (MIT/Apache-2.0/ISC/BSD-3), full table in
`THIRD_PARTY_NOTICES.md`: React, Vite, TypeScript, Capacitor,
KaTeX (bundled, zero CDN), mathjs AST (no eval), Zustand, ts-fsrs,
Three.js 0.188, Rapier 3D compat (Apache-2.0, lazy WASM), Zod,
framer-motion, lucide-react, canvas-confetti; SymPy/pytest at build
time; Playwright dev-only. SM-2 from Wozniak's published
pseudocode. Owner's All-Micro-Details-World harvests re-expressed
as contracts (soundscape, radar/atlas) — no Godot code or assets
copied. No GPL/copyleft, no Mixamo, no CC-BY-SA/NC assets.

## 4. What research did not prove

Nothing here is device-verified. Galaxy M12 fps/touch/thermals/
install remain the owner's test; headless SwiftShader numbers are
labelled as such wherever they appear. AAA gap summary lives in
`docs/REVIEW_v23.md` re-check section + FINAL_REPORT v2.3.
