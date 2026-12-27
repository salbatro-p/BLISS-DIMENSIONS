# Bliss Dimensions — Brand Identity (literal, from the user's five images)

> Scope of this document: assets + identity only. It does **not** change gameplay,
> combat, memorization, UI code, or version. It records what the artwork already
> says, so every future screen, icon, and poster stays one game.
>
> **Source provenance:** all five source images are **user-provided** (supplied
> 2026-12-27, stored outside the repo under `~/workspace/user/files/`). Nothing in
> `public/brand/` was generated, redrawn, or sourced from the internet; every file
> below is a resize / cover-crop / re-encode of those exact images. Originals are
> not committed; the optimized derivatives are.

## 1. The five source images and what each one is for

| Optimized file | Size | Source (user-provided) | Role — use it exactly here |
|---|---|---|---|
| `public/brand/poster.jpg` | 960×1440 | `1000094604_22_y453.jpg` (1365×2048) | Key art. Title screen hero, store listing portrait, share/OG portrait, portrait splash. The one image that states the whole fantasy in one frame. |
| `public/brand/gameplay.jpg` | 1600×900 | `1000094605_21_2o54.jpg` (2048×1152) | Gameplay/HUD reference. Landscape splash, store screenshots lead, "what playing looks like". Also the HUD grammar reference (§6). |
| `public/brand/icon.jpg` | 1024×1024 | `1000094607_20_571p.jpg` (2048×2048) | App icon master. Launcher mipmaps + favicon are derived from it. Never use the poster or stickers as the icon. |
| `public/brand/stickers.jpg` | 1200×1600 | `1000094609_18_hi5k.jpg` (1536×2048) | Community/emote sheet. Social posts, community channels, reward/celebration moments, sticker/emote design reference. Not a HUD or title background. |
| `public/brand/turnaround.jpg` | 1600×900 | `1000094608_19_pyu4.jpg` (2048×1152) | Character model sheet. The authority for the hero's silhouette, outfit, expressions, and palette dots. Any 3D model, sprite, or new art is judged against this sheet first. |
| `public/brand/favicon.png`, `public/favicon.png` | 256×256 | derived from icon | Browser favicon (navy plate). Wiring it in `index.html` is a separate, deliberate step — not done in this assets-only pass. |

## 2. The identity in one sentence

A hooded, masked graduate — blue hood, teal mask, graduation cap with a game
controller badge, diploma in hand — runs out of a real campus, through a stone
portal, into floating-island dimensions; learning is the adventure, graduation
is the victory, and the game controller on the cap says it is played, not studied.

Every element below is literal in the artwork. Do not paraphrase it into generic
"magic academy" or generic "math game": the cap, the diploma, the portal, the
campus, and the controller are the brand.

## 3. Palette (sampled from the turnaround sheet's own colour dots + sticker sheet)

| Colour | Hex (sampled) | Where it literally appears | Job in the UI/world |
|---|---|---|---|
| Deep navy | `#0C1D2F` (sticker-sheet ground); launcher plate `#0A1A2F` | Sticker background, icon frame interior, HUD panels | The default ground. Panels, title backdrop, icon plate. Everything gold sits on this. |
| Campus navy-blue | `#2B496D` (turnaround dot 1) | Hood shadow, cape, icon frame | Secondary surfaces, depth/shadow side of blue elements. |
| Hood teal-blue | `#3D87A2` (turnaround dot 2) | Hood, tunic, scarf/cape | The hero's colour. Player identity, primary interactive accent, links/active states. |
| Mask teal (darker) | ≈`#14505C`–`#1B5E6B` (mask in all five images) | Face mask, hood inner band | Quiet teal for masked/unknown/hidden states; never a background. |
| Gold | `#E8AA31` (turnaround dot 3); title gold runs brighter, ≈`#F5C542`–`#FFD873` | Title lettering, panel trim, tassel, stars, coins, trophy | Achievement only: trim, borders, rewards, level-up, primary call-to-action edge. Gold means "earned". |
| Diploma red | `#9C2833` (turnaround dot 4) | Diploma ribbon, gown stole/sash, title ribbon banner, campus banners | Ceremony + danger accent. Graduation moments, HP/critical, enemy/boss emphasis. Sparing — red is an event, not a fill. |
| Leather brown | `#483531` (turnaround dot 5); belts/boots lighter ≈`#7A4A2B` | Belt, pouches, bracers, boots, shoulder pads, crates, benches | The "real world" material. Inventory, crafting, campus props, grounded/earthy UI. |
| Sky blue | ≈`#7EC8F2`–`#AEE3FF` (poster/gameplay sky) | Campus sky, portal glow edge, crystals | Open-world daylight, portal/dimension energy (with violet, below). |
| Portal violet | ≈`#8B5CF6`–`#C084FC` (gameplay portals, poster portal swirl) | Multiverse portals, crystals, minimap portal markers | Dimension travel only. If it glows violet, it is a portal or dimension crystal — nothing else. |
| Parchment | ≈`#F3E5C3` (diploma scroll) | Diploma, scrolls | Documents, lesson cards, certificates. |

Rules:
- **Navy + gold is the frame; teal-blue is the hero; red is the ceremony; brown is the ground.** A screen that is mostly red or mostly gold is off-brand.
- Gold is trim and reward, never a large flat background. Navy is the large flat background.
- No neon green/pink/cyan "gamer" palette. The controller badge's tiny button colours (red/blue/green/orange) are the only place those hues appear, at badge scale only.

## 4. The hero — hooded masked graduate (turnaround sheet is the authority)

Literal construction, front/side/back:
- **Blue hood** with a subtle darker wave pattern, worn up, with a wrapped
  scarf/cape that falls to a long blue cape at the back (back view is mostly cape).
- **Teal mask** covering nose/mouth/chin; only the eyes show. The mask never
  comes off in gameplay identity — expressions are read from the eyes.
- **Eyes are the expression system** (turnaround sheet, labelled): *Amazed*
  (gold four-point star sparkles instead of pupils), *Determined* (angled brows),
  *Happy* (closed upward arcs), *Shocked* (wide white eyes + sweat drops).
  The sticker sheet extends the same set: GG!, Level Up!, Ready to Play!,
  Hyped!, Victory Win!, Graduated!, Game Over!, OP! — same hood, same mask,
  emotion carried by eyes, fists, props, and caption.
- **Graduation cap** (mortarboard) appears in poster/icon/stickers, not in the
  turnaround's everyday outfit: black board, gold tassel on the right, small
  white game-controller badge centred on the band, "BLISS DIMENSIONS" in gold
  serif capitals under the badge. The cap = milestone/ceremony state (title,
  icon, graduation, level-up), not the running-around default.
- **Outfit:** teal-blue tunic over beige/grey long sleeves, brown leather
  shoulder pads, brown bracers, wide brown belt with square buckle and two
  pouches, dark brown trousers, brown boots. Diagonal brown strap across the
  chest in the poster (under the red-and-gold stole).
- **Poster ceremony variant:** black graduation gown with wide red stole/sash
  edged in gold over the teal tunic, diploma raised high in the right fist,
  left fist clenched, star-sparkle eyes, huge open grin. This is the one place
  the mouth/grin shows — poster/icon/sticker "Hyped" register only.
- **Diploma:** cream parchment scroll tied with a red ribbon bow. It is held,
  raised, and carried like a weapon/tool (gameplay: carried in the running
  hand; hotbar even has a diploma slot). Knowledge is equipment.
- Proportions are chibi-compact in gameplay/stickers (big head, short legs) and
  slightly taller in the turnaround; keep the compact, readable-at-phone-size
  silhouette. The hood point + cape triangle must read at 48px.

Do not: remove the mask, change hood colour, give the hero hair/face features,
swap the controller badge for a generic star, or put the cap on in ordinary
exploration art (it dilutes the milestone meaning).

## 5. World motifs — portal, campus, floating islands

- **Stone portal arch** (poster centre): carved grey stone ring/arch with a
  diamond keystone, swirling blue-violet-gold energy inside, gold light trails
  spiralling out. In gameplay the portals are freestanding violet ovals with a
  bright rim on campus paths and as minimap markers. Portal = "next dimension /
  next lesson-world" — the door between campus (real study) and dimension (play).
- **Campus** (poster left, gameplay full frame): red-brick university buildings,
  clock tower, arched windows, stone paths, lawns, benches, lamp posts, red/blue
  heraldic banners, triangular festival bunting, confetti, other graduates in
  black gowns and caps. The campus is festive, daylight, safe — the hub.
- **Floating islands** (poster right, gameplay sky): grass-topped rock islands
  with classical columned temples, waterfalls pouring into cloud, a flying
  sailing ship, floating blue crystals. This is the dimension side: same
  sky, impossible geography. Lesson worlds should feel like these islands —
  each one a distinct place reached through a portal, not a menu row.
- **Sparkles:** gold four-point stars everywhere achievement happens (eyes,
  diploma, title, level-up). One sparkle shape only — four-point, gold, white core.
- **Crystals:** faceted blue/violet gems floating in sky and as currency icon
  (gameplay top-right: gold coin + blue crystal counters).

Composition law from the poster: hero centre and largest, diploma up-left,
portal halo directly behind the head, campus on one side, floating islands on
the other, gold title across the bottom over a red ribbon. New key art keeps
that left = campus / right = dimension split; it is the whole premise in one glance.

## 6. UI grammar (from the gameplay HUD image — clean, ordered, gold-trim navy)

The HUD in the gameplay image is the reference, literally:
- **Panels:** deep-navy fill, thin gold trim line, small gold corner ornaments,
  angled/clipped corners (not plain rounded rectangles). One panel = one job.
- **Order:** top-left = identity (circular gold-ring portrait, `LV. 99`, green HP
  bar, blue MP bar, name plate "BLISS GRADUATE"); top-right = wealth + map (coin
  and crystal pill counters, circular gold-ring minimap with portal markers,
  gear/magnifier buttons); right-middle = quest tracker (gold diamond marker,
  "QUEST: ENTER MULTIVERSE PORTAL (0/1)", distance); bottom-centre = hotbar
  (navy/gold tray, square icon slots, key hints, EXP % bar on top edge);
  bottom-right = big circular gold-ring action button (controller glyph) with
  smaller round satellites (dash, diploma, backpack). Chat bottom-left, quiet.
- **Bars:** HP green, MP/energy blue, EXP gold — flat fills, white numerals
  centred, thin dark outline. Numbers are always shown, never bar-only.
- **Buttons:** circular, navy, gold ring; the primary action is visibly larger
  and ringed with sparkle. Square slots only inside the hotbar tray.
- **Type:** gold serif display capitals for the title/logo only; clean white/gold
  sans for HUD labels, uppercase, short. No paragraph text in the HUD.
- **Clean and ordered beats decorated:** generous spacing, aligned edges,
  everything in its corner, centre of the screen belongs to the hero and world.
  Ornament lives on panel corners and rings, never over gameplay.

Note honestly: the gameplay image is a **reference mock**, not a screenshot of
the current build — it contains mock-only values (LV. 99, 9999/9999, 45,280
coins) and small mock text artefacts in the hotbar labels. Use its grammar
(layout, panels, rings, colours), never its numbers or label spellings.

## 7. Title / logo treatment

- "BLISS DIMENSIONS" in heavy gold serif capitals with bevel/gradient and dark
  outline, stacked two lines (BLISS over DIMENSIONS), red ribbon banner beneath
  (poster). On the cap band and sticker crest it runs one line, smaller.
- The crest variant (stickers, top-centre): gold winged controller over the
  wordmark inside a gold shield/roundel with stars. Use the crest for
  community/profile/avatar contexts; the stacked title for title/store.
- Never retype the title in a system font as a substitute logo, never recolour
  it teal/red/white, never stretch it. If a surface is too small for the
  wordmark, use the icon/crest alone.

## 8. Usage per place

| Place | Use | Notes |
|---|---|---|
| Launcher icon (Android) | Icon master on navy plate (`mipmap-*`, adaptive foreground at 76% inside safe zone, navy `#0A1A2F` background) | Cap tips and tassel must survive circle/squircle masks; that is why the adaptive foreground is inset, not full-bleed. |
| Favicon | `public/favicon.png` (256, navy plate) | Wire deliberately in `index.html`; until then the old SVG still serves. |
| Splash portrait | Poster, cover-crop centre (face + diploma + title preserved) | `drawable-port-*` at all five densities. |
| Splash landscape | Gameplay, cover-crop on the hero (x≈0.48) | `drawable-land-*` + default `drawable/splash.png`. HUD edges crop at 3:2 — expected; hero never crops. |
| Title screen | Poster as hero art, stacked gold title, navy/gold panels for menu | Do not put menu text over the hero's face or the title lettering. |
| Loading / lesson intro | Portal motif + sparkle; turnaround expressions for state (Determined = start, Amazed = reward, Shocked = mistake) | Expression comes from the sheet, not new faces. |
| HUD / menus / inventory | §6 grammar: navy panels, gold trim, circular ring buttons, brown for inventory/material | Keep centre clear; one panel one job. |
| Rewards / level-up / graduation | Cap + diploma + red ribbon + gold sparkles; "Graduated!"/"Level Up!" sticker register | Red + gold together = ceremony. This is the only place both saturate. |
| Community / social | Stickers sheet and crest | Emotes keep white sticker outline on navy; do not place stickers on busy gameplay backgrounds. |
| Store / share | Poster (portrait), gameplay (landscape), icon | No mock HUD numbers presented as real features. |
| Character/model work | Turnaround sheet | Judge silhouette, hood wave, mask, belt/pouches, cape length against it before anything else. |

## 9. Do / Don't

**Do**
- Keep navy ground + gold trim as the frame of every screen; teal hero pops against it.
- Let the diploma, cap, portal, and controller badge carry the meaning — they are the logo system.
- Use the four labelled expressions (Amazed / Determined / Happy / Shocked) as the emotion set.
- Cover-crop with the subject centred (face/hero), never stretch; check cap tips, tassel, diploma, and title survive the crop.
- Keep HUD ordered: identity top-left, wealth/map top-right, quest right, hotbar bottom-centre, primary action bottom-right.
- Show numbers on bars and counters; keep labels short, uppercase, white/gold on navy.

**Don't**
- Don't recolour the hood/mask, remove the mask, or add hair/face detail.
- Don't use gold as a big background, red as a general fill, or violet for anything but portals/crystals.
- Don't invent a second sparkle shape, a second logo font, or a generic "magic academy" look.
- Don't use the stickers sheet as a background, the poster as an icon, or the gameplay mock's numbers/labels as real data.
- Don't distort any brand image to fit a slot — cover-crop or letterbox on navy.
- Don't present mock/reference art as an actual screenshot of the shipped build.

## 10. What this rebrand must not break — combat & memorization doctrine

The new identity is a skin over the existing game doctrine, not a replacement:
- **Memorization is the core loop** (survival memorization world): lessons are
  places, recall is survival, repetition until memorized, review neglect costs
  progress. Brand expression: campus = study hub, portal = enter the lesson
  dimension, diploma = mastered lesson, graduation = course victory. The art
  already says this — use it, don't rename the loop into generic questing.
- **Summon combat stays primary:** companions are summoned after memorization
  tests and are the main way opponents are defeated; the hero's diploma/hotbar
  in the HUD mock supports, and must not replace, summon-first combat. Brand
  expression: summoned companions get the gold sparkle + portal-violet arrival;
  the hero commands, the summon fights.
- **Understanding before summoning, accuracy over guessing, no multiple-choice
  memorization** — unchanged by any artwork. A prettier HUD never turns a recall
  test into a tap-the-answer quiz.
- **Third-person, child-simple controls, GTA-style tappable side map** — the
  gameplay mock's circular minimap and bottom-right action cluster agree with
  this; keep the real controls that simple even though the mock shows more slots.
- **Nothing is final until it grips on the player's phone.** Brand assets here
  are verified as files (dimensions, crops, sizes); how the icon/splash look on
  the actual device launcher is a device check, not claimed here.

## 11. Asset inventory produced in this pass

- `public/brand/poster.jpg` 960×1440 · `gameplay.jpg` 1600×900 · `icon.jpg`
  1024×1024 · `stickers.jpg` 1200×1600 · `turnaround.jpg` 1600×900 ·
  `favicon.png` 256×256 (plus `public/favicon.png`, same file).
- Android launcher: `mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_launcher.png`
  (48/72/96/144/192), `ic_launcher_round.png` (same sizes, circular),
  `ic_launcher_foreground.png` (108/162/216/324/432, transparent, artwork inset
  to 76% for the adaptive-icon safe zone); adaptive background colour set to
  navy `#0A1A2F` (`values/ic_launcher_background.xml`, and the legacy vector
  background fill matched to the same navy).
- Android splash: `drawable-port-{mdpi..xxxhdpi}/splash.png`
  (320×480 … 1280×1920, from poster) and `drawable-land-{mdpi..xxxhdpi}/splash.png`
  (480×320 … 1920×1280, from gameplay), plus default `drawable/splash.png`
  480×320. All cover-cropped, no distortion; splash PNGs are 256-colour
  quantized to keep the APK sane (full-bleed, briefly shown).
- Method note: the icon's white corners were flood-filled to transparency so
  the gold frame/cap sit directly on the navy plate with no white box; no part
  of the artwork was redrawn.
- Not touched in this pass: `src/**` (CSS/TSX), `package.json` version,
  `index.html`, app name strings. Renaming the app label / wiring the favicon /
  applying the HUD grammar in code are separate deliberate steps.


## Rename completion (v3.0.1)

- Repository name: `salbatro-p/BLISS-DIMENSIONS` (formerly `Maths-universes`).
- Current code, UI, workflow, package name and docs use **BLISS DIMENSIONS**.
- Historical reports keep their original wording under a "Historical record"
  banner naming the former identity; history is not rewritten.
- Save key migrated `math-universes-save` -> `bliss-dimensions-save`, copying
  every slot verbatim only when the new save is absent. Legacy slots remain a
  rollback copy until explicit New Game/reset clears both.
- Java namespace: `com.albatros.blissdimensions`.
- Android `applicationId` stays `com.albatros.mathuniverses` deliberately:
  changing it would install as a different app and orphan existing saves.
  This is the one intentional legacy identifier, documented here and in
  `android/app/build.gradle` / `capacitor.config.ts`.

## HUD law (v3.1.0, user screenshot 2026-12-28)
- Centre of the screen is never covered by writing. All text
  (tutorial, objective, toasts, challenge, capture, scout, help)
  lives in a side drawer on the right edge.
- A gold quest tab on the edge flashes with a "!" badge when new
  writing arrives; tapping slides the drawer in from the side
  (max 318px portrait / 340px landscape), hero stays visible.
- Unread toasts do not expire while the drawer is closed.
- Corners only, per identity gameplay image: round portrait +
  angled green HP / blue stamina bars top-left, currency pills +
  gold-ring minimap top-right, compass slim under vitals, skill
  (party capsule) bar bottom-centre, joystick bottom-left,
  gold-ring action cluster bottom-right, attack red-gold.

## Map law (v3.2.0, user reference 2026-12-28)
- Side minimap and full map share one deterministic detailed
  hex-terrain model: turquoise sea/shallows, sand coast, green
  meadow/forest, ochre desert, brown rock, snow peaks, rivers,
  roads, relief marks and soft edge clouds.
- Lesson territories are vivid gold hex clusters with navy/gold
  diamond shields, readable numbers and short place labels.
- GTA interaction preserved: tap side minimap to expand; tap map
  for waypoint/pin; pinch, wheel, double-tap, +/- buttons and a
  vertical slider zoom strongly from 1.0x to 8.0x. Zoom redraws
  smaller world hexes (level of detail), never stretches pixels.
