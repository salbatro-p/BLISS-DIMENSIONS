# Math Universes v2.3 — AAA fun loops research

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Date: 2026-12-23. Read-only research; no code changed.
Scope: Palworld / Minecraft / Breath of the Wild (BOTW) / Genshin Impact
first-10-minutes structure, challenge cadence, reward loops, companion
systems, title-screen/UX flow, onboarding. Compared against this repo
(`README.md`, `SPEC.md`, `FINAL_REPORT.md`, `src/App.tsx`,
`src/modes/World3D.tsx`, `src/lib/encounters.ts`, `src/lib/world.ts`,
`src/lib/regions.ts`, `src/world/engine.ts`).

Honesty note on sources: BOTW and companion-design claims rest on
Polygon/Wikipedia and a peer-reviewed ACM paper. Palworld/Minecraft/
Genshin opening sequences are corroborated across several beginner
guides (lower authority, but they agree on the sequence of first
actions). Cadence numbers from Left 4 Dead's director are secondary
summaries of Michael Booth's 2009 GDC talk. Treat exact seconds below
as design targets derived from those sources, not as measurements of
the reference games.

Owner laws respected throughout every proposal: no MCQ in the world,
correct production is the only mint (tokens = only currency, XP =
hero power, never spent), no paid mechanics / energy timers / FOMO /
shame, TR + AR (Fusha) bilingual, fully offline, Galaxy M12 budget
(v2.2 spawn measured 114 draw calls headless, budget ≤150), downloaded
license-verified assets only — no from-scratch models. UI, code,
effects and a screenshot of our own game are not "assets" in that
sense; every 3D thing proposed already exists in the manifest.

---

## 1. Findings

### 1.1 The first 10 minutes: one verb, one promise, one reward — repeated

**BOTW — the plateau is the tutorial, and the vista is the promise.**
Link wakes, walks out of a cave, and immediately sees the whole map
including the final goal (Hyrule Castle); the cliffs are a disguised
lock and the paraglider is the key, earned by four shrines that each
grant a permanent core ability. The player ends the tutorial with a
functionally complete toolkit and is then trusted. Survival systems
(cooking, temperature, stamina, physics) are introduced by placed
scenarios (a boulder above an enemy camp), not text.
Sources: Polygon, "Zelda: Breath of the Wild's Great Plateau
reinvented the series" — https://www.polygon.com/zelda-breath-of-the-wild-great-plateau/
; Wikipedia, "Great Plateau" — https://en.wikipedia.org/wiki/Great_Plateau

Transferable core: (a) first frame = vista with the end goal visible;
(b) tutorial area is a real place in the world, not a separate level;
(c) each tutorial beat grants a permanent verb, not points;
(d) guidance is spatial (landmarks, placed objects), dialogue optional.

**Minecraft — no tutorial, but a ruthless resource ladder.**
Spawn at dawn, empty inventory. Punch tree → planks → crafting table
→ wooden pickaxe → stone → stone tools → shelter before the ~10-minute
day ends. Every step takes under ~2 minutes, every output is the input
of the next step, and night is a visible, approaching deadline that
organizes the whole first session without a quest log.
Sources: https://www.howtoplaygames.com/games/minecraft ;
https://gamerespawned.com/blog/how-to-play-minecraft-beginners-guide-first-night/

Transferable core: a chain where each reward *is* the next tool;
a soft clock (dusk) that creates urgency without a timer UI;
the first session ends with a place that is yours (shelter).

**Palworld — capture early, then watch your captures work.**
First minutes: punch trees/rocks, workbench, Pal Spheres, weaken and
catch a first Pal, place a Palbox (base anchor), then assign Pals
whose Work Suitabilities (Kindling, Handiwork, Lumbering, Mining,
Transporting…) make the base visibly run itself while you explore.
Partner Skills make party Pals into tools: a flamethrower, a shield,
extra carry weight, a glider modifier, a mount. Capture itself is
rewarded with bonus XP per new species, so novelty is the grind.
Sources: https://www.tilplay.com/palworld/beginners-guide/ ;
https://www.palgalworld.com/guides/start-here ;
https://digitaloft.net/game/palworld/guide/palworld-beginner-guide-tips-2026/

Transferable core: (a) first companion within minutes, not hours;
(b) companions *visibly labor* — the base animates without you;
(c) each companion is also a verb (partner skill), so collecting =
expanding your moveset; (d) novelty bonus makes "one more new thing"
the loop.

**Genshin — a companion who talks, and curiosity paid in currency.**
The first hour teaches movement/combat/gliding through quests while
Paimon, a floating companion, narrates, jokes and points. Chests,
glowing collectibles and statues reward detours; the Adventurer
Handbook is a checklist of system-teaching tasks that pays out as you
complete it. Map reveals region by region via statues/waypoints.
Sources: https://typenorm.com/apps/genshin-impact ;
https://www.yudum.net/en/game/genshin-impact/guide ;
https://triggeratroll.com/how-to-genshin-impact/

Transferable core: (a) onboarding voice lives in a character, not
popups; (b) a handbook/checklist converts "learn systems" into
claimable rewards; (c) every detour pays something small. NOT
transferable: resin/energy gating and gacha — explicitly against
owner law; we take the pacing, not the monetization.

**Common structure across all four:** control within seconds → one
verb taught by doing → immediate visible reward → that reward unlocks
the next verb → a long-term promise is *shown* early (castle, night,
base, new region) → freedom widens. FTUE guidance distilled from
Celia Hodent's *The Gamer's Brain* says the same: open in the game,
one mechanic at a time, teach by doing, exaggerated feedback in the
first 10 minutes, reduced failure cost, show the 10-hour promise
inside the first 10 minutes, ≤3 menu transitions to playing.
Source: https://skills.lc/sureserverman/coder-plugins/sureserverman-coder-plugins-game-dev-skills-game-ux-onboarding-skill-md

### 1.2 Cadence: something every 30–60s, but not a fight every 30s

Bungie's "30 seconds of fun" (Jaime Griesemer): a 3-second loop
(one verb + feedback) inside a 30-second loop (one encounter) inside
a 3-minute loop (mission beat), with context constantly permuted —
same loop, different enemies/weapons/terrain, never identical.
Source: https://www.engadget.com/2011-07-14-half-minute-halo-an-interview-with-jaime-griesemer.html

Left 4 Dead's AI Director formalizes pacing: per-player intensity
rises with damage/kills, decays over time; the director cycles
Build Up → Sustain Peak (3–5s) → Peak Fade → Relax (30–45s of minimal
threat, cut short if the team advances). It adjusts *frequency*, not
difficulty amplitude. Mobs arrive every 90–180s; boss-class events
sit outside the adaptive cycle.
Sources: https://compendium.tallmove.com/systems/ai-director ;
https://sortie-launcher.github.io/sortie-zines/field-notes-010/left-4-dead-the-director/

Synthesis for a memorization game: the 30–60s beat must usually be a
*micro-beat* (discovery, companion find, POI, vista, lore stone,
resource sparkle that points at production) and only every ~2–3
minutes a full production encounter — a tile-production answer is
cognitively heavier than shooting, so encounter-every-30s would be
fatigue, not fun. Peaks need relax valleys or intensity goes numb.

### 1.3 Reward loops: nested, staggered, competence-signalling

Core loop = Action → Feedback (<100ms) → Reward → new goal. Loops
nest: seconds (juice), minutes (encounter), session (quest/base),
weeks (mastery/collection). Predictable backbone (guaranteed progress)
+ variable spikes (rare finds) + pity guarantee after failures.
Rewards that signal competence and expand options sustain motivation
better than pure currency bribes (Self-Determination Theory:
autonomy, competence, relatedness); stagger sub-goal completion so a
reward is always about to land.
Sources: https://gdad.wiki/wiki/game-design/player-psychology/reward-systems ;
https://github.com/rondorkerin/gamestack/blob/HEAD/plugins/gamestack/skills/game-design-fundamentals/GUIDE.md

### 1.4 Companions: what they DO visibly

Companion design space (Bouquet et al., ACM Mindtrek 2021):
appearance, sentience, individuality, behavior (context sensitivity,
autonomy, initiative), communication, relation to player,
significance. Beloved companions score on *initiative* — they act
without being ordered (Atreus shoots on command but also comments;
Dogmeat finds items and holds enemies).
Source: https://dl.acm.org/doi/fullHtml/10.1145/3464327.3464371

Palworld is the extreme: companions fight, work base jobs, become
mounts/gliders/weapons, eat, sleep, lose sanity. The visible labor
loop is the retention hook — you return to see what they made.
Genshin's Paimon does no labor but carries all exposition and
emotional tone, which is itself a visible function.

### 1.5 Title screen / UX flow

Convention across AAA: splash → title (logo treatment, key art or
live scene, music sting, version in corner) → Press Start / Tap to
Continue (also the audio-unlock gesture on mobile/web) → main menu
with one obvious primary action; Continue first only when a save
exists; 4–6 top-level items max; returning player reaches gameplay in
1–2 inputs; settings one click from anywhere; back always reliable.
Sources: https://dun-space.pages.dev/docs/research-notes/pro-game-structure-standards-20261119-0511-report ;
https://flukz.org/devlog/title-screen-menu-flow-shmup/

---

## 2. Honest comparison vs Math Universes today (v2.2)

What is already strong — do not rebuild:
- The long-term promise exists and is owner-designed: 15 numbered
  Lesson City regions → Final War → 8 black stones → Gate → Math 2,
  plus sea gate (ship + ≥28/31 mastered + ≥90% XP power) and exam
  continent. That is a BOTW-grade lock/key structure on paper.
- 12 encounter types with distinct flash modes/stakes, gentle first
  staking encounter, recoverable stolen pool, no MCQ, production only.
- Economy discipline: tokens only from production, XP = power.
- GTA radar + full map, compass, objective caption, clean HUD,
  dressed spawn plaza, side-anchored small companions (v2.2).
- Daily quests, story chapters, creature jobs/vitality, crafting,
  shop/stable/shipyard, mounts/ships — the systems inventory is
  Palworld-shaped already.

Where it falls short of the reference games (evidence in code):

1. **No title screen, no promise frame.** `src/App.tsx` Home is a
   mode list: 8 equal cards (World first, but visually equal to
   Daily) + stat chips + 21 topic chips. A first launch reads as a
   study app menu, not a survival world. No Continue, no hero/companion
   visual, no Gate/sea vista, no tap-to-start audio beat. The world —
   the flagship — competes with seven homework modes for the first tap.
2. **No tutorial quest chain; first 10 minutes are unguided.**
   `World3D.tsx` spawns the player in the plaza with two wild starter
   companions following, a weekly-event toast at 1.6s, and an objective
   that is only ever "Gate" or "continent" (`objectiveKey`). Daily
   quests and story exist but live inside menu panels; nothing is
   tracked on HUD, nothing sequences move → camera → first production
   → first reward → first build. Region 1 sits at (-30,-170), ~173m
   (≈34s walk at 5.1 m/s, ≈21s sprint) with no guided path; the
   nearest region (8, at (5,-35)) is ~35m but is not signposted as
   the start. BOTW/Genshin never leave minute 1–10 this empty.
3. **Cadence is distance-lottery, not directed.** Encounter sites are
   24 seeded points on rings 52–150m out, trigger radius 7m
   (`encounters.ts: encounterSites/nearestSite`); road ambush fires
   after 55m travelled (`AMBUSH_TRAVEL_M`), per-type cooldown 90s.
   Walking straight, first ambush can land ~11s in (good) — but
   wandering, backtracking, menu time or standing in a city produces
   arbitrary dead stretches or back-to-back interruptions, because
   nothing tracks time-since-last-beat, recent success/failure, or
   intensity. There is no micro-beat layer between encounters: POIs
   (49) pay receipts, but they are not scheduled, signposted as a
   trail, or guaranteed within any time window. No relax valley is
   enforced after a hard encounter either.
4. **Companions follow/work/sleep — but do nothing *for* you visibly.**
   `engine.ts updateCompanions`: follow = side anchor + hop; work =
   orbit base at 5.6m; sleep = tilt + Z sprite. Jobs
   (gather/craft/cook/guard/scout/sing) change only which state a
   creature is in and a once-a-day insight number
   (`collectCreatureWork`). No partner skill, no scouting ahead, no
   intercept, no carrying, no reaction to your success/failure, no
   exposition voice. Compared to Palworld (labor + verbs) and Paimon
   (voice), ours are animated ornaments. The two wild starters are a
   good instinct (day one is alive) with no bond moment attached.
5. **Rewards land as toasts, not as world change.** Receipts are good
   (delta + total), but the reward moment itself — capture, quest
   complete, chapter unlock — is a 2.6s toast. No companion celebration,
   no base visibly changing, no handbook-style claim screen, no
   staggered "next reward in X" tracker on HUD. Collection (album,
   blank slots) is panel-buried.
6. **Menu depth before fun.** First launch → scroll mode list → tap
   World → lazy-load Three.js chunk → plaza with no objective beat.
   Returning player has no one-tap Continue into the world at last
   position/objective.
7. **Failure/return loop is silent.** Decay/vitality/night danger
   surface as menu lines and one dusk toast. Genshin/Palworld make
   return visible (base produced things, commissions reset); ours
   tells instead of showing — a sleeping companion at base is the
   only visible tell, and only if you go look.

---

## 3. Gap list, ranked by (impact on fun) / (cost on M12 budget)

| # | Gap | Impact | Cost | Fix section |
|---|-----|--------|------|-------------|
| 1 | No guided first-10-minutes quest chain | Very high — decides whether the world grips at all | Low–med (script + HUD tracker, existing systems) | §4.2 |
| 2 | No title screen / Continue / promise frame | High — first impression + every return session | Low (UI + reuse scene/poster) | §4.1 |
| 3 | Cadence undirected; dead stretches + pile-ups | High — moment-to-moment fun | Med (director state machine, pure TS) | §4.4 |
| 4 | Companions have no visible verb/initiative | High — Palworld comparison is lost here | Med (behaviors on existing GLBs) | §4.3 |
| 5 | Rewards are toasts; no claim/celebration beat | Med | Low (claim card + companion react) | §4.2/4.3 |
| 6 | Daily quests/story/album buried in panels | Med | Low (HUD tracker + handbook tab) | §4.2 |
| 7 | Return-after-absence not shown in world | Med | Low (base "while you were away" tableau) | §4.3 |
| 8 | Objective only ever Gate/continent (too far to feel) | Med | Low (nested objectives from director/quests) | §4.4 |

Explicitly NOT gaps to "fix" by copying: energy/resin, gacha,
streak punishment, paid anything, MCQ shortcuts, companion answering
for the player. Those would break owner law and the mastery gate.

---

## 4. Concrete transferable designs for v2.3

### 4.1 Title menu

Portrait 360×800 first; landscape must not break. One screen, then play.

- **Backdrop:** the live spawn-plaza scene with a slow camera orbit
  (hero + two starter companions idle, Gate-side vista, day cycle
  frozen at golden hour), reusing the *same* engine instance that
  gameplay will use — Continue then costs zero reload. If engine boot
  is too slow on M12, show a poster frame (screenshot of our own
  v2.2 plaza, captured in QA) with a slow Ken-Burns pan and swap to
  live scene when ready; never a black screen, never fake progress.
- **Logo:** "Math Universes" display treatment (existing fonts; ∑/∫
  rune motif already in-world), tagline one line TR/AR. Version
  bottom-corner (`v2.3.0`), credits line small.
- **Tap to start** beat (whole screen, pulsing): unlocks audio,
  plays the music sting, reveals menu. This is the AAA convention
  and solves mobile autoplay honestly.
- **Menu (max 5 items, primary first):**
  1. **Continue** (only if a save exists; label shows where you left
     off: region name + power level + next objective one-liner) —
     one tap into the world at last position.
  2. **Enter the World** (new players: this is primary and starts
     the §4.2 quest chain; returning: same as Continue target).
  3. **Expeditions** — the other modes (Chain Reaction, Storm, Boss,
     Grader, Nemesis, Ironman, Daily) as a secondary list; they are
     training grounds, framed as such, not peers of the world.
  4. **Handbook** — album, mastery %, story chapters, daily quests
     with claim buttons (Genshin handbook pattern, §4.2).
  5. **Settings** — language TR/AR toggle prominent (not buried),
     sound, quality (M12-safe defaults), credits/licenses.
- **Promise strip:** bottom of title, three silhouette icons with
  honest progress: Lesson Cities visited n/15 · black stones n/8 ·
  sea power %. The 10-hour promise, visible in second 5, updated
  every return. Locked things shown as silhouettes, never greyed
  text walls.
- **Returning-player rule:** title → Continue = 1 tap, ≤3s to
  control. No forced tutorial prompt, no stacked dialogs.
- Budget: title adds zero draw calls beyond the plaza scene already
  measured (114); poster fallback adds zero. Menu is DOM.

### 4.2 Tutorial quest chain — first 10 minutes, action beats

Design rules: one verb per beat; teach by doing; every beat ≤45s;
reward receipt after every beat; failure impossible or free;
companion (wild starter) is the Paimon-voice — one short line per
beat in a speech bubble, TR/AR, never a modal. Tracked on HUD as a
single quest line with distance + arrow (existing objective caption
reused). Skippable from beat 2 ("I know this world") for veterans;
skipping grants the same unlocks, no reward loss, no shame.

The chain is a place, not a level: it loops around the main isle
(radius 18m) and ends pointing at Region 1. Distances use walk
5.1 m/s / sprint 8.4 m/s from `engine.ts`.

| Time | Beat | Player does | Teaches | Reward / world change |
|------|------|-------------|---------|------------------------|
| 0:00 | Wake | Tap-to-start fades into plaza; camera slow push-in; starter companion hops, bubble: "Follow me!" | — (promise frame: Gate silhouette + sea in vista) | Music + vista |
| 0:15 | Move | Joystick to glowing lantern ring 8m away | Movement | Ring bursts, +receipt sound, companion celebrates (hop + heart sprite) |
| 0:45 | Look | Drag camera to centre the Gate/sea marker; marker pulses until framed | Camera | Objective line appears: "The Gate is far. Power opens it." + power bar shown once |
| 1:15 | First rule (demo) | At shrine stone: worked example of power rule flashes part by part (existing flash mechanic) | Zero-knowledge entry | Rule added to album (blank slot fills, visible) |
| 2:00 | First production (guided) | Tile-produce the same rule, half pre-filled (faded mode) | Production, no MCQ | Tokens minted (+receipt delta/total), companion carries a token sparkle to you |
| 2:45 | First production (free) | Same rule, no pre-fill, untimed, retry free | Recall | Power XP ticks up on HUD bar; "Power is not money — it is you" one-liner |
| 3:30 | Bond | Companion scout runs 15m to a chest, pings, waits; open it | Companion initiative + POI | Chest receipt; companion named/bonded (name shown, follows officially) |
| 4:15 | Build | Place campfire ghost on glowing plot (materials from productions above) | Crafting/placement | Campfire lights; plaza visibly changed; save-point feel (Minecraft shelter beat) |
| 5:00 | Gentle ambush | Bandit figure approaches *visibly* (not teleport overlay), demands the rule; flash → produce; stake = 0 first time | Encounter loop, stakes explained after | Bandit flees dropping token sparkle; "They steal only what you can win back" |
| 6:00 | Map | Tap radar → full map; regions 1–15 as "?", Region 1 marked; set waypoint | GTA map | Fog/surveyed 0/15 shown; waypoint arrow on compass |
| 6:45 | Shop preview | Walk to stall; wishlist a pony/raft silhouette; price in tokens shown | Economy + long-term goal | Wishlist pinned to handbook; no purchase pressure |
| 7:30 | Second rule, new mechanic | Trig rule via festival-lantern rhythm flash (different flash mode) | Variety: same loop, new context | Album 2nd slot; combo counter introduced |
| 8:30 | Mayor's call | Region 1 mayor bubble via messenger bird/companion: first expedition offered | Lesson Cities + expedition | Daily quests unlock (3, handbook claim pattern) |
| 9:15 | Dusk tease | Sky warms toward dusk; companion bubble: "Night wolves test what you reviewed." Campfire safe ring glows | Night system, safe place | Choice presented: expedition now / rest at camp (both valid) |
| 10:00 | Release | Quest tracker switches to nested objectives (daily quest + Region 1 + power); tutorial chain marked complete in handbook with claimable reward | Freedom (BOTW trust moment) | Claim card: tokens + cosmetic banner for plaza; cliffhanger: black-stone silhouette in handbook |

After minute 10, the handbook continues as Genshin-style chapters:
each chapter = 3–5 system tasks (first mount ride, first boat, first
city mayor quest, first revenge encounter, first fusion…) each
claimable. This converts existing buried systems into a rewarded
checklist without new mechanics.

### 4.3 Companion abilities — visible verbs, never answers

One **active companion** (party slot) + base workers. Active
companion gets ONE partner skill on a cooldown that is *charged by
correct production* (each correct cast +1 charge; skill costs 3).
Skills help memory/positioning; none ever produces the answer —
mastery gate and no-MCQ law intact.

Per family/job (existing 6 species + hybrids inherit first family):

- **Scout (trig / wave-serpent):** runs ahead to nearest unclaimed
  POI/encounter site within 60m, pings with a light pillar, returns.
  Idle: looks toward current objective (head/body yaw), so the
  companion is a living compass.
- **Guard (limit / mist-lynx):** intercepts ambushes — bandit stops
  6m out, you get one extra flash round and a "flee" option.
  Visible: lunges between you and the figure, growl bubble.
- **Sing (explog / crystal-owl):** rhythm metronome during festival/
  rhythm encounters; idle hum notes (sprite) near shrines; partner
  skill replays the last flash sequence once, slower.
- **Gather (power / ember-cub):** digs at sparkle spots and *reveals*
  a micro-beat (lore stone / POI marker / due-rule shrine). Never
  mints materials — production still mints; gatherer points at it.
- **Craft (structure / forge-boar):** at base, visibly hammers at
  workbench/anvil (existing GLB dressing), placement ghost snaps
  faster, building upgrade animation plays with companion on it.
- **Cook (integral / amber-turtle):** tends campfire; resting at a
  lit campfire with cook present restores mount stamina and shows
  tomorrow's due-rule count as a gentle bubble (review preview,
  no punishment framing).

Universal visible behaviors (cheap, existing rigs/sprites):
- React to your cast: success = hop + family-colour sparkle;
  failure = head tilt + encouraging bubble (never shame).
- Carry receipts: token sparkle flies companion → hero on mint.
- Work tableau: base workers use station props (bench, anvil,
  campfire, crates) instead of orbiting empty ground; on return
  after absence, workers gather at plaza with a "while you were
  away" claim card (insight they produced, rules now due as
  sleeping companions with Z — already rendered).
- Sleep/drowsy already visible; add: tapping a sleeping companion
  starts its family review encounter directly (relatedness → review).
- Bond level per companion from productions in its family; stage
  scale/badge already exist — bond adds idle animations (spin,
  bow) and a nameplate, not power. Collection completion stays
  honest (album %).

Budget: behaviors are transforms/sprites on existing GLBs; cap
active companion effects to 1 light pillar + ≤20 sprite particles;
no new draw-call families. Verify spawn ≤150 after adding.

### 4.4 Encounter cadence director

Replace distance-lottery with an intensity director (L4D pattern,
adapted to cognitive load). Pure TS, unit-testable, deterministic
seed per session for QA.

**State:** `intensity` 0–100, `lastBeatAt`, `lastEncounterAt`,
`streak` (recent cast success/failure), `duePressure` (FSRS due
count), zone (city/camp = safe, road, wild, night).

**Beat taxonomy (the 30–60s promise):**
- Micro-beat (every 35–50s while moving, cheap): companion find,
  lore stone, sparkle trail to POI, vista marker, due-rule shrine
  glow, merchant silhouette on horizon. No production required;
  following it up usually leads to production.
- Encounter (full production): target every 120–180s of active
  travel, sooner if duePressure high, later after failure streak.
- Peak event (outside adaptive cycle, L4D boss-deck pattern):
  rival duel, mimic chest, night wolves at dusk — deck-drawn,
  never same twice in a row, announced visibly (figure approaches,
  bubble, flee option) instead of teleporting into overlay.

**Cycle:** Build (micro-beats, intensity rises with travel +
success) → Peak (encounter at threshold) → Fade (reward receipt,
companion celebrate) → Relax 30–45s (no new encounter; micro-beats
only; cut short if player sprints toward objective — L4D rule) →
Build. Failure lowers intensity and lengthens Relax; success
streak raises Build speed. Difficulty amplitude (rule hardness,
timers, stakes) is *not* touched by the director — only frequency
and type, per Booth's rule; hardness stays with FSRS/mastery.

**Guarantees (testable invariants):**
1. While moving outside safe zones, a beat (micro or encounter)
   occurs at least every 60s; QA script walks a route and asserts it.
2. No two full encounters within 75s unless player walks into a
   marked site/POI deliberately (agency overrides director).
3. Safe zones (Lesson City radius, lit campfire ring, plaza):
   no ambush; micro-beats and mayor quests only.
4. Night raises peak-event weight; dusk warning beat precedes it
   (Minecraft shelter logic) with camp direction arrow.
5. Deck: encounter types drawn without repeat until deck cycles;
   existing 90s per-type cooldown kept as floor.
6. Pity: after 2 failed encounters, next is a gentle type
   (lost-traveler/sage, faded, stake 0) — recovery, not punishment.
7. First encounter of a session is gentle if duePressure is high
   (returning player warm-up), mirroring gentle-first-ambush law.
8. Every encounter figure is visible in-world ≥3s before overlay,
   with demand bubble and walk-away option (except Final War /
   exam waves, which are entered deliberately).

**Nested objectives on HUD** (fixes gap #8): tracker shows the
nearest meaningful goal (tutorial step → daily quest → region mayor
→ power milestone → Gate), distance + arrow, one line. The Gate is
the compass promise; the tracker is the next 60 seconds.

**Metrics to log locally (offline, for QA reports):** time to first
production, beats/minute, encounter interval distribution, relax
violations, tutorial beat completion/drop-off. No analytics leaves
the device; numbers go into QA_REPORT by hand/script.

---

## 5. Suggested v2.3 order (smallest gripping slice first)

1. Title screen + Continue + promise strip (§4.1).
2. Tutorial quest chain + HUD tracker + handbook claims (§4.2) —
   reuses flash/production/POI/map/shop systems as-is.
3. Companion react/carry/scout/guard + work tableau (§4.3 subset:
   react, carry, scout, guard first; sing/gather/craft next).
4. Cadence director + micro-beats + invariants test (§4.4).
5. Re-shoot visual loop (spawn/title/tutorial beats) and M12
   budget check (draw calls ≤150 at spawn/title) before delivery;
   device verdict remains the owner's — nothing here is
   device-verified until he plays it.

## Sources

- Polygon — BOTW Great Plateau: https://www.polygon.com/zelda-breath-of-the-wild-great-plateau/
- Wikipedia — Great Plateau: https://en.wikipedia.org/wiki/Great_Plateau
- Minecraft first day: https://www.howtoplaygames.com/games/minecraft ; https://gamerespawned.com/blog/how-to-play-minecraft-beginners-guide-first-night/
- Palworld beginners: https://www.tilplay.com/palworld/beginners-guide/ ; https://www.palgalworld.com/guides/start-here ; https://digitaloft.net/game/palworld/guide/palworld-beginner-guide-tips-2026/
- Genshin onboarding: https://typenorm.com/apps/genshin-impact ; https://www.yudum.net/en/game/genshin-impact/guide ; https://triggeratroll.com/how-to-genshin-impact/
- FTUE/Hodent distillation: https://skills.lc/sureserverman/coder-plugins/sureserverman-coder-plugins-game-dev-skills-game-ux-onboarding-skill-md
- Title/menu flow: https://dun-space.pages.dev/docs/research-notes/pro-game-structure-standards-20261119-0511-report ; https://flukz.org/devlog/title-screen-menu-flow-shmup/
- Halo 30 seconds of fun (Griesemer): https://www.engadget.com/2011-07-14-half-minute-halo-an-interview-with-jaime-griesemer.html
- L4D AI Director: https://compendium.tallmove.com/systems/ai-director ; https://sortie-launcher.github.io/sortie-zines/field-notes-010/left-4-dead-the-director/
- Reward systems / SDT: https://gdad.wiki/wiki/game-design/player-psychology/reward-systems ; https://github.com/rondorkerin/gamestack/blob/HEAD/plugins/gamestack/skills/game-design-fundamentals/GUIDE.md
- Companion design space (ACM Mindtrek 2021): https://dl.acm.org/doi/fullHtml/10.1145/3464327.3464371
