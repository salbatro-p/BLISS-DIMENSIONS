# AUDIT v2.6 A — RING ESCAPE (territory law)

HEAD audited: `5b1a6f0`. Read-only audit; no code edited. Terrain numbers
below were measured by sampling the real `TerrainField` (seed 20261222)
from a scratch vitest probe outside the repo, plus line-level inspection
of `src/lib/rings.ts`, `src/world/engine.ts`, `src/modes/World3D.tsx`,
`src/world/terrain.ts`, `src/lib/store.ts` and every other writer of the
hero position.

## Verdict

The user is right, and it is worse than "some places". The ring wall is
not a wall. It is a **0.25 s React poll** that teleports the hero back
**only if** three conditions hold at the poll instant: region is
`first-map`, not sailing, not a QA test mode (`World3D.tsx:1275-1280`).
Region is derived from terrain height and x-coordinate
(`engine.ts:1083-1094`), so **any deep-enough water anywhere on the map
is legally "sea" and exempt**. There is a lake inside the 1.L ring that
flows straight through the 2.L, review and 4.L boundaries to r≈79 m.
A fresh player who has not passed 1.L can swim/wade/sail there
indefinitely, trigger the encounter site sitting in the lake at r=60.9,
and — via the visited-region grandfather floor — convert two region
visits into a permanent territory of R=84 m (5.L) without passing a
single ring test.

Dry-land crossings are only *momentary* escapes (cross, get snapped
back ≤0.25 s later), but that window is harvestable: sites trigger from
inside the ring, positions persist before the clamp, region visits are
marked from the escaped tick, and the loading splash disables the law
entirely while keyboard movement stays live.

## The law as implemented

- Radii (`rings.ts:36-38`, `MAIN_RADIUS=15`, `15+26·√(i+1)`):
  1.L **R41**, 2.L **R52**, review-2 **R60**, 3.L R67, 4.L R73,
  review-4 R79, 5.L R84, 6.L R89, review-6 R93, 7.L R97, 8.L R101,
  9.L R105, review-9 R109 … last ring (index 111) R290, all-passed R330.
  112 rings for 77 lessons.
- Enforcement: exactly one place — `onStatsDirector`
  (`World3D.tsx:1270-1289`), fed by engine stats every ≥0.25 s
  (`engine.ts:4132-4134`). It calls `engine.teleport(clamped)` where
  clamp target is R−0.6 (`rings.ts:76-83`).
- Exemptions at the poll: `region !== 'first-map'` **or** `sailing`
  **or** any `worldtest` mode. `heroRegion()` returns:
  - `island` if within 21 m of (128,238) — includes the water ring;
  - `continent` if `x ≥ 245`;
  - `sea` if `x ≥ 205` **or terrain height < 0.10 m**
    (`WATER_LEVEL−0.25`) — anywhere, including inland ponds;
  - else `first-map`.
- The engine itself has **no territory concept**: `setRings()`
  (`engine.ts:870-914`) only draws ribbons. No Rapier collider for the
  ring (`physics.ts` colliders are scatter/POI/placements only), and
  physics degrades to identity movement if WASM fails.
- Every writer of `heroPos` (complete list): constructor spawn
  (`engine.ts:295`), `teleport()` (1047), death respawn (3231, to
  (0,9) — safe), mantle lerp (3324), main movement commit (3501/3511,
  incl. sea-gate bounce), climb commit (3657). None of them checks
  territory. `teleport()` also does **not** clear `mantleT`,
  `dodgeTimer`, `knockback`, `jumpBufferTimer` or `deathTimer`, so a
  clamp-teleport can be overridden by an in-flight mantle/dodge/
  knockback on the next frame.

Speeds that matter for the 0.25 s poll window (sprint base 8.4 m/s ×
slope factor ≤1.08): sprint 9.1 m/s → **2.3 m/poll**; pony ×1.45 →
3.3 m; fox ×1.7 → 3.9 m; glider-vehicle ×1.85 → 4.2 m; dragon ×2.1 →
**4.8 m**; slide cap 12.5 → 3.1 m; dodge burst ≈3.1 m total; enemy
knockback 6.5 decaying at 7/s ≈0.93 m total; sailing raft/sailboat/
galleon 16.7/23.2/29.0 m/s → beaching dash **4.2/5.8/7.3 m/poll**
(`economy.ts:45-100`, `engine.ts:3387-3393`).

## Sustained escape routes, ranked

### S0-1. NW lake: swim/wade/sail highway through 1.L→review-4 (the reported escape)

Measured: a connected water body (height <0.10) spans r=25…79.4 m in
the NW quadrant (x<0, z<0), min height −1.50 at (−21,−35), far cell
(−60,−52) r=79.4. It crosses every early boundary: wet bearings
(atan2(z,x)) 205–258° at R41, 200–252° at R52, 204–246° at R60,
206–231° at R67, 210–227° at R73, 220–223° at R79. Wet crossings exist
at later rings too (NW ponds at R89–R116, NE pond sector 300–309° at
R101–R119), so this is a class, not one hole.

Why it works end-to-end, no boat needed:

1. Walk NW from spawn (0,9) into the lake inside R41. Movement block
   only stops entry to height ≤−0.5 when not swimming/sailing
   (`engine.ts:3509-3515`); the shore gradient lets you step to
   h<−0.05, which sets `swimming` (3294-3297). Once swimming, movement
   is unrestricted by depth.
2. Even before swimming, the wade strip −0.5<h<0.10 is already
   region `sea` (h<0.10) while not swimming — full walk/sprint/mount
   speed, poll exempt. Mounts only auto-dismount at h<−0.55 (3305),
   so a pony/dragon can ride the shallows across the boundary.
3. Swim (3.95 m/s sprint-swim, no drown except diving) or sail a raft
   in the lake to r≈79 — past 2.L (52), review (60), 3.L (67),
   4.L (73), touching review-4 (79). The poll never fires: region is
   `sea` the whole way, and `sailing` is a second exemption.
4. Content harvested there: encounter site `site-7` rival-duel at
   (−41.1,−44.9), r=60.9, h=−1.11 — literally in the lake. Shore-exit
   mantle (3457-3466) puts you on dry land at r≈79; you then have one
   poll window of dry dash (2.3–4.8 m, 7.3 m beached galleon) before
   snap-back, repeatable at will.
5. Region 7 disc (centre (−90,−50), radius 20, near edge r=83) is
   only 7.5 m of dry gap from lake water; its own ponds
   (r=86…118) sit inside the disc. A beached-galleon dash (7.3 m) or
   splash dash (S0-3) reaches pond water inside region 7 → region
   marked visited → see S0-2. Region 8 (5,−35) is already legitimately
   inside R41 (travel point r=25), so region 7 is the second visit.

### S0-2. Visited-region grandfather floor: escape compounds into permanent unlock

`derivedPassedFloor` (`rings.ts:141-161`) is recomputed **every
render, forever**: `visitedFloor = (visitedRegions.length−1)×6` rings.
Measured: 1 visited → R41; **2 visited → 6 rings passed, R84 (5.L)**;
3 → R109; 5 → R145; 10 → R208; 15 → R255. Duplicates count
(`[8,8]` → 6 passed; schema `z.array(nnInt)` has no dedupe/range,
`store.ts:161`). So lake→region-7 (or any second region by any route
below) permanently deletes the 1.L–4.L law without one ring test, and
each further region visit deletes six more rings. This was meant as a
one-time grandfather for pre-ring saves; as implemented it is a
live reward for escaping. The mastery half of the floor is currently
dead for ring 0 (lesson 1 is teach-only, `ruleIds: []`, loop breaks),
but review rings auto-pass in the floor once their group is mastered
(148-151), and `passRing()` increments *stored* rings
(`store.ts:1119-1125`) while the UI reads `effectivePassed` — when the
floor dominates, passing the shown ring test does not expand
territory until stored catches up.

### S0-3. Loading splash: law off, keyboard live, side-effects on

`onStatsDirector` returns early until `heroReady`
(`World3D.tsx:1244`), but the engine runs and `bindInput` keyboard
(WASD/arrows/shift/space/Q/F/V/E, `engine.ts:2995-3025`) is live from
construction. Joystick is hidden during splash, so this is a
desktop/web route; splash lasts until hero GLB settles, 8 s primitive
fallback, 10 s safety reveal (`World3D.tsx:770-773`). Sprint 9.1 m/s
(13.2 pony, 19.1 dragon, mount state persists across sessions) for
even 3 s = 27–57 m; full 10 s = 91–191 m — districts (r≈191) are
reachable on a slow load with a dragon. Worse, `setStats(st)` runs
*before* the ready check, so the visited-region / visited-place /
near-Gate marking effects (`World3D.tsx:1912-1950`) fire during the
splash: dash through region 7/5/6 discs, get clamped after ready,
keep the visited marks → S0-2. `E` interact also works during splash
(proximity updates every frame, `engine.ts:4069-4105`), so a POI
reached in the splash can be claimed before the law wakes up.
Re-entering the world replays the splash from the saved position, so
this is repeatable per session.

### S1-1. Sea/continent/island/Gate exemption leaks by construction

Exemption is geographic accident, not earned access:

- Any water h<0.10 = `sea` (S0-1). The true outer sea is one connected
  component (channel + southern bay + Gate waters + edge ocean,
  nearest approach r≈143 at (−18,142)); once a player touches it by
  any route (splash, save spawn, map travel, beaching chain at later
  rings), swimming is unrestricted and exempt forever: island
  (128,238, r=270, shrine POI claim), Gate (−40,318; `nearGate` <34 m
  marks `visitedPlaces: gate` and opens the Gate panel), region 14
  centre (75,185) h=−1.35 and region 15 travel point (−40,279)
  h=−0.42 are *in* exempt water → visited marks → S0-2. Island is
  "boat-only" by comment (`terrain.ts:298-307`) but nothing stops a
  swimmer; the sea-gate bounce (`engine.ts:3498-3508`) only blocks
  x>205 while x<245, i.e. the channel, not the bay/island/Gate.
- `continent` = x≥245 with no check that the sea gate was ever
  opened; `visitedPlaces: continent` marks from stats region alone.
  The bounce also misfires westbound: returning from the continent
  with the gate closed teleports you to x=199 the moment x<245 —
  a free westward teleport, and proof the channel logic is not a
  crossing predicate.
- Fast travel inconsistency: quests-panel district/region travel is
  ring-gated (`World3D.tsx:2993-3060`), but island (ship+visited),
  continent (canCross+visited) and Gate (ship+visited) travel have
  **no ring check** (3011-3075), and FullMap region travel
  (`World3D.tsx:3691-3697`, `MapHud.tsx` travel row) checks only
  `visitedRegions` — no ring check at all. Map-travel to region 14/15
  lands in exempt water (above); to dry regions it lands beyond the
  ring and is clamped at the next poll, but the landing tick's stats
  already marked/persisted (S1-2). Once `visitedPlaces` is earned by
  escape, island/Gate fast travel is a permanent exempt foothold.

### S1-2. Poll-window harvest on dry land (every bearing, every mode)

Crossing dry boundary anywhere gives ≤0.25 s outside (2.3 m sprint,
4.8 m dragon, 7.3 m beached galleon, plus mantle 1.35–1.45 m reach,
dodge/knockback persistence after clamp). In that window, and on the
clamp tick itself, the game still pays out because side-effects read
the escaped stats snapshot:

- **Persist-before-clamp**: position is saved from the escaped tick
  (`World3D.tsx:1250-1254`, before the wall at 1275); next persist is
  >2 s later. Kill/close the app after the clamp but before the next
  persist, or leave the world within the window (unmount cleanup
  persists `lastStats`, 796-799), and Continue spawns you at the
  escaped coordinates. Spawn is never legalised (S1-3).
- **Visited marking from the escaped tick**: `setStats` precedes the
  clamp; region/place/Gate effects mark from that snapshot.
- **Director/challenge processing after the clamp uses escaped
  coordinates**: site trigger, micro-beat collect (3.8 m), challenge
  checkpoint/hold/telegraph-escape, continent exam start all run
  after the wall in the same callback with the pre-clamp `st`.
- **Sites trigger from inside**: trigger radius 11 m
  (`director.ts:33,262-282`) vs site centres beyond R41:
  `site-11` wandering-sage r=42.7 (trigger reach r=31.7),
  `site-2` shrine-echoes r=45.2 (reach 34.2), `site-0` bandit-ambush
  r=48.6 (reach 37.6), `site-7` in the lake. A 1.L player starts
  2.L-territory encounters without crossing; challenge checkpoints
  are then laid 11+i·10 m ahead of heading (`challenges.ts:193-220`)
  with no territory clamp, and micro-beat targets 16 m ahead
  (`World3D.tsx:1488-1493`), scout/gather waypoint = nearest site
  regardless of ring (1799-1816), objective arrow = nearest site
  (1956-1967) — the game actively guides the player out.
- **Interact in window**: POI interact radii 5.5–7.5 m; nearest POI
  `wild-chest-15` r=58.6 needs r≥53.1, so not reachable from R41 in
  one window — but reachable in splash/save/map-travel states, and
  district enter radius 15 m (districts r≈191-226) likewise.
- **Mantle/dodge/knockback survive the clamp**: `teleport()` doesn't
  clear them, so shore-mantle onto dry land beyond the ring completes
  after the clamp-teleport, buying a second window to interact/open
  panels. Opening map/panel/encounter does not stop the poll (stats
  continue while frozen), so it doesn't extend position, but the
  encounter itself (production rewards, tokens, charge) is kept.

### S1-3. Save/load spawn laundering

`PlayerSchema` x/z are unbounded numbers (`store.ts:247-252`);
`ringsPassed`/`visitedRegions` unbounded; spawn is applied verbatim
(`engine.ts:294-297`, `World3D.tsx:653-657,666`). Any escaped
position that reaches the save (S1-2 persist, unmount, pre-ring save,
edited save) becomes the next spawn; if it is in water/island/
continent it is exempt forever, if dry it gets a splash dash (S0-3)
plus visited marking before the first clamp. Waypoint is likewise
unbounded (marker only, but objective guidance).

### S2. Locomotion modes: no independent dry escape, all amplify the above

Checked individually; on dry land each is clamped at the next poll,
so none sustains escape alone — but each widens windows/shores:

- **Climb** (`engine.ts:3633-3688`): direct position write, no
  physics, no sea/water/territory check; contour strafe traverses
  cliff bands; climb-top mantle +1.35 m; climb-jump knockback 4.6
  away from face; exhausted fall. In the wet sector it exits into
  exempt swim.
- **Glide** (481-489, 3549-3553): needs >2.2 m above ground, sink
  ≤1.7 m/s, speed ≥6.8, stamina drain 0.07/s (~14 s, ~95 m) — poll
  clamps over dry land, but gliding *into* the lake/ponds converts
  to exempt swim, and high ground inside R41 (max h=16.3 at (9,40))
  is a launchpad. Glider vehicle is a mount (×1.85 ground speed);
  glide start is blocked while mounted.
- **Jump+mantle** (408-433, 526-558): apex ≈1.17 m, mantle reach
  1.05/1.45 m, rise 0.4–2.2 m; coyote 0.12 s + buffer 0.15 s.
  Window amplifier only.
- **Slope slide** (3362-3381, 3407-3430): cap 12.5 m/s, steering,
  downhill accel; slide into water = exempt swim.
- **Mount** (1167-1202, 3383-3393): ×1.3–2.1 speed, exempt from
  steep-face block and climb-enter (3482), so cliffs don't stop a
  pony; shallow-water riding exempt (S0-1); mount jump vy=5.2.
- **Knockback/dodge/attack lunge** (437-455, 506-518, 563-593;
  agents hit 1076): 6.5/7.0 knockback, dodge burst 9.4, attack
  self-lunge 2.4 — all persist through clamp-teleport; enemy packs
  near the boundary can shove the hero out repeatedly, each shove a
  fresh window. Agent leash (58 m from site home, `agents.ts:903`)
  is not territory.
- **Swim/dive** (3290-3313, 3456-3466): see S0-1; dive stamina is
  the only limit, surface swim is free forever.
- **Boat** (1207-1248, 3289): sailing exempt + region sea; beaching
  momentum is the largest dry dash; raft in the NW lake is a
  speedboat in 2.L territory. Ship gates (level/district/tokens)
  slow acquisition but do not bind territory.
- **Death respawn** (3221-3245): to (0,9), safe. Death timer survives
  clamp-teleport, harmless. Fall/drown damage can't move you out.
- **Companion** (802-820, 3792-3955): anchors ±2.2 m side, guard/warn
  +3.4 m ahead (visually beyond ring), snap if >26 m, work/sleep at
  base; skill radius 16 m on agents; scout/gather marks nearest
  site beyond ring. Companion cannot carry/trigger for the hero —
  no position escape, but guidance leak.
- **Camera/map** (2981-2988, `MapHud.tsx`): pinch zoom to 17 m
  (22 m QA `setCamera`), fog 260 m, FullMap shows all sites, region
  discs, Gate, continent and ring labels +2, tap-waypoint anywhere.
  Visual/info escape only; no interaction from camera.
- **Placement** (`World3D.tsx:2643-2656`): ghost at hero+3.4 m but
  commit grid clamped ±6×1.7=±10.2 m — safe. Campfire safe zone
  follows placement, still inside.
- **Panels/menus**: menu/panel do not freeze the engine (only
  full-map/encounter/exam do); keyboard movement works with panels
  open, and Final War button is available in quests/Gate panels
  anywhere (seaReady-gated only, `World3D.tsx:1173-1191,2854,3079`).
  Territory poll still clamps position; content access is the leak.
- **Debug/QA hooks**: `?worldtest=sea|gate|exam|final|map|challenge`
  teleports/overlays and **any** testMode value disables the ring
  wall entirely (`World3D.tsx:777-791,1276`); `__muStartChallenge`
  global; devMode rain/day-night/stats. Gated to DEV or
  `VITE_WORLDTEST=1`, but the e2e build sets exactly that
  (`playwright.config.ts:30`) — that artifact must never ship as the
  APK/web build. Canvas dataset hooks are read-only.

## Fix design — make territory a law of movement, not a poll

### Core (one change closes most routes)

1. **Pure verdict in `rings.ts`**:
   `territoryVerdict(x, z, ctx) → 'legal' | 'exempt' | 'denied'`
   where `ctx = { passed, hasShip, seaGateOpen, gateEarned }`.
   Legal = `hypot(x,z) ≤ unlockedRadius(passed)`. Exempt = inside an
   **authored exempt zone with its unlock predicate satisfied** —
   never derived from height or raw x:
   - island disc (128,238,r≤21) + southern-bay water polygon:
     exempt only while `hasShip` (preserves intended island hop;
     swimming there without a ship is denied/turned back);
   - sea channel strip x∈[205,245] + continent x>245: exempt only
     while `seaGateOpen`;
   - Gate disc (−40,318,r≤34) + region-14/15 discs: exempt only
     while `gateEarned` (seaReady or stones>0 — owner decision,
     see below);
   - everything else, **including all inland water**, is territory.
   `heroRegion()` stays for UI copy only; it must never feed the law.
2. **Enforce in the engine, every frame, at every writer.**
   `engine.setTerritory(ctx)` called synchronously at construction
   (before first frame, not gated on heroReady) and on change.
   Route spawn, `teleport()`, mantle lerp, climb commit and main
   movement commit through one `commitHeroPos(x,z)` that, on
   `denied`, projects the proposed point radially to R−0.6
   (preserving tangential slide along the boundary — a wall you can
   run along, not a snap-back), strips radial-outward
   velocity/knockback, and cancels mantle/dodge/slide/glide/climb
   whose target is denied. `teleport()` validates and returns
   `boolean`; refused teleports toast via `onTerritoryDenied`
   (throttled in React). Death respawn already legal.
3. **React poll becomes toast-only.** Remove clamp from
   `onStatsDirector`; director/challenge/micro/site processing then
   only ever sees legal positions. Defence in depth: marking
   effects (`markRegionVisited/Place/Gate`), POI interact, district
   enter and site trigger additionally require
   `verdict(hero) !== 'denied'` and, for sites/POIs, the site/POI
   centre legal-or-exempt-earned.

### Per-route fixes

- **Lake/water (S0-1)**: verdict is medium-agnostic; swimming,
  wading, sailing, diving, shore-mantle and climb-out all commit
  through the wall. Keep the lake (swim area inside R41, ribbon
  already renders over water); denied toast explains the ring in
  water. No terrain edit needed. Same for NE/NW ponds at later rings.
- **Grandfather floor (S0-2)**: one-time migration — on first load
  with the fix, compute floor once, write it into stored
  `ringsPassed`, set a `ringsMigrated` flag, then **delete**
  visited/mastery derivation from `effectivePassed`. Dedupe+range
  `visitedRegions` (1–15) in schema. `passRing` sets
  `max(stored, effective)+1` (or simply stored+1 once derivation is
  gone).
- **Splash (S0-3)**: engine starts frozen/input-gated until
  heroReady (keyboard included), territory ctx set before frame 1,
  and marking effects gated on heroReady + verdict. Belt and braces:
  all three.
- **Sea/island/Gate/continent (S1-1)**: authored exempt zones +
  predicates above; channel crossing becomes a predicate both
  directions (no x=199 teleport; westbound return allowed iff
  seaGateOpen or hero already exempt-earned, else wall at x=245).
  Single `canTravelTo(x,z)` (= verdict ≠ denied) used by quests
  panel, FullMap, island/continent/Gate buttons; `teleport()`
  re-validates regardless of caller.
- **Poll window (S1-2)**: per-frame commit removes the window.
  Additionally: persist only verdict-legal positions; site trigger
  requires site centre legal (relocate or suppress `site-11/2/0/7`
  for early rings — suppress until their ring opens, markers dimmed);
  `planChallenge` checkpoints, micro-beat targets, tutorial sparkle
  and scout/gather/objective targets are clamped into the legal disc
  or suppressed if their anchor is denied; mayor waypoint hidden
  until district legal.
- **Save/load (S1-3)**: legalise spawn on load (denied → radial
  clamp to R−0.6; exempt-but-unearned → base (0,9)); schema-bound
  x/z/waypoint to ±340, `ringsPassed` to 0..112.
- **Locomotion (S2)**: climb/glide/jump/mantle/slide/mount/
  knockback/dodge/attack-lunge all commit through the wall;
  `teleport`/denial clears mantle/dodge/knockback/buffer/coyote;
  mount cliff exemption and glide stamina unchanged (feel preserved,
  law holds). Beaching: radial momentum stripped at boundary,
  tangential slide along shore.
- **Companion/camera/map**: companion anchors clamped legal;
  scout/gather/objective only legal sites; FullMap travel uses
  `canTravelTo`, denied sites/regions shown locked; camera
  unrestricted (visual only — acceptable, fog already limits).
- **Panels**: freeze movement input while menu/panel open (except
  placing); Final War button additionally requires verdict-legal
  Gate/region-15 presence or explicit owner-approved anywhere-access.
- **Debug**: worldtest bypass becomes per-mode explicit
  (`sea`/`gate` fixtures only), never "any testMode disables law";
  build guard test fails if `VITE_WORLDTEST` is set in a release
  build; e2e artifact kept out of APK pipeline.

### Owner decisions needed

1. Island/bay before finishing rings: keep ship-earned exemption
   (current economy gates raft at level 2 + 1 district + 220 tokens)
   or bind island to a ring milestone?
2. Gate waters exemption predicate: seaReady, first stone, or
   Final-War-won?
3. Grandfather migration: honour existing visited/mastery floor once
   (recommended, nobody loses earned land) vs reset to stored rings.

## Regression tests (one per route minimum)

Pure (`rings.test.ts`): verdict table — lake points (−30,−40) r50,
(−41,−45) site-7, (−60,−52) r79 denied at passed=0; wade strip
h∈(−0.5,0.10) denied; island (128,238) exempt iff hasShip; channel
(225,0)/continent (259,0) exempt iff seaGateOpen; Gate (−40,318)
exempt iff gateEarned; region-14 centre denied at passed=0;
`effectivePassed` ignores visitedRegions after migration; duplicate
visited `[8,8]` no inflation; spawn legalisation clamps (500,0)→R−0.6
and unearned-exempt→base.

Engine integration (simulated frames, passed=0, assert r≤40.4+ε and
no side-effects): swim NW lake to boundary; wade strip sprint; pony
shallows ride; raft sail lake + beach dash; climb NW shore face +
climb-top mantle; glide from (9,40) NW into lake; slide south
boundary; dodge+knockback at boundary; attack lunge; mount cliff
climb; shore-mantle from swim; teleport to district/region-14/
island/continent/Gate refused-or-exempt per predicate; spawn at
(−60,−52)/(128,238)/(259,0) legalised; splash keyboard hold W+shift
10 s = no movement, no visited marks; panel-open WASD = no movement.

React/director: site-11/2/0/7 do not trigger at passed=0 from inside;
challenge checkpoints/micro/scout targets all legal; FullMap and
quests travel share `canTravelTo` (region 14/15, island, Gate,
continent cases); persist never writes denied coords (dash+kill
simulation); visited marking never fires from denied/splash stats;
passRing expands territory when floor previously dominated.

E2E (worldtest build): fresh save, swim NW lake — hero stops at
r≈40.4 with ring toast, territory name still 1.L; worldtest=map does
not disable law; release-build guard rejects VITE_WORLDTEST.

## Residual risk

Save editing (localStorage) can still mint rings/visited — out of
scope for a kids' offline game, but schema bounds + spawn
legalisation stop accidental laundering. Camera/map reveal remains
visual-only. If the owner keeps early island exemption, bay water
must stay a bounded polygon: the moment exempt water touches
mainland shore beyond the ring, the per-frame wall on dry landing is
the only thing preventing a beachhead — it is tested above, keep it
tested.
