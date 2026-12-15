// The tap and drag control schemes can clear every level too: the pilot decides, and its decisions are turned
// into what a tap player (taps a point ahead, ~2 taps a second) or a drag player (a finger held out toward where
// to go) would send.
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
  // a tap player taps a point about two tiles ahead on the route, then re-taps every ~0.6 s
  const out = { ping: it.ping };
  if (it.ping) st.target = null;
  else if (w.t - st.last > 0.6) { st.last = w.t; st.target = { x: it.aim.x, y: it.wantY }; }
  if (st.target) out.steer = { tx: st.target.x, ty: st.target.y };
  return out;
};
const drag = (it, w) => {
  const b = w.bat;
  return { steer: { x: it.aim.x - b.x, y: it.wantY - b.y }, ping: it.ping };
};

for (const [name, fn, most] of [["tap", tap, 0], ["drag", drag, 0]]) {
  test(`${name} scheme clears ${most ? `at least ${20 - most} levels` : "every level"}`, () => {
    const bad = [];
    SB.LEVELS.forEach((def, i) => { const w = play(def, fn); if (!w.done) bad.push(`${i + 1} ${def.name} (home ${w.friends.filter((f) => f.state === "home").length}/${w.friends.length}, bumps ${w.bumps})`); });
    if (bad.length) console.log(`${name}: not cleared by the bot:`, bad.join("; "));
    assert.ok(bad.length <= most, bad.join("; "));
  });
}
