# REVIEW v2.5 — all-sides (19 angles + 3 lenses)

Date: 2026-12-23. Version 2.5.0 / code 9. Nothing here is final:
owner Galaxy M12 playtest decides grip. Headless = SwiftShader,
not device evidence.

## What changed
Forgetting field (FSRS-shaped, spatial, review restores), utility
brains inside mistreevous BT + Reynolds steering + perception
memory/shout/leash, 4 new creature encounters (Echo Mimic,
Asymptote Stalker, Denominator Spider, Derivative Hound; 12→16),
companion benefit clarity + Palworld-grade slice + summon law
(capsule storage, summon costs production charge, recall free,
throw arc+burst, capture/evolve/fusion drama, rarity/shiny,
personality, bond/feeding, team 3 slots, base-work stations,
fusion checklist, partner skill active in combat per job),
procedural life, spatial audio, save hardening
(staged/backup/quarantine/mirror/checksum), perf caps
(pixelRatio 1.75→1.5, culling 100→88m, shadow 48→42m, allocation
removal, mixer gating), heading-up minimap persisted.

## Perf (headless SwiftShader, 360×800, asset-load variance!)
- v2.4 day probe: fps EMA 37, draw calls 95, triangles 144,609,
  resScale 0.85, GLB 143.
- v2.5 day probe: fps EMA 35, draw calls 86, triangles 138,559,
  resScale 0.85, GLB 84 (load timing differed — not a clean A/B).
- v2.5 night-seeded probe: fps 37, draw calls 98, triangles
  145,991, GLB 143, forgetting 0.00, errors [].
- visibleMeshes dataset reads decor:0 poi:532 in v2.5 probes vs
  decor:237 poi:22 in v2.4: count timing/culling interaction not
  fully explained; do not cite as improvement. Draw calls and
  triangles are the trustworthy pair; both slightly down.
- M12 fps/thermal: UNTESTED.

## 19 angles — checked / defect / fix / re-check
1. First minute: title→continue, no hero flash — screenshot TR/AR ok.
2. Tutorial: cards→produce(test)→summon blob→mark/collect→recall
   →summon mushroom→extra flash→bond. Blob/mushroom labels verified
   live headless TR/AR. Defect: capsule bar overlapped tutorial
   card/buttons → moved to side column; re-shot.
3. Companion benefit: name+job+benefit cards, help labels at the
   moment of help, plain charge text, panel cards. Verified shots.
4. Summon law: stored by default (shot: no followers), summon
   costs 1 production charge, recall free, throw sphere visible
   mid-air in mushroom shot, intro card on first summon.
5. Capture drama: overlay shake/burst/rarity/benefit; triggered by
   real capture/evolve/hybrid events. Not screenshot-verified with
   a live capture seed (gap).
6. Combat partner skill: guard knockback+break chase, sing slow
   5s, scout/gather decoy, affected-count toast. Unit logic only;
   feel untested.
7. Enemy brain: utility+steering+shout/leash; intents in dataset.
   No telepathic pack aggro (far = investigate 0.62).
8. Encounters: 16 types, production-only, modifiers paid
   (bonus fix: was computed but unpaid — now paid on success,
   never training; test added). Forgetting chip cooldown-gated
   (was farmable).
9. Math correctness: verify_bank 3574/0, verify_rules 62/62.
10. XP/tokens: XP=power, decay unchanged (25/overdue capped);
    forgetting adds staging only, no new punishment.
11. Sea/Gate/cities: untouched laws; 15 regions, 8 stones.
12. Map: GTA side radar, tap-expand, heading-up persisted default.
13. Lessons: 77 ordered, untouched.
14. Movement: climb/swim preserved, no jump in water (untouched).
15. Audio: spatial pan/gain + states; listening UNTESTED.
16. Save: staged/checksum/mirror/quarantine + corruption tests;
    native Preferences mirror deferred (documented).
17. UI/RTL: benefit/capsule/panel TR+AR shots; sheet-in opacity
    removed (washed-out panel in headless capture; also safer).
    Encounter overlay initially invisible in mushroom screenshot
    (sheet-in opacity animation + headless compositing); removing
    opacity from sheet-in fixed it — re-shot AR overlay with help
    label + LTR math visible.
18. Perf: caps above; no bloom/heavy post; chunk warnings remain.
19. Offline/permissions: cap sync ok, 0 uses-permission, no new
    dependency or asset (notices unchanged in substance).

## 3 lenses
- Pro player: loop is now legible (test→summon→help→recall);
  combat skill has real effects; still no ride/glide/elemental
  attack, fusion is checklist not genetics — below Palworld.
- Designer: every system teaches itself in-world (cards, labels,
  drama); economy gates are production-only, no farm paths found
  after chip/bonus fixes.
- Modern artist: fog/vignette/burst/ring language is coherent;
  legacy emoji remains in places; creature models are CC0 stock,
  not bespoke — AAA ceiling is content/mocap, honestly far.

## Untested (named)
Galaxy M12 install/fps/touch/thermals, audio listening, APK
binary build, climb/swim feel, horror feel, companion grip/fun,
capture-drama live screenshot.

## Addendum: concentric lesson rings (owner drawings)
Main -> 1.L -> 2.L -> review(1+2) -> 3.L 4.L -> review(1..4) ->
5.L 6.L -> review(1..6) -> 7.L 8.L 9.L -> review(1..9), groups
2,2,2,3 repeating across all 77 lessons (src/lib/rings.ts).
Player level = rings passed (persisted world.ringsPassed, with
grandfather floor from mastered lessons/visited regions).
Unlocked territory expands one ring per gate production test;
whole territory renamed to current zone on SIDE MAP ONLY (radar
caption + full-map rings/labels). Floating region/city/GATE name
sprites removed from world. Ring boundary ribbons in world
(green lesson / gold review, faint next ring), soft wall clamp +
toast beyond unlocked radius on Island 1 (sea/continent/sailing
exempt), gate-test button near boundary. Lesson Cities/regions
remain as map geography; rings are lesson progression inside
Island 1. Tests: rings.test.ts sequence/rename/wall/gate.
