# Scaredy Bat — Game Design Document (v0.3, 2026-11-26)


## 1. Overview
| | |
|---|---|
| Pitch | A storm scattered Pip's friends through the dark cave. Pip, a bat who is scared of the dark, pings to find them and leads them home in a wobbly line. Pings are limited. |
| Genre | Cozy puzzle-action, level based |
| Platform | Web browser (itch.io), desktop + phone |
| Engine | Phaser 3 (same stack as Cake Tower); all art made in Google Flow, composed in code |
| Language | English |
| Length | 1–2 hours, ~20 levels in 4 cave areas |
| Visual style | Doodle: thick brush-pen lines, flat colours (same family as Owl Stare) |
| Mood | Cozy and gentle, a little tense in the dark, a bit of planning, lots of cute fear reactions |

## 2. Story
Light framing, told in a few doodle comic panels (no dialogue trees).
- Intro: a storm rumbles through the cave and Pip's friends scatter into the dark tunnels. Pip, the scaredy one, is left at the nest.
- Friends (working names): **Moley** (pink mole, mining helmet), **Ribbit** (mint frog), **Tiny** (fuzzy lilac spider), **Shelly** (peach snail, teal shell), **Dusty** (cream moth, wings glow a little).
- Each area ends with a short panel: Pip gets a little braver.
- Ending: every friend is home; party at the nest; Pip is no longer scared of the dark.

## 3. Core loop
1. Level starts in darkness, with the nest marked by a soft glow.
2. Fly through the cave; **ping** to light the surroundings briefly in pastel crayon colours.
3. Find the lost friends (1–4 per level); each one joins a line behind Pip.
4. Lead the line home to the nest.
5. Level complete, then rate 1–3 stars.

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
- **Lost friends:** 1–4 per level. A ping that reaches one makes it light up and squeak; fly close and it joins the line. Moley, Ribbit, Tiny and Shelly walk, hop, crawl and slide along the cave FLOOR under Pip; only Dusty flies. Pip must pick a route the walkers can use (no gaps too wide, no walls too tall).
- **Fail state (cozy):**
  - Bumping a hazard makes Pip startle; the last friend in the line gets spooked and runs back to where it was found, and Pip returns to the last lit mushroom.
  - There is no game over and no lives.

### Friend abilities (v0.3)
| Friend | Ability | Where it matters |
|---|---|---|
| Moley (mole) | digs through soft dirt walls | Low Ceiling, Breezy Hall |
| Ribbit (frog) | hops small gaps; the others need a mushroom bridge (wakes when Pip pings or flies near it) | Two Friends, Spider Show-off, Home at Last |
| Tiny (spider) | climbs a web strand out of a pit | Spider Garden |
| Shelly (snail) | crosses wet puddles that spook the others | Drip Drop, Puddle Path |
| Dusty (moth) | carries a light: Pip sees further while she is in the line | Moth in the Rafters and every Dusty level |

A friend that cannot pass waits with a "?" until Pip brings the line back.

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
| 1. Home Burrow | 1–5 | flying, ping, leading a friend home |
| 2. Dripping Hall | 6–10 | water drops, mushrooms |
| 3. Spider Garden | 11–15 | spiders, fireflies |
| 4. Windy Chimney | 16–20 | wind, combining everything |

Stars per level:
- ★ bring every friend home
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
  - each friend has its own squeak when found

## 8. Art direction
- Doodle, same family as Owl Stare: thick uneven brush-pen outlines, flat colours, no shading.
- Pip: classic bat-icon silhouette (small head, wings rising in arcs, ~2:1 wingspan, 3 scallops per side), near-black charcoal, small light highlights in the eyes.
- Cave: the colourful doodle cave: coral stalagmites, teal drips, pink mushrooms, blue crystals, glowing nest. The dark is a deep navy, never pure black; a ping reveals it.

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
- Number of pings per level (tune in prototype).
