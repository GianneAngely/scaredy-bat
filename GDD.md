# Scaredy Bat — Game Design Document (v0.4, 2026-11-30)


## 1. Overview
| | |
|---|---|
| Pitch | A storm scattered Pip's friends through the dark cave. Pip, a bat who is scared of the dark, pings to find them and leads them home in a wobbly line. Only a ping shows the friends, the gems and the secret walls. |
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
3. Ping to find the lost friends (1–5 per level): a friend stays hidden in the dark until a ping reaches it, then joins the line behind Pip.
4. Ping to find the 3 gems hidden in each level (some behind secret walls) and pick them up.
5. Lead the line home to the nest.
6. Level complete, then rate 1–3 stars.

## 4. Mechanics
- **Echo ping (bells that ring again):**
  - Each level gives 2–5 bells. A used bell rings again after 3.2 s; a lit mushroom rings them all at once.
  - A ping lights a circle that fades over about 1.8 s; walls stay faintly outlined for 4 s.
  - Only a ping finds friends (an unpinged friend just sniffles when Pip is near), gems, sleepy bridges and secret walls.
- **Gems:** 3 per level, invisible until a ping reaches them; then they glow and Pip can pick them up.
- **Secret walls:** look exactly like rock; a ping shows the gap behind (a hidden nook, or in some levels the way on).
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
| One-button tap/click | tap left or right of Pip = flap that way (a short push, then he glides to a stop); tap on him = straight up | press-and-hold 0.3 s |
| Drag direction | drag finger/mouse = direction | tap |
| Keyboard + touch | WASD / arrows | Space; on-screen buttons on phone |

The game picks a default per device and offers the option in settings.

Layout rule: one spacing scale (8 / 16 / 24 / 32 px). Panels wrap their content with 24 px on all four sides and
sit centred; screen-edge items keep 16 px from every edge; tools/ui-audit.mjs checks it (4 px tolerance).

Settings (all saved): music volume, sound volume, controls, motion (full / reduced), text size (normal / large),
full screen, reset progress (asks first). Pause (Esc / P / the II button): resume, restart, settings, leave level
(asks first).

## 6. Levels & progression (~20 levels)
| Area | Levels | New idea |
|---|---|---|
| 1. Home Burrow | 1–5 | flying, ping, leading a friend home |
| 2. Dripping Hall | 6–10 | water drops, mushrooms |
| 3. Spider Garden | 11–15 | spiders, fireflies |
| 4. Windy Chimney | 16–20 | wind, combining everything |

Stars per level (each one is its own goal):
- ★ bring every friend home
- ★ find all 3 gems (rewards good pinging)
- ★ no bumps

Each area follows introduce, develop, twist, test. Shapes vary: a short first tunnel, a hidden way down (secret
wall), a nest in the middle with friends on both sides, high road / low road, a well, a lantern hall with only two
bells, a mirrored hall, a spider tunnel, a zigzag climb, an updraft chimney, crosswinds and the finale.

## 7. Feel & juice
- Pip's fear animations:
  - trembles in the dark
  - squeaks when a ping reveals a spider
  - happy wiggle in the light
- Crayon wobble on all outlines (boiling lines, 3 frames).
- Juice: dust on flaps and landings, squash on wall bumps, sparkles and hearts for found friends, confetti at the nest,
  screen shake and a pink flash on a bump, the lost friend visibly runs home; "reduce motion" turns shake, flash and trembling off.
- Every hazard (stalactite, spider, drop) glows pink and always moves a little; decor is toned down and never glows.
- Sound:
  - a calm CC0 music loop ("Calm Track" by pmiller, see CREDITS.md)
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
