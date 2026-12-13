// The tap and drag control schemes can clear every level too: the pilot decides, and its decisions are turned
// into what a tap player (taps left / right / on Pip, at most ~2 taps a second when cruising) or a drag player
// (a finger held out toward where to go) would send.
const test = require("node:test");
const assert = require("node:assert");
require("../src/sim/world.js");
require("../src/sim/auto.js");
for (let a = 1; a <= 4; a++) require(`../src/levels/area${a}.js`);
const { SB } = globalThis;
const DT = 1 / 60;

const play = (def, toIntent, secs = 240) => {
  const w = new SB.World(def), pilot = SB.autoPilot(w), st = { last: -9 };
  for (let i = 0; i < secs / DT && !w.done; i++) w.step(DT, toIntent(pilot(), w, st));
  return w;
};

const tap = (it, w, st) => {
  // steering taps: about one a second, faster against a headwind; none while heading down unless Pip is standing
  const b = w.bat, slow = Math.sign(b.vx) !== it.mx || Math.abs(b.vx) < 60, standing = Math.abs(b.vy) < 1 && Math.abs(b.vx) < 20;
  const flap = it.flap || (it.mx !== 0 && w.t - st.last > (slow ? 0.45 : 0.9) && (it.aim.y < b.y + 24 || standing));
  if (flap) st.last = w.t;
  return { mode: "drift", flap, dir: Math.abs(it.aim.x - b.x) > 20 ? it.mx : 0, ping: it.ping };
};
const drag = (it, w) => {
  const b = w.bat;
  let dx = it.aim.x - b.x, dy = it.aim.y - b.y;
  if (it.flap) dy = Math.min(dy, -90);
  return { mode: "steer", steer: { x: dx, y: dy }, ping: it.ping };
};

// the tap player here is a crude rhythm (the pilot was written for the keys); it still has to clear 17 of 20,
// and tools/play-real.mjs plays the tap scheme in the browser
for (const [name, fn, most] of [["tap", tap, 3], ["drag", drag, 0]]) {
  test(`${name} scheme clears ${most ? `at least ${20 - most} levels` : "every level"}`, () => {
    const bad = [];
    SB.LEVELS.forEach((def, i) => { const w = play(def, fn); if (!w.done) bad.push(`${i + 1} ${def.name} (home ${w.friends.filter((f) => f.state === "home").length}/${w.friends.length}, bumps ${w.bumps})`); });
    if (bad.length) console.log(`${name}: not cleared by the bot:`, bad.join("; "));
    assert.ok(bad.length <= most, bad.join("; "));
  });
}
