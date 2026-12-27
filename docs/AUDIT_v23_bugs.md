# AUDIT v2.3 — three user-reported bugs (read-only)

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Repo: `~/workspace/math-universes` at HEAD `0dbcaa9`
(note: that commit/package still self-label v2.2 — `package.json:4` `"version": "2.2.0"`;
this audit is of the build the user played as v2.3).
Method: code read of `src/world/engine.ts`, `src/world/assets.ts`,
`src/modes/World3D.tsx`, `src/modes/Encounter.tsx`, `src/lib/encounters.ts`,
`src/lib/i18n.ts`, `src/components/Tex.tsx` + KaTeX/dir grep across `src/`,
plus two offline reproductions (encounter-site/ambush sequence, KaTeX parse of
every fragmented tile). No code was edited.

Verdict up front: all three complaints are real and code-caused. Bugs 2 and 3
compound: the only screen walking reliably produces is the memorization
overlay, and that overlay is exactly where equations are fragmented into
invalid TeX.

---

## Bug 1 — Hero flash: another character blinks in at start, then swaps

### Root cause: the primitive fallback hero is rendered first, by design, and hidden only after two async loads

Sequence on every world entry:

1. `src/world/engine.ts:242-248` — constructor synchronously builds the
   primitive capsule hero (`buildHero()`, `src/world/primitives.ts:67-145`:
   blue capsule body, cone hood, yellow scarf, staff with orb, ~2.2 m with
   hood) and adds it **visible** to `heroGroup`/scene. Nothing sets
   `visible = false`.
2. `src/world/engine.ts:256` — `void this.loadAssets()` is fire-and-forget.
3. `src/world/engine.ts:261-272` — the RAF render loop starts immediately in
   the same constructor, so the primitive hero is on screen from frame 1,
   centre-frame (camera frames the hero lower-third, `engine.ts:2785-2804`).
4. `src/world/engine.ts:1815-1822` — `loadAssets()` first
   `await fetchManifest(url)` (`src/world/assets.ts:13-22`, with
   `cache: 'no-cache'` at `assets.ts:15`, so it revalidates every entry;
   manifest is ~107 KB), then `await loadModel(heroEntry)` for the GLB
   (`hero-rogue-hooded.glb`, ~668 KB on disk; alias chosen at
   `src/world/types.ts:344-345`, target height 2.05 m at `types.ts:187`).
5. `src/world/engine.ts:1848-1850` — only then: GLB clone added,
   `heroRig.group.visible = false`, `heroGlbActive = true`. Hard cut, no
   crossfade, different silhouette/pose/colours (primitive blue+staff vs
   KayKit rogue with teal cape tint, `engine.ts:1831-1847`).

Aggravating factors:

- There is **no loading gate** anywhere: `World3D.tsx` creates the engine in
  an effect (`World3D.tsx:294-324`) and shows the canvas immediately; the only
  fallback is the Suspense `🌍 …` for the JS chunk (`src/App.tsx:126`).
- The GLB cache (`src/world/assets.ts:30`, module-level `Map`) only helps on
  re-entry within the same session — and even then the manifest `fetch`
  (a macrotask, `no-cache`) guarantees several primitive frames, because the
  constructor + RAF run before `loadAssets()` can resolve. Cold start on a
  Galaxy-M12-class phone = fetch + 668 KB GLB parse/decode = a clearly
  visible "another character" blink, exactly as reported.
- Same pop-in pattern exists for companions/POIs/scatter
  (`engine.ts:355, 406, 1872-1885`), but the hero is the one centred in frame.

### Fix plan (exact)

1. `engine.ts:242-248`: build the primitive but start hidden —
   `this.heroRig.group.visible = false` (keep blob shadow visible so the
   spawn point reads as "loading", or hide `heroGroup` entirely).
2. `engine.ts:1815-1866` (`loadAssets`): reveal exactly one hero:
   - GLB success: current path (add clone, keep primitive hidden).
   - Manifest empty / no hero entry / `loadModel` returns `null`
     (currently the silent early-return at `engine.ts:1819`): set
     `heroRig.group.visible = true` — primitive becomes the genuine
     asset-less fallback, shown only when there is no GLB.
   - Add a timeout race (~1200 ms) around manifest+hero load: on timeout
     reveal the primitive; if the GLB arrives later, swap (rare, slow-device
     only) — or better, keep waiting behind the splash in (3).
3. `World3D.tsx`: add a loading splash over the canvas until the engine
   reports hero-ready (new `onHeroReady` callback in `WorldOptions`, fired at
   `engine.ts:1850` and on the fallback path). This also masks
   companion/POI pop-in. Splash must have its own timeout so a broken asset
   path can never soft-lock entry.
4. Preload: start `fetchManifest` + hero `loadModel` from the home screen
   (module-level promise cache in `assets.ts`, alongside the existing model
   cache at `assets.ts:30`); drop `cache: 'no-cache'` for the bundled
   manifest (assets ship inside the APK; version the URL instead).
5. Test: assert first rendered frame is never `heroModel=primitive` when the
   manifest is present (engine already exposes `ds.heroModel`,
   `engine.ts:2924`); screenshot at t=0/300 ms/1 s on cold start.

---

## Bug 2 — Walking triggers only the memorization screen; no challenges seen

### Root cause: the encounter overlay is the *only* auto-trigger reachable on foot in the first minutes, its walking pool is 4 of 12 types, and a cooldown interaction can stall it entirely

**Pacing math.** Hero walk speed 5.1 m/s, sprint 8.4 m/s
(`engine.ts:2536`). Director runs on stats ticks every 0.25 s
(`engine.ts:2917-2919`, `3053-3067` → `World3D.tsx:324, 599-643`).

1. **Travel ambush pre-empts everything.** `AMBUSH_TRAVEL_M = 55`
   (`src/lib/encounters.ts:459`): after 55 m travelled (~11 s walking,
   ~6.5 s sprinting) an encounter fires, `travelled` resets
   (`World3D.tsx:635-642`), repeat. Walking in a straight line = a
   memorization overlay every ~11 s of walking, forever. There is no global
   cooldown/grace after an encounter — only a per-type 90 s cooldown
   (`encounters.ts:458, 494-502`).
2. **Walking can only ever produce 4 types.** `travelAmbush`
   (`encounters.ts:508-519`) returns only `bandit-ambush` (55%),
   `mimic-chest` (15%), `rival-duel` (15%), `herd-stampede` (15%), plus
   `night-wolves` at night. The other 7 types (merchant, shrine, storm,
   ruins-guardian, festival, lost-traveler, wandering-sage) exist **only**
   as seeded sites. Deterministic day sequence from count 0 (reproduced
   offline): mimic → herd → bandit → bandit → bandit → mimic → bandit …
   — so it also *feels* like "the same screen" because every type routes
   through the identical `EncounterOverlay` flash→produce UI
   (`Encounter.tsx:24, 122-227`; only icon/name/demand/stakes change).
3. **Sites are invisible and behind the first ambush.** 24 sites on rings
   52-94 m and 102-150 m from origin (`encounters.ts:466-480`), trigger
   radius **7 m** (`nearestSite` default, `encounters.ts:482-493`; call at
   `World3D.tsx:628` passes no radius). Sites are never passed to the
   engine or map (grep: `encounterSites` used only at `World3D.tsx:122, 628`)
   — no marker, ring, icon, or compass target; the player must blindly step
   into a 7 m disc. Nearest site to spawn (0,9) is 57.3 m away
   (shrine-echoes at ≈(30.8, 57.3), reproduced offline) — i.e. **every**
   site lies beyond the 55 m ambush line, so an ambush always interrupts
   first.
4. **Cooldown stall (the "none in the first minutes" mode).** If the rolled
   ambush type is inside its 90 s per-type cooldown, `directorAllows`
   fails and **nothing resets**: `travelled` stays ≥55 and `travel.count`
   does not advance (`World3D.tsx:638-642` only runs on success), and the
   roll is deterministic in `count` (`encounters.ts:513`). The director
   re-rolls the same blocked type every 0.25 s; no other ambush type can
   fire. This is likely, not rare: counts 2,3,4 are all bandit, and a
   55 m walk (~11 s) + overlay is usually < 90 s from the previous bandit
   finish (cooldown stamps at resolve, `encounters.ts:400-406`). Then, when
   the 90 s expires, the ambush fires **even if the player is standing
   still** — the director checks distance travelled, not current movement
   (`World3D.tsx:599-642`). Same idle-refire exists inside a site radius.
5. **Every actual "challenge" is gated behind distance + a tap + progression:**
   - Lesson Cities sit on a 190-250 m ring (`src/world/terrain.ts:124-137`),
     enter radius 15 m (`engine.ts:68, 2855-2861`): ≥ ~166 m of walking
     (≥3 ambushes) to reach the first one, and entering only shows a toast
     + chip (`World3D.tsx:943-965`); the ChainReaction expedition starts
     only from the city panel button (`World3D.tsx:1237`) or quests menu
     (`World3D.tsx:1340`). Walking into a city never starts a challenge.
   - POIs: wild POIs spawn 58-296 m out (`terrain.ts:178-200`), interact
     radius 5.5-7.5 m (`engine.ts:73-78`), and require tapping the contextual
     chip (`World3D.tsx:927-942`); walking over one does nothing. First-map
     `risk` POIs just start another `rival-duel` encounter
     (`World3D.tsx:576-582`) — the same memorization screen again.
   - Exam waves: only on continent entry (`World3D.tsx:618-624`, behind the
     sea gate: ship + 28/31 rules mastered), continent POIs, or the gated
     Final War menu button (`World3D.tsx:532-556, 1413-1418`).
   - The full 12-type catalogue *is* manually launchable, but buried in the
     quests menu sheet (`World3D.tsx:1419-1432`).
   - Minor: the director also ignores menu/panel/full-map/placing state
     (`World3D.tsx:626` checks only `encounter || examWave`), so an ambush
     can yank the player out of a menu (`startEncounter` force-closes them,
     `World3D.tsx:504-512`).

Net effect in the first minutes on foot: ambush overlay → walk 55 m → same
overlay (4-type pool) → possibly a silent stall → overlay while standing
still. No district challenge, no exam wave, no visible site variety. The
complaint is an accurate description of the director as coded.

### Fix plan (exact)

1. **Un-stall the director** (`World3D.tsx:626-642`, `encounters.ts:508-519`):
   when the rolled type is cooldown-blocked, advance `travel.count` (re-roll)
   or pick the next allowed type; never leave `travelled ≥ AMBUSH_TRAVEL_M`
   pending. Require actual movement for an ambush (step > 0 on the firing
   tick / movement within the last 2 s) so nothing fires while idle; sites
   re-arm only after the player leaves the radius.
2. **Widen the walking pool to all 12 types** (`travelAmbush`): weighted
   table over the full catalogue (context weights: wolves/storm at
   night/rain, merchant/sage near roads/base), with no-repeat of the
   previous type. Keep determinism per (seed, count) for tests.
3. **Repace**: first encounter scripted gentle (lost-traveler or sage) at
   ~25-30 m or at the first signpost; thereafter `AMBUSH_TRAVEL_M`
   55 → 90-120 m **and** a global 60-90 s post-encounter grace (any type),
   so exploration/challenge beats exist between overlays. Suppress triggers
   while menu/panel/full-map/placing/sailing.
4. **Make sites visible and reachable**: pass `sites` into the engine +
   `MapHud` (icon sprite + ground ring like POIs, `engine.ts:73-78` style),
   radius 7 → 10-12 m, inner ring 30-70 m, and hand-place 2-3 authored
   sites on the spawn→first-city road (merchant, shrine, sage) so variety
   is seen in minute one. Compass/objective should point at the nearest
   site or challenge, not only the sea gate.
5. **Put a real challenge within the first walk**: a training/risk anchor
   15-25 m from base (visible dummy/camp) that starts a short ChainReaction
   wave or practice ExamWave on interact; enlarge POI interact radius to
   ~10 m with an auto-prompt; make district entry offer the expedition
   immediately (chip already exists — keep it, but the first city or a
   fast-travel signpost must be reachable inside ~2 minutes without three
   ambush interruptions).
6. **Differentiate the overlay per type** at least in stakes/timer/figure
   presentation so the 12 types don't read as one screen (the data already
   differs: `encounters.ts:72-215`).
7. Tests: simulate a 300 m straight walk through the director — assert
   ≥4 distinct types, no idle firing, no cooldown stall, first challenge
   reachable < 60 m, global grace respected. Extend
   `src/lib/__tests__/encounters.test.ts:170-200` (currently only checks
   determinism/cooldown of the pure functions, not the World3D wiring).

---

## Bug 3 — Math equations rendered in the wrong order

### Root cause A (main, in the encounter screen): single-tile answers are chopped into invalid TeX fragments

`buildFlashPlan` (`encounters.ts:289-291`): if a rule instance has one tile,
it calls `fragmentTile` (`encounters.ts:245-266`), which cuts the string at
raw character positions — before `+ - = ^ _` or `\`, or **mid-string** when
no cut exists (`encounters.ts:252-255`) — with no regard for brace depth or
control sequences. The fragments are then rendered as standalone KaTeX
(`Encounter.tsx:152` flash, `:175/:189` assembled/bank tiles) with
`throwOnError: false` (`src/components/Tex.tsx:11`), so parse failures render
as red raw source instead of failing loudly.

Reproduced offline against the real KaTeX + all 62 rule instances in
`src/lib/rules.ts`: 39 are single-tile; **21 of those fragment into parts
that fail KaTeX parsing or start with a bare `^`**. Examples:

| Answer tile | Fragments flashed / put in bank | Result |
|---|---|---|
| `\cos x` | `\co` + `s x` | `\co` undefined → red source |
| `-\sin x` | `-\si` + `n x` | same |
| `\frac{1}{x}` | `\frac{` + `1}{x}` | both unparseable |
| `\frac{1}{2\sqrt{x}}` | `\frac{1}{2` + `\sqrt{x}}` | both unparseable |
| `-\frac{1}{x^2}` | `-\frac{1}{x` + `^2}` | both unparseable |
| `\sec^2 x` | `\sec` + `^2 x` | floating superscript |
| `\infty` | `\in` + `fty` | renders **∈ fty** — parses, wrong math |

The existing test only asserts concatenation identity
(`src/lib/__tests__/encounters.test.ts:71-75`), never that fragments parse.
Since Bug 2 means this overlay is what walking produces, this is most of
what the user sees as "equations in the wrong order" — parts of the formula
appear as broken/reordered source, and the bank tiles he must assemble are
the same fragments.

### Root cause B: RTL surfaces that rely on one `dir="ltr"` and miss the rest

What is correct: `Tex` itself sets `dir="ltr"` (`Tex.tsx:17-23`), the app
root sets `dir=rtl` for Arabic (`src/App.tsx:124, 141`), and the tile rows
in Encounter/ChainReaction mostly carry `dir="ltr"`
(`Encounter.tsx:140, 170, 179, 222`; `ChainReaction.tsx:784, 790, 888, 893,
977, 990, 996, 1075, 1081, 1179, 1185, 1289, 1301, 1312`).

What is missing/wrong:

1. **No bidi isolation in CSS.** `.tex-block` is only `white-space: nowrap`
   (`src/index.css:98`); there is no `.tex-inline` rule at all, and KaTeX's
   own CSS sets no `direction`. Inline formulas inside Arabic sentences
   (`MixedText`, `Tex.tsx:27-36`; used for solution/rubric steps
   `ProblemView.tsx:214-216` and trap explanations `Grader.tsx:153`) depend
   entirely on the `dir` attribute's UA isolation, with no
   `unicode-bidi: isolate` / `display: inline-block` guarantee.
2. **Scrollable formula containers are RTL.** `.prompt-tex`
   (`index.css:93-97`, `overflow-x: auto`) is used without `dir="ltr"` at
   `ProblemView.tsx:122`, `MethodPhase.tsx:75`, `Grader.tsx:96`,
   `Nemesis.tsx:90`, `ChainReaction.tsx:783, 887, 989, 1070, 1178`. In RTL
   the scroll box starts at the right edge, so an overflowing equation
   initially shows its **end** with the beginning clipped off-screen —
   literally "rendered in the wrong order" until scrolled. Same for
   `.choice` (`index.css:100-105`, `overflow-x: auto`, flex row in RTL:
   letter/formula mirrored, `ProblemView.tsx:146-157`, `Nemesis.tsx:98-107`)
   and `.trap-line` (`Grader.tsx:105-118`).
3. **Encounter flash area has no LTR wrapper** (`Encounter.tsx:145-164`):
   the flash part, its `1/3` counter, and the progress dots
   (`.encounter-dots`, `index.css:776`) lay out RTL — dot 1 at the right,
   progress sweeping right-to-left against the LTR part order. (Assembled/
   bank rows below it are `dir="ltr"`, so the screen mixes directions.)
4. **Keypad grid reverses in RTL.** `Keypad.tsx:36` has no `dir`, and
   `.keypad` is a plain 5-column grid (`index.css:118`): in Arabic the top
   row renders `x ÷ 9 8 7` left-to-right — digits in reverse order on the
   main answer-entry surface (the input itself is `dir="ltr"`,
   `ProblemView.tsx:169`).
5. **Plain-text math inside Arabic strings** (never goes through `Tex`/
   `MixedText`, no `<bdi>`): `reasonMissingPlusC` / `reasonMissingAbsLog` /
   `intervalHint` Arabic (`i18n.ts:40-42, 59` — `+C`, `ln|x|`, `[a,b]`
   reorder/mirror in RTL), 19 `promptAr` + 5 `hintAr` in
   `src/data/bank_v1.json` containing Latin math (`f(3)`, `x=3`, …) rendered
   as plain `<p>` (`ProblemView.tsx:121`), encounter stake/timer counters
   (`Encounter.tsx:116-139`), exam header line (`ExamWave.tsx:160-165`).

### Fix plan (exact)

1. **Stop fragmenting TeX by characters.** Delete/replace `fragmentTile`
   (`encounters.ts:245-266`): author semantic tiles in `src/lib/rules.ts`
   for the 39 single-tile instances (e.g. `['\\cos','x']`, `['-','\\sin x']`,
   `['\\frac{1}{2}','\\cdot','\\frac{1}{\\sqrt{x}}']` — `fullAnswer` is
   `parts.join('')`, `encounters.ts:297`, so tiles just need to join to a
   correct answer and each parse alone). If a splitter is kept as fallback,
   it may cut only at brace-depth-0 operators / before complete top-level
   commands, and must return `[tex]` when no safe cut exists.
2. **Parse-gate in tests**: for every rule instance × encounter type, assert
   `katex.renderToString(part, { throwOnError: true })` succeeds for every
   part, bank tile, prompt, and `fullAnswer` (extend
   `encounters.test.ts:71-75`). Consider `throwOnError: true` in dev builds
   (`Tex.tsx:11`) so bad TeX can never ship silently again.
3. **Isolate formulas in CSS** (`index.css:98`):
   `.tex-inline, .tex-block { direction: ltr; unicode-bidi: isolate; }`
   with `.tex-inline { display: inline-block; }`,
   `.tex-block { display: block; }`. Wrap `MixedText` formulas in
   `<bdi dir="ltr">` (`Tex.tsx:27-36`).
4. **`dir="ltr"` on every formula-only container**: all `.prompt-tex`
   wrappers listed in B.2, `.choice`/`.trap-line` formula spans, encounter
   flash block + dots (`Encounter.tsx:145-164`), and the keypad
   (`Keypad.tsx:36`). This also fixes RTL scroll-start clipping; optionally
   scale-to-fit long prompts instead of scrolling.
5. **Route plain-text math through isolation**: convert the i18n/bank Arabic
   strings in B.5 to `$…$` + `MixedText`, or wrap the Latin runs in
   `<bdi dir="ltr">`; do the same for stake/timer/exam counters.
6. Verify with an Arabic screenshot matrix: encounter flash/produce,
   chain cast panel, problem prompt + choices + keypad, solution steps —
   formula start visible without scrolling, tiles/dots/keypad left-to-right.

---

## Cross-cutting note

Bugs 2+3 are one user experience: walking → (only) memorization overlay →
broken equation fragments. Fixing the director without `fragmentTile`
still shows broken math; fixing `fragmentTile` without the director still
shows one screen on repeat. Ship both together, plus the hero gate (Bug 1),
and re-playtest the first two minutes on the Galaxy M12 before calling it
fixed — none of the three is device-verified by this audit.
