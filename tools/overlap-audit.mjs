// Overlap audit (headless Chrome, muted): does any character's art run into solid art, and does any prop float or
// cross a wall?
//   play: the test pilot plays every cave (?auto), stepped by hand; on every frame Pip's and each visible friend's sprite (its real
//     alpha) is tested against the solid art: the rock with its ink outline, soft dirt, the mushroom bridges' caps
//     and the nest
//     (for whoever is drawn in front of it; inside the bowl, what the nest's front rim hides does not count). Glow
//     mushrooms and bridge stems are scenery (everyone passes in front of them, like the decor); secret walls are
//     not solid (Pip and friends may pass them before a ping shows them: that is the secret). Overlap is measured as
//     a depth: how far one sprite runs into the other (a thin graze along an edge counts as its thickness).
//   layout: every gem's base must sit in rock and its body must not run into rock, decor, webs, puddles, mushrooms,
//     bridges or another gem; bridge stems and glow mushrooms must stand on rock; the upper half of every standing prop
//     (glow mushrooms, decor shrooms and stalagmites) and a stem above its foot must not cross a wall; corner webs
//     only in a real corner (both straight edges in rock, no other rock across them); nothing floats (decor feet,
//     stalactites, spider threads, drips, web strands, puddles and the nest touch rock).
// node tools/overlap-audit.mjs <outdir> [levels "1-20"] [limit px of depth, default 3]
//   writes <outdir>/overlap-audit.txt and a close-up of each hit (exit 1 on any hit). Which walk frame shows where
//   varies from run to run, so run it a few times before calling a cave clean.
import { open, sleep } from "./cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";

const outDir = process.argv[2] || "report/overlap", outFile = `${outDir}/overlap-audit.txt`, [a, b] = (process.argv[3] || "1-20").split("-").map(Number), LIMIT = Number(process.argv[4] || 3), STAND = 11;
// (walkers stand ON the ledge: their feet reach over its ink line, up to STAND px into rock or a bridge's cap)
const over = `((h) => h.n > (/Moley|Ribbit|Tiny|Shelly/.test(h.who) && /^(rock|bridge cap)/.test(h.what) ? ${STAND} : ${LIMIT}))`, isOver = eval(over);
mkdirSync(outDir, { recursive: true });
const t = await open({ width: 1280, height: 720, dpr: 1 });
const P = "SB.game.scene.getScene('Play')";
// page-side helpers: alpha lookups for any texture (cached), sprite world -> texel, and the checks
const LIB = `(() => {
  if (window.OV) return;
  const cache = {};
  const alphaOf = (key, frame) => {
    const id = key + "|" + (frame || "");
    if (cache[id]) return cache[id];
    const s = SB.game.scene.getScene("Play"), tex = s.textures.get(key), fr = tex.get(frame), src = fr.source.image;
    const c = document.createElement("canvas"); c.width = fr.cutWidth; c.height = fr.cutHeight;
    const x = c.getContext("2d"); x.drawImage(src, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
    return (cache[id] = { w: c.width, h: c.height, d: x.getImageData(0, 0, c.width, c.height).data });
  };
  // a sampler for a game object: (wx, wy) -> alpha 0..255 at that world point (0 outside)
  const spriteA = (o) => {
    const A = alphaOf(o.texture.key, o.frame.name === "__BASE" ? undefined : o.frame.name), m = o.getWorldTransformMatrix(), p = { x: 0, y: 0 };
    const fw = o.frame.realWidth || o.frame.width, fh = o.frame.realHeight || o.frame.height;
    const sx = A.w / (o.width || fw), sy = A.h / (o.height || fh);
    return (wx, wy) => {
      m.applyInverse(wx, wy, p);
      let u = (p.x + o.displayOriginX) * sx, v = (p.y + o.displayOriginY) * sy;
      if (o.type === "TileSprite") { u = (((p.x + o.displayOriginX) / o.tileScaleX) % A.w + A.w) % A.w; v = (((p.y + o.displayOriginY) / o.tileScaleY) % A.h + A.h) % A.h; }
      if (o.flipX) u = A.w - u; if (o.flipY) v = A.h - v;
      u = Math.floor(u); v = Math.floor(v);
      return u < 0 || v < 0 || u >= A.w || v >= A.h ? 0 : A.d[(v * A.w + u) * 4 + 3];
    };
  };
  const boundsOf = (o) => { const r = o.getBounds(); return [r.x, r.y, r.right, r.bottom]; };
  let rockD = null;
  const rockA = () => {
    if (rockD) return rockD;
    const s = SB.game.scene.getScene("Play"), c = s.cave.rock, x = c.getContext("2d"), d = x.getImageData(0, 0, c.width, c.height).data, R = s.cave.res;
    return (rockD = (wx, wy) => { const u = Math.floor(wx * R), v = Math.floor(wy * R); return u < 0 || v < 0 || u >= c.width || v >= c.height ? 255 : d[(v * c.width + u) * 4 + 3]; });
  };
  // world px (step 1) inside both box ranges where f and g are both opaque; skip(wx, wy) excludes points
  // depth: how far one runs into the other = min(longest overlapping run along a row, along a column), so a long thin
  // graze along an edge counts as its thickness
  const both = (box, f, g, skip) => {
    let n = 0, at = null, row = 0;
    const x0 = Math.floor(box[0]), y0 = Math.floor(box[1]), cols = new Map();
    for (let y = y0; y < box[3]; y++) {
      let run = 0;
      for (let x = x0; x < box[2]; x++) {
        const hit = !(skip && skip(x, y)) && f(x, y) > 128 && g(x, y) > 128;
        if (hit) { n++; at = at || [x, y]; run++; row = Math.max(row, run); const c = cols.get(x) || [0, 0]; c[0] = c[1] === y - 1 ? c[0] + 1 : 1; c[1] = y; c[2] = Math.max(c[2] || 0, c[0]); cols.set(x, c); } else run = 0;
      }
    }
    let col = 0; for (const c of cols.values()) col = Math.max(col, c[2]);
    return { n, at, depth: Math.min(row, col) };
  };
  const inter = (p, q) => [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.min(p[2], q[2]), Math.min(p[3], q[3])];
  const ok = (r) => r[2] > r[0] && r[3] > r[1];
  window.OV = { spriteA, boundsOf, rockA, both, inter, ok, alphaOf };
})()`;
// one sample of the play check: returns hits [{who, what, n, at}]
const PLAY = `(() => {
  const s = ${P}, w = s.w, O = window.OV, out = [];
  const chars = [["Pip", s.bat], ...w.friends.map((f, i) => [f.name, s.friendS[i]]).filter(([, o]) => o.visible && o.alpha > 0.5)];
  const solids = [["rock", null], ...s.bridgeS.map((o, i) => ["bridge cap " + (i + 1), o]), ["nest", s.nestBack],
    ...[...s.dirtS.values()].filter((o) => o.visible && o.alpha > 0.5).map((o) => ["soft dirt", o])];
  const front = O.spriteA(s.nestFront), fb = O.boundsOf(s.nestFront);
  for (const [who, o] of chars) {
    const ob = O.boundsOf(o), fa = O.spriteA(o), inBowl = o.depth < s.nestFront.depth;
    // (in the bowl: what the front rim covers is hidden)
    const hidden = inBowl ? (x, y) => x >= fb[0] && x < fb[2] && y >= fb[1] && y < fb[3] && front(x, y) > 128 : null;
    for (const [what, so] of solids) {
      if (what === "nest" && inBowl) continue;
      const box = so ? O.inter(ob, O.boundsOf(so)) : ob;
      if (!O.ok(box)) continue;
      const r = O.both(box, fa, so ? O.spriteA(so) : O.rockA(), hidden);
      if (r.n) out.push({ who, what, n: r.depth, area: r.n, at: r.at });
    }
  }
  return out;
})()`;
// the layout check, once per cave
const LAYOUT = `(() => {
  const s = ${P}, w = s.w, O = window.OV, out = [], T = SB.C.T, rock = O.rockA();
  const props = [...s.bridgeS.map((o, i) => ["bridge cap " + (i + 1), o]), ...(s.stemS || []).map((o, i) => ["bridge stem " + (i + 1), o]), ...s.mush.map((o, i) => ["glow mushroom " + (i + 1), o]), ...(s.webS || []).map((o, i) => ["web strand " + (i + 1), o]), ...(s.puddleS || []).map((o, i) => ["puddle " + (i + 1), o])];
  // decor: an image sampler over its recorded box
  const decorA = (d) => { const A = O.alphaOf(d.k); return (x, y) => { let u = (x - d.x) / d.w * A.w, v = (y - d.y) / d.h * A.h; if (d.flip) u = A.w - u; u = Math.floor(u); v = Math.floor(v); return u < 0 || v < 0 || u >= A.w || v >= A.h ? 0 : A.d[(v * A.w + u) * 4 + 3]; }; };
  const decor = s.cave.decor.map((d, i) => [d.k.replace("d_", "") + " decor " + (i + 1), [d.x, d.y, d.x + d.w, d.y + d.h], decorA(d), d]);
  w.gems.forEach((g, i) => {
    const o = s.gemS[i], vis = o.visible; o.setVisible(true);
    const name = "gem " + (i + 1), n = [[0, -1], [1, 0], [0, 1], [-1, 0]][g.dir];
    // base in rock: 3 px behind the base, toward the rock
    if (rock(g.bx - n[0] * 3, g.by - n[1] * 3) < 128) out.push({ who: name, what: "base not on rock", n: 99, at: [g.bx, g.by] });
    // body (beyond its 10 px base band) never in rock
    const fa = O.spriteA(o), ob = O.boundsOf(o), band = (x, y) => (x - g.bx) * n[0] + (y - g.by) * n[1] < 10;
    const r = O.both(ob, fa, rock, band); if (r.n) out.push({ who: name, what: "rock", n: r.depth, at: r.at });
    for (const [what, p] of props) { const box = O.inter(ob, O.boundsOf(p)); if (O.ok(box)) { const q = O.both(box, fa, O.spriteA(p)); if (q.n) out.push({ who: name, what, n: q.depth, at: q.at }); } }
    for (const [what, db, da] of decor) { const box = O.inter(ob, db); if (O.ok(box)) { const q = O.both(box, fa, da); if (q.n) out.push({ who: name, what, n: q.depth, at: q.at }); } }
    w.gems.forEach((h, j) => { if (j > i) { const p = s.gemS[j], v2 = p.visible; p.setVisible(true); const box = O.inter(ob, O.boundsOf(p)); if (O.ok(box)) { const q = O.both(box, fa, O.spriteA(p)); if (q.n) out.push({ who: name, what: "gem " + (j + 1), n: q.depth, at: q.at }); } p.setVisible(v2); } });
    o.setVisible(vis);
  });
  // feet on rock, and nothing standing crosses a wall above its 8 px foot band
  const standing = [...(s.stemS || []).map((o, i) => ["bridge stem " + (i + 1), o]), ...s.mush.map((o, i) => ["glow mushroom " + (i + 1), o])];
  for (const [name, o] of standing) {
    const bb = O.boundsOf(o), foot = [(bb[0] + bb[2]) / 2, bb[3]];
    if (rock(foot[0], foot[1] + 2) < 128 && rock(foot[0], foot[1] - 3) < 128) out.push({ who: name, what: "foot not on rock", n: 99, at: foot });
    const low = name.startsWith("bridge") ? bb[3] - 24 : bb[1] + (bb[3] - bb[1]) * 0.5; // (a stem from its foot up; a mushroom's upper half)
    const r = O.both(bb, O.spriteA(o), rock, (x, y) => y > low); if (r.n) out.push({ who: name, what: "crosses a wall", n: r.depth, at: r.at });
  }
  for (const [name, db, da, d] of decor) {
    if (d.k === "d_cobweb" || d.k === "d_moss") continue; // (webs: below; moss lies on rock)
    // (a stalagmite's foot is behind the ledge's edge on purpose: everything from 26 px above the ground up must be clear)
    const r = O.both(db, da, rock, (x, y) => y > (d.k.startsWith("d_stal") ? d.foot[1] - 26 : db[1] + (db[3] - db[1]) * 0.5)); if (r.n) out.push({ who: name, what: "crosses a wall", n: r.depth, at: r.at });
  }
  // corner webs sit only where a ceiling meets a wall: the Flow web's two straight edges (its fullest top row and
  // right column, mirrored when flipped) hidden in rock all along, and no rock across its body more than 22 px from
  // them (the outline's bumps may hide the web near its edges). Exposed edge = world px of edge line in the open.
  {
    const A = O.alphaOf("d_cobweb"), cnt = (f, n) => Array.from({ length: n }, (_, i) => f(i));
    const rowN = cnt((v) => cnt((u) => A.d[(v * A.w + u) * 4 + 3] > 128 ? 1 : 0, A.w).reduce((p, q) => p + q, 0), Math.ceil(A.h * 0.1));
    const colN = cnt((k) => cnt((v) => A.d[(v * A.w + A.w - 1 - k) * 4 + 3] > 128 ? 1 : 0, A.h).reduce((p, q) => p + q, 0), Math.ceil(A.w * 0.1));
    const er = rowN.indexOf(Math.max(...rowN)), ec = A.w - 1 - colN.indexOf(Math.max(...colN));
    for (const [name, db, , d] of decor) {
      if (d.k !== "d_cobweb") continue;
      const kx = d.w / A.w, ky = d.h / A.h;
      let open = 0, across = 0, at = null, at2 = null;
      for (let y = Math.floor(db[1]); y < db[3]; y++) for (let x = Math.floor(db[0]); x < db[2]; x++) {
        let u = (x + 0.5 - d.x) / kx; if (d.flip) u = A.w - u;
        const v = (y + 0.5 - d.y) / ky, ui = Math.floor(u), vi = Math.floor(v);
        if (ui < 0 || vi < 0 || ui >= A.w || vi >= A.h || A.d[(vi * A.w + ui) * 4 + 3] <= 128) continue;
        const e = Math.min(Math.abs(v - er) * ky, Math.abs(u - ec) * kx), inRock = rock(x, y) >= 128;
        if (Math.abs(v - er) <= 4 || Math.abs(u - ec) <= 4) { if (!inRock) { open++; at = at || [x, y]; } }
        else if (e > 22 && inRock) { across++; at2 = at2 || [x, y]; }
      }
      if (open) out.push({ who: name, what: "edge in the open (not on rock)", n: open, at });
      if (across) out.push({ who: name, what: "rock across the web", n: across, at: at2 });
    }
  }
  // nothing floats: every prop that hangs or stands touches rock (a rock pixel within a few px of its anchor)
  const touch = (who, x, y0, y1, x1 = x) => { for (let y = Math.floor(y0); y <= y1; y++) for (let u = Math.floor(x); u <= x1; u++) if (rock(u, y) >= 128) return; out.push({ who, what: "not on rock", n: 99, at: [x, y0] }); };
  for (const [name, , , d] of decor) if (d.foot) touch(name, d.foot[0], d.foot[1] - 2, d.foot[1] + 6); // (floor decor: its foot)
  const bx = (o) => O.boundsOf(o);
  s.stalS.forEach((o, i) => { const b = bx(o); touch("stalactite " + (i + 1), (b[0] + b[2]) / 2, b[1] - 2, b[1] + 4); });
  w.spiders.forEach((sp, i) => touch("spider thread " + (i + 1), sp.x, sp.top - 8, sp.top - 2));
  s.dripS.forEach((o, i) => { const b = bx(o); touch("drip " + (i + 1), (b[0] + b[2]) / 2, b[1] - 4, b[1] + 4); });
  (s.webS || []).forEach((o, i) => { const b = bx(o); touch("web strand " + (i + 1), b[0], b[1], b[1] + 6, b[2]); }); // (its top, anywhere across)
  (s.puddleS || []).forEach((o, i) => { const b = bx(o); touch("puddle " + (i + 1), (b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[3] + 6); });
  { const b = bx(s.nestBack); touch("nest", (b[0] + b[2]) / 2, b[3] - 8, b[3] + 4); }
  return out;
})()`;
// a 240x180 close-up around a world point, if it is on screen (the run is paused on that frame)
const snap = async (name, x, y) => {
  const [sx, sy] = await t.ev(`(()=>{const c=${P}.cameras.main,k=c.zoom/SB.D;return [(${x}-c.worldView.x)*k,(${y}-c.worldView.y)*k]})()`);
  if (sx < 0 || sy < 0 || sx > 1280 || sy > 720) return;
  const cx = Math.max(0, Math.min(1280 - 240, sx - 120)), cy = Math.max(0, Math.min(720 - 180, sy - 90));
  const s = await t.send("Page.captureScreenshot", { format: "jpeg", quality: 85, clip: { x: cx, y: cy, width: 240, height: 180, scale: 1 } });
  writeFileSync(`${outDir}/${name}.jpg`, Buffer.from(s.result.data, "base64"));
};
const lines = [], worst = {};
let fails = 0, frames = 0;
try {
  await t.go(""); await t.clear(); await t.ev("SB.save.setSeen('intro'); SB.save.setSeen('tutorial')");
  for (let lv = a; lv <= b; lv++) {
    await t.go(`audit&auto&go&light&level=${lv - 1}`); await sleep(900);
    await t.ev(LIB);
    const lay = await t.ev(LAYOUT);
    for (const h of lay) if (h.n > (h.what.includes("not on rock") ? 0 : LIMIT)) { fails++; lines.push(`L${lv} layout: ${h.who} x ${h.what}: ${h.n} px at ${h.at.map(Math.round)}`); }
    const seen = {};
    // every frame is checked (sampling a running game missed overlaps that last a few frames); a batch stops early on a
    // new worst hit, so its close-up shows that very frame
    await t.ev("SB.game.loop.sleep(); window.__T = performance.now(); window.__N = 0; window.__MAX = {}; 0");
    for (let g = 0, done = false; !done && g < 2000; g++) {
      const b = await t.ev(`(() => { const s = ${P}, news = []; for (let k = 0; k < 30 && !s.w.done && !news.some(${over}); k++) {
        window.__T += 16.67; SB.game.step(window.__T, 16.67); window.__N++;
        for (const h of ${PLAY}) { const id = h.who + " x " + h.what; if (h.n > (window.__MAX[id] || 0)) { window.__MAX[id] = h.n; news.push(h); } }
      } return { done: s.w.done, news }; })()`);
      for (const h of b.news) {
        const k = `${h.who} x ${h.what}`; seen[k] = h;
        if (isOver(h)) await snap(`L${lv}-${k.replace(/ /g, "_")}`, h.at[0], h.at[1]);
      }
      done = b.done;
    }
    const n = await t.ev("window.__N"); frames += n;
    if (!(await t.ev(`${P}.w.done`))) { fails++; lines.push(`L${lv} play: the pilot did not finish`); }
    for (const [k, h] of Object.entries(seen)) {
      worst[k.replace(/ \d+$/, "")] = Math.max(worst[k.replace(/ \d+$/, "")] || 0, h.n);
      if (isOver(h)) { fails++; lines.push(`L${lv} play: ${k}: ${h.n} px at ${h.at.map(Math.round)}`); }
    }
    console.log(`L${lv}: layout ${lay.filter((h) => h.n > (h.what.includes("not on rock") ? 0 : LIMIT)).length} hits, play ${Object.values(seen).filter(isOver).length} hits (${n} frames, done ${await t.ev(`${P}.w.done`)})`);
  }
  lines.push("", "largest overlap seen per pair (px, limit " + LIMIT + "):", ...Object.entries(worst).sort((p, q) => q[1] - p[1]).map(([k, v]) => `  ${k}: ${v}`));
  if (t.errors.length) { fails++; lines.push("page errors: " + t.errors.join(" | ")); }
} finally { await t.close(); }
lines.unshift(`overlap audit, levels ${a}-${b}: ${fails} hits (${frames} frames checked)`);
writeFileSync(outFile, lines.join("\n") + "\n");
console.log(lines.slice(0, 40).join("\n"));
process.exit(fails ? 1 : 0);
