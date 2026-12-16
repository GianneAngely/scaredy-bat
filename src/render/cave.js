// The cave texture for a level, composed from Flow-made pieces (see SB.drawCave below).
// SB.AREA_PAL only holds the colour each area's back wall is washed with.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  SB.AREA_PAL = [
    // Home Burrow: dusky plum-brown, green moss, coral stalagmites, blue crystals
    { air: "#4a3f52", airLight: "#5a4d63", airDeep: "#3d3345", rock: "#5e4f58", rockTop: "#76656e", moss: "#6cbf4a", accent: "#f0705a", crystal: "#6fb8f0" },
    // Dripping Hall: blue-greens, teal everywhere
    { air: "#2d4553", airLight: "#3a5a69", airDeep: "#253a47", rock: "#3f5a63", rockTop: "#56737d", moss: "#4fcf9f", accent: "#3fc5b2", crystal: "#8fd8ff", drips: true },
    // Spider Garden: lilac and moss, pink accents, webs
    { air: "#3f3654", airLight: "#4f4568", airDeep: "#342c47", rock: "#554a6b", rockTop: "#6c6186", moss: "#8ccf5a", accent: "#ff6fb5", crystal: "#c9a6ef", webs: true },
    // Windy Chimney: night blues, gold accents, the sky peeks in
    { air: "#283458", airLight: "#34426d", airDeep: "#212b4a", rock: "#4b5278", rockTop: "#626a94", moss: "#7cc86a", accent: "#f6c445", crystal: "#9fd8e8", stars: true },
  ];

  // Flow-made cave: the area's back wall and rock (repeating tiles laid from whole Flow stones by tools/rock-tile.py,
  // so every edge is a stone's own ink line), the rock cut to the level's shape with a dark ink rim, and Flow-made decor sprites (moss,
  // stalagmites, mushrooms, cobwebs) set along floors and corners. Decor is toned down toward the rock colour so it
  // never reads as a hazard (hazards keep their bright colours and a pink glow). Blue crystals are not decor: they
  // are the gems. Also makes `${key}_dirt` (soft dirt, quilted brown soil with frames "d<i>" per tile) and
  // `${key}_s<k>` (each secret wall drawn as rock, faded out in Play once a ping finds it).
  // HD: everything is drawn at SB.caveRes(L) pixels per world pixel (up to 2, so ink outlines stay sharp on a
  // 2x screen at the game's zoom) and the cave is cut into chunks of at most 2048 px, which every phone GPU takes.
  // Returns { res, chunks: [{ key, x, y }] } (x, y in world px); every texture here is shown at scale 1 / res.
  SB.caveRes = (L) => Math.min(2, Math.sqrt(12e6 / (L.w * L.h * SB.C.T * SB.C.T))); // canvas area stays under 12 Mpx (iOS limit 16.7)
  SB.drawCave = function (scene, key, L, seed = 1, area = 0) {
    const { rng, canvas: texCanvas, blob } = SB.art;
    const T = SB.C.T, W = L.w * T, H = L.h * T, img = (k) => scene.textures.get(k).getSourceImage(), RES = SB.caveRes(L);
    // a Phaser canvas texture of w x h world px, drawn at RES
    const canvas = (sc, k, w, h) => { const o = texCanvas(sc, k, Math.ceil(w * RES), Math.ceil(h * RES)); o.ctx.setTransform(RES, 0, 0, RES, 0, 0); return o; };
    // copy a whole full-resolution canvas onto ctx at world offset (dx, dy), whatever ctx's transform
    const blit = (c, src, dx = 0, dy = 0) => { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(src, Math.round(dx * RES), Math.round(dy * RES)); c.restore(); };
    const main = document.createElement("canvas"); main.width = Math.ceil(W * RES); main.height = Math.ceil(H * RES);
    const ctx = main.getContext("2d"); ctx.setTransform(RES, 0, 0, RES, 0, 0);
    const fake = new Set(L.fake);
    const solid = (c, r) => c < 0 || r < 0 || c >= L.w || r >= L.h || L.solid[r * L.w + c] === 1;
    // fill the canvas with a repeating tile drawn tw world px wide, from a different spot in each cave
    const tile = (c2, im, tw, sd) => {
      const pr = rng(sd), dx = pr() * tw, dy = pr() * tw, k = tw / im.width;
      c2.save(); c2.translate(-dx, -dy); c2.scale(k, k);
      c2.fillStyle = c2.createPattern(im, "repeat"); c2.fillRect(dx / k, dy / k, W / k, H / k); c2.restore();
    };
    // soft dirt: overlapping soft-edged patches cut from random spots of the (plain brown) soil, laid on a jittered
    // grid in random order. tw: how wide the whole texture image is drawn; size: patch size in px.
    const quiltBox = (c2, im, tw, size, sd, X0, Y0, BW, BH) => {
      const k = tw / im.width, P = Math.round(size), S = P * 0.55, pr = rng(sd);
      const PR = Math.ceil(P * RES), patch = document.createElement("canvas"); patch.width = patch.height = PR; // P world px at RES
      const pc = patch.getContext("2d");
      const spots = [];
      for (let y = Y0 - S / 2; y < Y0 + BH + S; y += S) for (let x = X0 - S / 2; x < X0 + BW + S; x += S) spots.push([x + (pr() - 0.5) * S * 0.1, y + (pr() - 0.5) * S * 0.1, pr()]);
      spots.sort((a, b) => a[2] - b[2]);
      for (const [x, y] of spots) {
        const sx = pr() * Math.max(1, im.width - P / k), sy = pr() * Math.max(1, im.height - P / k);
        pc.globalCompositeOperation = "source-over"; pc.clearRect(0, 0, PR, PR);
        pc.drawImage(im, sx, sy, P / k, P / k, 0, 0, PR, PR);
        const g = pc.createRadialGradient(PR / 2, PR / 2, PR * 0.46, PR / 2, PR / 2, PR / 2);
        g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
        pc.globalCompositeOperation = "destination-in"; pc.fillStyle = g; pc.fillRect(0, 0, PR, PR);
        c2.drawImage(patch, x - P / 2, y - P / 2, P, P);
      }
    };
    const layer = () => { const c = document.createElement("canvas"); c.width = main.width; c.height = main.height; const x = c.getContext("2d"); x.setTransform(RES, 0, 0, RES, 0, 0); return x; };
    // back wall
    tile(ctx, SB.tiles[`wall_${area}`], 1440, seed * 17 + area);
    // push the back wall back: a wash of the area's air colour, so the rock in front reads clearly
    ctx.globalAlpha = 0.72; ctx.fillStyle = SB.AREA_PAL[area].airDeep; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    // rock mask from wobbly blobs per rock tile (inner tiles filled square so there are no pinholes)
    const mask = (grow, is = solid, wide = W, high = H, ox = 0, oy = 0) => {
      const m = document.createElement("canvas"); m.width = Math.ceil(wide * RES); m.height = Math.ceil(high * RES);
      const mc = m.getContext("2d");
      mc.setTransform(RES, 0, 0, RES, -ox * RES, -oy * RES);
      maskInto(mc, grow, is);
      return m;
    };
    // each tile's blob is seeded by its position, so two masks agree wherever they share a tile
    const maskInto = (m, grow, is) => {
      m.fillStyle = "#000";
      for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
        if (!is(c, r)) continue;
        const rand = rng(seed * 7919 + r * 1009 + c * 13);
        let inner = true;
        for (let dr = -1; dr <= 1 && inner; dr++) for (let dc = -1; dc <= 1; dc++) if (!is(c + dc, r + dr)) { inner = false; break; }
        if (inner) { m.fillRect(c * T - 2, r * T - 2, T + 4, T + 4); continue; }
        blob(m, (c + 0.5) * T + (rand() - 0.5) * 6, (r + 0.5) * T + (rand() - 0.5) * 6, T * 0.74 + grow, rand, 8, 0.16);
        m.fill();
      }
      // where four rock tiles meet the round blobs can leave a speck of ink showing inside a two-tile ledge
      if (!grow) for (let r = 1; r < L.h; r++) for (let c = 1; c < L.w; c++) if (is(c, r) && is(c - 1, r) && is(c, r - 1) && is(c - 1, r - 1)) m.fillRect(c * T - 14, r * T - 14, 28, 28);
    };
    // a rock-like piece over the tiles where is(c, r) on its own texture: ink rim + quilted texture
    const piece = (k, is, cells, tw, sd) => {
      const cs = cells.map((i) => [i % L.w, Math.floor(i / L.w)]);
      const ox = Math.min(...cs.map(([c]) => c)) * T - T, oy = Math.min(...cs.map(([, r]) => r)) * T - T;
      const pw = (Math.max(...cs.map(([c]) => c)) + 2) * T - ox, ph = (Math.max(...cs.map(([, r]) => r)) + 2) * T - oy;
      const out = canvas(scene, k, pw, ph);
      const rim = document.createElement("canvas"); rim.width = out.tex.width; rim.height = out.tex.height;
      const rc = rim.getContext("2d");
      rc.drawImage(mask(6, is, pw, ph, ox, oy), 0, 0);
      rc.globalCompositeOperation = "source-in"; rc.fillStyle = "#17121c"; rc.fillRect(0, 0, rim.width, rim.height);
      blit(out.ctx, rim);
      const tx = document.createElement("canvas"); tx.width = rim.width; tx.height = rim.height;
      const tc = tx.getContext("2d");
      tc.setTransform(RES, 0, 0, RES, -ox * RES, -oy * RES);
      quiltBox(tc, tw.im, tw.w, 4 * T, sd, ox, oy, pw, ph);
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.globalCompositeOperation = "destination-in";
      tc.drawImage(mask(0, is, pw, ph, ox, oy), 0, 0);
      blit(out.ctx, tx);
      out.tex.customData = { ox, oy };
      return out;
    };
    const bgCopy = layer(); blit(bgCopy, main);
    const rockTex = layer();
    tile(rockTex, SB.tiles[`rock_${area}`], 1024, seed * 131 + area);
    const stone = (is) => {
      const out = layer();
      blit(out, mask(6, is));
      out.globalCompositeOperation = "source-in"; out.fillStyle = "#17121c"; out.fillRect(0, 0, W, H);
      const rock = layer(); blit(rock, rockTex.canvas);
      rock.globalCompositeOperation = "destination-in"; blit(rock, mask(0, is));
      out.globalCompositeOperation = "source-over"; blit(out, rock.canvas);
      return out.canvas;
    };
    const stoneC = stone(solid); // (kept: corner webs are cut by it, so they tuck under the rock)
    blit(ctx, stoneC);
    // secret walls: the same cave with the secret tiles drawn as rock, cut out around each secret, laid over the
    // open air the cave shows there (Play fades it out once a ping finds it)
    if (L.secrets.length) {
      const full = layer(); blit(full, bgCopy.canvas); blit(full, stone((c, r) => solid(c, r) || fake.has(r * L.w + c)));
      L.secrets.forEach((sec, k) => {
        const cs = sec.cells.map((i) => [i % L.w, Math.floor(i / L.w)]);
        const ox = Math.min(...cs.map(([c]) => c)) * T - T, oy = Math.min(...cs.map(([, r]) => r)) * T - T;
        const pw = (Math.max(...cs.map(([c]) => c)) + 2) * T - ox, ph = (Math.max(...cs.map(([, r]) => r)) + 2) * T - oy;
        const out = canvas(scene, `${key}_s${k}`, pw, ph), set = new Set(sec.cells);
        blit(out.ctx, mask(14, (c, r) => set.has(r * L.w + c), pw, ph, ox, oy));
        out.ctx.globalCompositeOperation = "source-in";
        blit(out.ctx, full.canvas, -ox, -oy);
        out.tex.customData = { ox, oy };
        out.tex.refresh();
      });
    }
    // soft dirt: the Flow soil texture quilted like the rock, one frame per tile so dug tiles can vanish
    if (L.dirt.length) {
      const dset = new Set(L.dirt), soil = img("dirt");
      const crop = document.createElement("canvas"); crop.width = soil.width * 0.7; crop.height = soil.height * 0.7;
      crop.getContext("2d").drawImage(soil, -soil.width * 0.15, -soil.height * 0.15);
      const d = piece(`${key}_dirt`, (c, r) => dset.has(r * L.w + c), L.dirt, { im: crop, w: 3 * T }, seed * 71);
      const { ox, oy } = d.tex.customData;
      for (const i of L.dirt) d.tex.add(`d${i}`, 0, Math.round(((i % L.w) * T - ox - 20) * RES), Math.round((Math.floor(i / L.w) * T - oy - 20) * RES), Math.round((T + 40) * RES), Math.round((T + 40) * RES));
      d.tex.refresh();
    }

    // the rock with its ink outline as a 2 px grid, so sprites can keep out of it (Play.nudge); ?audit also keeps the
    // full-size mask for tools/overlap-audit.mjs
    const grid = (grow) => {
      const lo = document.createElement("canvas"); lo.width = Math.ceil(W / 2); lo.height = Math.ceil(H / 2);
      const lc = lo.getContext("2d"); lc.setTransform(0.5, 0, 0, 0.5, 0, 0); maskInto(lc, grow, solid);
      const px = lc.getImageData(0, 0, lo.width, lo.height).data, d = new Uint8Array(lo.width * lo.height);
      for (let i = 0; i < d.length; i++) d[i] = px[i * 4 + 3] > 128 ? 1 : 0;
      return { w: lo.width, h: lo.height, d, at: (x, y) => { const u = Math.floor(x / 2), v = Math.floor(y / 2); return u < 0 || v < 0 || u >= lo.width || v >= lo.height || d[v * lo.width + u] === 1; } };
    };
    const art = grid(9), artAt = art.at, inkAt = grid(6).at; // (the ink outline + 3 px to spare; the ink outline itself)
    // where the drawn ground (the ink outline's top) is above a floor tile's edge y at x (the outline bulges up to
    // ~24 px above it)
    const ground = (x, y) => { let g = y; while (g > y - 30 && inkAt(x, g - 1)) g -= 2; return g; };
    // decor, kept away from gameplay things
    const busy = new Set(), mark = (x, y, w = 1) => { for (let dc = -w; dc <= w; dc++) busy.add(`${Math.floor(x / T) + dc},${Math.floor(y / T)}`); };
    mark(L.nest.x, L.nest.y - 1, 2); mark(L.start.x, L.start.y);
    L.mushrooms.forEach((m) => mark(m.x, m.y - 1));
    L.friends.forEach((f) => mark(f.x, f.y));
    L.stal.forEach((s) => mark(s.x, s.y0 + 1));
    L.drips.forEach((d) => mark(d.x, d.y0 + 1));
    for (let i = 0; i < L.mark.length; i++) if (L.mark[i]) { const c = i % L.w, r = Math.floor(i / L.w); busy.add(`${c},${r}`); busy.add(`${c},${r - 1}`); busy.add(`${c - 1},${r}`); busy.add(`${c + 1},${r}`); }
    L.dirt.forEach((i) => { const c = i % L.w, r = Math.floor(i / L.w); busy.add(`${c},${r - 1}`); busy.add(`${c - 1},${r}`); busy.add(`${c + 1},${r}`); });
    // decor is calmer than hazards: less saturated, a little darker
    const decor = []; // (where each decor sprite went: tools/overlap-audit.mjs checks them)
    // would a standing decor's upper half run into rock (a wall beside it, a low ceiling)? (sampled on a 24x24 grid)
    const N = 24, crosses = (k, x, y, ax, ay, flip, kk) => {
      const im = img(k), a = SB.ART[k], s = (a.h ? a.h / im.height : a.w / im.width) * kk, w = im.width * s, h = im.height * s;
      const c = document.createElement("canvas"); c.width = c.height = N; const cx = c.getContext("2d"); cx.drawImage(im, 0, 0, N, N);
      const d = cx.getImageData(0, 0, N, N).data, x0 = x - (flip ? 1 - ax : ax) * w, y0 = y - ay * h;
      for (let v = 0; v < N * 0.55; v++) for (let u = 0; u < N; u++) if (d[(v * N + u) * 4 + 3] > 128 && artAt(x0 + ((flip ? N - 1 - u : u) + 0.5) * w / N, y0 + (v + 0.5) * h / N)) return true;
      return false;
    };
    const put = (k, x, y, ax, ay, flip, kk = 1) => {
      if (k !== "d_moss" && crosses(k, x, y, ax, ay, flip, kk)) return;
      const im = img(k), a = SB.ART[k], s = (a.h ? a.h / im.height : a.w / im.width) * kk;
      decor.push({ k, x: x - (flip ? 1 - ax : ax) * im.width * s, y: y - ay * im.height * s, w: im.width * s, h: im.height * s, flip, foot: [x, y] });
      ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
      ctx.filter = k === "d_stalagmite" ? "saturate(0.15) brightness(0.72)" : k === "d_moss" ? "saturate(0.55) brightness(0.85)" : "saturate(0.7) brightness(0.9)";
      ctx.drawImage(im, -im.width * s * ax, -im.height * s * ay, im.width * s, im.height * s); ctx.restore();
    };
    // corner cobwebs: the Flow web's two straight edges run along its top row and right column (~9 and ~250 of
    // 261 x 259) and meet top right. A web only sits in a real corner: both edges tucked under the rock's ink outline
    // all along (the web is drawn under the rock), its corner pushed out of the drawn corner as far as that allows,
    // most of it showing and no other rock across it. side: +1 the wall is on the right (as drawn), -1 on the left
    // (mirrored). Returns the corner point or null.
    const webFit = (c, r, side, w) => {
      const im = img("d_cobweb"), k = w / im.width, len = 243 * k, X0 = side > 0 ? (c + 1) * T : c * T, Y0 = r * T;
      const fits = (dx, dy) => {
        const X = X0 - side * dx, Y = Y0 + dy;
        for (let t = 0; t <= len; t += 2) if (!inkAt(X - side * t, Y + 3) || !inkAt(X - side * 3, Y + t)) return false;
        return true;
      };
      let dx = -8, dy = -8;
      if (!fits(dx, dy)) return null;
      for (let i = 0; i < 3; i++) { while (dy < 30 && fits(dx, dy + 1)) dy++; while (dx < 30 && fits(dx + 1, dy)) dx++; }
      const X = X0 - side * dx, Y = Y0 + dy, cv = document.createElement("canvas"); cv.width = Math.ceil(w); cv.height = Math.ceil(im.height * k);
      const cx = cv.getContext("2d"); cx.drawImage(im, 0, 0, cv.width, cv.height);
      const d = cx.getImageData(0, 0, cv.width, cv.height).data, x0 = X - (side > 0 ? 250 : im.width - 250) * k, y0 = Y - 9 * k;
      let body = 0, shown = 0;
      for (let v = 0; v < cv.height; v++) for (let u = 0; u < cv.width; u++) {
        if (d[(v * cv.width + u) * 4 + 3] < 128) continue;
        const x = x0 + (side > 0 ? u : cv.width - 1 - u) + 0.5, y = y0 + v + 0.5, e = Math.min(y - Y, side * (X - x));
        if (e < 5) continue; // (the edges)
        body++;
        if (!inkAt(x, y)) shown++; else if (e > 22) return null; // (rock across the web, not just the outline's bumps)
      }
      return shown > body * 0.6 ? { X, Y, x0, y0, w, h: cv.height } : null;
    };
    const putWeb = (p, side) => {
      const im = img("d_cobweb"), o = document.createElement("canvas"); o.width = Math.ceil(p.w * RES); o.height = Math.ceil(p.h * RES);
      const oc = o.getContext("2d"), x0 = Math.round(p.x0 * RES), y0 = Math.round(p.y0 * RES);
      decor.push({ k: "d_cobweb", x: x0 / RES, y: y0 / RES, w: o.width / RES, h: o.height / RES, flip: side < 0, corner: [p.X, p.Y] });
      oc.filter = "saturate(0.7) brightness(0.9)";
      if (side < 0) { oc.translate(o.width, 0); oc.scale(-1, 1); }
      oc.drawImage(im, 0, 0, o.width, o.height);
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.filter = "none"; oc.globalCompositeOperation = "destination-out";
      oc.drawImage(stoneC, -x0, -y0); // (the rock in front)
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(o, x0, y0); ctx.restore();
    };
    const rand = rng(seed * 31 + 7), webs = area === 2 ? 0.8 : 0.25;
    L.gems.forEach((g) => { for (let dr = -1; dr <= 1; dr++) mark(g.x, g.y + dr * T, 1); }); L.secrets.forEach((sec) => sec.cells.forEach((i) => busy.add(`${i % L.w},${Math.floor(i / L.w) - 1}`)));
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      // floor: the rock tile below is solid, this one is air
      if (solid(c, r) && !solid(c, r - 1) && !busy.has(`${c},${r - 1}`)) {
        const x = (c + 0.5) * T + (rand() - 0.5) * 14, y = ground(x, r * T) + 5, k = rand(), fl = rand() < 0.5, sz = 0.8 + rand() * 0.4; // (feet on the drawn ground)
        if (Math.abs(ground(x - 12, r * T) + 5 - y) > 10 || Math.abs(ground(x + 12, r * T) + 5 - y) > 10) { /* a steep shoulder: it would hang off it */ }
        else if (k < 0.1) put("d_stalagmite", x, y, 0.5, 0.94, fl, sz);
        else if (k < 0.2) put("d_shroom", x, y, 0.5, 0.92, fl, sz);
        else if (k < 0.56) put("d_moss", x, y, 0.5, 0.7, fl, sz);
        rand(); rand();
      }
      // corner cobwebs where a ceiling meets a wall
      if (c > 0 && c < L.w - 1 && !solid(c, r) && solid(c, r - 1)) {
        const side = solid(c - 1, r) ? -1 : solid(c + 1, r) ? 1 : 0;
        if (side && !busy.has(`${c},${r}`) && rand() < webs) {
          const sz = 0.8 + rand() * 0.5; // (the same draws as before, so the rest of the decor stays where it was)
          for (const f of [1, 0.8, 0.65]) {
            if (SB.ART.d_cobweb.w * sz * f < 48) break; // (smaller reads as a scribble)
            const p = webFit(c, r, side, SB.ART.d_cobweb.w * sz * f);
            if (!p) continue;
            // clear of gameplay things and of secret walls (their pieces are drawn over the cave)
            let free = true;
            for (let rr = Math.floor(p.y0 / T) - 1; rr <= Math.floor((p.y0 + p.h) / T) + 1 && free; rr++) for (let cc = Math.floor(p.x0 / T) - 1; cc <= Math.floor((p.x0 + p.w) / T) + 1; cc++) {
              const inBox = rr >= Math.floor(p.y0 / T) && rr <= Math.floor((p.y0 + p.h) / T) && cc >= Math.floor(p.x0 / T) && cc <= Math.floor((p.x0 + p.w) / T);
              if (fake.has(rr * L.w + cc) || (inBox && busy.has(`${cc},${rr}`))) { free = false; break; }
            }
            if (free) { putWeb(p, side); break; }
          }
        }
      }
    }
    ctx.filter = "none";
    // cut into GPU-friendly chunks
    const chunks = [], C = 2048;
    for (let y = 0; y < main.height; y += C) for (let x = 0; x < main.width; x += C) {
      const k = `${key}_c${chunks.length}`, w = Math.min(C, main.width - x), h = Math.min(C, main.height - y);
      const o = texCanvas(scene, k, w, h);
      o.ctx.drawImage(main, x, y, w, h, 0, 0, w, h);
      o.tex.refresh();
      chunks.push({ key: k, x: x / RES, y: y / RES });
    }
    return { res: RES, chunks, decor, art: { w: art.w, h: art.h, d: art.d }, rock: new URLSearchParams(location.search).has("audit") ? mask(6, solid) : null };
  };
})(window);

