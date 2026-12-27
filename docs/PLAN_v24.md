# PLAN v2.4 — Math Universes

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-23. Status: **plan, not shipped.** Nothing in this document is
device-verified; the Galaxy M12 remains the real test. v2.4's job is not
"more content". It is to close the gap between a strong learning core and a
world that still feels like a diorama around one overlay: enemies that act,
movement verbs that exist, controls that feel analog, audio with a place in
the world, and encounters that surprise without ever breaking the owner's
laws.

Owner laws that every item below must obey (non-negotiable):

- Production only in the world. No MCQ anywhere in encounters; assembling
  the answer tile by tile from memory is the combat verb.
- Accuracy, no misconceptions. A mechanic that teaches a false condition,
  a false sign, or a false statement order is a bug, not a feature.
- Zero-knowledge entry: flash teaches before it demands; first encounters
  are gentle; loss is forgiving and recoverable (stolen pool).
- Tokens = shop currency, earned only by production. XP = unspent hero
  power, lost only by neglected review. Huge XP only after verified
  memorization. Sea = mastery gate; exam continent beyond it.
- Third-person, child-simple surface, clean near-empty play screen,
  GTA-style small map fixed at the side, tap to expand to the full map.
- TR + AR (Fusha) everywhere, RTL correct, math always LTR-isolated.
- Offline, zero permissions, free license-verified assets only, harmonious
  art direction, M12 budget. No from-scratch assets; systems/code are ours.
- Visual-review loop: shoot, look, fix, re-shoot. Delivery law: test
  everything ourselves, report item-by-item what was and was not tested.
  No version is final until the owner playtests on the M12 and says it
  grips him.

Companion docs: `docs/REVIEW_v23.md` (19-angle review),
`docs/AUDIT_v23_bugs.md`, `docs/RESEARCH_v23*.md`. This plan assumes their
findings; it does not re-litigate them.

---

## 1. Brainstorm record

Raw ideas thrown at the wall for v2.4, with the verdict and the reason.
Kept = in the prioritized plan (§6). Parked = good, not v2.4. Killed =
rejected on principle, budget, or owner law.

### 1.1 Movement and body verbs

| Idea | Verdict | Why |
|---|---|---|
| Dodge roll (double-tap / button, i-frames vs hazard/stalker pressure) | **Kept** | Cheapest verb that makes enemies feel dangerous; Genshin/BOTW grammar; one clip + velocity burst on the Rapier controller. |
| Crouch / sneak (slower, quieter, wolves detect later) | **Kept** | Gives night a stealth answer besides fighting; pairs with horror stalker. |
| Climb (stamina-gated, marked surfaces first: towers/ruins) | **Kept, scoped** | BOTW signature, but free-climb-anything is a physics/animation project. v2.4: authored climb volumes only. |
| Glide from heights | Parked | Needs air control, landing, camera work, and a reason (vertical world) we do not have yet. Revisit after climb. |
| Grappling hook / swing | Parked | Fun, but rope physics + level design to justify it is a version of its own. |
| Slide / parkour vault | Parked | Animation-set problem (rig mismatch, §5); revisit if a compatible clip set appears. |
| Swim overhaul (real stroke, dive, breath) | **Kept, scoped** | Fix swim+jump bug and fake clip first; dive/breath only if a water region needs it. |
| Mount tricks / mounted production | Parked | Mounts are transport in v2.4; production while galloping fights readability. |
| Unified stamina (sprint/climb/swim/dodge share one wheel) | **Kept** | Today stamina is mount-only, which reads as a bug. One resource, BOTW grammar, HUD wheel. |

### 1.2 Combat and enemy AI

| Idea | Verdict | Why |
|---|---|---|
| Behavior trees for figures (approach, telegraph, demand, react, flee/celebrate) | **Kept** | Enemies were static figures with an attack loop. This is the single largest "not a game" tell. mistreevous (§5). |
| Wire `applyKnockback` (currently dead code) into hazard/stalker/bandit shoves | **Kept** | Dead code that already exists; knockback sells danger without HP bars. Or delete it — but wiring is cheaper than the feel it buys. |
| Enemy HP / damage numbers / weapon swings | Killed | The production IS the attack. A sword layer would compete with memorization and invite MCQ-by-sword. |
| Boss phases (shield → split → enrage timer) | **Kept via modifiers** | Modifier stacking at difficulty 3 is our boss-phase system (§1.3), no new boss engine. |
| Companion combat commands (attack/guard/fetch) | Parked | Companions need reactions and initiative first (REVIEW §3); commands after they feel alive. |
| Capture creatures by reciting their rule | Parked | Palworld-shaped and tempting, but capture economy + roster UI is a version. Companions already exist. |
| Elemental reactions (sign × condition = reaction) | Parked | Genshin-shaped; our "elements" are math structures. Revisit when mirror/shielded prove out. |

### 1.3 Encounter modifiers (the surprise layer)

All eight **kept and implemented as pure logic** in `src/lib/encounters.ts`
(see §7 for the integration contract). Brainstorm principle: a modifier
changes *how* production is staged, never *what* the correct answer is,
never raises the stake, and is telegraphed before production starts.

| Modifier | Surprise | Production tie |
|---|---|---|
| Tile-thief 🦊 | A needed tile is snatched and hidden | Produce the rest from memory; the tile returns for final placement |
| Mirror enemy 🪞 | Sign-flipped twins mixed into the bank | Produce the true sign from memory; decoys are never the answer |
| Splitter 🧩 | Enemy splits in two | Produce the rule in two halves, in order |
| Shielded 🛡️ | Shield blocks the answer | Condition tile must be produced first (casting order only; written statement stays canonical) |
| Timer curse ⏳ | Clock shrinks | Every correct tile refunds seconds — production feeds the clock |
| Terrain hazard 🌋 | Ground cracks toward you | Correct tiles push it back; wrong attempts advance it one step; never instant-fail |
| Horror stalker 👁️ | Something approaches at night | Idle/silence lets it closer; every correct tile banishes it a step |
| Combo chain 🔗 | Three rules linked | Flash shortens per link, reward grows; breaking the chain only resets the multiplier |

Killed modifier ideas: reversed tile order (teaches false statement order),
randomly deleting bank tiles mid-production (unfair, unreadable), MCQ
"quick choice" phases (owner law), stake-doubling curses (loss must stay
forgiving), screen-shake/flashbang horror (photosensitivity, §8).

### 1.4 World, UI, audio

| Idea | Verdict | Why |
|---|---|---|
| Per-region palette/vegetation/prop identity | **Kept** | Regions are currently one biome look; navigation relies on labels because land says nothing. |
| NPC schedules / inhabited cities | Parked | Cities need inhabitants, but schedules are a simulation layer; static-but-reactive figures first. |
| Seasons / dynamic weather systems | Parked | Rain exists visually; a weather *system* (effects on play) after audio ambience. |
| Fishing / cooking / gathering verbs | Parked | Minecraft/Palworld fun is verbs on objects, but each verb needs animation + economy. One verb per version, chosen by playtest. |
| Photo mode | Parked | Cheap and delightful, but not before controls/camera collision. |
| Heading-up minimap option (keep north-up full map) | **Kept** | Radar is a north-up canvas today; GTA grammar is heading-up at the side. Offer both; default heading-up, full map stays north-up. |
| One icon language (kill emoji+Lucide mix in HUD) | **Kept, staged** | Emoji render per-device and clash with 3D art. Kenney UI CC0 adopt-later (§5); interim: Lucide-only HUD, emoji only in-world speech. |
| Spatial audio (distance/pan for figures, POIs, water, campfire) | **Kept** | Procedural audio has no spatialization; the world is acoustically dead. Web Audio PannerNode is free. |
| Generative music states (day/night/encounter/victory) | **Kept, scoped** | No music at all is the cheapest large win. Downloaded CC0 loops or procedural pad; zzfx for SFX (§5). |
| Voice acting / companion speech | Killed for v2.4 | No budget, no pipeline, TR+AR doubles it. Text + vocalization bleeps only. |

---

## 2. Gap comparison — reference games vs us

Terse cells by design. "Us" = v2.3 as reviewed, including the known facts
from the v2.4 brief. Severity: **P0** breaks the core promise, **P1** major
fun/trust damage, **P2** noticeable, **P3** polish.

| System | Palworld | Minecraft | BOTW | Genshin | Us (v2.3) | Gap |
|---|---|---|---|---|---|---|
| Movement | Run/sprint/climb/glide/swim, mounts fly | Walk/sprint/sneak/swim/elytra, block-true | Climb anything, glide, swim, stamina wheel | Sprint/climb/glide/swim, stamina, dash | Walk/sprint/jump/swim/mount/boat; **no climb/dodge/crouch**; **swim+jump bug** (jump fires while swimming); **stamina mount-only**; swim/ride clips faked | **P0** verbs missing; stamina reads broken |
| Combat / AI | Pals fight, capture, elemental, ragdolls | Mobs with behaviors, knockback, projectiles | Enemy AI, physics toybox, flurry rush | Elemental reactions, boss phases, i-frame dash | **Enemies were static figures** with one attack loop; **`applyKnockback` dead code**; no approach/telegraph/flee; production overlay does all the acting | **P0** nothing in-world threatens or reacts |
| Encounters | Wild spawns, raids, boss towers | Night spawns, structures, raids | Shrines, camps, Lynels, blood moon | Domains, world bosses, commissions | 12 types, flash→produce, stolen pool; **director pacing good** (micro-beats 35–50s, encounters 120–180s, grace, safe zones); sites visible; but one overlay shape, no modifiers until v2.4 lib layer | **P1** pacing solved, surprise not yet staged |
| Controls | Configurable, analog, lock-on | Configurable, precise | Context verbs, lock-on, gyro aim | Analog stick, dash, configurable mobile layout | Fixed joystick, **binary speed** (analog stick, cliff sprint), fixed camera sensitivity, no settings, controls mirror with RTL language | **P1** functional defaults frozen in code |
| UI | Diegetic menus, handbook, map pins | Inventory/crafting grids, minimal HUD | Minimal HUD, Sheikah map, quest log | Hierarchical menus, tracker, map pins | Clean play screen (GTA grammar) but menu = debug panel + systems spreadsheet; **radar north-up canvas**; **emoji+Lucide mix**; no settings screen | **P1** HUD close, everything behind menu is not |
| Audio | Full score, ambience, creature voices | Iconic sparse music, positional SFX | Sparse piano, positional world audio | Orchestral score, ambience, voice | **Procedural audio, no spatial** placement, no music, no ambience, no mute/volume | **P0** cheapest large win available |
| World | Biomes, bases, automation, day/night danger | Infinite voxels, biomes, structures | Handcrafted regions, landmarks, weather | Regions with identity, cities, NPCs | Large map, cities/gate/sea landmarks, day/night, rain; one biome look, pop-in inside fog range, cities uninhabited, flat water | **P1** structure right, identity missing |
| Progression | Level/tech tree/base tiers | XP/enchanting/Nether/End gates | Shrines→stamina/hearts, Divine Beasts | Adventure rank, ascension, domains | Verified-mastery gate + FSRS + sea gate (principled, better than references for learning); but geography contradicts curriculum order, calendar gate invisible, insight currency has no sink | **P1** gate strong, wiring porous |

What we already have that the references do not: a SymPy-verified problem
bank, production-only minting, a verified-mastery gate (spaced sessions +
mechanics + near-miss + condition), FSRS scheduling, zero permissions,
fully offline. v2.4 must not trade any of that away for spectacle.

Strengths to build on, stated plainly so we do not break them:

- **Director pacing is good.** Micro-beats, encounter cadence, global
  grace, safe zones, no-repeat, pity after failures, site agency. Do not
  re-tune casually; modifiers layer on top of it.
- **Rapier kinematic controller is good.** Sliding, autostep, slope limits,
  analytic terrain (cannot fall through the world), graceful WASM fallback.
  New verbs extend it; they do not replace it.
- Locomotion clips with stride-synced timeScale and crossfades; sprint FOV
  kick; blob shadow. The plumbing is sound.

---

## 3. What NOT to reinvent

Each of these already exists, works, and is tested. v2.4 extends them.

1. **The flash→produce core** (`buildFlashPlan`, semantic `fragmentTile`,
   per-rule condition tiles, KaTeX parse gate). Modifiers stage around it.
2. **The director** (`lib/director.ts` pacing invariants + simulation
   tests). New events plug into its beat/encounter slots.
3. **The Rapier controller + analytic terrain.** No custom physics engine,
   no dynamic-body toybox in v2.4.
4. **The mastery/power/economy laws** (production-only mint, XP as power,
   stolen pool, training farm closure). Modifiers pay bonuses only.
5. **The save schema discipline** (versioned, Zod-validated, migrations).
   New state (modifier stats, settings) enters via migration + defaults,
   never by breaking old saves. The silent-wipe fix (backup slot,
   quarantine, warn) is a prerequisite, not an option.
6. **The asset pipeline** (manifest GLBs, instancing, distance culling,
   adaptive quality ladder, draw-call budget test). New assets enter
   through it with license records, or not at all.
7. **TR+AR data parity** (every string key bilingual by construction).
   New strings land in both languages in the same commit.
8. **Behavior trees, joystick, SFX synthesis** — adopted libraries (§5),
   not hand-rolled state machines / touch math / oscillator recipes.

---

## 4. Honest AAA ceiling

The owner bar is literal AAA-survival diversity, excitement, mystery and
addiction, third-person, child-simple surface. Here is what that can and
cannot mean on this stack, said plainly so planning stays honest.

**Achievable (and therefore required):** AAA *systems grammar* — director
pacing, telegraphed encounters, behavior-tree figures, dodge/climb/crouch
verbs, unified stamina, spatial audio, music states, heading-up minimap,
tracker-first HUD, settings, accessibility options, region identity,
reward celebration moments. All of this is design + code, not budget.
Palworld itself proved a small team can ship the grammar.

**Not achievable in v2.4, probably not on this stack at all:**

- Content volume: Genshin/BOTW ship hundreds of authored quests, voiced
  characters, cinematics, and handcrafted regions from teams of hundreds.
  We ship systems that generate variety (director + modifiers + FSRS)
  around a verified curriculum. That is the correct trade for one student.
- Animation fidelity: motion-captured, rig-matched clip sets for every
  verb/creature. We have KayKit clips + procedural overlays; swim/ride
  will remain approximations until a rig-compatible set is found (§5).
- Rendering: post-processing chains, dynamic GI, dense foliage simulation
  on a Mali-G52-class GPU in a WebView. Rejected on purpose (§5, §8).
- Live-service anything: servers, accounts, events, multiplayer. Offline
  zero-permission is a feature for this user, not a limitation to fix.
- Device-verified feel from the desk: fps, touch latency, thermals, and
  grip can only be judged on the M12. Headless numbers are not evidence.

**The v2.4 promise, bounded:** a world where figures approach and react,
the hero dodges/climbs/crouches with one stamina wheel, encounters
surprise through modifiers, the world sounds placed and scored, and the
first ten minutes teach all of it — measured by screenshot matrix,
simulation tests, and the owner's M12 playtest. Not "AAA". AAA-shaped,
indie-scale, honest about the difference. Nothing is called final before
his phone says it grips him.

---

## 5. Open-source adoption list

License-verified, free, harmonious with the existing stack
(Three.js + Rapier + React + Capacitor, no R3F). "Adopted" = dependency
landed for v2.4 integration; integration itself is staged in §6.

| Library | License | Decision | Why / integration note |
|---|---|---|---|
| mistreevous | MIT | **ADOPTED** | Behavior trees for encounter figures/companions (approach → telegraph → demand → react → flee/celebrate). Small, framework-free, deterministic ticks fit the director. Replaces hand-rolled figure state spaghetti. |
| nipplejs | MIT | **ADOPTED** | Battle-tested virtual joystick: analog magnitude (fixes binary speed), dead zones, multitouch with camera finger. Replaces hand-rolled pointer math; keep physical-side pinning (controls must not mirror with RTL). |
| zzfx | MIT | **ADOPTED** | Tiny procedural SFX synth with a real vocabulary (pickup/hit/jump/powerup presets) vs our samey two-tones. Pairs with Web Audio PannerNode for spatial placement; zero audio files, offline-safe. |
| yuka | MIT | Rejected / deferred | Game AI library (steering, navmesh, FSM). Overlaps mistreevous + Rapier; steering for companions may revisit later, but two AI frameworks is one too many. |
| navcat / recast (navmesh) | MIT / zlib | Deferred | Real pathfinding for figures/companions. Current anchor-chase + collision sliding is adequate for open terrain; navmesh build cost + WASM weight not justified until cities need street-level routing. |
| ecctrl | MIT | Rejected | Character controller, but React Three Fiber based. We are imperative Three.js; adopting R3F to get a controller would rewrite the engine. Rapier controller already good (§2). |
| Leaflet / MapLibre | BSD-2 / BSD-3 | Rejected for minimap | Tile-map libraries solve geographic tiles we do not have. Our radar is a north-up canvas over game coordinates; heading-up rotation is a canvas transform, not a map stack. |
| postprocessing (pmndrs) | MIT | Rejected for M12 | Bloom/DOF/vignette chains cost fill-rate the M12 does not have at 720×1600 in a WebView. Fake glow with sprites/grade; revisit only with device frame data. |
| Kenney UI pack | CC0 | Adopt-later | One authored icon/panel language to replace the emoji+Lucide mix. Staged after HUD hierarchy fix so we reskin the right layout once. |
| Quaternius Universal Animation Library | CC0 | Rig mismatch — do not adopt blindly | Excellent clips, wrong rig for our KayKit hero (bone names/proportions differ; retargeting cost + foot-slide risk). Only adopt with a proven retarget pass and visual check per clip. Swim/ride stay procedural until then. |

Rules for any future adoption: permissive license recorded in
`THIRD_PARTY_NOTICES.md`, bundle-size cost stated, offline (no CDN),
M12 frame cost measured or bounded, and a removal path if it disappoints.

---

## 6. Prioritized plan

Order is dependency order. Each phase ends with its acceptance gate;
do not start the next phase's polish while a gate is red.

### Phase 0 — Correctness and feel debt (P0)

1. Fix swim+jump: no jump while swimming/mounted; swim entry/exit
   transitions (splash cue, drag), coyote time + jump input buffer +
   variable jump height.
2. Wire `applyKnockback` into bandit shove / hazard pulse / stalker lunge,
   with collision sliding; delete it if a phase-0 playtest says no.
3. Unified stamina wheel: sprint, climb, swim-sprint, dodge share it;
   mount stamina becomes mount vigor (separate, labelled) or merges —
   decide once, label honestly in HUD. Regen rules + exhausted state.
4. Save integrity: last-good backup slot, corrupt-payload quarantine,
   warn + restore/export offer, tolerant parsing before strict validation.
5. Camera collision: raycast hero→camera, pull in, fade occluders.
6. Settings screen v1: sound/music volume + mute, camera sensitivity,
   invert Y, joystick side/size, quality (Auto/Performance/Quality),
   text size, flash-duration multiplier, timer extension. Persisted,
   migrated, TR+AR.

Gate: bug-matrix probe green (swim/jump/mount/camera course), save
corruption test restores instead of wiping, settings survive restart,
screenshot matrix re-shot and read by eye.

### Phase 1 — Body verbs and controls (P0/P1)

1. nipplejs analog joystick: speed ∝ deflection, sprint hysteresis,
   physical-side pinning in AR, left-handed option.
2. Dodge roll: button + double-tap option, stamina cost, i-frames vs
   pressure mechanics, direction from stick/camera.
3. Crouch/sneak: slower, quieter detection radius, low-profile camera.
4. Climb v1: authored climb volumes (towers, ruins, gate scaffolding),
   stamina drain, top-out mantle, fall = slide + knockback, never death.
5. Analog camera: sensitivity/invert from settings, gentle auto-align
   option, pitch range that can look up at the Gate.

Gate: control-feel checklist on device (simultaneous stick+camera, rim
sprint, dodge while moving, climb a tower, sneak past wolves), input
latency spot-check, AR layout screenshot (controls on physical sides).

### Phase 2 — Living figures and modifier staging (P0/P1)

1. mistreevous trees for encounter figures: approach-in, telegraph
   (3.2s director window), demand gesture, react to correct/wrong tile,
   flee on win / celebrate on loss. Companions: follow without hop,
   look-at, success/failure reactions, one initiative behavior each.
2. Stage the eight modifiers (§7 contract) in the encounter overlay +
   world: telegraph banner (TR+AR), thief tile flight/return, mirror
   decoys in bank, splitter halves, shielded casting order, curse clock
   refunds, hazard ring / stalker silhouette pressure track, combo chain
   across three rules with multiplier UI.
3. Modifier selection wiring: difficulty from region/director context,
   first-ever/training excluded, friendly types playful-only, bonus
   reward paid through the existing ledger path (never extra stake).
4. Reward celebration: claim moment (companion reaction, token flight,
   sound sting), "next reward in X" tracker line.

Gate: modifier matrix test (each modifier × TR/AR screenshot, production
still exact, no MCQ path), director simulation still green, figure
behavior GIFs reviewed (approach/telegraph/flee), economy sim shows
bonus faucets bounded.

### Phase 3 — Sound and place (P1)

1. zzfx SFX vocabulary per encounter type + UI taps; denied cue never
   sounds like reward; combo pitch ladder kept.
2. Spatial audio: PannerNode placement for figures, POIs, water,
   campfire, city murmur; distance attenuation tuned on phone speaker.
3. Music states: title sting, day exploration, night, encounter tension,
   victory fanfare; crossfades; mute/volume from settings; tap-to-start
   unlock. CC0 loops license-recorded, or procedural pad if loops clash.
4. Ambience: wind, birds by day, crickets/wolves by night, rain loop,
   campfire crackle. Rain stops being visual-only.

Gate: headphone + phone-speaker listen pass, mute persistence,
interruption (call/Bluetooth) check on device, bundle-size delta stated.

### Phase 4 — World identity and HUD hierarchy (P1/P2)

1. Per-region palette/vegetation/prop kits from the existing manifest;
   stronger district ground tint; landmark silhouette per Lesson City;
   night palette pass (blue ambient, warm practicals, cloud tint, stars);
   multi-puff clouds; shoreline foam band.
2. HUD hierarchy: tracked next action first (nearest quest/site/city, due
   reviews), endgame counters demoted to menu; handbook-structured menu
   (quests → travel to visited only → training), debug stats behind dev
   flag, back-button stack (panel→menu→world→home), overlays pause
   director + clock.
3. Heading-up minimap default + north-up toggle; full map north-up with
   pins for visited places; radar zoom target ≥44px.
4. Kenney UI CC0 reskin pass (adopt-later item lands here): one icon
   language in HUD/menus; emoji only as in-world speech where authored.

Gate: screenshot matrix (spawn/city/sea/gate/night/rain × 360+720 ×
TR/AR) read by eye, region-recognition check (thumbnail test), tap-count
walkthrough for start→quest→map→buy→return.

### Phase 5 — Progression honesty (P1/P2)

1. Geography serves curriculum: region order walkable 1→15 (paths,
   signposts, district placement reconciled), fast-travel only to
   visited places.
2. Calendar gate made visible: album/HUD shows "sessions 1/3 — return
   tomorrow", unmastered XP cap explained in-world.
3. Insight sink or insight removal: spend it (hints, companion skills,
   cosmetics) or stop staking a dead currency. Decide, do not drift.
4. Difficulty from knowledge, not reading speed: timer budgets audited
   per type, timer-extension setting honoured, flash floor respected.

Gate: progression sim (days-to-sea-gate under daily play), first-week
difficulty audit, region-order walkthrough recording.

### Explicitly not in v2.4

Glide, grappling, parkour, capture roster, NPC schedules, seasons,
fishing/cooking verbs, photo mode, multiplayer, voice acting,
post-processing, navmesh pathfinding, Math 2 content (behind the sea
gate, opened by the 8 black stones — unchanged).

---

## 7. Modifier integration contract (implemented lib layer)

Status: **pure logic implemented and unit-tested** in
`src/lib/encounters.ts` + `src/lib/__tests__/modifiers.test.ts`.
Not yet staged in `Encounter.tsx`/`World3D.tsx` — that is Phase 2 work
for the UI/engine owners. The contract they code against:

- Catalogue: `ENCOUNTER_MODIFIERS`, `MODIFIER_BY_ID`, types
  `EncounterModifier`, `EncounterModifierId`, `ModifierDifficulty`,
  `ModifierContext`, `ModifierProductionHook`. Each modifier carries
  TR+AR name/description/telegraph, min difficulty, weight, tone
  (hostile/any), night-only flag, affinity types, conflicts, staging
  parameters (timer scale, refunds, chain length, flash scaling) and
  success bonus. Bonus only; stakes never rise.
- Selection: `selectEncounterModifiers(seedKey, difficulty, context)` —
  seeded/deterministic, weighted without replacement, conflicts never
  stack. Difficulty 1 = 0–1 playful, 2 = exactly 1, 3 = exactly 2
  (pool permitting). First-ever/training = none. Night-only stalker,
  shielded needs a real condition tile, splitter/thief need ≥2 parts,
  mirror needs a sign-bearing tile, friendly types get playful only.
  `selectModifiersForPlan(plan, type, seedKey, difficulty, opts)`
  derives the context from a concrete plan.
- Staging: `applyModifiersToPlan(plan, modifiers, {seedKey,
  baseTimerSec})` returns a new plan (input untouched);
  `buildFlashPlan(rule, i, type, seed, modifiers?)` wires it optionally
  — omitted modifiers = exact v2.3 plan. `parts`/`fullAnswer` never
  change. Unstageable modifiers are dropped, never faked.
- Plan fields (all optional): `modifiers`, `productionOrder`
  (shielded casting order; written statement stays canonical),
  `stolenTileIndex`, `splitRounds`, `modifierTimerSec`,
  `modifierRewardBonus`.
- Helpers: `checkModifiedProduction` (honours casting order),
  `mirrorSignTile`/`mirrorDecoys` (decoys only; answer untouched),
  `stolenTileIndexFor` (never condition/prefilled tile),
  `splitProductionRounds`, `shieldedProductionOrder`,
  `modifierTimerSec` (curse scales, 15s floor, 60s imposed),
  `modifierFlashRounds`, `modifierFlashMs` (combo scaling, 450ms floor),
  `modifierRewardBonus`, `pressureAfterTile` + `MODIFIER_PRESSURE_MAX`
  (hazard/stalker track: correct −1, wrong/idle +1, capped, forgiving).

UI staging notes per modifier:

- Tile-thief: remove the stolen tile from the bank, show it flashing in
  the thief's hand, return it with animation when the rest is produced;
  final placement completes the exact sequence.
- Mirror: decoys are already in `plan.bank`; telegraph must say signs
  are mirrored so the twist is fair, not a trick.
- Splitter: flash/produce half 1, then half 2 (`splitRounds`); extra
  flash round already accounted by `modifierFlashRounds`.
- Shielded: bank interaction enforces condition-first casting; the
  assembled statement renders in canonical order. Never render the
  casting order as mathematics.
- Timer curse: clock starts at `modifierTimerSec`; each correct tile
  refunds `secondsPerCorrectTile` with visible "+3s" feedback.
- Terrain hazard / horror stalker: pressure track 0–5 drives ring
  radius / silhouette distance + audio; wrong attempt = a misplaced
  tile submission, not clear-all; stalker idle beats tick only during
  production phase. Cap never instant-fails.
- Combo chain: overlay keeps chain state across three rules; flash ms
  via `modifierFlashMs(base, mods, chainStep)`; breaking the chain
  resets the multiplier only.

---

## 8. M12 guardrails

Galaxy M12 class hardware (720×1600, Mali-G52-class GPU, WebView) is the
budget. Headless SwiftShader numbers are not evidence; device profile
(fps/frametime/thermal over 15 min, cold start, memory) is a Phase 0/1
deliverable and gates Phase 4 visual work.

- Frame: stable 30 fps in world on device beats unstable 60. Adaptive
  ladder (resolution → shadows → grass) stays; initial render scale
  capped ~1.0 on small GPUs, MSAA off or FXAA-or-none option, quality
  setting persisted. No post-processing chain.
- Draw calls ≤150 at spawn (existing e2e budget), checked also at
  city/sea/continent. Instancing for scatter/grass/clouds; distance
  culling beyond fog or fade-scale in — pop-in inside visible range is
  a defect.
- Assets: GLB/texture budget per addition stated in the PR; manifest
  total tracked; model cache bounded; dispose path tested on re-entry.
- CPU: no per-frame allocations in palette/camera paths; debug dataset
  traversal behind dev flag; HUD state split from panel state so stats
  ticks do not re-render the world tree; joystick input must not
  re-render React per pointermove.
- Bundle/load: world + Rapier chunks code-split (kept); loading gate
  with real progress instead of primitive-hero flash; cold-start time
  measured on device.
- Audio: procedural/zzfx first; any CC0 loop compressed, loop-point
  checked, total audio budget stated; no autoplay before user gesture.
- Accessibility floors that are also performance floors: flash ≥450ms,
  touch targets ≥44px, HUD text ≥11px at 360 width, colour never the
  only signal, photosensitivity-safe telegraphs (no strobe horror).
- Offline/zero-permission: no new permissions, no network, no CDN.
  Haptics stay a no-op unless the owner explicitly revisits VIBRATE.
- APK filename law: simple name, exactly one dot before `apk`
  (e.g. `MathUniverses240.apk`).

---

## 9. Three-lens review criteria

Every phase gate is reviewed through all three lenses. A phase passes
only when all three sign; a single lens veto sends it back with the
specific defect named. Evidence = screenshot matrix + GIFs + simulation
tests + device notes, never code reading alone.

### Lens A — Pro player (feel, mastery, respect for time)

- Input latency: stick→hero and tap→tile feel immediate on device;
  simultaneous stick+camera+dodge works; no binary-speed overshoot.
- Verbs chain: sprint→dodge→climb→mantle without state snags; stamina
  decisions are interesting, never a waiting tax.
- Encounters: telegraph readable, modifier fair (announced, counterable
  by production), failure teaches which tile broke, retry is fast.
- Pacing: micro-beat every 35–50s, full encounter every 120–180s,
  relax valley after peaks; no idle firing, no pile-ups (director sim).
- Economy: time-to-pony/raft/ship measured by sim + playtest; no farm
  path; bonuses bounded; nothing sold that does not exist mechanically.
- Fail state: loss forgiving, recovery path visible, no dead currencies,
  no invisible walls (calendar gate, sea gate) without explanation.

### Lens B — Game designer (systems, onboarding, progression)

- First 10 minutes: title → language → tutorial chain → first
  production → first reward → first build, unaided, child-simple.
- One next action always visible (tracker); menu hierarchy teaches the
  game's structure; back stack behaves; overlays pause the world.
- Progression geography = curriculum order; gates explain themselves;
  difficulty scales with knowledge, not reading speed.
- Modifier matrix: each twist distinct, combinable at tier 3 without
  conflicting pressure, friendly figures stay friendly, first-ever gentle.
- Comprehension: after 10 minutes a naive player can say what tokens,
  XP-power, insight/materials are, and where to go next.
- Accuracy audit: condition tiles true per rule, mirror decoys never
  presented as correct, shielded casting order never rendered as math,
  KaTeX parse gate green over every part/bank/prompt.

### Lens C — Modern artist (art direction, UI, sound)

- Hero readable from behind at gameplay distance, day/dusk/night;
  silhouette + accent colour, not a dark blob.
- Region identity from a thumbnail; landmark per city; authored sky
  (multi-puff tinted clouds), night palette with warm practicals.
- One icon language; HUD decluttered; typography legible at 360 width
  in TR and AR; RTL layout correct with controls on physical sides.
- Animation expresses character: figures approach/react/flee,
  companions react, reward moments celebrate; no statue loops.
- Sound places the world: spatial cues match visuals, music states
  crossfade, SFX vocabulary distinct per encounter, mute respected.
- Screenshot matrix read by eye every round; pop-in, clipping camera,
  and emoji-clash are defects with owners, not accepted texture.

---

## 10. Risks and open decisions for the owner

1. Stamina merge vs separate mount vigor (Phase 0 decision).
2. Insight: give it a sink or remove it as a currency (Phase 5).
3. Heading-up minimap as default, or keep north-up default with toggle?
4. Music: downloaded CC0 loops vs procedural generative pad (harmony
   with art direction decides; both license-safe).
5. Climb scope: authored volumes only in v2.4 — accept, or wait for
   free-climb as its own version?
6. Horror intensity: stalker silhouette + audio, no jumpscare, no
   strobe. Confirm the ceiling before Phase 2 staging.
7. Kenney UI reskin timing: Phase 4 as planned, or earlier if the
   emoji+Lucide mix keeps failing Lens C.

Silence on these is not consent; each is asked once at its phase gate,
then the plan proceeds on the stated default.
