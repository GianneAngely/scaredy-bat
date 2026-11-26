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

// tuning: the pilot knows the map, a player does not, so the star goal leaves room above the pilot's count
// and every level has at least two spare pings beyond the goal
test("ping goals leave room for a player who does not know the map", () => {
  for (const def of SB.LEVELS) {
    const w = new SB.World(def);
    run(w, SB.autoPilot(w), 180);
    assert.ok(def.target >= w.pingsUsed + 1, `${def.name}: goal ${def.target}, pilot ${w.pingsUsed}`);
    assert.ok(def.pings >= def.target + 2, `${def.name}: ${def.pings} pings, goal ${def.target}`);
  }
});
