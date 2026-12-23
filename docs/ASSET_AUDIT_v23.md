# Asset Audit v2.3 — Companions, Bosses, Minigame Props, Icons & Sounds

Date: 2026-12-23. Curated upgrade set added to `public/assets3d/`:
**99 assets, 5,974,413 bytes added** (budget ≤6 MB), pack total now
229 assets / 18,967,798 bytes. 96× CC0 1.0 + 3× CC-BY 3.0 (credited in
`THIRD_PARTY_NOTICES.md`, must also appear in in-game credits).
Textures ≤512px (most 256px), no geometry compression, plain
GLTFLoader loads every GLB. No `src/` code was touched; wiring these
into gameplay/title screen is the v2.3 build's job.

## What was added and why

| Group | Assets | Source (all free tiers) | License |
|---|---|---|---|
| Boss/enemy variety | Skeleton Warrior (boss), Skeleton Mage, Skeleton Minion — each with 8 Rig_Medium clips merged by bone name (Idle/Walk/Run/Jump/Land/Hit/Death/Throw, same names as hero-rogue-hooded); Spider (5 clips), Snake (4 clips) | KayKit Skeletons 1.1 FREE (kaylousberg.itch.io/kaykit-skeletons); Quaternius Animated Easy Enemies | CC0 |
| Companions | Cat, Owl (fly clip), Pig — 10 clips each (idle/walk/run-or-fly/jump/eat/sit/attack/call/hit/death), LOD0 only, ORM map dropped, albedo capped 512 | Vuena Cute Pets & Wildlife FREE samples (vuena.itch.io/blocky-pets-free) | CC0 (sample only; full pack is paid royalty-free — not used) |
| Fishing minigame | Fishing rod, lure, bucket of fish; animated Fish 1/2/3, Shark, Dolphin, Whale (Swim clip each) | Quaternius via Poly Pizza + LowPoly Animated Fish pack (FBX→GLB locally) | CC0 |
| Race minigame | Flags red/blue/green/yellow, finish sign, collectible star, checkered race flag | KayKit Platformer 1.0 FREE; Zsky via Poly Pizza | CC0; race flag CC-BY 3.0 |
| Treasure/rewards | Gold chest, coin stack, coin, key, gold nuggets, sword+shield wall trophy, present, trophy, banner | KayKit Dungeon 1.1 / Resource Bits / Holiday Bits FREE; Casey Tumbers via Poly Pizza | CC0; trophy CC-BY 3.0 |
| Quest/hero props | Sword, shield, staff, treasure map, journal, pickaxe, magnifying glass | KayKit Fantasy Weapons Bits + RPG Tools Bits FREE | CC0 |
| Title-screen vista | Castle, watchtower, watermill, medieval house, hot-air balloon, crypt, jack-o-lantern, lantern post, orange pine, snowman | KayKit Medieval Builder 1.0, Halloween Bits, Holiday Bits FREE; Poly by Google via Poly Pizza | CC0; balloon CC-BY 3.0 |
| UI icons | 28 white 100×100 icons in `ui/icons/` (star, trophy, medals, lock, gear, audio/music, target, leaderboard…) | Kenney Game Icons (kenney.nl/assets/game-icons) | CC0 |
| Sounds | 21 OGG in `audio/` (UI click/select/confirm/error/back/open/close/drop/bong, coins, book, door, chop, draw blade, grass footstep, hits, 2 jingles) | Kenney Interface Sounds / RPG Audio / Impact Sounds / Music Jingles | CC0 |

Per-asset ids, sizes, triangles, bbox, animation names, embedded
texture sizes, source URLs and license evidence:
`public/assets3d/manifest.json` (last 99 entries).

## License verification (per source, checked 2026-12-23)

- KayKit itch.io pages list asset license "Creative Commons Zero
  v1.0 Universal" in the page metadata (Skeletons, Dungeon,
  Platformer, Halloween, Holiday, Weapons, RPG Tools, Resource) and
  each zip's `License.txt` states CC0. Medieval Builder page text:
  "all included game assets are public domain (Creative Commons
  Zero) licensed". Only the FREE tier files were downloaded; paid
  EXTRA/SOURCE tiers (e.g. Skeleton Golem boss) were not touched.
- Vuena page: "Licence CC0 1.0 (public domain) for this sample
  only"; `LICENSE.txt` in each zip waives rights under CC0 1.0 for
  cat/fox/owl and pig/sheep/cow respectively. (Fox/sheep/cow were
  downloaded but cut for the 6 MB budget — see gaps.) The page
  carries an "AI Assisted" disclosure and states the clips are
  procedural and no AI-generated meshes/textures were used.
- Quaternius itch.io pack pages state "CC0 License
  https://creativecommons.org/publicdomain/zero/1.0/".
- Poly Pizza model pages state the licence per model ("CC0 1.0" for
  the Quaternius rod/lure/bucket; "CC-BY 3.0" for balloon/race
  flag/trophy — credited).
- Kenney pack pages state "CC0 License" / "Download this package
  for free, CC0 licensed"; `License.txt` in each zip states CC0.

## Processing

- KayKit glTF props converted to GLB (glTF-Transform), shared atlas
  texture downscaled to 256px JPEG and embedded per file.
- Skeletons shipped without animations; Rig_Medium General +
  MovementBasic clips merged in by bone name (69 channels/clip,
  0 misses), renamed to the hero's convention. No attack clip exists
  in Rig_Medium General/MovementBasic — Throw is the closest
  offensive clip; a real melee/ranged set lives in the separate free
  KayKit Character Animations pack (not merged here, budget).
- Vuena GLBs: LOD1 mesh and idle_alt/sleep/assist clips stripped,
  ORM texture dropped (roughness 0.9, metalness 0), albedo
  2048→512 JPEG. ~440–500 KB each — animation data dominates.
- Quaternius FBX converted with FBX2glTF, then prune/resample.
- Scales vary wildly and MUST be normalised by `bbox.size` in code:
  hot-air balloon ~83 units tall, race flag ~31, shark ~16 long,
  whale ~31 long, fishing rod ~6.3, cat/owl/pig ~0.6, castle ~2.5,
  skeletons ~2.2–2.6, spider ~5.9 wide.

## Sources searched and honestly rejected / not used

- **Sketchfab**: search API works without auth and CC0 models exist,
  but the download endpoint returns **401 without an OAuth token** —
  no account, no download. Not used.
- **CGTrader / TurboSquid free**: download requires an account;
  licences are royalty-free marketplace terms (no standalone
  redistribution), not CC0/CC-BY. TurboSquid also 403s automated
  access. Not used.
- **Poly Haven models**: CC0 and API-friendly, but photoreal and
  heavy (e.g. treasure_chest diffuse alone is 11 MB at 4K JPG) —
  style clash with the KayKit look. Textures/HDRI already in pack
  from v2.2; no new models taken.
- **ambientCG**: verified CC0 (ambientcg.com/license), but
  photoreal PBR materials only — same style clash, and ground PBR
  is already covered. Nothing taken.
- **OpenGameArt**: searched (CC0 filter); quality/style inconsistent
  vs KayKit/Kenney and everything needed was already covered by
  verified packs. Nothing taken this round (grass cards from v2.2
  remain).
- **Quaternius Animated Cute Fish Pack** (50+ cute fish + rods):
  only distributed via a Google Drive folder from quaternius.com;
  Drive download failed twice (proxy/quota errors). Substituted
  with the itch.io LowPoly Animated Fish pack + Poly Pizza rod/lure.
- **Quaternius Fantasy Props MegaKit / Bestiary**: CC0 but 143 MB /
  45 MB zips; Dungeon+Resource bits already cover treasure props.
  Not downloaded.
- **Kenney Racing Kit 3D**: CC0 but DAE-only models (no glTF);
  KayKit Platformer flags + CC-BY race flag cover the race need.
- **itch.io other authors**: Vuena was the standout CC0 find.
  "Cute Cube Pets" free starter and similar packs are
  royalty-free/no-redistribution, not CC0/CC-BY — rejected.
  A CC0 "Low Poly Brazil Props Kit" (fishing rod, canoe, capybara)
  exists but style/quality is below KayKit; not used.
- **KayKit paid tiers** (Skeleton Golem boss, extra dungeon/
  platformer content): not free, not touched.

## Verification done

- Every manifest entry's file exists on disk with matching
  `sizeBytes`; added total 5,974,413 ≤ 6,000,000 bytes.
- All embedded GLB textures ≤512px (checked programmatically).
- 20 representative new GLBs (skeletons, spider, snake, cat, owl,
  pig, fish, shark, castle, balloon, chest, rod, flag, trophy,
  crypt, snowman, bucket, watchtower) loaded and rendered in
  three.js headless Chromium; all animations found and played
  (Idle/Swim), no load errors. Contact-sheet checked visually:
  companions/spider/snake/crypt/balloon read clearly in KayKit
  style. Not device-tested on the Galaxy M12.
- All 21 OGG sounds decode (ffprobe).

## Gaps / follow-ups for the build

- No hero replacement: KayKit Adventurers free tier is already the
  hero; no better free CC0 hero was found (Vuena-style quality does
  not exist for humanoids free). Cat/owl are the companion upgrade.
- Skeleton attack animation: merge KayKit Character Animations
  (free, CC0) combat clips if boss fights need real attacks.
- Cut for budget but verified CC0 and re-downloadable: Vuena fox/
  sheep/cow, Skeleton Rogue, Quaternius wasp/rat/manta ray,
  KayKit lighthouse-equivalents, gold bars, coin piles. Each is
  ~0.4–0.6 MB for animated ones — only add if budget grows.
- CC-BY credits (balloon, race flag, trophy + the two v2.1 models)
  must appear in the in-game credits screen.
