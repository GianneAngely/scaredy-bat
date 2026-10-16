const test = require("node:test");
const assert = require("node:assert");
require("../src/sim/world.js");
require("../src/sim/auto.js");
require("../src/levels/area1.js");
const { SB } = globalThis;
const DT = 1 / 60;

const run = (w, intent, secs) => { for (let i = 0; i < secs / DT && !w.done; i++) w.step(DT, intent()); };

test("every level parses", () => {
  for (const def of SB.LEVELS) {
    const L = SB.parseLevel(def);
    assert.ok(L.friends.length >= 1, def.name);
  }
});

test("pip falls to the floor and flapping lifts him", () => {
  const w = new SB.World(SB.LEVELS[0]);
  run(w, () => ({}), 3);
  const floorY = w.bat.y;
  assert.ok(floorY > SB.LEVELS[0].map.length * 48 * 0.7, "lands near floor");
  w.step(DT, { flap: true });
  run(w, () => ({}), 0.2);
  assert.ok(w.bat.y < floorY - 30, "flap rises");
});

test("pings are limited and reveal tiles", () => {
  const w = new SB.World(SB.LEVELS[0]);
  for (let i = 0; i < 10; i++) { w.step(DT, { ping: true }); run(w, () => ({}), 0.4); }
  assert.strictEqual(w.pingsLeft, 0);
  assert.strictEqual(w.pingsUsed, SB.LEVELS[0].pings);
  assert.ok(w.events.some((e) => e.type === "empty"));
  assert.ok(w.L.edges.some((i) => w.reveal(i) > 0), "walls remember the ping");
});

test("bump sends pip to checkpoint and the last friend back home", () => {
  const w = new SB.World(SB.LEVELS[0]);
  const f = w.friends[0];
  Object.assign(w.bat, { x: f.x - 30, y: f.y });
  w.step(DT, { ping: true });
  run(w, () => ({}), 0.5);
  assert.strictEqual(f.state, "line");
  const h = w.L.hazards[0];
  Object.assign(w.bat, { x: h.x, y: h.y + 20, vx: 0, vy: 0 });
  w.step(DT, {});
  assert.strictEqual(w.bumps, 1);
  assert.strictEqual(f.state, "lost");
  assert.strictEqual(f.x, f.ox);
  assert.deepStrictEqual([w.bat.x, w.bat.y], [w.checkpoint.x, w.checkpoint.y]);
});

test("test pilot clears every level with 3 stars", () => {
  for (const def of SB.LEVELS) {
    const w = new SB.World(def);
    const pilot = SB.autoPilot(w);
    run(w, pilot, 120);
    const f = w.friends.map((x) => `${x.id}:${x.state}@${Math.round(x.x / 48)},${Math.round(x.y / 48)}${x.stuck ? " stuck" : ""}`);
    assert.ok(w.done, `${def.name} not cleared; t=${w.t.toFixed(1)} bat ${Math.round(w.bat.x / 48)},${Math.round(w.bat.y / 48)} friends ${f}`);
    assert.strictEqual(w.stars, 3, `${def.name}: pings ${w.pingsUsed} bumps ${w.bumps}`);
  }
});
