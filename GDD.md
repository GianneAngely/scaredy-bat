# Scaredy Bat — Game Design Document (v0.1, 2026-10-13)

## 1. Overview
| | |
|---|---|
| Pitch | A little bat who is scared of the dark has to bring fruit home to the baby bats. Ping to see the cave, but pings are limited. |
| Genre | Cozy puzzle-action, level based |
| Platform | Web browser (itch.io), desktop + phone |
| Engine | Phaser 3 (same stack as Cake Tower) |
| Language | English |
| Length | 1–2 hours, ~20 levels in 4 cave areas |
| Visual style | Pencil / crayon, hand-drawn, warm |
| Mood | Cozy and gentle, a little tense in the dark, a bit of planning, lots of cute fear reactions |

## 2. Story
Light framing, told in a few still drawn panels (no dialogue trees).
- Intro: Mama Bat goes out for the night; the bat (working name **Pip**) must feed the babies. Pip is scared of the dark.
- Each area ends with a short panel: Pip gets a little braver.
- Ending: Pip guides the babies on their first night flight, no longer scared.

## 3. Core loop
1. Level starts in darkness, with the nest marked by a soft glow.
2. Fly through the cave; **ping** to light the surroundings briefly in pastel crayon colours.
3. Grab the fruit, then bring it back to the babies at the nest.
4. Level complete, then rate 1–3 stars.

## 4. Mechanics
- **Echo ping (limited):**
  - Each level gives N pings.
  - A ping lights a circle that fades over about 1.5 s; walls and hazards stay faintly outlined for a moment.
  - Unused pings count toward stars.
- **Flight:** gentle gravity with flaps; the bat can hover briefly.
- **Cave hazards:**
  - Stalactites can fall when you fly under them.
  - Spiders hang from threads and move up and down.
  - Dripping water briefly puts the light out.
  - Wind gusts push the bat.
- **Light sources:**
  - Fireflies can be collected; they follow Pip and give a small permanent light.
  - Glowing mushrooms, once tapped, stay lit permanently (checkpoints, and a way to "save" pings).
- **Fruit delivery:** 1–3 fruits per level. Carrying fruit makes Pip slightly heavier.
- **Fail state (cozy):**
  - Bumping a hazard makes Pip startle, drop the fruit and return to the last lit mushroom.
  - There is no game over and no lives.

## 5. Controls (all three supported)
| Scheme | Fly | Ping |
|---|---|---|
| One-button tap/click | tap = flap, steer with a slight auto-forward drift | press-and-hold 0.3 s |
| Drag direction | drag finger/mouse = direction | tap |
| Keyboard + touch | WASD / arrows | Space; on-screen buttons on phone |

The game picks a default per device and offers the option in settings.

## 6. Levels & progression (~20 levels)
| Area | Levels | New idea |
|---|---|---|
| 1. Home Burrow | 1–5 | flying, ping, delivering fruit |
| 2. Dripping Hall | 6–10 | water drops, mushrooms |
| 3. Spider Garden | 11–15 | spiders, fireflies |
| 4. Windy Chimney | 16–20 | wind, combining everything |

Stars per level:
- ★ deliver all fruit
- ★★ use ≤ X pings
- ★★★ also no bumps

## 7. Feel & juice
- Pip's fear animations:
  - trembles in the dark
  - squeaks when a ping reveals a spider
  - happy wiggle in the light
- Crayon wobble on all outlines (boiling lines, 3 frames).
- Sound:
  - soft cave ambience
  - the ping is a pastel chime with an echo tail
  - babies chirp when fed

## 8. Art direction
- Pencil and crayon on paper texture. The dark is a deep navy paper, not pure black.
- The ping reveals the scene in pastel crayon colours (lavender, mint, peach).
- Make assets in Google Flow or Gemini one at a time. Then key the background out and export WebP.

## 9. Tech notes
- Lighting: render the scene to a texture, then draw a darkness overlay with erase circles for ping, mushroom and firefly lights (Phaser RenderTexture).
- Levels: authored in Tiled (JSON) or a simple custom JSON.
- Save: progress and stars in localStorage.
- Target 60 fps on mid-range phones.

## 10. Scope / milestones
1. Prototype: flight + ping + darkness, 1 test level.
2. Vertical slice: area 1 (5 levels), final art style, sound.
3. Content: areas 2–4.
4. Polish, itch page.

## 11. Open questions
- Bat name (working name Pip) and the game's final title.
- Does carrying fruit change flight weight, or is it purely visual?
- Number of pings per level (tune in prototype).
