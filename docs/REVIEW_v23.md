# REVIEW v2.3 — exhaustive multi-angle review (read-only)

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Repo: `~/workspace/math-universes`, HEAD `0dbcaa9` (self-labelled v2.2.0 in
`package.json:4` and `android/app/build.gradle:17`; this is the build the user
played and judged). No `src/` code was edited for this review.

Companion docs incorporated, not duplicated:

- `docs/AUDIT_v23_bugs.md` — root causes of the three user-reported bugs
  (hero flash, walking→only-memorization-screen, equation order). Cited below
  as **AUDIT Bug 1/2/3**; its fix plans are adopted wholesale.
- `docs/RESEARCH_v23_funloops.md` — AAA first-10-minutes/cadence/companion
  research and transferable designs. Cited as **RESEARCH §x**.

Method: full code read of the load-bearing files (`src/world/engine.ts` 3070
lines, `src/modes/World3D.tsx` 1744, `src/lib/{store,world,encounters,chain,
economy,power,continent,regions,verifier,i18n}.ts`, modes/components/CSS),
visual inspection of 20 `qa-screenshots/` images at 360×800 (home, HUD TR/AR,
day/night, city, menu AR, full map, sea denial, exam intro, Final War, gate
monument, shop/panel/mounted/motion, ambush, radar, chain orbit/title TR/AR,
storm), and live probes run for this review:

- `npm test` — **239/239 vitest passed** (10 files, 6.5 s).
- `python3 tools/verify_bank.py` — **189/189 math, TOTAL PASS 3574 FAIL 0**.
- `python3 tools/verify_rules.py` — **62/62 instances, 31 rules, fails=0**.
- `npx tsc -b` — clean.
- Bank census: 189 problems, exactly 9/topic × 21 topics, difficulty exactly
  63/63/63, types numeric 73 / mcq 63 / antiderivative 25 / expression 24 /
  interval **2** / scalar_or_dne **2**.
- Bundle census: `dist` 21 MB, `public/assets3d` 13 MB / 133 files, JS chunks
  rapier 4.2 MB + index 2.0 MB + World3D 0.8 MB.

**Not verified by this review:** anything on the Galaxy M12 (fps, touch
latency, install, thermals, WebView quirks). Every performance/feel claim
below is code- or headless-derived and is labelled as such. The phone remains
the real test, per owner law.

Severity: **P0** = breaks the core promise or the user's stated bar;
**P1** = major fun/trust/comprehension damage; **P2** = noticeable defect;
**P3** = polish. Each angle ends with the honest AAA gap (Palworld /
Minecraft / BOTW / Genshin) — scored against those games, not against
"good for a student project", because that is the bar the user set.

## Verdict up front

The **learning core is genuinely strong** — SymPy-verified bank, production-
only minting, verified-mastery gate, FSRS, no MCQ in the world. That part is
better designed than most commercial "educational games".

The **game around it is not yet a game by the user's bar**. It is a large,
mostly empty, pretty-enough diorama wrapped around one overlay, with the
exploration/progression/economy systems short-circuited by their own menus
(free fast-travel to all 15 regions, a farmable encounter catalogue, debug
toggles in the player menu), no onboarding, no title/Continue, no music, and
three user-visible defects (AUDIT) that the green test suite structurally
cannot see. 239 passing tests and a broken first two minutes coexisted
because the tests assert pure functions and DOM presence, never the played
experience: no test walks, waits, looks, or reads an equation as rendered.

Scores (10 = AAA reference class, judged harshly):

| Angle | Score | One-line reason |
|---|---|---|
| Visual | 4 | Clean spawn, but hero is a dark blob, clouds are flat ovals, one biome look |
| UI/UX | 4 | Decluttered HUD, but menu is a debug panel + spreadsheet of systems |
| Animation | 4 | Real locomotion clips; swim/ride/companion/figure motion is faked or stiff |
| Physics | 4 | Rapier sliding exists; camera/companions/mounts/boats ignore physics |
| Gameplay/fun/pacing | 3 | One overlay on a distance lottery; no micro-beats, no directed cadence |
| Math accuracy+rendering | 5 | Bank 10/10, encounter rendering 1/10 (AUDIT Bug 3) — average is a lie, see §6 |
| Audio | 2 | Procedural bleeps, no music, no ambience, no mute/volume |
| Performance | 4 | 114 draw calls headless; render scale/MSAA/shadow choices fight the M12 |
| Controls/touch | 4 | Works; binary speed, fixed sensitivity, no settings, back button is a trap |
| Tutorial/comprehension | 1 | There is none. First launch explains nothing in-world |
| Story/quests | 3 | 6 text chapters + templated dailies, buried in panels, no characters |
| Economy balance | 3 | Farmable faucet, 5000-token finite sink, invisible capes for sale |
| Progression/difficulty | 4 | Mastery gate is principled; geography/menus contradict it |
| Accessibility | 2 | No settings at all; 7–11px HUD text; colour-only signals |
| TR+AR / RTL | 5 | Real bilingual data; RTL math/keypad/scroll defects (AUDIT Bug 3B) |
| Save/continue | 3 | Validated schema, but silent wipe on corruption, no Continue, no backup |
| Offline | 9 | Zero permissions, zero network — genuinely excellent |
| First 10 minutes | 2 | Study-app menu → unguided plaza → ambush overlay (RESEARCH §2) |
| Endgame | 4 | Gate/sea/war structure is right; content behind it is a teaser + replay |

## Cross-cutting P0s (fix before anything cosmetic)

1. **AUDIT Bug 1+2+3 together** — hero flash, walking produces only the
   memorization overlay (4-type pool, cooldown stall, invisible sites), and
   that overlay fragments 21/39 single-tile answers into invalid TeX.
2. **Progression short-circuits in the quests panel** — free fast-travel to
   all 15 regions from minute one (`World3D.tsx:1391-1406`), island/Gate
   teleport with any ship (`:1371-1406`), and a manual encounter catalogue
   (`:1420-1432`) that bypasses `directorAllows` cooldowns entirely: pick
   lost-traveler/sage (stake 0, prefilled, untimed), win +10 tokens
   (`encounters.ts:407`) + insight, repeat forever. The economy, exploration
   and mystery systems are optional in the worst way.
3. **No first-10-minutes** (RESEARCH §4.1/§4.2): no title, no Continue, no
   tutorial chain, objective is only ever "Gate/continent"
   (`World3D.tsx:802-803`).
4. **Silent save wipe**: any schema mismatch/corruption returns FRESH with no
   backup, no warning, no export (`store.ts:330-342`). One bad field in a
   future update erases months of mastery.
5. **Production test hook**: `?worldtest=final` bypasses the seaReady power
   gate for the Final War (`World3D.tsx:366-382, 532-556`) despite the
   comment claiming it cannot mint rewards — winning it awards the 8 black
   stones. Harmless in the APK (no URL bar), a real integrity hole on web.

---

## 1. Visual

**Checked:** 20 screenshots; `engine.ts` sky/lighting/terrain/scatter/grass/
clouds/labels; `docs/ASSET_AUDIT_v22.md`; hero tint path.

**What works:** spawn frame is finally clean (HUD decluttered, vista reads,
plaza dressed, companions small side-forward). ACES + HDRI env + warm fog is a
coherent grade. Instanced KayKit scatter + grass cards give ground texture.
City/gate/sea screenshots show real landmarks exist.

**Defects, ranked:**

- **P0 — The hero reads as a dark green blob from behind** (every world
  screenshot). The KayKit rogue's cape/body are tinted teal/navy
  (`engine.ts:1831-1847`, cape default `#2b7fd4` at `:711` but rendered far
  darker under the grade), the hood silhouette has no readable detail at
  gameplay distance, and the back view — the view the player stares at for
  hours — is the least designed surface in the game. Palworld/Genshin heroes
  are readable silhouettes with accent colours; ours is a thumb.
  *Fix:* lighter, higher-contrast hero palette (cape accent + trim + skin/
  metal pops), rim light already exists — raise it on the hero only; verify
  by screenshot at gameplay distance, back view, day+dusk+night.
- **P1 — Clouds are flattened white ovals** (`engine.ts:1155-1177`: 22
  instanced spheres scaled 17-36 × 3-4.8 × 8-16). In screenshots they read
  as UFOs/plates, worst at night where they stay bright against a dark sky
  (no palette tinting). This single element dates the whole frame.
  *Fix:* multi-puff clusters (3-5 spheres per cloud, one instanced mesh),
  palette-tinted material, softer opacity; or downloaded CC0 cloud sprites.
- **P1 — One biome look.** Terrain splat + biome colours exist
  (`terrain.ts:52-60`, `engine.ts:1220+`) but screenshots from spawn, city,
  radar (313 m out) and sea all show the same green/brown palette; district
  tint is 0.18 lerp — invisible. Regions 1-15 have no visual identity; the
  continent is "slightly browner". BOTW/Genshin regions are recognisable
  from a thumbnail; here navigation must rely on labels because the land
  itself says nothing.
  *Fix:* per-region palette/vegetation/prop kits (existing manifest only),
  stronger district ground tint, landmark silhouettes per city.
- **P1 — Pop-in is the visual signature of movement.** Distance culling at
  100 m (POI/decor), 165 m (districts), labels fade 72-98 m
  (`engine.ts:2971-3060` region) with fog far 235 m: objects appear inside
  the visible range, not inside the fog. Hero/companions/POIs also swap
  primitive→GLB after load (AUDIT Bug 1 pattern, `engine.ts:355,406,
  1872-1885`).
  *Fix:* cull beyond fog or fade-scale in; loading gate (AUDIT Bug 1 fix 3).
- **P2 — Ground detail dies at the hero's feet.** Grass cards are 3300
  cross-quads in a 76 m wrap box (`engine.ts:999-1070`), scaled *down* near
  the hero; screenshots show sparse dark scribbles on flat colour. The dirt
  plaza is a hard-edged brown rectangle — the most-seen ground in the game
  has no edge blending, stones, or wear.
  *Fix:* denser near-field cards or ground texture detail; feather plaza
  edges in the splat shader.
- **P2 — Emoji/sprite UI in-world** (💬 bubbles, ⛔, 💤, 🏠 signs,
  `engine.ts:589,1596-1779`) clashes with the 3D art and renders differently
  per device font. AAA games use authored iconography.
  *Fix:* downloaded icon sprites / simple shape markers with the game's
  palette.
- **P2 — Night is day with the lights dimmed**: same clouds, no window/
  lantern glow except one campfire point light, hero nearly black
  (world-night screenshot). No moonlight rim, no stars visible in shot
  despite 600 points (`engine.ts:1140-1152`).
  *Fix:* night palette pass — blue ambient, warm practicals at base/cities,
  cloud tint, star opacity.
- **P3 — Water** is a flat scrolling-normal plane; shoreline has no foam/
  wet-sand band; boat wake absent. Gate portal (purple disc) is the one
  striking image in the set — proof the game *can* compose a vista.

**Re-check:** fixed screenshot matrix (spawn/city/sea/gate/night/rain ×
360+720) read by eye each round; hero back-view contrast check; pop-in walk
video/GIF at sprint.

**AAA gap:** Palworld/Minecraft/BOTW/Genshin all have (a) a readable hero,
(b) region identity, (c) authored sky. We have none of the three yet; we do
have clean composition and a coherent grade to build on. Gap is art
direction, not polygon count — 423k tris at spawn is already plenty.

## 2. UI/UX

**Checked:** HUD/menu/panels (`World3D.tsx:840-1744`), `index.css`, home
(`App.tsx`), MapHud, Encounter/Exam overlays, screenshots incl. AR menu.

**What works:** play screen is genuinely decluttered (vitals pill, compass
strip, radar, joystick, jump, menu — GTA grammar). Receipts show delta+total.
Safe-area insets used (`index.css:407-408`). Toast is single and small.

**Defects, ranked:**

- **P0 — The menu is a debug panel wearing a menu's clothes.** It shows
  fps/draw-calls/GLB count (`World3D.tsx:1133-1137`, visible in AR menu
  screenshot: "40fps · 114dc · 189glb"), free rain toggle and day/night
  toggle (`:1111-1125`) that trivially defeat the night-threat system, and
  six equal tiles with no hierarchy. A player should never see draw calls;
  a designer should never ship a time-skip cheat as a feature.
  *Fix:* player menu = quests/creatures/story/shop/build/credits + settings;
  move stats/weather/time behind a dev flag; night must be survived or
  slept through at camp, not toggled.
- **P0 — Information hierarchy is inverted.** The HUD permanently shows
  0/31000 XP, 0/28, 0/8 (three endgame counters) while the *next action*
  (nearest quest/site/city, due reviews) is nowhere on screen. Objective
  text exists only inside the menu (`:1073-1075`) and is always the far
  Gate. RESEARCH §4.4 nested tracker is the fix.
- **P1 — Quests panel is a junk drawer**: daily expedition + fast travel
  (districts/island/continent/15 regions/Gate) + Final War + encounter
  catalogue + actual quests, in that order (`:1338-1470`). The thing the
  panel is named for is last. Every system the game has is one flat scroll.
  *Fix:* handbook structure (RESEARCH §4.1): tracked quest first, travel
  only to visited places, catalogue removed or reframed as training with
  cooldowns/no token mint.
- **P1 — Back button destroys context.** Hardware back and HUD back both go
  straight home (`App.tsx:112-118`, `World3D.tsx:848`) even with menu/panel/
  encounter open. AAA convention: back closes the topmost layer.
  *Fix:* back stack: panel→menu→world→home; encounter/exam ask-or-ignore.
- **P1 — Menu/panel don't pause the world.** Engine freezes only for
  encounter/exam/full-map (`World3D.tsx:762`); while reading quests, time
  passes, night falls, and the director can ambush you out of the menu
  (AUDIT Bug 2 minor). *Fix:* freeze director + clock under any overlay.
- **P2 — Touch targets**: radar zoom 26 px (`index.css:526`), back 40 px,
  level badge text 7 px (`:458`), sea line 10.5 px. Below 44 px guidance
  and below legibility on a 720p M12 in sunlight.
- **P2 — No settings screen exists at all** (grep: zero hits): no sound,
  sensitivity, quality, text size, left-handed layout. See §13/§9.
- **P2 — Screenshot evidence gap**: `world-menu-360x800.png`,
  `world-shop-360x800.png`, `world-panel-360x800.png` show *no menu/shop/
  panel* — the named states weren't captured (HUD hidden, house close-up).
  QA artefacts that don't show what they claim are worse than missing ones.
  *Fix:* screenshot script asserts the overlay testid is visible before
  capture.
- **P3 — Home screen** is 8 equal saturated cards + 21 topic chips
  (`App.tsx:44-110`, home screenshot): a study-app menu, rainbow gradients
  with no primary action (RESEARCH §2.1). Title/Continue fix in §18.

**Re-check:** task-based walkthrough (new player: start, find first quest,
open map, buy pony, return) counting taps; back-button matrix; screenshot
assertions.

**AAA gap:** Genshin/Palworld menus are diegetic, hierarchical, and pause the
world; ours is a systems spreadsheet with debug readouts. The HUD itself is
close to genre standard — everything behind the menu button is not.

## 3. Animation

**Checked:** locomotion state machine (`engine.ts:2480-2520, 2670-2700`),
companion/figure/mount mixers, screenshots (motion/mounted/menu arms-out).

**What works:** real KayKit clips (idle/walk/run/jump/fall/land/hit/death/
interact/pickup/throw) with crossfades 0.07-0.28 s and stride-synced
timeScale (walk `speed/2.9`, run `speed/6.4`) — foot-slide is addressed,
which most hobby 3D games never do. Sprint FOV kick, land state, blob
shadow scaling in air.

**Defects, ranked:**

- **P1 — Swim and ride are faked with wrong clips** (documented honestly in
  `docs/ASSET_AUDIT_v22.md`): swim = walk clip + 0.5 rad body pitch
  (`engine.ts:2655`), ride = idle clip while the mount gallops — mounted
  screenshot shows a rigid hero glued to a horse. In a Palworld comparison
  this is the first thing a player feels.
  *Fix:* downloaded swim/ride clips on a compatible rig, or procedural
  spine/arm overlay; at minimum bob/lean sync with mount gait.
- **P1 — Companions hop instead of walk.** Follow = anchor chase + sine hop
  0.22 m (`engine.ts:2730-2760`); clip crossfade logic exists but hop +
  0.46 scale + near-camera shrink makes them read as bouncing toys, and
  work/sleep are orbit/tilt. No reactions (success/failure), no look-at,
  no initiative (RESEARCH §2.4).
- **P1 — Encounter figures are statues with an attack loop.** `showFigures`
  plays one clip forever (`engine.ts:573-600`); bandits don't approach,
  threaten, flee, or react to the answer. The overlay does all the acting.
  *Fix:* approach-in, demand gesture, flee-on-win / celebrate-on-loss —
  clips already in the manifest.
- **P2 — No secondary motion**: cape is rigid (tint only), no cloth/hair/
  scarf, grass sway exists but trees/banners are frozen (banners in spawn
  shot are stiff planes). World feels embalmed between footsteps.
- **P2 — One-shot clips (hit/interact/pickup/death) are wired but almost
  never triggered** in gameplay code paths; jump has no anticipation or
  landing dust; no turn-in-place animation (heading lerps, feet skate on
  sharp reversals, turn rate 10/s `engine.ts:2555`).
- **P2 — UI animation** is framer-motion card entrances + toast slide;
  reward moments (capture, quest claim, level) have no celebration
  animation anywhere (RESEARCH §2.5).
- **P3 — Frozen-overlay idle**: hero mixer updates while frozen
  (`engine.ts:2525`) — good — but figures/companion clocks and day cycle
  keep running under overlays, inconsistent with §2 pause defect.

**Re-check:** clip-state matrix probe (already in matrix-probe) + visual
GIFs: walk→run→jump→land, swim, ride, companion follow at sprint, encounter
win/lose.

**AAA gap:** BOTW/Genshin/Palworld animation is *characterisation*; ours is
locomotion plumbing. The plumbing is sound; nothing in the world expresses
anything yet.

## 4. Physics

**Checked:** `src/world/physics.ts` (139 lines), hero integration
(`engine.ts:2520-2680`), colliders build (`:952-990`), physics test (1 test).

**What works:** Rapier kinematic controller with sliding/autostep/slope
limits, ~700 static colliders, analytic terrain (cannot fall through the
world), graceful fallback if WASM fails, boat buoyancy from 4-point wave
sampling, knockback with collision. One real test: block+slide vs tree.

**Defects, ranked:**

- **P1 — Camera has no collision.** `updateCamera` only clamps above ground
  (`engine.ts:2785-2810`); backing into a house/tree/cliff puts the camera
  inside geometry — the classic amateur-3D tell, guaranteed in cities.
  *Fix:* raycast hero→camera, pull in; fade occluders.
- **P1 — Only the hero collides.** Companions, mounts (hero capsule doesn't
  grow), boats (sailing disables collision entirely, `engine.ts:2595`),
  figures and ghost placement ignore obstacles; companions clip through
  trees/houses on anchor chase; boat sails through docks/rocks.
- **P1 — Physics runs on wall-clock dt with a 0.1 s clamp and a fixed
  Rapier step**: below 10 fps the game slow-motions instead of stepping;
  `world.step()` is called per move with default timestep regardless of
  frame dt (`physics.ts:move`), and there are no dynamic bodies to justify
  stepping at all — cost without benefit on the M12.
- **P2 — Jump feel**: vy 6.4, g 17.5, no coyote time, no input buffer, no
  variable height, jump allowed while swimming/mounted (vy 5.2 on horse),
  land timer fixed. Pro-player lens (§A) flags this as floaty-then-dead.
- **P2 — Slope/slide is speed factor only** (`slopeFactor` clamp 0.45-1.08);
  steep faces can be climbed by zigzag; no stamina/climb system despite
  BOTW comparison; water entry is a state flip at `WATER_LEVEL-0.25` with
  no splash/drag transition.
- **P2 — Placement ghost** can intersect anything; validity is grid
  occupancy only (`World3D.tsx:984-1000`), so houses can be placed inside
  trees/paths/water edge. Buildings then get colliders — possibly trapping
  the hero.
- **P3 — Sea-gate denial is a teleport-turn** (`engine.ts:2600-2612`:
  x snapped to shore, heading flipped) — reads as a glitch, not a force.
  *Fix:* current/wind pushback + turn assist.

**Re-check:** collision course probe (tree/house/dock/camera), fps-degraded
movement test, placement validity cases.

**AAA gap:** BOTW physics is a toybox (fire, wind, momentum, climbing);
Minecraft physics is block truth; Palworld has ragdolls/projectiles. Ours
is "don't walk through trees" — necessary, nowhere near sufficient for the
survival claim. No dynamic object in the world can be pushed, thrown,
burned, or stacked.

## 5. Gameplay / fun / pacing

**Checked:** director (AUDIT Bug 2), encounter catalogue, chain modes,
POIs, quests, RESEARCH cadence analysis.

**What works:** 12 encounter types with distinct stakes/flash modes on
paper; production-only loop is intrinsically honest; gentle first staking
encounter; stolen pool recoverable; chain-reaction sub-games (orbit,
rhythm, swipe, shooter, dojo, boss) exist as real variety — but they live
in a separate mode, not in the world the user walks in.

**Defects, ranked:**

- **P0 — Moment-to-moment loop is walk 55 m → overlay → walk 55 m**
  (AUDIT Bug 2 pacing math: ~11 s walk / ~6.5 s sprint between identical
  flash→produce screens, 4-type walking pool, cooldown stall, idle refire).
  RESEARCH §1.2 target: micro-beat every 35-50 s, full encounter every
  120-180 s, relax valley after peaks. Current design inverts it:
  peak every ~11 s of travel, nothing in between.
- **P0 — Nothing to do with your hands.** No gather/chop/mine/fish/cook/
  throw/aim verb in the world; materials arrive only via overlay
  production; POIs are walk-up-and-tap receipts (chest +10, camp +5,
  `World3D.tsx:576-590`); crafting is a menu button; building placement is
  the only spatial verb and it's grid-snapped menu work. Minecraft/Palworld
  fun is *verbs on objects*; here objects are scenery with receipts.
- **P1 — No risk/reward geography.** Night wolves, risk POIs and ambushes
  stake insight/tokens into a recoverable pool — loss is never felt;
  conversely there is no safe-zone logic (cities/plaza ambushable),
  no dusk warning beat, no reason to return home. Tension curve is flat.
- **P1 — Rewards are toasts** (RESEARCH §2.5): capture/quest/chapter/level
  all resolve as 2.6 s text. No claim screen, no companion celebration,
  no world change, no "next reward in X" tracker. Variable-reward schedule
  exists in material yield (15% bonus / 5% star, `world.ts:976-1000`) but
  is invisible when it fires.
- **P1 — Session shape**: no run/expedition structure in-world, no
  "one more thing" hook, daily quests buried (§2), weekly event is a toast
  at 1.6 s + material-% modifier. Returning player gets no "while you were
  away" tableau (RESEARCH §2.7).
- **P2 — Difficulty is binary**: flash rounds/timers are per-type constants
  (`encounters.ts:72-215`); the director doesn't adapt to success/failure
  streaks, due pressure, or time of day beyond wolves. Herd 35 s and rival
  30 s timers punish slow readers, not weak memory.
- **P2 — Chain sub-games are exiled** from the world loop: expedition
  launch leaves the world for a 2D arena. The most game-like content
  breaks the survival fiction every time it starts.

**Re-check:** 10-minute scripted walk log (beats/minute, encounter
intervals, distinct types) against RESEARCH §4.4 invariants; first-session
playtest recording.

**AAA gap:** the reference games nest 3 s / 30 s / 3 min loops (RESEARCH
§1.2). We have one loop (flash→produce) at one timescale, interrupted by
walking. This is the largest gap in the review after onboarding.

## 6. Math accuracy + rendering

**Checked:** bank/rules verifiers (run live), verifier.ts, encounters flash
plan, Tex/KaTeX, condition tiles, bank census.

**What works — and it is excellent:** 189/189 bank problems SymPy-reverified,
3574 checks, 62/62 rule instances, +C AST anti-cheat, ln|x| domain check,
numeric-sampling equivalence (never string matching), interval/DNE kinds,
trap certification. A professor would sign the bank.

**Defects, ranked:**

- **P0 — Encounter rendering destroys correct math** (AUDIT Bug 3A):
  `fragmentTile` (`encounters.ts:245-266`) chops 21/39 single-tile answers
  into invalid TeX (`\co`+`s x`, `\frac{`+`1}{x}`, `\in`+`fty` → renders
  "∈ fty"). `throwOnError:false` (`Tex.tsx:11`) hides it as red source.
  The test asserts concatenation, never parseability. This is the screen
  walking produces — the user's "equations in the wrong order".
- **P1 — Condition tiles are mathematically wrong as generalised**
  (`encounters.ts:268-275`): every trig rule demands `\cos x \ne 0`
  (false requirement for sin/cos/arcsin derivatives), every power rule
  demands `x \in \mathbb{R}` (false for sqrt/reciprocal domains as
  stated), structure demands English `u,v\ \text{diff.}` in TR and AR
  alike. Appended with no separator to the full answer. Worse, success
  grants the mastery `condition` flag for all rules in the encounter
  (`World3D.tsx:650-658`) — the gate certifies a condition the player may
  have assembled wrongly-by-design. This teaches misconceptions, which the
  owner's bar explicitly forbids.
  *Fix:* per-rule authored condition tiles (or none), localised, separated
  by `,\quad`; flag only when the tile was actually required and correct.
- **P1 — Production check is exact tile sequence** (`encounters.ts:319-322`):
  mathematically equivalent orderings (e.g. `2x\cos x + x^2(-\sin x)` vs
  canonical) fail with no partial credit and no explanation of *which* tile
  broke. For a mastery game this punishes correct mathematics that doesn't
  match the author's string. *Fix:* accept authored equivalence classes per
  instance; on failure, highlight first divergent tile after submit.
- **P2 — Bank breadth vs exam reality**: 9 problems/topic is a drill set,
  not exam coverage; interval (2) and DNE (2) kinds are token; generic
  prompts ("İstenen değeri bulunuz" ×140 duplicate promptTr) put all
  comprehension load on the TeX. No parametrised variants — a student who
  replays memorises answers, and exam waves are seed-fixed so replays are
  literally identical (`continent.ts:buildExamWaves`).
- **P2 — Rules dataset covers only derivative/integral/limit primitives**
  (31 rules, `rules.ts:141-496`): no preliminaries/functions/continuity/
  extrema/curve-sketching rules, yet regions 1-15 and the XP gate claim
  MAT111 mastery. The gate certifies a subset while wearing the whole
  curriculum's clothes.
- **P2 — Verifier sampling risk** (bounded, honest): equivalence by numeric
  sampling at fixed points (`verifier.ts:100,198-240`) can in principle be
  gamed by expressions agreeing at sample points; tolerance 2e-3 on
  antiderivative derivative is loose. Acceptable for a game; not a proof.
- **P3 — `bestMs`/speed scaffold** rewards fast tile assembly, which is
  partly reading speed + touch speed, not recall automaticity alone.

**Re-check:** KaTeX parse-gate test over every part/bank/prompt/fullAnswer
(AUDIT Bug 3 fix 2); condition-tile audit per rule by hand; equivalence
acceptance tests.

**AAA gap:** no AAA reference does this — the comparison is against the
owner's accuracy law. Bank: exceeds it. Encounter surface: violates it.
Both statements are true; shipping must fix the second without touching
the first.

## 7. Audio

**Checked:** `src/lib/sound.ts` (101 lines, all procedural), call sites,
settings grep.

**What works:** zero audio files (offline/size win), material-pitch pickup
ladder, surface footsteps, denied cue never plays a reward sound, combo
pitch rises. Feedback latency is immediate.

**Defects, ranked:**

- **P0 — There is no music.** No title sting, no exploration loop, no
  night theme, no encounter tension, no victory fanfare beyond 4 bleeps.
  Every AAA reference is unimaginable silent; a survival world without
  music or ambience feels like a tech demo within 60 seconds.
  *Fix:* downloaded license-verified loops (owner asset law) or procedural
  generative pad; day/night/encounter states; tap-to-start unlock
  (RESEARCH §4.1).
- **P1 — No ambience**: no wind, birds, water, rain loop (rain is visual
  only), campfire crackle, city murmur, companion vocalisations. Footsteps
  exist; the world they walk through is acoustically dead.
- **P1 — No mute/volume/settings** (§2): procedural sawtooth `wrong()`
  (180 Hz) and `hurt()` square waves at fixed gain will be the reason a
  player silences the phone — taking all feedback with it.
- **P2 — SFX vocabulary is thin and samey**: correct/combo/cast/receipt/
  pickup are all sine/triangle two-tones in the same register; encounter
  types share identical audio; exam enemies are silent; UI taps mostly
  silent. No spatialisation (distance/pan) for figures/POIs.
- **P2 — AudioContext created lazily per first sfx** (`sound.ts:ac()`),
  resume attempted on each call; no handling of interruption (call,
  Bluetooth switch) — untested on device.
- **P3 — Haptics are a silent no-op** without VIBRATE permission
  (`haptics.ts` header, deliberate zero-permission trade) — every
  `haptics.*` call site is dead code on the target device. Either accept
  and remove, or revisit the permission law explicitly with the owner.

**Re-check:** listen pass with headphones + phone speaker; mute persistence;
interruption test on device.

**AAA gap:** total. Genshin/BOTW/Palworld audio *is* half the atmosphere.
This is the cheapest large win available (downloaded CC0 loops + mixer).

## 8. Performance

**Checked:** engine perf paths, adaptive ladder, bundle/asset census,
QA_REPORT headless numbers (114 draw calls / ~423k tris at spawn).

**What works:** instancing, quadrant scatter, distance culling, shadow
proxies, code-split world + Rapier, adaptive quality ladder
(resolution→shadows→grass, `engine.ts:2897-2916`), draw-call budget with a
test asserting ≤150 at spawn (`e2e/world.spec.ts:150-152`).

**Defects, ranked:**

- **P1 — Default render settings fight the M12.** Pixel ratio up to
  1.75 × 0.85 initial scale (`engine.ts:191,210`) = ~1.49× on a 720×1600
  panel (~1070×2380), MSAA on (`:208`), PCFSoft 1024 shadow map over
  ±38 m, ACES, 423k tris at spawn — then the ladder *raises* scale toward
  1.75 if fps >55 (`:2911`). On Mali-G52-class hardware this is a thermal
  throttle schedule, not a quality setting. No user quality toggle.
  *Fix:* cap initial scale ~1.0 on small GPUs, MSAA off + FXAA-or-none
  option, quality setting (Auto/Performance/Quality) persisted.
- **P1 — Per-frame/per-tick CPU waste**: `applyPalette` allocates ~10
  `THREE.Color`/`Vector3` per frame (`engine.ts:2416-2480`); every 0.25 s
  `countVisible` traverses the whole scene 8 times for dataset debug
  strings (`:2947-2970`) plus shadow-proxy rebuild with matrix clones;
  stats tick calls `setStats` → full `World3D` React re-render 4×/s
  (`World3D.tsx:599-600`) including heroXp/district/quest derivations;
  joystick `setKnob` re-renders the same tree per pointermove.
  *Fix:* hoist allocations, gate debug dataset behind dev flag, split HUD
  state from panel state, memoise derivations.
- **P1 — Load cost**: entering the world parses World3D chunk (0.8 MB) +
  Rapier compat chunk (4.2 MB, base64 WASM) + manifest (~107 KB, no-cache)
  + GLBs, with only a "🌍 …" fallback (`App.tsx:126`) and primitive-hero
  flash as the loading experience (AUDIT Bug 1). Cold start on M12 is
  unmeasured and almost certainly the worst first impression in the game.
- **P2 — Memory**: 130 GLBs / 13 MB bundled; model cache is unbounded
  module-level Map (`assets.ts:30`); `dispose()` traverses and disposes
  shared-geometry clones (`engine.ts:753-760` vs `userData.shared`
  guards elsewhere) — re-entry after dispose is a known-risk path with no
  test.
- **P2 — Rain** updates a BufferAttribute CPU-side per frame
  (`engine.ts:2845-2855`); grass wrap recomputes 3300 matrices on 6 m
  moves. Fine alone; additive on a weak CPU.
- **P3 — Battery**: 480 s day cycle + always-on RAF even under menus;
  visibility pause exists (`engine.ts:2382`) but overlay pause doesn't (§2).

**Re-check:** M12 device profile (fps/frametime/thermal over 15 min,
cold-start timing, memory) — headless SwiftShader numbers must stop being
quoted as performance evidence. Draw calls at city/sea/continent, not only
spawn.

**AAA gap:** AAA mobile (Genshin) ships per-device quality tiers and
measured frame budgets. We have a headless draw-call count and hope.

## 9. Controls / touch

**Checked:** joystick (`World3D.tsx:481-510, 1005-1030`), camera input
(`engine.ts:2314-2375`), jump/sprint, keypad, back routing.

**What works:** fixed joystick + rim-sprint is genre grammar; pointer
capture; pinch zoom 5.5-17 m; keyboard WASD/arrows/Shift/Space/E for
desktop QA; jump on pointerdown (low latency); `touch-action:none` on
canvas and joystick.

**Defects, ranked:**

- **P1 — Analog stick, binary speed.** Engine normalises input
  (`engine.ts:2537-2545`: `nx = ix/max(1,mag)`) and accelerates to full
  walk speed for any deflection >0.08; sprint is a cliff at rim 0.92
  (`World3D.tsx:492`). No slow walk, no speed control near POIs/edges,
  constant overshoot. *Fix:* speed ∝ deflection, sprint hysteresis.
- **P1 — Camera**: fixed sensitivity (0.0052 rad/px yaw), no invert, no
  smoothing options, no auto-align behind movement, no lock-on, pitch
  clamp 0.14-1.15 prevents looking up at towers/gate properly, and any
  canvas touch rotates — including accidental palm/second-finger while
  joystick-driving. Multitouch joystick+camera works only if the second
  finger lands on canvas, not HUD.
- **P1 — No control settings** (sensitivity, invert, joystick side/size,
  sprint toggle vs hold, camera distance default). Left-handed players
  are unserved; RTL layout mirrors joystick to bottom-start — which in
  Arabic puts it bottom-*right* (AR HUD screenshot), a muscle-memory break
  no AAA game imposes: controls don't mirror with language.
  *Fix:* pin controls to physical sides; offer mirror as a setting.
- **P2 — Interact is a chip, not a verb**: POI/city/gate interaction
  requires tapping a bottom chip that appears/disappears by radius
  (5.5-7.5 m POI, 15 m district); no contextual button position
  consistency, no hold-to-interact, keyboard E exists but is undiscoverable.
- **P2 — Encounter input**: tiles are tap-only, no undo-single (only
  clear-all, `Encounter.tsx:200-210`), no drag, mis-tap under timer =
  restart assembly. Exam keypad has no cursor editing (append/backspace
  only) — fixing a middle digit means retyping.
- **P2 — Input latency chain** (code-derived, device-unmeasured):
  pointermove → React setState re-render → engine setMoveInput → RAF →
  dt-clamped integration → 4 Hz stats. Each hop is small; together on a
  loaded M12 they are the difference between "responsive" and "swimming".
  No latency instrumentation exists.
- **P3 — Jump button** is ChevronsUp icon with no label on screen; menu
  button is a grid glyph. First-time players must guess both (§10).

**Re-check:** device touch test (joystick+camera simultaneous, rim sprint,
chip tap while moving), latency measurement via high-speed camera or
input-to-photon probe, left-hand/RTL layout check.

**AAA gap:** Genshin/Palworld mobile controls are configurable, analog,
and language-invariant. Ours are functional defaults frozen in code.

## 10. Tutorial / comprehension

**Checked:** first-launch path (App home → world), hints, objective,
encounter first-run, RESEARCH §2.2/§4.2.

**What works:** zero-knowledge entry inside encounters (flash teaches
before demanding, extra round when unseen, `encounters.ts:flashRoundsFor`),
worked-example faded modes, method phase + hints in problem modes,
gentle first staking encounter.

**Defects, ranked:**

- **P0 — There is no tutorial.** First launch: 8 mode cards, tap World,
  spawn in a plaza with two companions, a weekly-event toast at 1.6 s
  (`World3D.tsx:805-815`), HUD counters at 0/31000, compass letters KB/K/KD,
  and no instruction to move, look, interact, or produce. The only how-to
  text is two lines buried in the menu (`:1128-1132`). A child — the
  owner's stated surface bar — cannot start this game unaided.
- **P0 — The economy of the game is never explained in-world**: tokens vs
  XP-power vs insight vs materials (four resources!) with no introduction;
  HUD shows three counters, menu shows materials, chain shows insight.
  Insight in particular is earned everywhere and spent *nowhere* (no sink
  in code) — a dead currency that still gets staked/stolen/recovered.
- **P1 — Comprehension debt compounds**: districts vs regions vs cities
  (6 districts, 15 regions, 6 Lesson Cities, overlapping names — region 15
  is in "Final War City" district), sea gate vs Gate vs knowledge gates vs
  district gates (four "gates"), mastery vs scaffold vs FSRS due. None of
  these distinctions is taught; all are load-bearing.
- **P1 — Failure teaches little**: encounter failure shows the full answer
  for 1.6 s (`Encounter.tsx:done`) with no which-tile/why; exam failure
  routes rules to due silently; wrong production in chain flashes the
  correct part. No misconception naming in the world loop despite the
  bank having trap categories.
- **P2 — Reading load**: menu/panels are dense TR/AR text walls (AR menu
  screenshot); objective line is one long sentence; shop notes stack three
  paragraphs before items. Child-simple surface is not met outside the
  play screen.

**Re-check:** fresh-save playtest with a naive player, timed to first
production / first reward / first build; comprehension questions after
10 min (what is XP, what are tokens, where do you go next).

**AAA gap:** BOTW plateau / Genshin Paimon / Palworld capture-first are
the tutorial gold standard (RESEARCH §1.1). We have a plaza and a toast.
RESEARCH §4.2 chain is the required fix, not optional polish.

## 11. Story / quests

**Checked:** chapters (`world.ts:660-760` region), daily quests
(`:571-680`), weekly events (`:480-520`), mayors/city panels, story panel.

**What works:** cliffhanger teaser structure, seeded deterministic dailies
targeting weakest family, mayor identities per city, story unlocks tied to
real milestones (first companion/home/gate/hybrid/museum).

**Defects, ranked:**

- **P1 — Story is six paragraphs in a panel.** No characters speak, no
  cutscene/camera beat, no choice, no antagonist; chapter unlock = toast +
  panel entry. The Gate/sea/stones promise (genuinely good structure) has
  no narrative voice carrying it. Genshin's Paimon does more story work in
  one minute than our six chapters do in total.
- **P1 — Quests are counters, not quests**: produce N / expedition /
  review-due / near-miss / condition with templated titles; no giver, no
  place, no turn-in moment, claim is a button in the junk-drawer panel
  (§2) paying +10 tokens + insight (dead currency, §10). Daily reset
  silently replaces unclaimed progress — a soft FOMO the owner law forbids
  in spirit.
- **P2 — Weekly events** are material-% modifiers announced by toast;
  no visual/world change (festival with no festival). Night threat is a
  chip + toast, defeatable by menu toggle (§2).
- **P2 — Mayors are names + icons** on a chip/panel; no dialogue, no
  mayor quest chain, cities have no inhabitants. Lesson Cities feel like
  labelled pads, not places (city screenshot: wall, gate, purple blocks).
- **P3 — Lore POIs** (ruin/shrine/tower) pay receipts with one-line text;
  no collectible lore, no album of found story.

**Re-check:** quest completion flow tap-count; chapter unlock moment
review; daily-reset behaviour test.

**AAA gap:** story/quest *systems* exist; story/quest *experience* does
not. Structure is BOTW-shaped, delivery is a database view.

## 12. Economy balance

**Checked:** `economy.ts` (13 items, total 5000 tokens), token faucets
(store/encounters/POI/exam/quests), materials/buildings, insight.

**What works:** tokens only from production (owner law held), tiered
prices, level+district gates, silhouettes, exact receipts, once-per-wave/
POI claims, stolen pool recoverable.

**Defects, ranked:**

- **P0 — Farmable faucet** (§0.2): manual encounter catalogue, no cooldown
  check, stake-0 types, +10 tokens/win (`encounters.ts:407`) plus
  production tokens (3-5/cast, `store.ts:452`) plus insight. A player can
  buy the pony (60) in ~4 catalogue wins without walking anywhere.
  Balance numbers below are therefore fiction until this closes.
- **P1 — Earn curve vs prices (intended path)**: production 3 tokens
  (5 speed) → pony 60 ≈ 12-20 productions (good first goal), raft 220
  ≈ 44-73, sailboat 850, galleon 2200 ≈ 440-733 productions. With
  encounter +10 and POI/exam lump sums the mid-game is reachable, but
  there is no simulation/playtest evidence for time-to-raft — the single
  most important economy milestone (island hop). *Fix:* economy sim over
  scripted play profiles; publish time-to-pony/raft/ship targets.
- **P1 — Finite sink, dead currencies**: shop total 5000 tokens, no
  consumables, no upkeep, no repeatable sink — endgame tokens pile up
  meaninglessly; insight has no sink at all (§10); materials sink into
  5 buildings × 3 levels then also pile up. Four resources, all eventually
  worthless.
- **P1 — Selling invisible capes** (35/90 tokens, `economy.ts:cape-red/
  gold`): description honestly says invisible/collectible, and tint now
  rides the hero cape mesh (`engine.ts:711`) — but the shop still frames
  a colour tint as a cape purchase. Either show it proudly as a dye or
  don't sell it. Dragon mount promises "fly across the map"
  (`economy.ts:dragon-mount`) but is a speed multiplier on the ground;
  glider likewise never glides. Item text must not promise verbs the
  game doesn't have.
- **P2 — Gear effects are unverifiable**: collar +25% work insight
  (dead currency), armor "wolves fear" (no mechanical effect found in
  encounter resolution). Paying tokens for flavour text breaks trust.
- **P2 — Mount/ship speed stacking** (sprint 8.4 × mount 2.1 = 17.6 m/s;
  ship 5.1×2.0×1.6=16.3 m/s) outruns culling/label ranges (§1 pop-in) and
  ambush pacing (55 m in ~3 s). Speed is progression that breaks the
  world's other systems.
- **P3 — Prices are round-number guesses** with no rarity/utility
  rationale documented; cart (130) is dominated by pony (60, faster).

**Re-check:** faucet audit (every token source, rate-capped?), time-to-
milestone sim, item-text vs mechanic checklist.

**AAA gap:** Palworld/Minecraft economies are *material* (things become
things). Ours is three abstract counters + materials, with the counters
farmable and sinkless. The production-only mint is the right law; the
plumbing around it leaks.

## 13. Progression / difficulty

**Checked:** mastery gate (`chain.ts:56-75`), power/sea gate (`power.ts`),
regions/districts (`regions.ts`, `world.ts:districtStates`), exam waves,
Final War.

**What works:** verified mastery (≥3 spaced sessions + ≥3 mechanics +
near-miss + condition) is a principled, anti-grind gate; XP=power derived
never spent; sea gate requires 28/31 + 90% XP + ship; difficulty-weighted
exam grading AA-FF; FSRS retention 0.95.

**Defects, ranked:**

- **P0 — Geography contradicts curriculum order.** Region 1
  (preliminaries) is ~173 m north; region 8 (trig derivative) is ~35 m
  from spawn (`regions.ts:44-58`); districts ring at 190-250 m
  (`terrain.ts:124-137`) unrelated to region order. A new player meets
  region 8 first, region 1 last-ish, and fast-travel (§0.2) makes order
  moot anyway. The 1→15 journey the owner designed does not exist as a
  walkable path.
- **P1 — Mastery minimum time is calendar-gated, invisibly.** ≥3 distinct
  session *dates* per rule (`chain.ts:97-99`) means sea gate is ≥3 days
  away no matter what — correct for memory, but the game never says so;
  a motivated student grinding day one hits an invisible wall at 600/1000
  XP per rule (`power.ts:UNMASTERED_XP_CAP`) with no explanation.
  *Fix:* album/HUD must show "sessions 1/3 — return tomorrow" honestly.
- **P1 — Flags certify too easily**: near-miss/condition flags granted by
  encounter type on any success (§6), mechanics counted by distinct
  mechanic strings including catalogue farming; scaffold promotes per
  correct cast with no spacing. The gate is strong in design, porous in
  wiring.
- **P1 — Difficulty spikes are timer-based, not knowledge-based**
  (herd 35 s, rival 30 s, predator 0.6× time): slow readers / AR
  second-language readers / small-screen typists fail exams they know.
  Exam per-enemy budgets (60/90/150 s × kind) have no playtest evidence.
- **P2 — Two parallel progression maps** (6 districts with knowledge
  gates vs 15 regions with visited flags) plus continent waves: three
  "where am I in the course" answers, none authoritative. Region visited
  = stepped inside radius (`World3D.tsx:758-760`), no completion state.
- **P2 — Level curve** (sqrt, level 10 at 25% power, `power.ts`) front-
  loads levels then stalls; shop level gates (up to 9) are therefore
  either trivial or calendar-blocked, never effort-shaped.
- **P3 — Elo/bosses/streaks** from pre-world modes still surface on home
  with no connection to world progression — legacy counters as clutter.

**Re-check:** progression sim (days-to-sea-gate under daily play),
first-week difficulty audit, region-order walkthrough.

**AAA gap:** BOTW/Genshin progression is *verbs and places*; ours is
*counters and gates*. The mastery gate is better than theirs for learning;
everything around it needs to become places and verbs.

## 14. Accessibility

**Checked:** ARIA/roles grep, CSS sizes/contrast, reduced-motion,
settings (none), colour-only signals.

**What works:** some aria-labels (back/jump/menu/radar/keypad), role=status
on feedback, progressbar roles in chain, prefers-reduced-motion block
(`index.css:842-846`), large mode cards, KaTeX text is real text.

**Defects, ranked:**

- **P0 — No accessibility settings whatsoever**: no text size, no
  colourblind palette, no flash/timer extension, no screen-shake/motion
  reduction in 3D, no subtitles option (there is no voice to subtitle),
  no one-handed/left-hand layout, no difficulty assist. For a game whose
  core loop is *timed flashing*, photosensitivity and reading-speed
  accommodations are not optional extras.
- **P1 — Flash mechanic itself**: parts flash 620-1500 ms and disappear
  (`encounters.ts` flashMs), no pause/replay/slow option, no warning.
  Players with attention/visual-processing needs are locked out of the
  core loop with no alternative path to the same mastery evidence.
- **P1 — Tiny text**: 7 px badge, 10-11.5 px HUD lines, 12.5 px toasts/
  menu stats (`index.css:458-540`); HUD text over bright sky/grass with
  only text-shadow. Contrast of muted text (#b9b0e6 on #1f1650) is
  borderline; district colours on green terrain fail for common
  colour-vision deficiencies, and mystery/locked/claimed states are
  colour+emoji only.
- **P2 — Touch targets** 26-40 px (§2); joystick fixed size/position;
  pinch-zoom is the only camera distance control on touch (two-finger
  dexterity assumed).
- **P2 — Screen reader**: canvas world is opaque (no textual objective/
  proximity announcements), encounter flash parts have data attributes but
  no live-region narration, radar is a canvas with a label only.
- **P3 — No haptics on device** (§7) removes the non-visual feedback
  channel the code pretends to have.

**Re-check:** accessibility checklist pass (WCAG-mobile adapted), text-
scaling test at 130%, colourblind simulation of HUD/districts, flash-
timing options test.

**AAA gap:** modern AAA ships accessibility menus as standard (BOTW is
the weak reference; Genshin/Palworld partial). We ship none. For an
education game aimed at one known student this is survivable; for the
stated AAA bar it is a fail.

## 15. TR + AR language / RTL

**Checked:** i18n table (~289 keys), bank TR/AR, screenshots AR HUD/menu/
chain, AUDIT Bug 3B, hardcoded-string grep.

**What works:** every string key has TR+AR by construction; bank prompts/
solutions/hints/rubrics bilingual; Fusha Arabic; RTL app root; HUD mirrors;
compass cardinals localised (KB/K/KD, ش غ/ش/ش ق); numbers stay Western
digits in both (correct for Turkish-university math).

**Defects, ranked:**

- **P0 — RTL math rendering** (AUDIT Bug 3B): no bidi isolation in CSS,
  RTL scroll containers show equation *ends* first, keypad grid reverses
  digit order in Arabic, encounter dots sweep RTL against LTR parts,
  plain-text math in Arabic strings reorders. Arabic is a first-class
  language in data and a second-class one in rendering.
- **P1 — Controls mirror with language** (§9): joystick/jump/menu swap
  sides in Arabic. Language is not handedness.
- **P1 — Untranslated residue**: `u,v\ \text{diff.}` condition tile (§6),
  "GATE" signage/labels, "Final War" in region name TR, fps/dc/glb debug
  line, topic ids shown raw in city panel (`World3D.tsx:city rules p
  {r.topic}`), English aria-labels ("joystick", "language", "math
  keypad"). Each is small; together they say AR/TR parity is unaudited.
- **P2 — Arabic typography**: system-ui fallback for Arabic (no bundled
  Arabic font), line-height tuned for Latin; AR menu screenshot shows
  cramped multi-line objective text and emoji-first lines whose order
  reads awkwardly. Turkish diacritics render fine; letter-spacing on
  badge text risks breaking Arabic joining if applied (currently 0 —
  keep it that way, add a guard comment/test).
- **P2 — No language choice at first launch**: default TR, toggle buried
  in topbar/menu. An Arabic-first player must navigate Turkish to find
  Arabic. *Fix:* title-screen language pick (RESEARCH §4.1).
- **P3 — Date/number formats**: clock HH:MM fine; token/XP counters use
  emoji+digits with no locale grouping (31000 not 31.000/31٬000).

**Re-check:** AR screenshot matrix (AUDIT Bug 3 fix 6) + string-parity
lint (no hardcoded UI strings), RTL control-side test.

**AAA gap:** Genshin ships 13 languages with per-language typography QA.
We ship 2 with data parity and rendering defects. Fixable, and the data
foundation is already paid for.

## 16. Save / continue integrity

**Checked:** `store.ts` persist/migrate/validatedStorage, partialize,
what is *not* persisted (screen, position, encounter/exam progress).

**What works:** versioned schema (v2→v3→v4 migrations), Zod validation,
save-failure toast, defaults for new fields so old v4 saves parse,
once-only claims are idempotent.

**Defects, ranked:**

- **P0 — Corruption = silent total wipe** (`store.ts:330-342`): any parse/
  schema failure returns FRESH, overwriting on next save, no backup slot,
  no user warning, no recovery. Strict-object schemas mean *one* unknown
  field from a future/older build nukes everything. For a mastery game
  measured in months, this is the scariest line in the codebase.
  *Fix:* keep last-good backup key, quarantine corrupt payload, warn +
  offer restore/export; tolerant parsing (strip unknown fields) before
  strict validation.
- **P1 — No Continue**: screen/position/heading/camera/objective are not
  persisted (`store.ts:366` screen:'home' always; engine spawns at plaza).
  Every session starts with menu → world → plaza, wherever you left off.
  RESEARCH §4.1 Continue is table stakes.
- **P1 — Mid-activity loss**: encounter/exam/chain run state is transient;
  app kill/background-OS-reclaim mid-Final-War loses the run (tokens/stones
  only claim at finish — safe from duplication, brutal on fairness).
  Timers use wall clock/setTimeout with no visibility pause (§5/§A):
  backgrounding an exam effectively fails it.
- **P2 — Single-slot localStorage in WebView**: clear-data/uninstall =
  gone; no export/import file, no cloud (by design), `allowBackup=true`
  is the only safety net and is untested. Owner-law offline is fine;
  owner-law *no backup* is not.
- **P2 — Clock trust**: FSRS/daily/quests/cooldowns all trust device
  clock; date-change farming (sessions, dailies, creature work) is
  trivial. Acceptable single-player, but mastery evidence should note it.
- **P3 — Legacy `xp` field** still incremented, never read (`store.ts:
  216-218` comment) — dead state in every save, confusion for future devs.

**Re-check:** corruption-injection tests (truncated JSON, unknown field,
future version), kill-mid-exam test, backup/restore drill, migration
fixtures from each historical version.

**AAA gap:** every reference game has Continue + autosave + slots/backup.
We have a validated single slot that silently resets. Schema quality is
high; save *product* quality is low.

## 17. Offline

**Checked:** manifest permissions, fetch/URL grep, bundle contents,
credits flow.

**What works — genuinely:** zero Android permissions (no INTERNET),
no external URLs in src (only schema `$schema` + test fixture), KaTeX
fonts bundled, GLBs bundled, procedural audio, localStorage only.
Airplane-mode play is true by construction, not by testing luck.

**Defects, ranked:**

- **P2 — Manifest `cache:'no-cache'`** (`assets.ts:15`) revalidates a
  bundled file every world entry — pointless I/O on the critical path
  (AUDIT Bug 1 aggravator). Version the URL, cache hard.
- **P2 — Credits fetch failure** silently shows static note
  (`World3D.tsx:442-455`); if manifest fails, credits count is wrong
  while assets still load — minor honesty bug.
- **P3 — No offline/update story**: no version check, no save export for
  device migration (§16), APK filename/version discipline is process,
  not code (package still says 2.2.0 for the "v2.3" build — version
  identity must be fixed before delivery, §0 header).

**Re-check:** airplane-mode device run, network-request log assertion in
e2e (matrix probe already claims zero external requests — keep it).

**AAA gap:** none — we beat Genshin/Palworld here (always-online). This
is the one angle where the constraint became a virtue. Protect it.

## 18. First 10 minutes

**Checked:** RESEARCH §1.1/§2/§4.2 against code; home/HUD screenshots;
spawn→first-encounter→first-city distances.

**Timeline as coded:** 0:00 study-app menu (8 cards) → tap World → lazy
chunk + primitive-hero flash → plaza, no objective beat, weekly toast at
1.6 s → wander; ~11 s of walking → ambush overlay (possibly broken TeX,
AUDIT) → repeat; first city ≥166 m / ≥3 ambushes away, entry = toast +
chip, expedition only via panel button; region 1 is 173 m in the wrong
direction; shop/quests/story/companion systems undiscoverable without
opening the grid menu and reading.

**Defects:** P0 no title/promise/Continue; P0 no tutorial chain; P1 first
reward is an ambush stake, not a gift; P1 companions present but
unintroduced; P1 map/compass/objective untaught; P2 language default TR
(§15). Full design fix already specified in RESEARCH §4.1+§4.2 (title,
tap-to-start, 10-beat chain, handbook) — this review endorses it as the
v2.3 centrepiece, sequenced *after* AUDIT fixes (a tutorial that flashes
broken TeX teaches distrust).

**Re-check:** fresh-save timed playtest vs RESEARCH beat table; time to
first production <2:30, first reward <3:00, first build <5:00.

**AAA gap:** BOTW/Genshin/Palworld/Minecraft all teach one verb, pay one
reward, show the 10-hour promise inside 10 minutes (RESEARCH §1.1). We
show a menu and a counter reading 0/31000. Largest experiential gap in
the game.

## 19. Endgame (sea / continent / Final War / gate)

**Checked:** `power.ts` sea gate, `continent.ts` waves, `regions.ts`
Final War/gate, gate panel, sea/gate/exam screenshots.

**What works:** dual-key Gate (power AND 8 stones), sea denial is
recoverable and explanatory (sea screenshot: exact requirements shown),
exam waves are production-only with enemy-kind pressure design, Final War
is 15 timed MAT111 enemies with giant closer, gate monument composes a
real vista (gate screenshot), Math 2 teaser is honest about not existing.

**Defects, ranked:**

- **P0 — The endgame is a door to nothing.** Gate opens to a teaser
  paragraph; continent is 6 fixed waves then replay-for-practice
  (tokens once, `continent.ts:gradeExamWave` + claim-once); Final War
  victory is 8 stones + toast. After the hardest grind in the game
  (28/31 mastered, ≥3 calendar days minimum, realistically weeks) the
  reward is text. No Math 2 content, no new verb, no victory lap, no
  NG+/remix, no museum ceremony.
- **P1 — Continent is geographically thin**: x>245 strip, 8 POIs, same
  biome browner (§1), landing auto-launches exam wave every entry
  (25 s cooldown) — exploration of the far shore is interrupted by design.
  Enemy kinds are emoji chips + GLB figures standing around; waves are
  the ProblemView with a timer, not a battle.
- **P1 — Final War fairness**: 15 problems, per-enemy timers, no pause,
  no mid-run save (§16), pass at 60% weighted — one bad giant (difficulty
  3, 225 s) plus two monsters can fail a run that took weeks to unlock,
  with retry gated only by re-entering (good) but no partial progress.
  Seed-fixed problems mean retry = memorised answers (speedrun lens §A).
- **P2 — Sea crossing itself is 40 m of water** (`terrain.ts:SEA_CHANNEL
  205-245`) — ~4-9 s of sailing. The "great crossing" is a puddle with a
  gate check; island hop and Gate teleport (§0.2) further shrink it.
  No storms, currents, navigation, or arrival moment.
- **P2 — Stones are binary** (0 or 8, `store.claimFinalWarVictory`):
  no partial socketing ritual, no per-stone meaning, gate panel is a
  button + 8 emoji sockets.
- **P3 — `?worldtest=final` bypass** (§0.5) and gate teleport with any
  ship make endgame integrity depend on player honour on web.

**Re-check:** endgame playthrough with seeded near-complete save; time
from seaReady to gate-open; retry-fairness review.

**AAA gap:** BOTW castle / Genshin new region / Palworld endgame bosses
pay the promise. Ours pays a paragraph. Structure A, payoff F — Math 2
content or a real victory continent is the only fix, and until then the
game must not oversell the Gate.

---

# Three lenses (judged harshly)

## Lens A — Pro player

*Game feel, input latency/controls, challenge fairness, mastery depth,
speedrun/optimization, frustration points.*

**Verdict:** A speedrunner would route this game in an afternoon and a
pro would put it down in ten minutes — not because it's hard, but because
nothing is *tight*: inputs are binary, timers are unfair in the wrong
places, every gate has a menu-shaped hole in it, and the optimal strategy
is to never walk anywhere. The mastery system underneath is the only
thing with real depth, and the game actively hides it.

**Evidence:** binary stick speed (`engine.ts:2537`), rim-sprint cliff
(`World3D.tsx:492`), no coyote/buffer/variable jump (§4), camera without
collision (§4), 4 Hz React stats + per-pointermove re-render (§8),
encounter catalogue farm + free region teleport (§0.2), seed-fixed exam/
Final War problems (`continent.ts`, `regions.ts:buildFinalWar`), wall-
clock timers with no visibility pause (`Encounter.tsx`, `ExamWave.tsx`
1 s setTimeout chains), exact-string tile check (§6), forced 1.6 s done
screen and unskippable flash sequences (`Encounter.tsx:finish/flash`).

**Ranked defects:**

1. **P0 — Optimal play is degenerate.** Catalogue-farm stake-0 encounters
   for tokens/insight/mechanics flags, teleport to regions, toggle night
   off, never explore. Any leaderboard/speedrun category collapses to
   menu execution. *Fix:* close §0.2 holes; training mode pays nothing.
2. **P0 — Input feel**: no analog speed, sprint cliff, fixed camera
   sensitivity, turn skating, floaty jump, chip-tap interact. Frame data
   nobody tuned because nobody measured latency. *Fix:* analog curve,
   hysteresis, sensitivity settings, jump buffer/coyote, latency probe.
3. **P1 — Challenge fairness**: timers punish reading/typing speed
   (herd/rival/predator), backgrounding fails exams, exact-tile check
   fails equivalent math, broken TeX fails correct memory (AUDIT Bug 3).
   A pro accepts hard; nobody accepts *unfair*.
4. **P1 — Mastery depth is real but invisible**: FSRS + scaffold +
   mechanics + near-miss/condition is a deep system with no in-game
   readout of *why* a rule isn't mastered yet (§13). Depth you can't see
   is depth you can't optimise.
5. **P2 — No optimisation surface**: no timers/records per wave/region,
   no PB ghosts, bestMs exists but is never displayed competitively,
   no difficulty selection, no rematch shortcut (encounter done → 1.6 s
   forced wait → walk 55 m).
6. **P2 — Frustration points**: ambush while reading menu, idle refire,
   cooldown stall (AUDIT Bug 2), clear-all-only tile undo, back button
   ejects to home, camera inside houses, sea-gate teleport-turn.

**Fix required:** close exploits, analog controls + settings, fairness
pass on timers/pause/equivalence, visible mastery checklist per rule,
records/PB display, skip/replay on flash+done phases.

## Lens B — Professional designer

*Systems, UX flows, onboarding, balance curves, reward schedules,
information hierarchy.*

**Verdict:** This is a systems inventory in search of a game. Every
system a designer would list — companions, crafting, quests, story,
economy, mounts, ships, regions, gate — exists as data and a panel, and
almost none of them touch each other in play. The design document is
better than the design: owner laws are coherent, implementation keeps
short-circuiting them.

**Evidence:** four resources (tokens/insight/materials/XP) with insight
sinkless (§10/§12); quests panel junk drawer (§2); objective always Gate
(`World3D.tsx:802`); director is distance-lottery (AUDIT Bug 2, RESEARCH
§4.4); companions have jobs that change nothing visible (RESEARCH §2.4);
buildings unlock nothing functional (house/museum/gate are placements +
power bonus); shop gear without mechanics (§12); regions/districts/
continent three parallel maps (§13); daily reset deletes progress (§11).

**Ranked defects:**

1. **P0 — No onboarding / no hierarchy** (§10/§18): first session has no
   goal stack (now/next/later), HUD shows endgame counters, menu shows
   everything at equal weight. *Fix:* RESEARCH title + tutorial chain +
   nested objective tracker + handbook.
2. **P0 — Systems don't interlock**: companions don't help encounters,
   buildings don't change play, mounts break pacing/culling, story
   doesn't gate or reward, weekly events don't change the world, night
   doesn't threaten. Each system is a silo with a toast.
   *Fix:* companion partner skills (RESEARCH §4.3), building functions
   (sleep/work/claim), event world-states.
3. **P1 — Reward schedule is flat**: every win = +10 tokens + insight +
   toast, predictable backbone with invisible variable layer (§5).
   No staggered sub-goals, no claim moments, no pity after failure
   streaks, no novelty bonus. *Fix:* RESEARCH §1.3 nesting + claim cards.
4. **P1 — Balance curves are un-simulated**: prices, timers, XP caps,
   level gates, material costs are round numbers with no time-to-
   milestone targets (§12/§13). Calendar gate (3 sessions) is the real
   difficulty curve and it's invisible.
5. **P2 — UX flows leak**: back button (§2), menu doesn't pause (§2),
   fast-travel/catalogue holes (§0.2), debug toggles as features (§2),
   four gates/four currencies naming collisions (§10).
6. **P2 — Content pipeline**: 189 fixed problems, 31 rules, 6 chapters,
   13 shop items — all hand-authored, no parametrisation, no remix.
   Content exhaustion is weeks, and replay is identical.

**Fix required:** onboarding + tracker first, then interlock pass
(companions/buildings/events), economy/progression simulation with
published targets, reward-schedule redesign, naming/IA cleanup.

## Lens C — Modern artist

*Art direction, composition, colour theory, lighting, typography,
visual identity/cohesion, contemporary standards.*

**Verdict:** Competent asset assembly, absent art direction. The spawn
frame composes well because someone iterated screenshots there; everywhere
else the game is a kit-bash of KayKit + Quaternius + Kenney + emoji +
rainbow UI gradients with no unifying palette, type system, or identity.
It looks like three games and a study app sharing a save file — because
it is.

**Evidence:** hero dark blob (§1), oval clouds (`engine.ts:1155`), one
biome look, emoji in-world sprites, home rainbow cards (`index.css:63-68`
mode gradients), system-ui typography everywhere (`index.css:22`), dark
purple UI (#0b0620) vs pastel world with no transition, district colours
that clash with terrain (pink trig, orange forge on green), label pills
as the main landmark language, gate portal as the sole authored vista.

**Ranked defects:**

1. **P0 — No visual identity.** Logo is gradient text, hero is a tinted
   stock rogue, UI is dark-glass + emoji, world is pastel low-poly,
   chain mode is neon-green football, storm is purple quiz. Nothing —
   colour, type, shape language, motif — says "Math Universes" across
   surfaces. Contemporary standard (Genshin/Palworld/BOTW) is identity
   readable from one screenshot; ours is readable as "mobile game".
   *Fix:* one palette (world+UI), one display type treatment, ∑/∫ rune
   motif system already latent in-world — promote it to identity.
2. **P1 — Colour theory failures**: hero teal-on-green (no complementary
   pop, value contrast too low), district tints fight terrain instead of
   harmonising, UI accent yellow/green/pink/red all at full saturation
   competing, night palette is desaturated day. No colour script across
   day cycle/regions.
3. **P1 — Lighting is flat**: hemisphere + directional + fill with ACES
   is a correct rig producing no mood — no golden-hour warmth at spawn
   despite "late-afternoon vista" intent (`engine.ts:201` timeOfDay
   0.55), shadows ±38 m at 1024 are soft mush, no contact grounding
   beyond blob shadow, interiors/cities unlit.
4. **P1 — Typography**: system-ui for everything, 7-12 px HUD text,
   gradient headline, no Arabic typeface, KaTeX serif math floating in
   sans UI with no integration. Type is where "AAA polish" is cheapest
   and it's entirely unspent.
5. **P2 — Composition**: spawn vista works; city/gate/sea frames are
   centred-object-on-flat-ground; no leading lines except dirt paths,
   no foreground framing, horizon always mid-frame, label pills clutter
   the skyline they should punctuate.
6. **P2 — Cohesion**: three asset families at three texture resolutions
   and saturation levels, primitive fallbacks visible in normal play
   (campfire cone flame, banners), sprite emoji (§1). Downloaded-asset
   law is honoured; curation/grading to unify them is not done.

**Fix required:** art-direction pass before more assets — palette +
colour script, hero redesign-by-tint/trim, cloud replacement, region
identity kits, typography system (display + UI + Arabic), UI reskin to
world palette, screenshot-matrix approval per area.

---

# Required v2.3 order (smallest honest slice first)

1. **AUDIT Bug 1+2+3** (hero gate, director un-stall/widen/repace/visible
   sites, semantic tiles + KaTeX parse gate + RTL isolation). Nothing
   else matters while walking shows broken math.
2. **Close the holes**: catalogue pays nothing or respects cooldowns;
   fast-travel only to visited regions/cities; remove debug toggles/stats
   from player menu; gate `?worldtest` out of production builds.
3. **Save safety**: backup slot + corruption quarantine + export/import;
   persist position/objective for Continue.
4. **Title + Continue + tutorial chain + nested tracker + handbook**
   (RESEARCH §4.1/§4.2), language pick on title.
5. **Cadence director + micro-beats** (RESEARCH §4.4 invariants as tests).
6. **Audio**: music/ambience states + mute/volume settings.
7. **Controls/settings**: analog speed, sensitivity, physical-side
   controls, quality toggle, accessibility basics (text size, flash
   timing, timer assist).
8. **Art pass**: hero readability, clouds, region identity, typography,
   UI palette unification; screenshot matrix re-shot and *read*.
9. **Economy/progression sim** with published time-to-pony/raft/sea
   targets; insight sink or removal; item-text honesty (dragon/glider/
   gear/capes).
10. **Device gate**: M12 cold start, 15-min fps/thermal, touch latency,
    airplane mode, kill-mid-exam — reported item-by-item, tested vs not,
    per owner delivery law. No version is final until the owner playtests
    and says it grips him.

## What this review did not do

No device testing, no live-browser play, no code changes, no new asset
search. Performance/feel numbers are code-derived or headless and are
labelled as such wherever they appear. Screenshot judgements are from
the 20 images listed in Method; `world-menu/shop/panel` captures did not
show their named states (§2) and were judged as missing evidence, not as
evidence of absence.

---

# Re-check after v2.3 build + final integration (2026-12-23)

Method: defect → fix → re-check result, per angle/lens above.
Evidence: vitest 273/273, verify_bank PASS 3574/0, verify_rules
62/62, tsc clean, build + cap sync PASS, Playwright world suite,
screenshot inspection (title TR/AR, settings AR, HUD AR, ambush,
challenge telegraph, companions, contact sheet of new assets),
asset manifest/disk/GLB-header audit. Headless SwiftShader only —
**Galaxy M12 still untested; no score below is a device claim.**

| # | Angle | Defect (review) | Fix shipped | Re-check result |
|---|---|---|---|---|
| 1 | Visual | Hero dark blob, flat clouds, one biome, pop-in | Rim light + brighter cape, puff clouds, region tint; v2.3 landmarks (castle/watchtower/watermill/crypt/orange pines/balloon) + city dressing | PARTIAL: spawn vista reads better in shots, hero still dark from behind, clouds still stylised ovals, biome variety still thin, pop-in unchanged (culling kept for budget) |
| 2 | UI/UX | Menu = debug panel, inverted hierarchy, back destroys context | Debug stats dev-only, objective next-action line, title/settings/howto/credits, codex | PARTIAL: player menu cleaner, objective live; panel still dense, back-to-title context loss remains |
| 3 | Animation | Swim/ride faked, companions hop, figures statues | Companion loose-follow + reactions, skeleton/spider/snake figures with attack/idle clips, animated sea life, cat/owl/pig companion clips | PARTIAL: figures/companions livelier; swim/ride clips still wrong, companion locomotion still anchor-chase |
| 4 | Physics | Camera no collision, only hero collides | Basic camera terrain collision; Rapier hero controller kept | PARTIAL: camera ground-clamp improved; companions/mounts/boats still ignore physics, structures walk-through |
| 5 | Gameplay/fun | Walk→overlay only, nothing for hands, no risk geography | Director (micro 35–50s, encounter 120–180s, all-12 pool, pity, safe zones, telegraph 3.2s), 10 spatial challenge kinds with GLB props, visible sites | FIXED in structure, feel unproven: cadence invariants unit-tested, challenge telegraph e2e green; spatial verbs are ring-running, not gather/chop/fish simulation |
| 6 | Math | Encounter tiles invalid TeX, condition tiles wrong, RTL order | Semantic fragmentTile, per-rule condition tiles, KaTeX parse gate, bidi isolation | FIXED: parse-gate test over all rules×types, ambush/AR chain shots show correct LTR formulas in RTL UI |
| 7 | Audio | No music/ambience/mute | Procedural music/ambience states + settings mute/volume; Kenney CC0 samples layered over SFX with procedural fallback | FIXED in structure: states wired; musical quality is generative pads, not composed tracks — judge on device speakers |
| 8 | Performance | Render settings fight M12, per-frame waste, load cost | Quality tiers in settings, hero preload behind title, distance culling/shadow gating kept, decor additions culled >100m | UNPROVEN on device: headless draw-call budget ≤150 asserted in e2e; M12 fps/thermals unknown |
| 9 | Controls | Binary speed, fixed sensitivity, no settings | Analog proportional speed, sprint hysteresis, sensitivity setting, AR joystick physical-left | FIXED in structure; touch feel untested on M12 |
| 10 | Tutorial | None; economy unexplained | First-10-minutes chain (move→Gate→companion→guided production→bond→campfire→gentle ambush→map→wishlist→mayor), skippable/persisted, codex | FIXED in structure: tutorial e2e green, HUD shots show companion guide + objective; comprehension by a real new player unproven |
| 11 | Story/quests | Six paragraphs, no characters | Companion guide voice in tutorial, mayor/wishlist beats, codex | PARTIAL: a voice exists now; story still thin vs AAA |
| 12 | Economy | Farmable catalogue, free fast-travel, invisible sinks | Catalogue = cooldown-gated training paying nothing; travel visited-only; wishlist persisted | FIXED holes; balance/time-to-target sim still not published |
| 13 | Progression | Geography/menus contradict mastery gate | Visited-only travel, worldtest hooks compiled out of production, gate law unchanged | FIXED holes; region difficulty curve still authored, not playtested |
| 14 | Accessibility | No settings, tiny text, colour-only | Settings (quality/sound/sensitivity/language), larger objective line | PARTIAL: text-size/flash-timing/timer-assist not shipped |
| 15 | TR+AR/RTL | RTL math/keypad defects | Bidi isolation everywhere, dir=ltr formula containers, physical-side controls | FIXED in shots (title/settings/HUD/chain AR inspected); full AR playthrough not done |
| 16 | Save/continue | Silent wipe, no Continue/backup | Backup slot + corruption quarantine + notice, tolerant schema, Continue resumes position/heading, reset clears all slots | FIXED: save tests green; kill-mid-exam on device untested |
| 17 | Offline | (was 9/10) | Unchanged law; samples/icons bundled, zero permissions re-verified | HELD: dist grep shows only namespace/license URLs, no external loads |
| 18 | First 10 min | Menu→plaza→ambush | Title vista + promise, Continue, tutorial chain, authored bandit anchor ~21m, telegraph before overlay | FIXED in structure; grip on a real player unproven — owner's playtest decides |
| 19 | Endgame | Gate structure right, content teaser | Unchanged + skeleton/spider/snake risk rotation, crypt/balloon dressing | PARTIAL: Math 2 still teaser by design; continent still replay waves |

## Lenses re-check

- **Lens A — Pro player:** the loop now has cadence, telegraphs,
  spatial challenges and a partner skill to spend; exploit holes
  (catalogue farm, free travel, worldtest bypass) are closed.
  Still missing: build variety, enemy AI beyond figures, session
  structure. Verdict: playable loop, not yet a meta.
- **Lens B — Professional designer:** onboarding, director
  invariants as tests, economy holes closed, save safety — the
  systems now agree with each other. Still missing: balance sim,
  accessibility options, story delivery. Verdict: coherent slice.
- **Lens C — Modern artist:** title screen, landmarks, cuter
  companions, skeleton enemies and sea life raise the vista;
  hero-from-behind, clouds, single-biome ground and pop-in still
  cap it well below Palworld/Minecraft. Verdict: better diorama,
  not AAA art direction.

## Honest AAA gap (unchanged bar)

Against Palworld/Minecraft/BOTW/Genshin this remains a small
offline learning world: no enemy AI/combat simulation, no
gather/craft simulation depth, no composed music, no voice, one
biome family, authored (not emergent) encounters, Math 2 teaser.
What v2.3 actually bought: a real title/Continue, a taught first
10 minutes, a cadence director, spatial challenges, companion
verbs, correct math rendering, save safety, and a wider licensed
asset roster — the floor is solid; the ceiling is still far.
Nothing is final until the owner playtests on his Galaxy M12 and
says it grips him.
