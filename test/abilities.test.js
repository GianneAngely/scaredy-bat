// Friend abilities on tiny hand-made maps: the friend with the ability gets through, the others wait.
const test = require("node:test");
const assert = require("node:assert");
require("../src/sim/world.js");
for (let a = 1; a <= 4; a++) require(`../src/levels/area${a}.js`);
const { SB } = globalThis;
const DT = 1 / 60, T = SB.C.T;

// Pip hovers at column `to` (fixed, invulnerable); friend 1 starts in line and walks after him for `secs`
function walkTo(kind, map, to, secs = 8) {
  const w = new SB.World({ name: "t", pings: 3, target: 3, friends: { 1: kind }, map });
  const f = w.friends[0];
  f.found = true; f.state = "line"; f.joined = 0;
  for (let i = 0; i < secs / DT; i++) {
    Object.assign(w.bat, { x: (to + 0.5) * T, y: 2.5 * T, vx: 0, vy: 0, invuln: 1 });
    w.trail = [{ x: w.bat.x, y: w.bat.y }];
    w.step(DT, {});
  }
  return { w, f, col: Math.floor(f.x / T) };
}

const DIRT = [
  "##############",
  "#..P.........#",
  "#............#",
  "#.......#....#",
  "#.......x....#",
  "#.N.....x..1.#",
  "##############",
];
test("Moley digs through soft dirt; Ribbit waits at it", () => {
  const m = walkTo("moley", DIRT, 3);
  assert.ok(m.col < 8, `moley at ${m.col}`);
  assert.ok(m.w.solid.every((v) => v !== 2), "dirt dug");
  const r = walkTo("ribbit", DIRT, 3);
  assert.ok(r.col > 8, `ribbit at ${r.col}`);
  assert.strictEqual(r.f.wait, "wall");
});

const GAP = [
  "##############",
  "#..P.........#",
  "#............#",
  "#............#",
  "#............#",
  "#.N.......1..#",
  "######~~######",
  "######..######",
  "######..######",
  "##############",
];
test("Ribbit hops a gap; Moley waits at its edge", () => {
  const r = walkTo("ribbit", GAP, 3);
  assert.ok(r.col < 6 && r.f.y < 6 * T, `ribbit at ${r.col},${(r.f.y / T).toFixed(1)}`);
  const m = walkTo("moley", GAP, 3);
  assert.ok(m.col >= 8 && m.f.y < 6 * T, `moley at ${m.col}`);
  assert.strictEqual(m.f.wait, "gap");
});

test("a woken mushroom bridge lets every walker cross", () => {
  const map = GAP.map((r) => r.replace("~~", "=="));
  const w = new SB.World({ name: "t", pings: 3, target: 3, friends: { 1: "moley" }, map });
  assert.strictEqual(w.bridges.length, 1);
  w.step(DT, { ping: true });
  for (let i = 0; i < 30; i++) w.step(DT, {});
  assert.ok(w.bridges[0].lit, "ping wakes the bridge");
  const m = walkTo("moley", map, 3);
  m.w.bridges[0].lit = true;
  // fresh run with the bridge already awake
  const w2 = new SB.World({ name: "t", pings: 3, target: 3, friends: { 1: "moley" }, map });
  w2.bridges[0].lit = true;
  const f = w2.friends[0]; f.found = true; f.state = "line"; f.joined = 0;
  for (let i = 0; i < 8 / DT; i++) { Object.assign(w2.bat, { x: 3.5 * T, y: 2.5 * T, vx: 0, vy: 0, invuln: 1 }); w2.trail = [{ x: w2.bat.x, y: w2.bat.y }]; w2.step(DT, {}); }
  assert.ok(f.x < 6 * T && f.y < 6 * T, `moley crossed: ${(f.x / T).toFixed(1)}`);
});

const WET = [
  "##############",
  "#..P.........#",
  "#............#",
  "#............#",
  "#............#",
  "#.N....ww.1..#",
  "##############",
];
test("Shelly slides through a wet puddle; Tiny is spooked and waits", () => {
  const s = walkTo("shelly", WET, 3);
  assert.ok(s.col < 7, `shelly at ${s.col}`);
  const t = walkTo("tiny", WET, 3);
  assert.ok(t.col >= 9, `tiny at ${t.col}`);
  assert.strictEqual(t.f.wait, "wet");
});

const PIT = [
  "##############",
  "#..P.........#",
  "#............#",
  "#............#",
  "#.N...|......#",
  "######|..1..##",
  "######|.....##",
  "##############",
];
test("Tiny climbs a web strand out of a pit; Shelly stays stuck", () => {
  const t = walkTo("tiny", PIT, 3);
  assert.ok(t.col < 6 && t.f.y < 5 * T, `tiny at ${t.col},${(t.f.y / T).toFixed(1)}`);
  const s = walkTo("shelly", PIT, 3);
  assert.ok(s.f.y > 5 * T && s.col >= 6, `shelly at ${s.col},${(s.f.y / T).toFixed(1)}`);
});

test("Dusty in the line makes Pip's light bigger", () => {
  const def = SB.LEVELS.find((l) => Object.values(l.friends).includes("dusty"));
  const w = new SB.World(def);
  const r0 = w.lights().at(-1).r;
  const d = w.friends.find((f) => f.kind === "dusty");
  d.found = true; d.state = "line"; d.joined = 0;
  assert.ok(w.lights().at(-1).r >= r0 + SB.C.MOTH_LIGHT, "bigger light");
});

test("every ability is used by at least one level", () => {
  const maps = SB.LEVELS.map((l) => l.map.join(""));
  for (const ch of ["x", "w", "|", "~", "="]) assert.ok(maps.some((m) => m.includes(ch)), ch);
});
