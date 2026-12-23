# v2.4 all-sides review (3 lenses)

Plan/brainstorm/comparison: docs/PLAN_v24.md. This file records
checked / defect / fix / re-check per angle, honestly.

## Pro player
- Movement: was walk/sprint/jump, swim+jump bug, no climb/dodge/crouch.
  Fix: climb/mantle/glide/dodge-roll i-frames/crouch/slide/dive,
  coyote+buffer, unified stamina, fall damage. Re-check: agents/world
  unit tests + e2e touch. Feel on M12 UNTESTED.
- Combat: enemies were static figures, knockback dead code.
  Fix: living agents (patrol/vision/hearing/flank/flee/ambush/
  telegraphed hits), attack verb, HP, night horror stalkers,
  thief/splitter/shielded/mirror kinds. Re-check: BT simulation tests.
- Controls: hand-rolled fixed stick, one jump button.
  Fix: nipplejs floating multitouch stick, attack/dodge/crouch/
  context-morph cluster, heading-up radar option, pinch full map.

## Professional designer
- Encounters boring: spatial rings + overlay only. Fix: living
  pressure in world + 8 production modifiers (tile-thief, mirror,
  splitter, shielded-condition, timer curse, terrain hazard,
  horror stalker, combo chain), bonus-only stakes, accuracy guards.
  Modifier staging in overlay UI is partial (lib + plan fields ready).
- Training: 3D World card inside Training Modes. Fix: removed;
  ALL 77 PDF lessons basic->last, 173 KaTeX-verified formulas,
  cover-and-recite, honest coverage (6 full/39 partial/32 teach-only).
- Progression/economy laws unchanged (XP power, tokens, sea gate).

## Modern artist
- UI weak/emoji-mixed: design tokens, lessons design system, Lucide
  in new UI, HP/stamina bars, damage/horror vignettes, alert chip.
  Screenshot-inspected lessons TR + world HUD; compass overlap found
  and fixed (moved below taller vitals). Hero clip gap remains:
  no climb/roll/crouch/swim clip on KayKit rig (pitch/scale fallback).
- Audio: zzfx SFX + combat layer + spatial-ish enemy cues; no
  positional sample audio, listen-test on device UNTESTED.

## Matrix (2026-12-23)
verify_bank 3574/0 · verify_rules 62/62 · vitest 307/307 ·
tsc clean · build PASS · cap sync PASS, zero permissions ·
Playwright world 14/14 · lessons visual QA TR/AR, 0 console errors.
UNTESTED: Galaxy M12 install/fps/touch/thermals, climb/swim feel,
horror audio, APK binary. AAA ceiling: systems grammar closer,
content volume/mocap/rendering still far — not claimed otherwise.
