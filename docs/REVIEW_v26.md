# REVIEW v2.6 — all-sides (19 angles + 3 lenses)

Date: 2026-12-23. Three slices on top of v2.5 (5b1a6f0):
1. Ring seal + rigidbody collision + swim look (f0249a9).
2. Understanding-why layer + summon as core combat (30fc0ed).
3. Palworld UI grammar + final integration (this slice).
Plans: docs/PLAN_v26_ui_swim_physics.md,
docs/PLAN_v26_understand_summon.md, docs/AUDIT_v26_ring_escape.md.
Doctrine: layout/structure/flow grammar borrowed literally;
every noun, number, icon and text is ours; no copyrighted assets.

## What changed (slice 3, UI grammar)

- HUD corners own information, centre owns action. Top-start slim
  vitals (level badge + XP power + sea line); currency adjunct
  (tokens/stones, spendable) under the radar, apart from XP;
  bottom-start survival cluster (3 capsule portraits with job
  glyph + out/capsule/sleep/fainted state + charge pill, HP and
  stamina slim bars) above the joystick; bottom-end equipped slot
  (active companion portrait + skill icon + charge n/3 + summon
  cost, tap = skill/summon, right-click/long-press menu = recall).
- Centre band is a QUEUE, never a stack (src/lib/uiGrammar.ts
  centreBandWinner): challenge > capture readout > toast >
  objective. The old objective/toast same-slot (top:114) collision
  is structurally impossible now; exactly one renders.
- HUD auto-hide (show on change, fade at rest): settings.hudMode
  auto/always/minimal, persisted, default auto; fades party/
  equipped/currency/vitals to 35% (minimal: party/equipped/
  currency to 0) after 4s without change; danger (aggro/low HP/
  challenge), overlays and any number change wake it. One timeout
  to the fade moment — no 1s re-render loop.
- Persistent tab shell: one sheet, status strip pinned on the
  status view, tab row always visible (Bag · Companions · Build ·
  Quests · Shop · Codex · Story · Options · Credits), lateral
  movement, no back-out corridor. City/gate contextual panels keep
  the same shell. Every existing data-testid preserved; new:
  hud-party, hud-currency, hud-equipped, sheet-tabs, bag-grid,
  box-grid, box-panes, box-detail, capture-readout, world-paused,
  world-options, map-filters, map-pin-card, next-unlocks.
- Pause actually pauses: opening sheet/map/encounter freezes the
  SIMULATION in engine.frame (simDt=0: clock, agents, companion
  auto-tick, figure/decor mixers, companions, ambient, throw FX),
  not just hero input. Rendering/camera/hero idle continue behind
  the sheet. Paused badge in the sheet head. Back button opens
  pause/options; quit-to-title lives there behind a confirm.
- Bag tab (src/modes/BagPanel.tsx): shelf filter chips, item grid
  (materials with counts, mounts/ships/gear/cosmetics owned vs
  silhouette, buildings with level), hero card (level, XP power,
  mastered n/m, HP/stamina %, tokens/stones/materials), equipped
  slots (mount/hat/cape/ship), detail pane with equip action and
  shop jump for unowned goals.
- Companions = three panes (src/modes/CreatureBox.tsx): team
  column (3 slots, summon/recall) | box grid (wild guides + 6
  species + 4 hybrids, captured vs silhouette, empty slots
  visible to a page of 12, job filter chips, state + active/team
  badges) | detail card (job benefit in plain words, family
  mastery %, stage/level, bond, state, summon/active actions,
  capture pointer when uncaught). Bond/journal/fusion/benefit/
  album sections kept below; the duplicated hybrid card list at
  the panel end was deleted (fusion list + box remain).
- Build tab: category chips (Base/Work/Collection/Travel),
  selected-recipe detail pane (cost have/need, effect, level,
  craft-helper companion named), base-workers strip (who works
  where, station + output), ghost bar names rotate/validity in
  plain words. Craft/upgrade/move flows unchanged.
- Codex gains the next-unlocks ladder: sea crossing, Math-2 gate,
  every uncaught companion (family mastery %), every unbuilt
  building — each names its exact memorization/material gate.
  Locked first, done proof last.
- Map: pin filter chips (cities/sites/enemies), tap a region pin
  for a detail card (name, discovered, mastered n/m, distance,
  fast-travel when legal, waypoint), jump-to-hero and jump-to-base
  buttons. Radar/full-map GTA law unchanged; ring names stay on
  the side map only.
- Capture flow, deterministic and honest: near a lesson city whose
  family companion is uncaught, the centre readout shows species +
  exact mastery % (= mean family masteryFraction / capture
  threshold, capped 100 — the real law, not a displayed-vs-true
  probability), mastered n/m, and the next missing rule by name.
  "Call and shake" opens a bottom sheet: three shake beats rehearse
  already-mastered rule names; below 100% the third shake stops by
  design and names the exact rule to go produce — failure is a
  study pointer, never luck, and no charge is spent on rehearsal.
  Capture/evolve/hybrid drama is now a bottom sheet (world still
  visible) with a routing line (team slot n / team has room /
  team full, waiting at base).
- Direct shortcuts: Tab/M map, B bag, C companions, 1/2/3
  summon/recall team slots, Esc closes the topmost layer only
  (map > panel > menu). Typing fields exempt. (C previously
  cleared the waypoint; waypoint clear stays on the full map.)
- Options tab: HUD mode, camera sensitivity, volume/sound,
  minimap heading-up, quality tier, resume, quit with confirm,
  autosave note. Language toggle pinned in the sheet head.
- Type legibility: HUD text floor raised to 12px in the new
  clusters; controls stay physical, information mirrors in RTL.

## Preserved systems (regression surface)

Ring law (territoryVerdict, side-map-only ring names, ring-gated
travel), 77 lessons, why cards + prove-it checks, summon combat
(charge from correct production only, switch cost, faint-to-
capsule), territory/physics (fixed-step, capsule profiles, swim/
sail collision), sea gate + black stones, economy (tokens
spendable, XP unspent power), save schema (hudMode defaulted,
old saves parse unchanged — save.test pins it).

## Bottleneck audit (numbers, this run)

- dist 28,269,030 bytes (~27.0 MiB); largest chunks: rapier
  4.33 MB, index 2.51 MB, World3D 0.74 MB, assets 0.31 MB.
  Chunk-size warning remains (code-splitting deferred; offline
  APK pays it once, M12 parse cost untested).
- World3D.tsx 4,493 lines (was 3,928 at slice-2 HEAD): Bag and
  CreatureBox extracted (201 + 141 lines), uiGrammar pure logic
  201 lines; the shell still owns quests/shop/story/codex panels
  inline — extraction debt named, not hidden.
- index.css 1,765 lines; engine.ts 4,925 lines.
- Draw calls: e2e asserts ≤150 at spawn (SwiftShader); v2.3
  measured 142–148 — headroom is thin, watch on M12.
- HUD re-render: fade is one timeout; stats tick remains the
  engine's existing cadence. No new interval, no new dependency,
  no new asset in slice 3.
- Playwright world suite is SwiftShader-slow (minutes per test);
  that is a QA bottleneck, not a runtime one.

## 19 angles — checked / defect / fix / re-check

1. First minute: title→continue, hero gate, HUD clusters visible
   without covering the hero; screenshot TR/AR inspected.
2. Tutorial: card moved to the start-side column above the party
   cluster (was bottom:138 over the joystick); objective line is
   centre-queue gated so tutorial text never stacks with toasts.
3. HUD stacking: objective/toast/challenge/capture share one
   queue slot (unit-tested winner order); currency adjunct moved
   below the objective band after screenshot collision; enemy
   alert moved below currency. Re-shot TR/AR.
4. Party/capsule bar: 3 slots always (empty slots visible), job
   glyph, state ring text, charge pill; tap summon/recall law
   unchanged (1 charge, production-earned only).
5. Equipped/hotbar: equipped slot shows portrait+skill+charge
   cost before the tap; party row is the hotbar (keys 1/2/3).
6. Tab shell: lateral bag→box→build→options in one e2e flow, no
   corridor; Esc closes topmost only; paused badge visible.
7. Bag: grid counts match seeded save (materials ×12, tokens
   500); silhouette = saving goal; equip from detail pane.
8. Creature box: team/box/detail panes, job filters, empty
   slots, selected detail actions; duplicated hybrid list
   deleted. Album cards retained below (named duplication of
   detail info, kept for job-cycle/team-add testids + depth).
9. Crafting/build: categories filter recipes (e2e: work filter
   hides house), detail pane + helper + base workers; ghost
   hint names rotate/validity. No quantity/queue (buildings are
   one-off; honest non-goal).
10. Map: filters toggle pin classes, pin card travel respects
    visited + territory law, jump hero/base centre the view.
    Defect seen: ring labels stack densely at jump zoom
    (pre-existing label density; named, not fixed here).
11. Pause: simDt=0 freezes clock/agents/companions/ambient;
    options surface every engine-supported setting; quit needs
    confirm; back no longer exits silently.
12. Capture: readout % is the exact law fraction (seeded 27%
    screenshot TR/AR), shakes rehearse mastered rules, third
    shake names the missing rule; no RNG anywhere in the flow.
13. Summon combat: untouched laws; equipped slot makes cost/
    readiness glanceable; scout/help labels moved clear of the
    party/equipped clusters.
14. Why/understanding: untouched wiring; pre-existing KaTeX
    parse failure on slice-2 HEAD fixed at the generator
    (dangling separator after \text{} removal), data regenerated
    + sha updated; why.test green, verify_why ALL GREEN.
15. Rings/territory: untouched; ring name on side map only
    (radar caption + full map), never floating in world.
16. Swim/physics: untouched slice-1 systems; pause freeze does
    not break swim FX (gated on frozen already); no jump in
    water preserved.
17. RTL/AR: bag/box/pause/HUD/capture screenshots inspected;
    controls physical (joystick left, buttons right), info
    mirrors; counts render bidi-safe; Fusha strings throughout.
18. Save/settings: hudMode defaulted in schema; pre-v2.3 saves
    gain defaults (test updated + green); settings persist via
    existing store path.
19. Offline/permissions: cap sync android PASS, 0
    uses-permission in manifest, production dist contains no
    worldtest string, no new dependency/asset (notices unchanged
    in substance).

## 3 lenses

- Pro player: the loop is glanceable now — party, equipped cost,
  currency, objective, capture % all readable without a menu;
  menus pause and move laterally; capture failure tells you the
  exact rule to grind. Still below the reference games: no
  radial build menu, no ghost rotate button (heading rotates),
  capture readout only at lesson cities, not wild figures.
- Designer: every surface answers "what rule do I recall next,
  what did correct production earn, where do I go" — unlock
  ladder and capture pointer make the memorization goal the UI
  itself. Economy split (tokens vs XP) is now spatial, not just
  textual. No farm path added; rehearsal spends nothing.
- Modern artist: corner clusters + bottom sheets + tab shell
  read as one grammar in TR and AR; emoji remain the icon
  language (original, no borrowed art) — coherent but not AAA;
  creature/hero models are CC0 stock, honestly far from bespoke.

## Verification matrix (exact, this run)

| Command | Result |
|---|---|
| verify_bank.py | PASS 3574/0, math 189/189 |
| verify_rules.py | 62/62, fails=0 |
| verify_why.py | ALL GREEN (108 cards, 271 checks) |
| vitest | 396/396, 22 files (incl. ui-grammar 13) |
| tsc -b | clean |
| build | PASS, dist 28,269,030 B, no worldtest string |
| cap sync android | PASS, 0 uses-permission |
| Playwright | 21 tests: run 1 = 20/21 (real map-pin regression, fixed: pin tap also sets waypoint; GTA test green on rerun); run 2 = 20/21 (SwiftShader load flake in world-fresh, green on rerun, canvas timeout hardened 20s→60s) |
| Screenshots | TR/AR HUD, equipped, bag, box, build, pause, map, capture inspected at 360×800; swim/why/summon from slices 1–2 |

## Untested (named, plainly)

Galaxy M12 install/fps/touch/thermals/airplane mode, APK binary
build, real-player grip/comprehension, audio listening, HUD
auto-hide feel on device, capture readout at wild sites (not
built), long-press recall on touch (right-click wired; touch
long-press relies on contextmenu), ring-label density at map
zoom. No version is final until the owner playtests on his M12
and says it grips him.
