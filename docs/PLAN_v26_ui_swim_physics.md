# Math Universes v2.6 — Palworld UI grammar + swim look + rigidbody audit

> **Historical record.** Written when the project was formerly **Math Universes**. Current identity: **BLISS DIMENSIONS**; repository: `salbatro-p/BLISS-DIMENSIONS`. Original wording below is preserved as history.

Status: research / plan only. No code was changed for this document.
Scope audited: `src/modes/World3D.tsx`, `src/modes/MapHud.tsx`,
`src/index.css`, `src/world/engine.ts`, `src/world/physics.ts`,
`src/world/agents.ts`, `src/lib/companions.ts`, `src/lib/economy.ts`,
`src/lib/world.ts`, `public/assets3d/manifest.json` (v2.5.0 tree).

Identity guardrail: borrow **layout grammar and flow order only** from
Palworld and other big survival games. No copied names, icons, artwork,
text, colours-as-brand, creature designs, or capture fiction. Our nouns
stay ours: hero power (XP, unspent), tokens (spendable), partner charge
(earned only by correct production), lesson rings, sea gate, black
stones, companions with jobs, memorization encounters. Every UI surface
below must answer, in one glance: *what rule do I recall next, what did
correct production just earn me, and where do I go?*

---

## 0. Executive verdict

1. **UI:** the game already has most Palworld-shaped *systems* (party of
   3 in capsules, base work, crafting/building, shop-as-stable/shipyard,
   radar + full map, summon sphere) but not the *grammar*: there is no
   persistent tab shell, no inventory grid, no party/box/detail
   three-pane, no hotbar/equipped slot, no aim/capture read-out, and the
   "pause" menu does not pause. The HUD has drifted from "clean
   near-empty play screen" to ~14 simultaneously-possible elements, with
   objective line and toast occupying the same `top:114px` slot.
2. **Swim:** locomotion numbers are sane, the *look* is not: swim reuses
   the walk clip pitched 0.5 rad, dive reuses it at 0.95 rad, there is
   no tread state, no wake/foam/bubbles/splash, the camera is forbidden
   underwater (`WATER_LEVEL + 0.8` floor), and pitch snaps instantly.
   The fix is one retargeted CC0 clip pair (Quaternius UAL swim + tread)
   plus pooled code-driven VFX — not a new water renderer.
3. **Physics:** there is exactly **one rigid body in the whole game**
   (hero, kinematic) and ~500 static colliders. Enemies, companions,
   mounts, boats, props, projectiles and the capture/summon sphere have
   **no bodies at all** — they are analytic steering / scripted arcs.
   That is mostly the right call for a Galaxy M12, but the seams show:
   swimming and sailing disable collision entirely (swim/sail through
   trees, rocks, docks), mounts keep a 0.34 m hero capsule, enemies and
   companions walk through trees and buildings, and `world.step()` runs
   at an unset timestep once per rendered frame. v2.6 should add
   *layers + a handful of kinematic/sensor bodies*, not dynamic-body
   everything.

---

## 1. Palworld UI grammar (what to steal, abstractly)

Sources are listed in §7. Facts below are layout/flow observations from
guides and screenshots, paraphrased; nothing is reproduced.

### 1.1 HUD — corners own information, centre owns action

- **Bottom-left: survival cluster.** Player HP / hunger / stamina plus
  the active companion's portrait and HP sit together; temperature is a
  small adjunct. Party slots are readable without opening a menu, and
  cycling the party is a single input pair.
- **Bottom-right: equipped cluster.** Currently equipped sphere type +
  count and weapon + ammo. What you will throw/shoot next is always
  visible, with its remaining count.
- **Top: compass strip** with cardinal + objective markers; quest
  tracker hangs under it on one side. Nothing else lives top-centre.
- **Centre: only contextual.** Interaction prompt when near something;
  aim reticle + capture percentage when aiming a sphere at a creature.
  The centre is empty the rest of the time.
- **Auto-hide is a first-class option** in community HUD mods precisely
  because the stock HUD is busy: health shows after damage, hunger when
  low, party when switching, weapon when switching/firing. The grammar
  lesson: *show on change, fade at rest.*
- Every major screen has a **direct key** (inventory, map, technology,
  party) — the pause menu is never a mandatory corridor.

### 1.2 Menu shell — one tab bar, every screen is a tab

- A single top tab row (inventory / party / technology / missions /
  encyclopedia / guild / options) persists across screens; shoulder
  keys page between tabs. You never "back out to a hub, then in again".
- **Inventory = three columns:** item grid (icon + quantity, weight
  total under it) | character model with equipment slots around it |
  stat list (level, HP, stamina, attack, defence, work speed, carry
  weight) + currency. Selecting a grid cell fills a detail/description
  area; equipment state and stats are visible *while* you sort items.
- **Party = list + detail:** each member row shows portrait, level, HP
  bar, hunger; selecting one opens skills/passives and lets you swap
  active skills. Party size is small (5) and the cap is visible.
- **Storage box (Palbox) = three panes:** party column | paged grid of
  circular portraits (empty slots visible) | detail pane for the
  highlighted creature, with search/sort and bulk actions (retrieve
  all). Moving a creature to the party is one click on its portrait.
  The box is also a place in the world: interacting with it defines
  the base radius, assigns base workers by work suitability, shows
  base-level missions, and offers fast travel.
- **Crafting = station-scoped recipe list:** recipes unlock via a
  technology tree paid in points; at a bench you see recipe, material
  costs, quantity, and hold-to-craft/bulk; companions in party/base
  visibly help, speeding progress. **Building = radial/category menu**
  opened in the field, ghost placement, hold-to-build, helpers join in.
- **Map = full-screen, pins first:** terrain + discovered points,
  custom markers, pin filters, jump-to-self / jump-to-base, fast
  travel from discovered statues. The minimap/compass is for heading;
  the full map is for planning.
- **Pause/options is a tab, not a place:** settings, controls, save,
  return-to-title live in the same shell; opening any menu is also
  the pause.

### 1.3 Capture flow — read the odds before you spend

1. Aim at creature → reticle shows **capture %** (and a bonus badge for
   weak-point/back throws). Lowering HP / applying status visibly
   raises the number *before* the throw.
2. Throw sphere (dedicated input, sphere type cyclable, count shown
   bottom-right).
3. Sphere shakes with a **progress wheel to 100%** — three shake
   checks; failure breaks out, success routes to party, or to storage
   if the party is full, with a toast saying which.
4. The displayed % is famously not the true probability (display scale
   + shake exponents). **We must not copy that dishonesty** — see §2.4:
   our number can be exact because ours is deterministic mastery, not
   RNG.

---

## 2. Current UI audit vs that grammar

### 2.1 What the play screen actually stacks today

From `World3D.tsx` render + `index.css` positions (all can co-exist):

| Element | Position | Notes |
|---|---|---|
| Back button | top-left 40px | exits straight to title, no confirm |
| Vitals pill | top-left, left:58px | level badge + XP text/bar + HP bar + stamina bar + sea line + mount stamina % + decay warning + tokens + black stones — 9 data in one pill |
| Night chip | top:66 left:58 | dusk danger count |
| Compass strip | top:88 centre | good, Palworld-shaped |
| Radar 96px + caption + zoom | top-right | tap = full map (good GTA law) |
| Objective line | top:114 centre | **same slot as toast** |
| Toast | top:114 centre | collides with objective line |
| Challenge banner | top:132 centre | overlaps objective/toast band |
| Enemy alert | top:112 right | under radar |
| Forgetting chip | top:148 start | tappable, starts encounter |
| Capsule bar | bottom:236 start, vertical | text buttons "in capsule · summon (1⚡)" per companion + charge pill |
| Bark bubble | bottom:196 start | companion speech |
| Tutorial card | bottom:138 left, ≤64vh | can cover joystick half |
| Help label | bottom:228 centre | wide banner |
| Ring-gate button | bottom:196 centre | |
| Partner skill button + caption | bottom:150 right | caption floats above it |
| Context chips (interact/gate/city/sail/swim/ride) | bottom-end column | above controls |
| Controls cluster | bottom-right | crouch/dodge/attack/context + menu |
| Joystick | bottom-left 104px | |
| Capture drama / intro card | centre 46% | modal-ish, manual close |
| Damage/horror/forgetting vignettes | full-screen | fine, non-interactive |

That is a *systems-complete, grammar-broken* HUD. The v2.2 comment in
`index.css` ("vitals + compass + radar + joystick + one menu button
only") no longer describes the screen.

### 2.2 Gap table (Palworld grammar → Math Universes today → v2.6 move)

| # | Grammar slot | Today | Gap | v2.6 move (priority) |
|---|---|---|---|---|
| G1 | Bottom-left vitals + party | Vitals top-left pill; party = vertical text capsule bar mid-left | Party not glanceable; no per-companion HP/charge/state on the bar; vitals overloaded | **P0** Rebuild bottom-start cluster: HP/stamina slim bars + 3 capsule portraits (icon, job glyph, charge pips, out/work/sleep state ring). Move tokens/stones/sea-line out (see G3) |
| G2 | Bottom-right equipped | Nothing: no sphere/charge/tool slot; partner skill floats separately | Player can't see "what happens if I tap skill / summon" cost+readiness in one place | **P0** Equipped cluster above controls: active companion portrait + skill icon + charge `n/3` + summon cost; tap = skill, long-press = recall. Merge partner-skill button into it |
| G3 | Currency/weight adjunct | Tokens + stones inside vitals pill | Spendable vs unspent blurred — violates our own economy law visually | **P1** Two tiny adjunct chips under radar: 🪙 tokens (spendable) and ⚫ stones; XP stays with level badge (power, never spent) |
| G4 | Centre = contextual only | Objective + toast + challenge + help + ring-gate all centre-band | Centre clutter; objective/toast same coordinates | **P0** One centre-band queue with priority: challenge > interact prompt > toast > objective. Objective shrinks to compass-adjacent line; toast moves under compass only when objective hidden |
| G5 | Auto-hide at rest | Everything always on | Play screen never clean (his v2.1/v2.2 complaint class) | **P1** Fade vitals/party/equipped to 35% after 4s without change/damage; wake on change. Setting: HUD always / auto / minimal |
| G6 | Persistent tab shell | Menu sheet (status + 7 tiles) → panel sheet → back to menu | Two-level corridor; no lateral movement between panels | **P0** One sheet, top tab row: Bag · Companions · Build · Quests · Shop · Codex · Options. Tiles become tabs; status strip stays pinned above tabs |
| G7 | Inventory grid + character + stats | No bag screen. Materials only as a row in Build; tokens in vitals; gear in Shop cards | Can't see everything owned in one place; no equip state view | **P0** Bag tab: grid of materials/gear/mounts/ships/cosmetics (icon+count, owned vs silhouette), hero card centre (level, power, HP, stamina, cape/hat/mount/ship equipped slots), detail pane under grid on tap |
| G8 | Party list + detail | Creatures panel: team slots + bond + journal + needs + benefit cards + album cards + hybrids, one long scroll | Everything present, nothing scannable; hybrids listed twice | **P0** Companions tab = three panes (portrait: stacked): team column (3 slots) · box grid (all species, captured/silhouette, job filter chips) · detail card (job benefit in plain words, vitality, bond, state buttons: summon/work/sleep, feed) |
| G9 | Base box as a place | Base work exists (companions at base, work stations) but no base screen; build panel is the only base UI | Worker assignment invisible as a system | **P1** "Base" section in Companions tab or Build tab header: who works where, insight rate, next base goal; tap worker → detail pane |
| G10 | Crafting: categories, detail, quantity, progress | Build panel: flat building list, cost chips (have/need — good), craft/upgrade/place buttons | No categories, no selected-recipe detail, no queue/progress, craft+place conflated | **P1** Build tab: category chips (Base/Work/Decor/Travel), recipe detail pane (cost, effect, level), craft → ghost placement with rotate + validity reason; companion-craft helper shown on the button |
| G11 | Technology/unlock tree | Unlocks are implicit (level gates, ring gates, district gates) | Player can't see "what opens next and what recall it needs" | **P1** Codex tab gains "Next unlocks" ladder: each locked thing names its exact gate (ring lesson / mastered count / level) — memorization goal made visible |
| G12 | Map pins/filter/detail | Radar + full map strong: pinch/pan, waypoint, fast travel to visited, rings, legend | No pin filters, no selected-pin card, no jump-to-hero/base, travel = number buttons | **P2** Filter chips (cities/sites/enemies), tap pin → detail card (name, mastered n/m, travel button), ⌂ base + ◎ hero buttons |
| G13 | Pause = options tab + real pause | Menu/panels do **not** freeze the engine (only full map + encounters call `setFrozen`); no settings screen (language toggle + dev toggles only); back button exits to title | Reading a menu while enemies/time run; no sensitivity/quality/sound/HUD settings despite engine supporting them | **P0** Opening sheet freezes hero+agents+clock (encounter law extended); Options tab: language, camera sensitivity, quality tier, sound, haptics, HUD mode, minimap heading-up; resume / save-state note / quit-to-title with confirm |
| G14 | Capture aim → % → shake → route | Capture is post-hoc: encounter/mastery → drama card. Summon sphere arc exists (`throwRelease`) but no aim, no %, no shake, no party-full routing message | The most Palworld moment is missing as a *flow* | **P1** §2.4 deterministic mastery-capture flow reusing throw arc + drama card |
| G15 | Direct shortcuts | Tab = map, Esc closes map only; panels mouse/touch only | Desktop/QA friction; Esc should close topmost layer | **P2** Esc closes sheet/map/panel stack; keys 1/2/3 summon/recall team slots; M map, B build tab, C companions tab |
| G16 | Type/icon legibility | 9–11px labels, emoji as primary icons, many inline styles in `World3D.tsx` | M12 sunlight legibility; RTL mirroring inconsistent (physical left/right mixed with logical start/end) | **P1** Min 12px HUD text, icon+label pairs, move inline HUD styles into `index.css` tokens; decide once: controls physical (thumbs), information logical (RTL mirrors) |

### 2.3 Proposed HUD layout (portrait-first, landscape-safe)

```
┌ back  [Lv badge · XP power bar]        compass        radar ┐
│        objective (one line, under compass)          🪙 ⚫   │
│                                                              │
│                 (centre: interact prompt /                 │
│                  capture reticle only)                       │
│                                                              │
│ [party: 3 capsule portraits]              [equipped:        │
│ [HP bar][stamina bar]                      companion+skill] │
│ (joystick zone)                            crouch dodge     │
│                                            attack context   │
└──────────────────────────────────────────── menu ───────────┘
```

Rules: (a) one element per corner cluster; (b) centre band is a queue,
never a stack; (c) every number that changes wakes its cluster for 4s;
(d) tutorial card and bark move to the start-side column *above* the
party cluster and never overlap the joystick; (e) capture drama becomes
a bottom sheet (world still visible), not a centre modal.

### 2.4 Capture flow, our law (deterministic, honest)

Do **not** import RNG capture. Our capture already is: species unlocks
at mastery thresholds of its rule family. Dress that truth in the
grammar:

1. Near a wild companion figure / encounter site, centre prompt shows
   species icon + **mastery %** = verified-mastered rules of that
   family ÷ threshold (exact, from `chain.ts` data), plus the missing
   rule names. This is the reticle read-out.
2. Tap "call" (costs 1 charge, same as summon law) → sphere arc
   (`throwRelease` generalised to a target point) → three shake beats,
   each shake = one already-mastered rule flashing its formula (recall
   rehearsal, not a dice roll). If mastery < 100%, third shake fails
   *by design* and the card names the exact rule to go recall — failure
   is a study pointer, never luck.
3. Success → drama bottom sheet: portrait, rarity, job benefit in plain
   words, and routing line: "joined team slot 2" or "team full —
   waiting at base" (the Palbox-routing toast, our nouns).
4. Sphere/charge count lives in the equipped cluster (G2), so the cost
   is visible before the throw.

This needs design sign-off (it touches encounter economy) — flag, don't
smuggle. UI-only fallback: keep current capture, add only steps 1+4
read-outs.

### 2.5 File-level UI plan (prioritised)

| Pri | Change | Files |
|---|---|---|
| P0 | Centre-band queue; objective/toast/challenge/help de-collision | `World3D.tsx` (HUD render), `index.css` (`.world-objective-line`, `.world-toast`, `.challenge-banner`, `.companion-help-label`) |
| P0 | Bottom-start vitals+party cluster; equipped cluster merges partner skill; tokens/stones adjunct under radar | `World3D.tsx`, `index.css` (`.world-vitals`, `.capsule-bar`, `.partner-skill-btn` → new classes), `lib/companions.ts` (per-slot state selector, pure) |
| P0 | Sheet tab shell + real pause + Options tab | `World3D.tsx` (menu/panel state → `tab` state), `engine.ts` (`setFrozen` already exists; extend to agents/clock or gate `frame`), `index.css` (`.world-sheet`, `.menu-grid` → tab row), `lib/store.ts` (settings already exist: sensitivity/quality/minimap — surface them) |
| P0 | Bag tab (grid + hero/equip + detail) | new `src/modes/BagPanel.tsx` (extract, don't grow `World3D.tsx` past 3.7k lines), reads `lib/world.ts` materials, `lib/economy.ts` shop/owned, `lib/power.ts` |
| P0 | Companions three-pane (team/box/detail) | new `src/modes/CompanionsPanel.tsx`, `lib/companions.ts`, `lib/world.ts` album; delete duplicated hybrid list |
| P1 | Build categories + recipe detail + ghost validity | `World3D.tsx` build panel → `BuildPanel.tsx`, `engine.ts` ghost API (expose validity + rotate), `lib/world.ts` `BUILDINGS` categories |
| P1 | HUD auto-hide + settings wiring | `World3D.tsx`, `index.css`, `lib/store.ts` |
| P1 | Capture read-out flow (§2.4) | `World3D.tsx`, `engine.ts` (`throwRelease` target param), `lib/companions.ts`/`lib/chain.ts` mastery % selector |
| P2 | Map filters/pin card/jump buttons; keyboard shortcuts | `MapHud.tsx`, `World3D.tsx` key handler |
| P2 | Extract remaining panels (quests/shop/codex) from `World3D.tsx` | new panel files; `World3D.tsx` becomes HUD + wiring only |

Test hooks: keep every existing `data-testid`; add `hud-party`,
`hud-equipped`, `sheet-tabs`, `bag-grid`, `box-grid`, `capture-readout`.
Screenshot matrix TR/AR × HUD/sheet/bag/companions/map, as v2.5 did.

---

## 3. Swim look — audit

### 3.1 What exists (engine.ts, measured from code)

- State: hysteresis on terrain depth — enter swim when ground <
  `WATER_LEVEL − 0.4`, exit when ground > `WATER_LEVEL − 0.08`;
  splashdown from a fall into deep water; mount auto-dismounts at
  depth > 0.9; ship wins over swim.
- Speeds: surface 2.7 m/s + sprint blend ×1.25 (≈3.95), dive 2.2,
  turn rate 5.5 rad/s, accel 9, decel 6. Stamina: swim-sprint and
  dive-breath drain, slow regen while swimming; empty breath forces
  surface + 4 dmg.
- Height: surface `WATER_LEVEL − 0.55`, dive
  `max(ground + 0.55, WATER_LEVEL − 1.7)`, buoyancy lerp `dt*5`.
- Presentation: `swim → walk clip`, `dive → swim → walk clip`
  (`setHeroAnim` fallback map), body pitch **assigned instantly**:
  swim 0.5 rad, dive 0.95 rad. No tread state — at rest the walk clip
  still plays at timeScale ≥ 0.55. Blob shadow renders on the seabed.
- Shore exit: probe 1.35 m ahead; if bank height in
  `(W−0.02, W+1.7)` and rising, 0.5 s mantle onto it. Wading sinks the
  hero 0.3 m with **no speed penalty and no splash**.
- Camera: swim ×0.86 distance, dive ×0.8, small pitch offsets; hard
  floor `camera.y ≥ WATER_LEVEL + 0.8` — the camera can never go
  underwater, so diving is watched from above the surface.
- Water: one transparent disc (opacity 0.8, roughness 0.14) with a
  scrolling rock normal map; surface bobs ±0.05 m. No foam, wake,
  ripples, bubbles, splash, drips, underwater fog/colour, or wet look.
  Hero attack is allowed while swimming; dodge is blocked; context
  button toggles dive/surface.

Verdict: a correct *state machine* wearing a walk cycle. From the
player's seat it reads as "hero tilts and glides", not swimming.

### 3.2 What big games do (grammar, not assets)

- **Silhouette first:** body near-horizontal, head/shoulders breaking
  the surface, hips submerged; the stroke is readable from behind at
  8–10 m — alternating arm recovery *above* water with a small splash
  per entry, flutter kick throwing foam at the feet, body roll synced
  to the stroke, head turning to breathe every few strokes.
- **Water answers the body:** V-wake + bow ripple rings expanding and
  fading, foam streaks along the body line, splash particles scaled by
  entry speed/angle, bubbles trailing underwater and bursting at the
  surface, drips + wet sheen for a few seconds after exit.
- **Transitions are animations, not teleports:** wade (slowing, ripples
  at knees) → push-off into stroke; dive = porpoise arc (pitch down,
  hips rise, legs kick over); underwater = streamlined glide + dolphin
  kick; breach = head/shoulders burst with splash ring; shore exit =
  hands plant, knee lifts, stand — the mantle already gives us the
  timing shell.
- **Camera commits:** surface swim keeps camera low behind the wake;
  dive lets the camera submerge with blue fog, god-ray-ish tint and
  muffled audio; surfacing has a brief droplet/brightness beat.
- **Idle is treading:** vertical-ish body, sculling arms, gentle bob —
  never a frozen or walking pose. Sprint swim = faster stroke rate +
  bigger wake, not just faster translation.

### 3.3 Animation source — the KayKit clip gap, solved legally

Manifest fact: hero `hero-rogue-hooded` (KayKit Adventurers +
Rig_Medium, CC0) ships exactly 11 clips: Death, Hit, Idle, Interact,
PickUp, Throw, Fall, Land, Jump, Run, Walk. No swim/tread/dive — the
code comments already document this gap honestly.

Options, in order:

1. **Retarget Quaternius Universal Animation Library (CC0)** — it
   includes swimming and treading-water clips (clip names in the wild:
   `Swim_Fwd_Loop`, `Swim_Idle_Loop`) on a universal humanoid rig, with
   in-place variants. Offline in Blender: retarget **only** swim +
   tread (+ crawl if wanted) onto Rig_Medium, bake into a small
   `hero-swim.glb` or merge into the hero GLB, record licence evidence
   in `manifest.json` + `THIRD_PARTY_NOTICES.md` exactly as other
   assets. Runtime cost: two clips, zero new systems; `pickClip`
   whitelist already accepts `swim` — add `tread`.
2. **Check KayKit Character Animations (CC0, 133–161 clips)** for a
   native Rig_Medium swim clip first — if present, zero retargeting.
   (Search results confirm the pack and licence; swim inclusion is
   *unverified* — verify in the pack listing before planning on it.)
3. **Procedural overlay as garnish only:** code-driven pitch/roll/bob
   synced to stroke phase, cape drag. Not a substitute for arm stroke;
   and per the standing no-from-scratch-assets law, do not hand-author
   a fake swim cycle bone-by-bone as the main solution.

Stroke-rate law: clip timeScale = speed ÷ clip-authored speed, clamped
0.7–1.5, same stride-matching discipline as walk/run today.

### 3.4 Swim state machine v2.6 (numbers)

| State | Enter | Body | Speed | Exit |
|---|---|---|---|---|
| Wade | ground in (W−0.4, W) | upright, sink ∝ depth | land speed × (1 − 0.45·depthFrac) | deeper → swim; shallower → land |
| Enter/push-off | swim entry with input | pitch 0→0.45 over 0.35 s, splash ring | keep momentum ×0.8 | → surface swim |
| Tread | swim & speed < 0.35 for 0.25 s | tread clip, pitch 0.15, bob ±0.06 @0.9 Hz | drift decel 6 | input → surface swim |
| Surface swim | input | swim clip, pitch 0.45±0.06 stroke bob, roll ±0.08 | 2.7 (sprint 3.95) | context → dive; shore probe → exit |
| Dive transition | context, depth > 1.0 | porpoise: pitch →0.95 over 0.45 s, small splash | 2.2 | → underwater |
| Underwater | dive done | streamlined, dolphin kick (swim clip timeScale 0.8), bubble trail | 2.2, vertical steer by pitch input ±0.8 m/s | context / breath empty → breach |
| Breach | surfacing | pitch →0.45, splash ring + drips 1.5 s | — | → tread/swim |
| Shore exit | existing probe | mantle 0.5 s + hands-plant pose (Interact clip upper-body if blendable, else pitch curve) | — | land, wet sheen 4 s |
| Splashdown | fall into depth > 0.4 | splash ∝ fall speed, pitch by entry angle, glide 0.4 s | vy killed, forward kept ×0.6 | → swim/tread |

Pitch/roll must be **smoothed** (critically damped, k≈6/s), never
assigned — that one change removes most of the current stiffness.

### 3.5 VFX + camera + audio (M12 budget)

- **Wake:** pooled instanced ring/foam quads (one `InstancedMesh`,
  ≤64 instances, spawn 8/s while speed > 1, life 1.2 s, scale
  0.6→2.2 m, opacity fade). One draw call. Texture: reuse an existing
  CC0 soft-circle/foam texture from the manifest if present, else a
  shader radial falloff (code, not an asset).
- **Splash/bubbles/drips:** one `THREE.Points` pool ≤256 particles,
  CPU-integrated, additive, size attenuation. Bubbles only underwater
  + breach; splash on enter/dive/breach/shore-exit scaled by speed.
- **Underwater grade:** when camera or hero head below surface: fog
  colour/density lerp to deep teal, hemisphere tint, water disc
  opacity up; no post chain (existing law). Camera floor becomes
  `WATER_LEVEL − 1.2` while diving, with terrain clamp retained.
- **Blob shadow:** fade out while swimming (seabed shadow reads wrong);
  replace with a soft dark ellipse *on* the surface under the hero.
- **Audio/haptics:** stroke splash loop tied to clip phase, muffle
  (lowpass) underwater, single haptic tick on breach/shore-exit.
  (Sound system exists in `lib/sound.ts`; keep volumes child-gentle.)
- **Companions/mounts in water:** summoned companion paddles at surface
  beside hero (existing follow anchor + surface Y + hop→paddle bob) or
  recalls to capsule with a bark — pick one, currently they walk on
  the seabed at `heightAt`. Mount already auto-dismounts; add splash +
  it swims to shore / fades to stable with toast (no silent vanish).

Files: `engine.ts` (`presentHero`, `updateHero` swim branch,
`updateCamera`, new `updateSwimFx`), `assets.ts` (clip whitelist),
manifest + notices (new clip provenance), `World3D.tsx` (swim pill →
breath ring around context button while diving).

---

## 4. Rigidbody audit

### 4.1 Inventory — every body that exists, and every one that doesn't

| Entity | Body today | Shape | Collides with | Notes |
|---|---|---|---|---|
| Hero | **Kinematic position-based** (`physics.ts:59`) | Capsule halfH 0.55, r 0.34, offset y+0.9 → 1.78 m tall, sole at hero Y | Static obstacles, horizontal only | Character controller offset 0.04, autostep 0.45/0.25, snap 0.35, slope climb 0.9 rad, slide 1.05 rad, impulses-to-dynamic **off** |
| Trees (305) + megatrees | Static, parentless | Cylinder r 0.42/0.55 ×scale, halfH 2.2/2.6, centre at ground+halfH → spans ground→4.4/5.2 m | Hero capsule | Trunk-only radius: canopy walk-through is correct |
| Rocks (160) | Static | Cylinder r 0.85×scale, halfH 0.8 → ground→1.6 m | Hero | Cannot jump/mantle onto them (see 4.2) |
| POIs (non-chest) | Static | Cylinder r 1.5 (tower 2.0), halfH 1.6, centre ground+1.4 | Hero | Chest has **no** collider (walk-through chest) |
| District gates (15) | Static | Cylinder r 1.1, halfH 1.8 | Hero | Centre marker only; buildings of a city mostly non-colliding decor |
| Placements (player-built) | Static, rebuilt wholesale | Cylinder r 1.4×scale halfH 1.4; house/museum cuboid half [2.3,1.6,2.3] rotated | Hero | Campfire excluded (correct); rebuild removes+recreates all placement colliders on any change |
| Terrain / water / sea gate | **None** (analytic) | `TerrainField.heightAt` | Hero Y, agents, companions | Deliberate hybrid; cannot fall through world |
| Enemies (agents) | **None** | Steering + separation + hero-toe push (1.15 m) | Nothing physical | Walk through trees/rocks/buildings/placements; water/cliff avoidance is analytic slide |
| Companions | **None** | Steering arrive + separation (1.7 m) | Nothing | Same walk-through; seabed walking while hero swims; snap-teleport if >26 m from anchor |
| Mounts | **None** (hero capsule unchanged) | r 0.34 regardless of horse/fox/dragon | Static, as hero | Visual body clips trees/walls; dragon at 2.1× speed |
| Boats | **None**, collision disabled while sailing | — | Nothing | Sail through docks, rocks, gate, shore structures; analytic wave pitch/roll only |
| Props/decor/figures | **None** | — | Nothing | Encounter figures, stalls, fences etc. are ghosts |
| Projectiles | **None exist** | Melee arc test only (`hitArc` range 2.7, arc 1.9 rad) | — | No ranged combat to audit |
| Capture/summon sphere | **None** (scripted arc) | Sphere r 0.28 mesh, lerp + sine height 3.2, 0.85 s, then ring burst | Nothing | Passes through roofs/trees; target is companion's current position |
| Knockback (hero/enemy) | Analytic velocity, decay ~7/s hero, 6/s enemy | — | Hero knockback is collision-resolved; enemy knockback is not (pushed through obstacles/water edge cases) | Guard skill knock 14, melee knock 5.5 |

**Absent everywhere:** collision groups/layers, sensors, friction,
restitution, mass/density, damping, CCD flags, sleep settings, contact
events. With zero dynamic bodies, most of those knobs are currently
meaningless — the audit question is which *few* to introduce.

### 4.2 Defects, ranked by player visibility

1. **Swim/sail ghosting (P0).** `physics.move(..., collide =
   !sailing && !swimming)`: in water the hero passes through every
   tree, rock, POI, dock and placement. Boat likewise. Fix without
   new bodies: keep collide=true while swimming with a lowered capsule
   (see tuning table); for sailing use a bigger capsule radius.
2. **Step-before-compute + unset timestep (P0, correctness).**
   `move()` calls `setNextKinematicTranslation(pos)` then
   `world.step()` then `computeColliderMovement`. The step advances
   the kinematic body to *last frame's* position and integrates a
   world with no dynamics — wasted work, and `world.timestep` is never
   set (default 1/60) while frame dt is variable (clamped 0.1 s in the
   engine loop). At 20 fps the displacement per call is 3× the 60 fps
   displacement; the character controller's shape-cast still prevents
   horizontal tunnelling, but autostep/snap behaviour becomes
   frame-rate dependent. Fix: fixed-step accumulator for physics
   (60 Hz, max 3 substeps, drop remainder), compute movement *then*
   step once per substep, or drop `world.step()` entirely while the
   world has no dynamic bodies and call `world.updateSceneQueries()`
   if needed for the query pipeline — verify against rapier3d-compat
   0.21 API before choosing.
3. **Autostep/snap/slope are configured but inert (P1).** Movement
   passed to the controller is `{x, y:0, z}` and there is no terrain
   collider, so snap-to-ground and slope angles never engage; autostep
   can only trigger on obstacle tops, which are 1.6–5.2 m tall —
   above the 0.45 m autostep. Either feed vertical displacement
   through the controller (vy·dt) so jumping onto rocks/placements
   works, or delete the dead config and document why. Recommended:
   feed Y through, keep analytic terrain as the floor clamp.
4. **Airborne collision is all-or-nothing (P1).** Jumping/gliding keeps
   horizontal collision against full-height cylinders: a jump (vy 6.4,
   apex ≈1.17 m at g 17.5) cannot clear a 1.6 m rock collider or land
   on a placement; glide into a tree stops dead mid-air. With Y fed
   through the controller (defect 3) this mostly resolves; also cap
   rock collider top at visual rock height per scale.
5. **Mount capsule too small, boat capsule absent (P1).** Swap capsule
   radius by state: foot 0.34, mount 0.55 (horse/fox) / 0.8 (dragon),
   boat 1.4 (raft) / 1.8 (sailboat) / 2.4 (galleon) with collide=true
   while sailing and shore-stop via analytic depth check already
   present. Turning sweep still unmodelled — acceptable at these radii.
6. **Agents/companions walk through the world (P1).** Cheapest correct
   fix is *not* 20 character controllers: reuse the static collider
   list as analytic circles in steering (push-out + slide) for agents
   and companions within 30 m of the hero. Same data, no Rapier cost,
   deterministic. Companions also need surface-Y while hero swims.
7. **Speed ceilings vs displacement (P2).** Worst cases: slide
   12.5 m/s, dodge 9.4, sprint ≈9.1 with slope, dragon mount
   8.4×2.1×1.08 ≈ 19 m/s, galleon sailing
   (5.1+3.3)×2.0×1.6 ≈ 26.9 m/s (likely unintended — sailing reuses
   the land base speed; cap sailing separately, e.g. raft 4.5 /
   sailboat 6.5 / galleon 8.5 m/s). At 20 fps, dragon displacement is
   ≈0.95 m/frame — shape-cast handles it, but camera/anim pop is
   visible; fixed-step (defect 2) caps per-step displacement at
   19/60 ≈ 0.32 m.
8. **Placement collider churn (P2).** Rebuilding all placement
   colliders on every change is fine at current counts (<50) but
   `removeCollider(c, true)` + recreate leaks nothing only if handles
   are tracked — they are. Leave; add a count guard comment.
9. **No layers = future trap (P2).** The first dynamic prop or sensor
   added without groups will collide with everything including the
   hero controller's shape-cast. Define groups now (§4.3) even while
   most are empty.

### 4.3 Layers (define once, in `physics.ts`)

Rapier interaction groups: membership in high 16 bits, filter in low
16. Proposed bits:

| Bit | Layer | Collides with |
|---|---|---|
| 0 | WORLD_STATIC (trees/rocks/POI/placements) | hero, mount, boat, sphere, props |
| 1 | HERO | world, props (push), sensors |
| 2 | MOUNT_BOAT (hero capsule resized, same body) | world |
| 3 | AGENT_SENSOR (future, optional) | hero sensor only — no physical response |
| 4 | PROP_DYNAMIC (future crates/barrels) | world, hero, props |
| 5 | SPHERE (capture/summon) | world (bounce/settle), agent sensor |
| 6 | TRIGGER (district/POI/gate volumes, future) | hero sensor |

Character-controller queries must exclude sensors/triggers
(`QueryFilterFlags.EXCLUDE_SENSORS`) once any exist.

### 4.4 Precise tuning table (v2.6 target values)

| Body | Type | Shape | Groups | CCD | Sleep | Mass/density | Friction | Restitution | Damping | Notes |
|---|---|---|---|---|---|---|---|---|---|---|
| Hero (foot) | Kinematic pos | Capsule halfH 0.55 r 0.34, offset 0.9 | HERO | n/a (shape-cast) | never | — | — | — | — | Controller offset 0.03; autostep 0.45/0.25; snap 0.35; climb 0.85 rad; slide 1.0 rad; feed Y displacement |
| Hero (swim) | Kinematic pos | Capsule halfH 0.35 r 0.34, offset 0.45 | HERO | n/a | never | — | — | — | — | collide=true; lowered so surface obstacles still block, seabed rocks don't snag |
| Hero (mount) | Kinematic pos | r 0.55 / dragon 0.8, halfH 0.55 | MOUNT_BOAT | n/a | never | — | — | — | — | Swap collider on mount change only |
| Hero (boat) | Kinematic pos | r 1.4/1.8/2.4 by tier, halfH 0.5 | MOUNT_BOAT | n/a | never | — | — | — | — | collide=true sailing; analytic depth stop at shore |
| Static obstacles | Static | As today; rock top = visual height | WORLD_STATIC | — | — | — | 0.8 | 0.0 | — | Friction/restitution only matter once props exist; set now |
| Enemies | **None** (analytic circles) | r 0.45–0.7 by kind (brute/horror 0.7) | — | — | — | — | — | — | — | Push-out vs static circle list ≤30 m; separation stays |
| Companions | **None** (analytic) | r 0.4 | — | — | — | — | — | — | — | + surface Y in water |
| Capture/summon sphere | Dynamic (only if §2.4 adopted) else scripted | Ball r 0.16 | SPHERE | **on** (fast, small) | sleep after settle 0.5 s | density 2.0 (≈0.034 kg… use mass 0.3 kg override for readable bounce) | 0.6 | 0.35 | lin 0.15 ang 0.4 | Throw v ≈ 11 m/s at 25°; CCD because 11 m/s × 1/60 = 0.18 m > r |
| Props (future crates) | Dynamic, ≤24 alive, pooled | Cuboid half 0.3 | PROP_DYNAMIC | off (slow) | **sleep on**, wake on contact/impulse | mass 4 kg | 0.9 | 0.05 | lin 0.2 ang 0.6 | Hero pushes via controller impulses = on, capped impulse |
| Projectiles (future) | **No body** — ray/shape cast | — | — | cast = CCD | — | — | — | — | — | Never simulate fast small bodies on M12 |
| Triggers (future) | Sensor, static | Cuboid/cylinder | TRIGGER | — | — | — | — | — | — | Replace proximity polling only if profiling demands |

World settings: gravity −9.81 (only matters once dynamics exist;
hero gravity stays analytic 17.5 for game feel — document the split),
`world.timestep = 1/60` fixed with accumulator, solver iterations
default (4) — raise only if prop stacks appear. `numAdditionalFrictionIterations`
leave default.

### 4.5 M12 perf budget

- Today: ~500 static colliders, 1 kinematic body, one `world.step()`
  + one shape-cast per frame. Rapier broadphase makes this cheap; the
  4.2 MB compat chunk is a load/memory cost, not a frame cost.
- v2.6 additions: fixed-step ≤3 substeps (shape-cast per substep),
  analytic circle push-out for ≤~25 agents/companions vs nearby
  statics (spatial hash cell 8 m, rebuilt never — statics don't move),
  ≤1 dynamic sphere *or* ≤24 sleeping props. All comfortably inside
  budget; sleeping props cost ~0.
- Hard rules: no dynamic body per enemy/companion; no trimesh
  colliders; no CCD except the sphere; physics never runs when sheet
  pause is open (G13) or tab hidden (already handled).

### 4.6 File-level physics plan

| Pri | Change | Files |
|---|---|---|
| P0 | Fixed-step accumulator; compute-then-step order; set timestep | `physics.ts` (`move` → `step(dt)` API), `engine.ts` frame loop |
| P0 | Collide while swimming/sailing; capsule swap by state | `physics.ts` (`setCapsuleProfile`), `engine.ts` (`updateHero` collide flag, mount/ship setters) |
| P1 | Feed Y through controller; rock collider tops = visual | `physics.ts`, `engine.ts` (`buildColliders`, jump/glide branch) |
| P1 | Analytic obstacle circles for agents/companions | `physics.ts` (export circle list), `agents.ts` steering, `engine.ts` `updateCompanions` |
| P1 | Sailing speed caps per tier | `engine.ts` maxSpeed branch, `lib/economy.ts` speedMul semantics |
| P2 | Layer constants + groups on all colliders; sensor exclusion in controller query | `physics.ts` |
| P2 | Sphere dynamic body (only with §2.4) | `physics.ts` (spawn/throw API), `engine.ts` throw FX |
| P2 | Debug: dataset counters (collider count, substeps, profile) | `engine.ts` stats, `physics.ts` |

QA: headless tests for capsule profile swap, swim-into-tree blocked,
boat-into-dock blocked, dragon displacement per substep ≤0.35 m,
agent push-out from a tree circle; screenshot swim/sail collision
before/after. M12 device fps remains unproven — say so in the report,
as v2.5 did.

---

## 5. Priority order for v2.6 (one list)

1. **P0 UI:** centre-band de-collision; party+equipped clusters; tab
   shell with real pause + options; bag tab; companions three-pane.
2. **P0 physics:** fixed-step + order fix; swim/sail collision +
   capsule profiles.
3. **P0 swim look:** retargeted swim/tread clips; smoothed pitch/roll;
   wake + splash pools; tread state; wade slowdown.
4. **P1:** build categories/detail; HUD auto-hide; capture read-out
   (design sign-off); agent/companion obstacle circles; Y-through-
   controller; underwater camera+grade; sailing caps.
5. **P2:** map filters/pin card; shortcuts; layers/groups; sphere
   body; panel extraction cleanup.

## 6. Open questions for the owner

- Capture flow §2.4: adopt deterministic mastery-% throw, or keep
  capture purely encounter-driven and only add the read-out?
- Companion in water: paddle beside hero, or auto-recall with bark?
- HUD auto-hide default: on (clean screen) or off (always visible)?
- Sailing caps (§4.2.7): confirm intended boat speeds — current
  galleon ≈27 m/s looks like a formula accident.

## 7. Sources (layout/flow facts only)

- Palworld beginner/HUD guide (party cap, bottom-left party+HP+hunger,
  bottom-right sphere+weapon, Palbox base/fast-travel, party tab):
  https://playwire-implementation.paldex.io/palworld/guides/how-to-begin-in-palworld/
- Palworld controls/keybinds (direct screen keys, tab paging, Palbox
  actions, map pins/filters):
  https://www.palworld-db.com/guides/all-controls-and-keybinds
- Palworld capture flow (aim %, progress wheel, party/box routing):
  https://primagames.com/tips/how-to-get-pal-sphere-and-catch-pals-in-palworld
  and https://beebom.com/how-catch-pal-palworld/
- Capture % display-vs-true discussion (why we stay deterministic):
  https://lootlab.app/palworld/guides/capture-formula/
- HUD auto-hide grammar (community mod feature list):
  https://github.com/avie293/better-ui
- Swimming animation components (stroke types, dive arc, wade vs dive,
  state machine): https://mocaponline.com/blogs/mocap-news/swimming-animation-games-guide
  and https://www.animationshopee.com/post/swim-animations
- Quaternius UAL swim/tread clips, CC0:
  https://tmhsdigital.github.io/Free-Game-Dev-Assets/entry/quaternius-universal-animation-library/
  and clip-name evidence https://kinemiq.app/animations/idle-in-water/
- KayKit Character Animations pack, CC0 (swim inclusion unverified):
  https://assetsifter.com/best/best-free-ue5-animations/
- Rapier character controller behaviour (shape-cast move-and-slide,
  autostep/snap/slope, impulse option, filtering):
  https://deepwiki.com/dimforge/rapier.js/3.1-character-controller
- CCD for fast small bodies, layers/masks, fixed-step discipline:
  https://codexskills.dev/skills/gamedev/game-physics/
