const test = require("node:test");
const assert = require("node:assert");
require("../src/sim/world.js");
require("../src/sim/auto.js");
for (let a = 1; a <= 4; a++) require(`../src/levels/area${a}.js`);
const { SB } = globalThis;
const DT = 1 / 60;

const run = (w, intent, secs) => { for (let i = 0; i < secs / DT && !w.done; i++) w.step(DT, intent()); };

test("every level parses", () => {
  for (const def of SB.LEVELS) {
    const L = SB.parseLevel(def);
    assert.ok(L.friends.length >= 1, def.name);
  }
});

test("pip always flies: he hovers in place with no input and steers in any direction", () => {
  const w = new SB.World(SB.LEVELS[0]);
  const y0 = w.bat.y;
  run(w, () => ({}), 3);
  assert.ok(Math.abs(w.bat.y - y0) < 1, "hovers, never falls");
  run(w, () => ({ steer: { x: 0, y: -100 } }), 0.3);
  assert.ok(w.bat.y < y0 - 30, "steers up");
  const x0 = w.bat.x;
  run(w, () => ({ steer: { x: 100, y: 0 } }), 0.3);
  assert.ok(w.bat.x > x0 + 30 && w.bat.face === 1, "steers right and faces right");
  run(w, () => ({ steer: { x: -100, y: 0 } }), 0.6);
  assert.strictEqual(w.bat.face, -1, "faces left when flying left");
});

test("the nest is solid for Pip: he settles into its bowl and never passes the straw", () => {
  const w = new SB.World(SB.LEVELS[0]), n = w.L.nest, C = SB.C;
  Object.assign(w.bat, { x: n.x, y: n.y - 120, vx: 0, vy: 0 });
  run(w, () => ({ steer: { x: 0, y: 100 } }), 2);
  assert.ok(Math.abs(w.bat.y + C.BAT_HH - (n.y - C.NEST_FLOOR)) < 1, `sits on the bowl's floor (y ${w.bat.y})`);
  run(w, () => ({ steer: { x: 100, y: 0 } }), 1);
  assert.ok(w.bat.x + C.BAT_HW <= n.x + C.NEST_BOWL + 0.5, `the straw rim keeps him in the bowl sideways (x ${w.bat.x})`);
  Object.assign(w.bat, { x: n.x + C.NEST_HW + 30, y: n.y - 20, vx: 0, vy: 0 });
  run(w, () => ({ steer: { x: -100, y: 0 } }), 1);
  assert.ok(w.bat.x - C.BAT_HW >= n.x + C.NEST_HW - 0.5, `and keeps him out from the side (x ${w.bat.x})`);
});

test("pings run out, ring again over time, and a lit mushroom refills them", () => {
  const w = new SB.World(SB.LEVELS[0]);
  for (let i = 0; i < 10; i++) { w.step(DT, { ping: true }); run(w, () => ({}), 0.5); }
  assert.ok(w.pingsUsed >= SB.LEVELS[0].pings, "used every bell");
  assert.ok(w.events.some((e) => e.type === "empty"), "empty event");
  assert.ok(w.L.edges.some((i) => w.reveal(i) > 0), "walls remember the ping");
  const left = w.pingsLeft;
  run(w, () => ({}), SB.C.RECHARGE + 0.1);
  assert.strictEqual(w.pingsLeft, left + 1, "a bell rings again");
  w.pingsLeft = 0;
  const m = w.mushrooms[0];
  if (m) { Object.assign(w.bat, { x: m.x, y: m.y - 30 }); w.step(DT, {}); assert.strictEqual(w.pingsLeft, w.pingsMax); }
});

test("a friend Pip never pinged does not join, even right next to him", () => {
  const w = new SB.World(SB.LEVELS[0]);
  const f = w.friends[0];
  for (let i = 0; i < 120; i++) { Object.assign(w.bat, { x: f.x - 20, y: f.y, vx: 0, vy: 0 }); w.step(DT, {}); }
  assert.strictEqual(f.state, "lost");
  assert.ok(w.events.some((e) => e.type === "sniff"), "it sniffles as a hint");
  w.step(DT, { ping: true });
  run(w, () => ({}), 0.5);
  assert.strictEqual(f.state, "line");
});

test("gems hide until a ping reaches them; then Pip can pick them up", () => {
  const w = new SB.World(SB.LEVELS[0]);
  const g = w.gems[0];
  assert.ok(g, "level 1 has gems");
  Object.assign(w.bat, { x: g.x, y: g.y, vx: 0, vy: 0, invuln: 9 }); w.step(DT, {});
  assert.ok(!g.got, "unseen gem is not collected");
  w.step(DT, { ping: true }); run(w, () => ({}), 0.4);
  Object.assign(w.bat, { x: g.x, y: g.y, vx: 0, vy: 0 }); w.step(DT, {});
  assert.ok(g.got, "seen gem collected");
});

test("bump sends pip to checkpoint and the last friend back home", () => {
  const w = new SB.World(SB.LEVELS[0]);
  const f = w.friends[0];
  Object.assign(w.bat, { x: f.x - 30, y: f.y });
  w.step(DT, { ping: true });
  run(w, () => ({}), 0.5);
  assert.strictEqual(f.state, "line");
  const h = w.stal[0];
  Object.assign(w.bat, { x: h.x, y: h.y0 + 20, vx: 0, vy: 0 });
  w.step(DT, {});
  assert.strictEqual(w.bumps, 1);
  assert.strictEqual(f.state, "lost");
  assert.strictEqual(f.x, f.ox);
  assert.deepStrictEqual([w.bat.x, w.bat.y], [w.checkpoint.x, w.checkpoint.y]);
});

test("20 levels in 4 areas", () => {
  assert.strictEqual(SB.LEVELS.length, 20);
  assert.deepStrictEqual(SB.LEVELS.map((l) => l.area), [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3]);
});

SB.LEVELS.forEach((def, i) => test(`pilot clears level ${i + 1} "${def.name}" with 3 stars`, () => {
  const w = new SB.World(def);
  run(w, SB.autoPilot(w), 180);
  const f = w.friends.map((x) => `${x.kind}:${x.state}@${Math.round(x.x / 48)},${Math.round(x.y / 48)}${x.stuck ? " stuck" : ""}`);
  assert.ok(w.done, `not cleared; t=${w.t.toFixed(1)} bat ${Math.round(w.bat.x / 48)},${Math.round(w.bat.y / 48)} friends ${f}`);
  assert.strictEqual(w.stars, 3, `pings ${w.pingsUsed}/${def.target} bumps ${w.bumps}`);
}));

// the core rule: the dark hides the friends, so a pilot that never pings cannot finish any level
SB.LEVELS.forEach((def, i) => test(`level ${i + 1} cannot be cleared without pinging`, () => {
  const w = new SB.World(def);
  run(w, SB.autoPilot(w, { noPing: true, skipGems: true }), 120);
  assert.ok(!w.done, "cleared with zero pings");
  assert.strictEqual(w.pingsUsed, 0);
}));

test("every level has 3 gems, and at least 8 levels hide one behind a secret wall", () => {
  for (const def of SB.LEVELS) assert.strictEqual(SB.parseLevel(def).gems.length, 3, def.name);
  assert.ok(SB.LEVELS.filter((d) => SB.parseLevel(d).secrets.length).length >= 8);
});

test("the last friend home does not freeze a ping: it rolls out and fades, and nothing counts any more", () => {
  const w = new SB.World(SB.LEVELS[19]), n = w.L.nest;
  Object.assign(w.bat, { x: n.x, y: n.y - 150 });
  w.friends.forEach((f, i) => Object.assign(f, { found: true, state: "line", joined: i, x: n.x, y: n.y - SB.C.F_HH }));
  w.step(DT, { ping: true });
  assert.ok(w.done && w.pings.length === 1, "cleared while the ping is out");
  const r0 = w.pingRadius(w.pings[0]), stars = w.stars, s = w.spiders[0];
  for (let i = 0; i < 20; i++) w.step(DT, { ping: true });
  w.douse();
  assert.ok(w.pings.length === 1 && w.t - w.pings[0].t0 < 0.5 && w.pingRadius(w.pings[0]) > r0 + 200, "the ring grows, and no new ping starts");
  for (let i = 0; i < 120; i++) { Object.assign(w.bat, { x: s.x, y: s.y }); w.step(DT, {}); }
  assert.strictEqual(w.pings.length, 0, "and is gone after its time");
  assert.deepStrictEqual([w.bumps, w.stars, w.line().length], [0, stars, 0], "a spider does not bump him any more");
});
