# Math Universes v2.5 — AI / Animation / Companion Systems Survey

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-23. Research only; no code edits.
Stack assumed from repo: Three.js 0.188, Capacitor Android, `mistreevous ^4.3.1` already adopted,
KayKit/Quaternius CC0 assets already in `THIRD_PARTY_NOTICES.md`, target Galaxy M12 (low-end).
Licenses below were checked on the web 2026-12-23 (search-result / repo / vendor pages cited).
Re-verify the exact downloaded pack/version before shipping — itch.io tiers and Adobe terms change.

## 0. Executive verdict

Do **not** add a second AI framework. The winning stack for v2.5 is:

1. **Keep mistreevous** as the only decision runtime (encounter figures, companions, boss phases).
2. **Add tiny own steering** (seek/arrive/flee/pursuit/evade/wander/separation + obstacle push-out),
   modelled on Reynolds/OpenSteer/Yuka concepts — or vendor *only* Yuka steering classes if a
   spike proves cleaner. Do not import all of Yuka (navmesh/FSM/fuzzy/perception duplicates what
   mistreevous + director already do).
3. **Add a ~70–120 line utility scorer** (IAUS-style response curves) *inside* mistreevous as a
   selector node / companion-brain, not as a library. This is the cheapest way to make companions
   and enemies feel alive (competing desires: approach / tease / flee / help / rest / demand recall).
4. **GOAP: pattern only, for one boss/director later.** No JS GOAP library is mature enough to
   justify a dependency; a 150-line A* planner over ≤9 actions is trivial and deterministic.
5. **Animation: KayKit Character Animations (CC0, same rig) first; Quaternius UAL 1/2 (CC0)
   second, retargeted offline and baked**, never retargeted at runtime on M12.
6. **IK: analytic two-bone + look-at + foot-planting written as systems code; three-ik only as
   reference.** FABRIK for tails/tentacles/spider legs (procedural creatures), capped hard.
7. **Roguelike patterns (Brogue/DCSS/Cogmind) are design gold but code is AGPL/GPL/proprietary:
   take patterns, never code.**

Priority key: **P0** = v2.5 must, **P1** = v2.5 if time / v2.6, **P2** = later continent,
**REJECT** = do not adopt (reason given). Cost = money + integration days (estimate).
M12 perf = estimated budget, must be measured on device; AI math is never the bottleneck —
skinned meshes, mixers, draw calls and shadows are.

---

## 1. Decision AI

### 1.1 mistreevous (already used) — KEEP, deepen
- **Why it succeeds:** lightweight TypeScript behaviour trees, JSON or MDSL DSL, blackboard/agent
  object, selector/sequence/lotto/wait/repeat-until, guards; deterministic `step()` fits a
  director ticking at fixed Hz instead of per-frame. Already integrated, so zero new risk.
- **Literally take:** already taken. New: author reusable subtrees as data — `ApproachTelegraphDemand`,
  `FleeCelebrate`, `CompanionFollow`, `StalkUnseen`, `InvestigateNoise`, `BossPhase(n)` — and a
  shared blackboard schema (`targetPos, lastSeenPos, menace, recallStreak, formulaId, mood`).
  Use `lotto` for idle variety (chat/wave/pace) so figures never stand frozen.
- **License:** MIT (nikkorn/mistreevous). https://github.com/nikkorn/mistreevous
- **Cost:** $0; 0 days (present). Subtree authoring is content work, ~0.5–1 day per archetype.
- **M12 perf:** negligible if ticked 5–10 Hz per agent, staggered (agent i ticks on frame i mod 6).
  30 agents × small tree ≈ microseconds. Never tick all trees every frame.
- **Priority:** **P0** (deepen).

### 1.2 Behavior3JS (alternative BT) — REJECT (duplicate)
- **Why it succeeds elsewhere:** formal BT definition (Marzinotto et al.), JSON trees, visual
  editor, one tree instance can drive hundreds of agents via per-agent blackboard/memory.
- **Literally take:** only the *idea* — share one tree definition across many agents with
  per-agent blackboard (apply to mistreevous usage); visual-editor workflow if authoring hurts.
- **License:** MIT core+editor (behavior3/behavior3js, stale since ~2021, v0.2.2).
  Note: newer `behaviortrees` editor/CLI is AGPL-3.0 — do not vendor that.
- **Cost:** $0 but migration cost with no gain. **M12:** fine. **Priority:** REJECT.

### 1.3 GOAP (Goal-Oriented Action Planning)
- **Why it succeeds:** F.E.A.R.-style planner: actions declare preconditions/effects/cost, A*
  searches cheapest plan to a goal; replans when world changes. Emergent tactics (flank → reload
  → rush) without hand-authored transitions. Best when an agent has many verbs and props.
- **Candidates checked:** `wmdmark/goap-js` (ISC, 2017 proof-of-concept);
  `goap-minimal` npm (JSY-compiled, tiny, forward search + Goto/Animate/UseSmartObject runtime);
  crashkonijn/GOAP (Unity/C#, Apache-2.0 — reference only); sploreg/goap, AkiGOAP (Unity, MIT);
  kelindar/goap (Go, MIT); dogoap (Rust/Bevy, MIT). **No maintained, battle-tested JS/TS GOAP
  library exists** — every JS option is a PoC or brand-new.
- **Literally take:** the planner pattern as own systems code (~150 lines: bitmask world state,
  backward/forward A*, ≤9 actions, plan cache, replan on invalidation) for **one** user: the
  Final War boss / asymptote stalker (goals: `playerRecalled`, `playerCornered`, `stonesStolen`;
  actions: stalk, blockBridge, summonMinions, demandFormula, retreatToShrine, stealToken…).
  Ordinary enemies do not have enough verbs to justify planning; BT+utility covers them.
- **License:** own code; ISC/MIT/Apache references are safe to read. Do not copy Unity C#.
- **Cost:** $0; 2–3 days incl. tests if scoped to one boss. **M12:** plan search over ≤9 actions
  is sub-millisecond; run on goal change / 1 Hz, never per frame.
- **Priority:** **P2** (boss only). Reject as general enemy brain.

### 1.4 Utility AI / IAUS (Infinite Axis Utility System, Dave Mark)
- **Why it succeeds:** every action scores itself through considerations (input normalised to
  [0,1] → response curve → [0,1]); scores multiply with compensation factor
  `score + (1-score)(1-1/n)score` so many-consideration actions aren't punished; highest wins.
  Used in Guild Wars 2. Adding a behaviour = adding one scored action, no transition graph surgery.
  Measured implementations are ~70 lines and ~0.2–0.6 µs/tick in Node.
- **Literally take:** own scorer as a mistreevous leaf/selector:
  curves = linear, quadratic, logistic, logit, step (4 params m,k,c,b, clamp [0,1]);
  hysteresis/commitment bonus (current action ×1.25) + minimum dwell time to stop flip-flopping;
  optional softmax top-K for variety in idle/companion choices only (never for exam fairness).
  Debug scorecard overlay (dev build) listing each action's score — tuning without guessing.
  Actions for companion: follow, fetchToken, hintNudge, celebrate, rest, demandReview, hideScared.
  Actions for enemy: approach, circleStrafe, telegraph, demand, mockWrong, flee, callPack.
  Inputs: distance, playerSpeed, recallStreak, timeSinceReview, HP/XP, menace, lineOfSight.
- **License:** technique from published talks/papers — implement clean-room; no library needed.
  Avoid Crystal AI (LICENSE says MIT but source headers say GPLv3 — contradictory, do not touch).
  Zor UtilityAI is MIT but Unity/C#. Curvature editor is NOASSERTION license — do not vendor.
- **Cost:** $0; 1–2 days incl. scorecard. **M12:** trivial; score at 5 Hz, stagger agents.
- **Priority:** **P0** — single biggest "alive, not scripted" upgrade per line of code.

### 1.5 FSM / HFSM
- **Why it succeeds:** Cogmind/DCSS prove a handful of states (sleep/wander/seek/flee/cornered/
  retreat/withdraw) + good transitions beats a fancy planner when verbs are few.
- **Literally take:** state *names and transition discipline* inside BT blackboards
  (`state: asleep|wander|seek|demand|flee|cornered|celebrate`); explicit exit conditions;
  "cornered" (cannot flee → fight/demand harder) and "withdraw" (keep foe in view while backing
  to preferred range — perfect for ranged formula-archers).
- **License:** pattern. **Cost:** $0. **M12:** free. **Priority:** **P0** as vocabulary, no lib.

### 1.6 Perception, memory, alert propagation (Yuka/DCSS/Cogmind patterns)
- **Why it succeeds:** enemies that *almost* know where you are are scarier and fairer than
  omniscient ones. DCSS: foe validation, LOS checks, guessing invisible foe position, shouts
  alerting others, leashes returning summons to summoner. Cogmind: patrol squads, investigation
  teams, alert level rising with noise/destruction.
- **Literally take:** vision cone + hearing radius + `lastSeenPos` memory decaying over ~8 s;
  shout/alert radius waking pack-mates (with 0.5 s stagger so it reads as a wave);
  investigation point (go look at last noise, look around, give up); leash radius per encounter
  site so figures don't chase across the map / into another lesson city.
- **License:** patterns only (DCSS GPL-2.0-or-later, Cogmind proprietary).
- **Cost:** $0; 1–2 days. **M12:** LOS raycasts are the cost — cap: 1 ray/agent at 4 Hz,
  only within 25 m, against coarse colliders. **Priority:** **P0/P1**.

### 1.7 Director / menace gauge (Alien: Isolation pattern)
- **Why it succeeds:** two brains — an omniscient Director that only *hints* (search this area)
  and a fair body-brain that must see/hear you; menace gauge fills near player, drains away,
  Director re-sends creature when tension flatlines, pulls it back when maxed ("psychopathic
  serendipity": it appears just when you thought it was gone).
- **Literally take:** encounter director already exists — add `menace` 0..1 per region:
  rises while stalker/boss near + player failing recall, falls during calm exploration/correct
  streaks; director schedules next ambush/demand when menace low too long, grants breathing
  room (companion comfort, token rain) when menace pinned high. Stalker unlocks search tricks
  over time (checks behind shrine → checks inside tent → waits at bridge) as player improves.
- **License:** design pattern, no code. **Cost:** $0; 1 day on existing director.
- **M12:** free (one timer). **Priority:** **P1** (horror layer), P0 for Final War pacing.

---

## 2. Steering & movement

### 2.1 Yuka (Mugen87) — PARTIAL / spike only
- **Why it succeeds:** standalone JS game-AI: vehicle model + steering behaviours
  (seek/flee/arrive/pursuit/evade/wander/obstacle avoidance/separation/alignment/cohesion/
  follow-path), goal/state agents, navmesh+graph pathfinding, perception+memory, fuzzy logic,
  triggers. Engine-independent, examples per subsystem, actively maintained.
- **Literally take:** *either* (a) vendor only steering+vehicle classes, deleting FSM/goal/
  fuzzy/navmesh, *or* (b) reimplement the 8 behaviours as own code from Reynolds' definitions
  (each is 5–15 lines). (b) is preferred: no second entity model (`GameEntity` vs our figures)
  to keep in sync every frame. Revisit Yuka wholesale only if navmesh pathfinding becomes a
  real need (cities with interiors) — then its navmesh is the reason, not steering.
- **License:** MIT. https://github.com/Mugen87/yuka (search result URL form: http://github.com:443/Mugen87/yuka)
- **Cost:** $0; (a) 1 day + permanent sync tax, (b) 1 day once. **M12:** steering math trivial;
  obstacle avoidance raycasts cap like perception. Tick steering 15–20 Hz, interpolate visuals.
- **Priority:** **P0 for behaviours, REJECT full dependency for now** (confirms PLAN_v24 deferral,
  but un-defers the behaviours themselves — companions/enemies sliding in straight lines is a
  top "not a game" tell).

### 2.2 OpenSteer (Craig Reynolds) — reference canon
- **Why it succeeds:** the original steering toolkit (2002, Sony): vehicle abstraction,
  prioritised force accumulation, predictive avoidance, flocking, path following.
- **Literally take:** prioritised/truncated force summing (avoidance > separation > arrive >
  wander), predictive pursuit (aim at `pos + vel * t`), arrive deceleration radius,
  wander via jittered target on a circle ahead (not random heading snaps).
- **License:** MIT (C++ original; GitHub shows NOASSERTION on mirror but headers/README state MIT).
  https://github.com/meshula/opensteer — read, don't port wholesale.
- **Cost:** $0. **M12:** free. **Priority:** **P0** as design reference.

### 2.3 Boids / flocking
- **Why it succeeds:** separation+alignment+cohesion → emergent flocks/schools/swarms, no leader.
- **Literally take:** own implementation with spatial hash (cell = perception radius);
  cap 40–80 visible boids (birds over sea, fish, fireflies, token-sprites, probability moths);
  one `InstancedMesh`, vertex-shader flap, per-instance phase. Predator-flee = player/boss
  position as repulsor — flock scattering sells danger before you see it.
- **License:** algorithm (Reynolds 1987); MIT examples exist (e.g. boids-3d-lab). Own code safest.
- **Cost:** $0; 0.5–1 day. **M12:** 80 boids × hash neighbours fine at 20 Hz; draw = 1 call.
- **Priority:** **P1** (ambient life + probability encounters).

### 2.4 Dijkstra / influence maps (Brogue pattern)
- **Why it succeeds:** one flood-fill heatmap from player; every monster steps downhill.
  Combine maps (player proximity + danger + cover + preferred range) by addition → archers keep
  distance, packs don't queue in corridors, monsters avoid traps. Scales to any monster count.
- **Literally take:** coarse grid (1 m cells) over encounter arena / city block only, recomputed
  2–4 Hz or when player crosses cell; maps: `toPlayer`, `danger` (traps/wrong-answer zones),
  `rangeBand` (ring at archer distance), `cover`. Steering samples gradient; BT decides intent.
  This replaces per-enemy A* for pack tactics.
- **License:** Brogue CE is **AGPL-3.0** — pattern only, zero code copying.
  https://github.com/BrogueCE/BrogueCE
- **Cost:** $0; 1–2 days. **M12:** 40×40 grid flood = 1,600 cells, trivial at 4 Hz; don't grid
  the whole island. **Priority:** **P1** (pack/archer encounters, Final War).

### 2.5 Pathfinding (A* / navmesh) — defer
- Grid A* for companion catch-up (teleport-fade if >30 m or stuck 3 s is cheaper and kinder);
  Yuka navmesh only if interiors arrive. **Priority:** P2. **M12:** avoid per-frame A* entirely.

---

## 3. Animation clips — Mixamo alternatives

### 3.1 KayKit Character Animations — FIRST CHOICE
- **Why it succeeds:** 161 humanoid clips (general/movement/melee/ranged/magic/emotes/tools),
  split Rig_Medium/Rig_Large, made for the exact KayKit rig already in game → zero retargeting,
  zero foot-slide surprises, one gradient atlas texture (can downsample 1024→128) = mobile-cheap.
- **Literally take:** literally the clips: Idle, Walking_A/B/C, Running_A/B, Jump_*, Sit_*,
  Cheer, Wave, Interact, PickUp, Throw, Hit_*, Death + melee/ranged/emote sets for telegraphs
  (wind-up), demand (point/beckon), celebrate (cheer/dance), flee (run + look-back overlay),
  companion (wave, sit, pick-up token, throw hint-scroll). Strip unused clips/tracks at build;
  ship maybe 35–50 clips total across all characters, shared.
- **License:** CC0 (free tier; some KayKit source tiers paid — verify pack page at download).
- **Cost:** $0 (name-your-price); 0.5 day import/curation. **M12:** clip count = memory, not CPU;
  mixer cost per skinned character dominates → cap active mixers (see §7).
- **Priority:** **P0**.

### 3.2 Quaternius Universal Animation Library 1 + 2 (UAL) — SECOND, bake offline
- **Why it succeeds:** 120+ (UAL1) + 130+ (UAL2) clips: 8-dir locomotion, jog/sprint/crawl/
  swim, combat combos, parkour, farming, fishing, zombie locomotion, emotes, deaths;
  root-motion and in-place variants; universal humanoid rig, Mixamo-compatible; GLB/FBX/.blend.
  Swim/crawl/parkour/zombie are exactly the verbs KayKit lacks.
- **Literally take:** a *curated subset* (~15–25 clips: swim, crawl, climb/parkour vault,
  zombie shamble for horror, fishing/farming for companion idle life, dance/emotes),
  retargeted **offline** onto KayKit Rig_Medium, baked to GLB, visually checked per clip
  (PLAN_v24 warning stands: bone names/proportions differ, foot-slide risk).
- **License:** CC0 (free subset + pay-what-you-want full; verify tier). Caveat: newest
  Quaternius packs may use Quaternius Asset License (no asset-pack redistribution) — UAL is CC0
  per multiple 2026 checks, but re-read its page at download.
- **Cost:** $0; 1–3 days retarget+bake+visual QA for subset. **M12:** same as KayKit once baked.
- **Priority:** **P1** (swim/zombie/crawl unlock encounters KayKit can't).

### 3.3 Quaternius character/animal/monster packs (already partly used)
- Ultimate Animated Character/Animal/Monster packs, CC0, many with embedded clips
  (idle/run/attack/death per creature). **Take:** creatures whose clips ship with the mesh
  (no retargeting at all) for companions/enemies; convert FBX→GLB in Blender pipeline.
- **Cost:** $0; conversion time. **M12:** watch poly counts, decimate. **Priority:** **P1**.

### 3.4 Kenney Animated Characters / Cube Pets / Mini Characters
- CC0, rigged+animated, swappable PNG skins; Cube Pets = ready companion candidates.
  Style clash risk with KayKit/Quaternius — use only if a pack matches a city's art direction,
  or for background crowds. **Cost:** $0. **Priority:** **P2**.

### 3.5 CMU Motion Capture Database (+ RancidMilk conversion)
- 2,500+ mocap clips; CMU terms: free for research/commercial, acknowledgment requested
  ("data obtained from mocap.cs.cmu.edu, NSF EIA-0196217"), data itself may not be resold.
  RancidMilk itch conversion to FBX/glTF on CC0 Quaternius model claims CC0 but "may not resell
  animations" — treat as CMU terms, not pure CC0. Mocap realism clashes with low-poly style;
  cleanup/retarget cost high. **Take:** at most 2–3 signature gestures (stealth walk, shrug,
  conversation hands) if KayKit/UAL lack them. **Priority:** **P2/REJECT** generally.

### 3.6 Mixamo (Adobe) — usable, but NOT open source; avoid as foundation
- Free with Adobe ID, royalty-free commercial use incl. games, no credit required; **but**
  raw character/animation files may not be redistributed (no asset packs/templates/mod kits,
  team-only sharing), no AI/ML training use, bipedal humanoids only, terms can change.
  For an offline APK whose assets sit extractable in the package and a repo that may go
  public, Mixamo clips are a legal/operational liability vs CC0 equivalents that cover the
  same verbs. **Take:** nothing, unless a verb exists nowhere else and clip ships only inside
  built game, never in repo. **Priority:** **REJECT** (CC0-first law).

### 3.7 Cascadeur — REJECT (per brief: no)
- Proprietary physics-assisted keyframe animation; Free = non-commercial, .casc export only;
  Indie ~$19/mo ($96/yr, revenue <$100k) for FBX/glTF export; Pro ~$49/mo.
  https://cascadeur.com/plans — Not OSS, not free for shipping, desktop authoring we don't need
  while CC0 clip libraries + procedural overlays cover our verbs. **Priority:** **REJECT**.

---

## 4. Retargeting

### 4.1 Three.js SkeletonUtils.retarget / retargetClip — offline tool, not runtime
- **Why it succeeds:** built into three/addons, MIT, bone-name mapping (`names`), hip handling,
  `localOffsets` for differing bone axes, bakes a new AnimationClip at chosen fps.
- **Literally take:** run it in a build script (Node/headless page) UAL→KayKit, then inspect:
  hip height/scale, foot slide (compare root velocity vs stride), arm twist, head look.
  Fix with name map + hip scale + in-place variant choice; strip finger/toe tracks we don't use;
  quantise/round keyframes; merge clips into one GLB per rig.
- **License:** MIT (three.js). **Cost:** $0; included in §3.2 estimate.
- **M12:** zero runtime cost if baked; runtime retargeting per load would waste seconds/memory.
- **Priority:** **P1** (enabler for UAL subset).

### 4.2 Other retargeters — REJECT for now
- `@hackbuild/retarget` (MIT, BVH/VMD/VRMA/Unity readers, humanoid normalisation) and
  `@three-ws/retarget` (Apache-2.0, canonical bone mapping) are new/small; SkeletonUtils +
  manual map is enough for one source rig → one target rig. Blender/Auto-Rig Pro (paid) unnecessary.
- **Rule:** one hero rig (KayKit Rig_Medium), one companion rig, creature rigs keep own clips.
  Every extra rig multiplies clip QA. **Priority:** REJECT.

### 4.3 Animation system patterns (own code)
- Crossfade 0.15–0.3 s, additive overlays (look-at head, wave while walking, hit-flinch),
  speed-matched locomotion (clip timeScale = groundSpeed/strideSpeed, kills foot-slide),
  footstep events from clip phase, anticipation holds (telegraph = 0.4 s wind-up pose + sound +
  icon, so a child can read "demand incoming"), squash-and-stretch on companion only.
- **Priority:** **P0**. **M12:** overlays = extra actions per mixer; cap 2–3 actions/character.

---

## 5. IK & procedural animation

### 5.1 Analytic two-bone IK (own) — P0
- Closed-form law-of-cosines solver for hip→knee→foot, shoulder→elbow→hand: exact, no iteration,
  no jitter. Uses: foot planting on slopes/steps/boat deck, hand reaching token/shrine/lever,
  companion paw on player's shoulder, enemy grabbing formula-scroll.
- **License:** math. **Cost:** 0.5 day. **M12:** ~free; hero+companion+nearest enemy only.
- **Priority:** **P0** (foot planting alone removes "sliding statue" feel).

### 5.2 three-ik (jsantell/THREE.IK) — reference, don't depend
- FABRIK solver, multiple chains/effectors, ball-joint constraints; MIT;
  but self-described work-in-progress, inactive since ~2020, axis-alignment issues,
  v0.1.0. https://github.com/jsantell/THREE.IK
- **Literally take:** FABRIK algorithm understanding for chains >2 bones (tails, tentacles,
  spider legs, serpent spine); write own 80-line FABRIK with iteration cap (3) + angle clamps.
- **Cost:** $0. **M12:** FABRIK 8 legs × 3 joints × 3 iter = trivial; raycast foot targets cap.
- **Priority:** **P1** pattern / REJECT dependency.

### 5.3 Procedural spider / multi-leg creature (majidmanzarpour) — take pattern
- Eight legs, closed-form IK, improvised gait (feet planted in world, tetrapod timing),
  body leans into slopes/walls, knee-swivel collision avoidance, ~1,200 lines, three-only,
  MIT. https://github.com/majidmanzarpour/threejs-procedural-spider/blob/HEAD/README.md
- **Literally take:** gait timing wheel + world-planted feet + body-normal alignment,
  simplified to 6 legs for a "denominator spider" / cave horror; legs as tapered cylinders/
  cones (CC0 creature body from Quaternius, procedural legs) — no rig, no clips needed.
  Same system → crab companion, mech walker, hand-creature boss.
- **Cost:** $0; 2–3 days simplified. **M12:** 1 such creature on screen; leg meshes instanced/
  merged, no skinning. **Priority:** **P1** (signature horror/action creature).

### 5.4 Procedural life overlays (own, cheap, huge payoff)
- Breathing (chest scale/rotation sine, desync per agent), head look-at (clamp yaw/pitch,
  saccade steps not smooth tracking — alive + readable), blink, ear/tail chain sway (FABRIK-lite
  or sine chain), idle weight shift, anticipation squash before jump/demand, follow-through on
  cloak/hat bones, water bobbing for boats/companions, wind lean.
- **Cost:** 1 day total, incremental. **M12:** sine math free; disable beyond 20 m.
- **Priority:** **P0**.

### 5.5 Ragdoll / physics animation — REJECT for v2.5
- Full ragdoll on M12 + Rapier cost/complexity vs payoff low; fake it: hit-flinch clip +
  knockback steering + fall clip + dust burst. Revisit only for Final War boss death. **P2.**

---

## 6. Companion systems

### 6.1 What successful companions do (patterns)
- Needs that decay on *hours* scale, not minutes (hunger/energy/happiness/hygiene/health);
  life stages + evolution form decided by care/training; journal/badges/keepsakes;
  mini-games; pet keeps living while you browse; species-specific quirks (must play before
  eating, hides stats until trust earned); mischief/trolling within safe bounds;
  reacts to time of day, battery, inactivity (GooseDroid pattern — license unverified, pattern only).
- OSS references checked: AI-tamago (MIT, but LLM/Ollama/Supabase stack — reject tech, take
  "thoughts/feelings feedback" idea as templated barks); Termagotchi (MIT, Rust TUI — take
  6 life stages, 3 adult forms by care mistakes, Pocket Journal);
  https://github.com/KakiGit/Termagotchi ; OpenPets (MIT desktop pets — take idle/wander/react
  + virtual-pet stats pin); animal-house-ai-tamagotchi (MIT — take species quirk catalog idea).
  **No LLM companion**: offline APK, M12, child-simple, deterministic math fairness.
- **Literally take (own system):** companion = mistreevous tree + utility scorer (§1.4) +
  steering follow (arrive at offset point, separation from player, catch-up sprint, teleport-fade
  if stuck) + needs (energy, joy, trust) decaying slowly, restored by *reviewing formulas
  together* (feeding = recall session), evolution at mastery gates (sea crossing, black stones),
  journal of formulas it has "learned" with you, barks in TR/AR tied to real state
  ("You forgot the derivative rule — I feel sleepy…"). Companion never gives answer during
  graded recall; it gives *category hint* after failure, full explanation after attempt.
- **License:** patterns; MIT references above. **Cost:** $0; 2–4 days for v1 companion brain.
- **M12:** one extra skinned character + mixer; needs math free.
- **Priority:** **P0** (companions were "unexplained" in v2.2 verdict — brain + tutorial + need loop).

### 6.2 Companion roles in encounters
- Scout (runs ahead, stops at danger, looks back — telegraphs ambush), carrier (fetches token,
  brings hint scroll), shield (blocks one wrong-answer penalty per rest, visibly tired after),
  mirror (repeats your formula back with one term wrong — spot-the-error production),
  coward (hides from horror creature, trembling points toward it — diegetic radar),
  rival (races you to shrine, demands faster recall). Rotate role by city/lesson.

---

## 7. M12 performance budget (animation/AI)

Estimates to verify on device; rules, not promises:
- Active skinned characters with mixers: ≤8 near (hero, companion, ≤6 figures); beyond 25 m
  freeze mixer (pose hold) or swap to impostor/static; beyond 40 m hide.
- AI ticks: BT 5–10 Hz staggered; utility 5 Hz; steering 15–20 Hz; perception LOS 4 Hz ≤25 m;
  Dijkstra 2–4 Hz arena-only; GOAP on event only.
- IK: hero feet+hands, companion, 1 boss/spider; look-at ≤6 heads.
- Boids ≤80 instanced; particles pooled; no per-frame allocations in AI loops (reuse vectors).
- Clips: shared library, stripped tracks; one atlas texture per KayKit character family.
- Shadows: only hero/companion/boss cast dynamic; figures blob shadows.
- If fps drops: degrade in order — boids count → figure mixer rate → LOS rate → shadow map →
  pixel ratio. Never degrade input/recall responsiveness.

## 8. Roguelike enemy design — patterns to steal (no code)

| Source | License | Pattern | Math Universes translation |
|---|---|---|---|
| Brogue CE | AGPL-3.0 | Dijkstra maps; terrain as weapon; stealth/light; few monster types, deep interactions; items with charges | Influence-map packs (§2.4); fight on bridges/ice/fire tiles changes demand type; darkness = formula partially hidden until torch/recall lights it |
| DCSS | GPL-2.0+ (tiles mostly CC0) | State machine sleep/wander/seek/flee/cornered/retreat; shouts; foe memory/guessing; vaults (hand-made set-pieces in procedural world); species/job variety | §1.5/1.6 states; lesson-city "vault" shrines = hand-authored exam rooms inside generated map; enemy archetypes per lesson |
| Cogmind | Proprietary | Living ecosystem (workers/builders/recyclers with jobs), patrol squads + investigation teams, alert level, hacking/turning enemies, parts scavenged from enemies | City NPCs with jobs (smith repairs tokens, scribe copies formulas) who flee/alert; investigation squad after loud wrong answers; "hack" = persuade enemy by producing its formula → becomes ally/helper; loot = formula fragments from defeated figures |
| Alien: Isolation | Proprietary | Director + menace gauge, fair senses, unlocking search behaviours | §1.7 stalker for horror cities / Final War |
| F.E.A.R. (GOAP) | Paper | Planner + smart objects | §1.3 boss only; smart objects = shrines/bridges/levers enemies can use |

Design law from all five: **few enemy types, each with one readable verb and one counter
that is a math production** (recite, construct, transform, estimate, spot-error), interacting
with terrain and each other — not HP sponges with bigger numbers.

## 9. Creative encounter / horror / action ideas (math production, not multiple choice)

Production = player *produces* the math: flash-recite formula, build expression from term-stones,
trace graph with finger/joystick, place points, transform shape, estimate then verify.
No multiple choice in memorization (standing law). Each idea names system + clip/Ik need.

1. **Bandit Flash-Recite Ambush** (existing law, upgraded): bandits circle-strafe (steering +
   Dijkstra ring), leader telegraphs (point clip), demand flashes 2 s then hides; recite from
   memory while pack tightens each second; correct = pack scatters cheering, wrong = token toll.
2. **Echo Mimic**: creature repeats your last formula with one sign/exponent changed (mirror
   companion role inverted); produce the correction aloud/typed before it reaches you; it walks
   only while you are silent (weeping-angel rule, look-at check) — horror + production.
3. **Asymptote Stalker** (Director/menace): tall figure approaches as `1/x`, never quite
   arriving while you keep producing correct limit steps; stop producing → it arrives.
   Teaches limits bodily. Zombie-shamble clip (UAL) + head look-at + breathing overlay.
4. **Denominator Spider** (procedural legs §5.3): legs = denominator; each correct simplification
   folds one leg; wrong answer regrows leg and it scuttles closer. Cave, torchlight, foot-plant IK.
5. **Derivative Hound**: speed = derivative of your path; it predicts where you'll be
   (pursuit steering); escape by producing derivative at checkpoints to open gates / slow it.
6. **Integral Golem**: accumulates area under a curve as it walks (grows); shrink it by producing
   antiderivative / estimating area with rectangles you place (Riemann stones) before it fills gate.
7. **Matrix Wolves**: pack flanks in vector formations (boids + formation offsets); each wolf
   carries a matrix entry; produce product vector to break formation; wrong = they swap positions.
8. **Probability Moths** (boids): flock splits by probability; bet tokens, then produce exact
   probability fraction to call the golden moth; flock scatter = danger telegraph elsewhere.
9. **Function Serpent**: body follows graph of f(x) you trace; produce f'(x) sign to steer it
   through rings; FABRIK spine, no clips. Wrong sign = serpent loops toward you.
10. **Investigation Squad** (Cogmind): loud wrong answers raise alert; squad patrols to last
    noise, searches hiding spots in unlocking order; hide + silently produce formula on slate
    (writing mini-production) while companion coward-trembles toward nearest searcher.
11. **Persuade-the-Guard** (Cogmind hacking): guard blocks bridge; produce *his* formula
    (his lesson) perfectly → he salutes, joins as temporary ally, fights next pack with you.
12. **Companion Forgetting**: companion's memory = your review schedule; neglect review →
    it literally forgets tricks/words, sleeps more, evolution stalls; review together = feeding.
    XP-as-unspent-power law made visible and emotional, never punitive beyond recovery.
13. **Final War GOAP Boss** (§1.3): planner chooses steal-stone / block-bridge / summon-pack /
    demand-chain based on your weakest formula (spaced-repetition data); every counter is a
    timed production chain; menace director grants breathers after correct streaks.
14. **Silent Library Horror**: figures asleep (DCSS BEH_SLEEP); noise = wrong answer / running;
    shout propagation wakes row by row; tiptoe (slow steering) + whisper-recite (produce formula
    in order, term by term) to pass. Child-safe horror: they demand, never gore.
15. **Rival Racer**: rival companion races to shrine (arrive steering, rubber-banding via
    utility score); checkpoints demand flash-recite; losing = rival teaches you the formula
    (explanation) then rematch — failure produces learning, not just penalty.

## 10. Adoption order for v2.5

1. **P0:** utility scorer + scorecard; steering behaviours (own); perception/memory/alert;
   KayKit clip curation + locomotion speed-matching + telegraphs; procedural life overlays;
   companion brain v1 (follow/needs/barks/journal) + tutorial.
2. **P1:** UAL subset retarget-bake (swim/crawl/zombie); two-bone foot/hand IK; Dijkstra arena
   maps; boids ambient; director menace; procedural spider creature.
3. **P2:** GOAP boss; CMU/Kenney extras; navmesh if interiors; ragdoll fake-outs.
4. **REJECT:** second BT lib, full Yuka dependency, three-ik dependency, Mixamo foundation,
   Cascadeur, LLM companion, GPL/AGPL code copying (Brogue/DCSS), Crystal AI (license conflict).

## 11. Sources (checked 2026-12-23)

- mistreevous MIT: https://github.com/nikkorn/mistreevous
- Yuka MIT: http://github.com:443/Mugen87/yuka
- OpenSteer MIT headers/README: https://github.com/meshula/opensteer
- Behavior3JS MIT: https://github.com/behavior3 (repo list) ; AGPL editor warning §1.2
- GOAP candidates: https://github.com/wmdmark/goap-js (ISC),
  https://npm.io/package/goap-minimal , crashkonijn/GOAP Apache-2.0 via https://vidar.games/posts/boss-brain-goap/
- Utility/IAUS: https://vidar.games/posts/boss-brain-utility/ ,
  https://vidar.games/posts/game-ai-utility-libraries/ (Crystal license conflict, Zor MIT)
- three-ik MIT/WIP: https://github.com/jsantell/THREE.IK
- Procedural spider MIT: https://github.com/majidmanzarpour/threejs-procedural-spider/blob/HEAD/README.md
- SkeletonUtils retarget/retargetClip: three.js addons docs (MIT)
- KayKit/Quaternius CC0 clip counts: https://assetsifter.com/free-assets/ and pack-page summaries
  in search results 2026-12-23 (161 KayKit clips; UAL 120+/130+ CC0) — re-verify at download
- Kenney CC0 / CMU terms: https://assetsifter.com/free-assets/ ,
  CMU acknowledgment terms via https://github.com/sandeshkale/video-generator/blob/HEAD/assets/ATTRIBUTION.md
- Mixamo terms summary: https://starterloot.com/guides/is-mixamo-free-for-commercial-use/
  (Adobe FAQ: royalty-free games; no raw redistribution; no ML training)
- Cascadeur pricing: https://cascadeur.com/plans (Free non-commercial/.casc only; Indie paid)
- Brogue CE AGPL-3.0: https://github.com/BrogueCE/BrogueCE ; DCSS GPL-2.0-or-later / CC0 tiles:
  https://en.wikipedia.org/wiki/List_of_open-source_video_games
- DCSS monster states: DeepWiki crawl/crawl monster AI summary (search result 2026-12-23)
- Cogmind ecosystem/alert/FSM: https://www.gridsagegames.com/blog/2014/10/player-always-right-existential-approach-game-ai/
- Alien director/menace: https://gamestudies.org/2002/articles/jaroslav_svelch/index.html
- Companions: https://github.com/KakiGit/Termagotchi (MIT), OpenPets MIT, AI-tamago MIT
  (search results 2026-12-23; GooseDroid license unverified — pattern only)
