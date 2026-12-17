# Scaredy Bat

A **cozy cave game about a little bat who is scared of the dark**. A storm blew Pip's five best friends into the caves. Pip cannot see them, but when he pings, his echo lights the cave for a moment. Find everyone, lead them home to the nest in a wobbly line, and take your time: there is no timer, no lives and no game over.

**[▶ Play Scaredy Bat on itch.io](https://gianneangely.itch.io/scaredy-bat)**: free, right in your browser, on a computer or a phone. Android, Windows, macOS and Linux apps are on the same page.

![The title screen: Pip the bat with colourful echo rings over a cave, and his five friends next to a glowing nest](docs/readme/banner.jpg)

<p align="center">
  <img src="docs/readme/gameplay.gif" alt="Pip pings in the dark, finds a friend and leads her home to the nest" width="640">
</p>

## How to play

1. Fly into the dark and **ping**. The echo lights up the walls for a moment, and it is the only way to find friends, gems, sleepy mushroom bridges and secret walls.
2. Fly close to a friend and they follow you. Most of them walk on the cave floor, so pick a way they can take.
3. Lead the line back to the glowing nest.

A ping uses a bell. A used bell rings again after about three seconds, and a glowing mushroom rings them all at once.

**Pink glow means danger**: falling stalactites, spiders on a thread and drips that put your light out. Later on, gusts of wind push you around. If Pip bumps into something, the last friend in the line gets spooked and runs back to where you found them. That is all that happens.

Every cave has three stars: bring everyone home, find the 3 hidden gems, and do not bump into anything. Your stars are saved on your device, and you can play any open cave again.

![A cave lit by a ping, with Pip and the friends that follow him](docs/readme/play.jpg)

## Controls

Pick one of three in Settings. The game starts with Keys on a computer and Drag on a phone.

| | Fly | Ping |
| --- | --- | --- |
| **Keys** | Arrow keys or WASD. On a touch screen you get buttons | Space, or the bell button |
| **Drag** | Hold a finger or the mouse where Pip should fly and he follows it | Quick tap |
| **Tap** | Tap where Pip should fly and he goes there | Press and hold for a moment |

**Esc** or **P** pauses and **R** restarts the cave. Pip hovers by himself when you let go.

## The friends

![Moley, Ribbit, Tiny, Shelly and Dusty](docs/readme/friends.jpg)

- **Moley** the mole digs through soft dirt
- **Ribbit** the frog hops over gaps
- **Tiny** the spider climbs web strands
- **Shelly** the snail slides through puddles that scare the others
- **Dusty** the moth flies and glows, so Pip sees further

A friend who cannot go on waits with a "?" until you find another way.

| | |
| --- | --- |
| ![Moley digs through soft dirt and Ribbit hops over the gap](docs/readme/dig.gif) | ![Shelly slides through a puddle while the others wait](docs/readme/puddle.gif) |
| ![Tiny climbs a web strand and Dusty glows next to a pink spider](docs/readme/web.gif) | ![All five friends follow Pip in a line](docs/readme/line.gif) |

## The caves

![One cave from each area: Home Burrow, Dripping Hall, Spider Garden and Windy Chimney](docs/readme/areas.jpg)

Twenty caves in four areas, with a short picture story at the start, between the areas and at the end.

- **Home Burrow** (1 to 5): flying, pinging, soft dirt, mushroom bridges and the first secret walls
- **Dripping Hall** (6 to 10): puddles, and drips that put your light out
- **Spider Garden** (11 to 15): spiders, webs, fireflies and Dusty's light
- **Windy Chimney** (16 to 20): wind, and one last cave with all five friends

## Phones too

![Scaredy Bat on a phone held sideways: the story, two caves and the list of caves](docs/readme/phone.jpg)

On a phone you play with the phone on its side. The game turns by itself, also when the phone's own auto-rotate is off. Tablets work both ways.

## Settings

- **Sound**: separate volumes for music and effects
- **Controls**: Keys, Tap or Drag
- **Motion**: reduced motion turns off screen shake, flashes and trembling
- **Text**: normal or large
- **Full screen** where the browser allows it, and **Reset stars** to start over

## How it works

- The whole cave world is a small simulation in plain JavaScript that runs 60 steps a second and knows nothing about the screen. That is why the tests can play every cave in Node without a browser.
- The dark is a layer over the cave. Every light (Pip, an echo, the nest, Dusty, a firefly) rubs a soft hole in it, and the walls remember an echo for a few seconds.
- Each cave is drawn when you open it: rock tiles made of whole drawn stones are cut to the shape of the level and get an ink outline.
- The caves are written in `tools/levelgen.py`, which checks that nothing is out of reach and writes `src/levels/`.

## Run locally

Open `index.html` in a browser. There is nothing to install, no build step and no server.

Add `?mute` to the address to keep it silent.

## Tests

```bash
npm test
```

You need Node 22 or newer. The unit tests run the simulation: bells, the friends and their tricks, gems, bumps, and a test pilot that has to clear all 20 caves. They also check that no cave can be cleared without pinging.

The scripts in `tools/` play the game with real key, mouse and touch input in a muted headless Chrome (macOS path):

- `node tools/play-real.mjs default 1280x720 0 all`: one sitting from a fresh save to the ending
- `node tools/tutorial-test.mjs keys|drag|tap`: the guided first cave
- `node tools/button-audit.mjs [touch]`: every button and shortcut on every screen
- `node tools/ui-audit.mjs <outdir>`: spacing, text size and touch targets at nine screen sizes
- `node tools/overlap-audit.mjs`: nobody sinks into the rock and nothing floats
- `node tools/bad-net-test.mjs`: the game still opens when files drop, stall or fail on the way

## Build

- `sh tools/build-zip.sh` writes `dist/scaredy-bat-itch.zip`, the web version
- `node tools/pageart.mjs` and `node tools/pagebg.mjs` film the pictures for the itch.io page in the real game
- `sh native/build-all.sh` makes the Android, Windows, macOS and Linux apps from the same files. It needs Android Studio and a signing key of your own in `native/keystore.properties`

## What's inside

- **index.html**: the page
- **src/sim/**: the cave world and the test pilot
- **src/levels/**: the twenty caves
- **src/scenes/**: the title, the list of caves, the story, the cards and the cave itself
- **src/render/**: how a cave is drawn, and the sprites
- **src/tutorial.js, input.js, audio.js, ui.js, prefs.js**: the guided first cave, the three controls, sound, shared buttons and cards, settings
- **assets/, lib/**: art, music, font and Phaser. The raw downloads the art scripts cut from are not in the repo
- **native/**: the app wrappers (Capacitor for Android, Electron for computers)
- **test/, tools/**: unit tests, play tests, the level writer and art scripts
- **docs/**: the cover and the pictures in this README
- **GDD.md**: the design document

## Credits

- Design and art direction: **Angel (Gianne Angely)**
- Art: made with Google Flow from Angel's direction, then cut out and put together by the scripts in `tools/`
- Music: [Loop: Lonely Witch](https://opengameart.org/content/loop-lonely-witch) by HorrorPen, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) (made quieter, loop points added)
- Sound effects: made in code with Web Audio
- Font: Gaegu (SIL Open Font License)
- Engine: [Phaser](https://phaser.io) (MIT)

## Built with

Phaser 3 · JavaScript · Web Audio · Node · Python

Plain script files, no bundler and nothing to install to play.
