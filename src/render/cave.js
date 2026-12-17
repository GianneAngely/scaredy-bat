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
    // would a standing decor's upper part run into rock (a wall beside it, a low ceiling)? (sampled on a 24x24 grid)
    const N = 24, crosses = (k, x, y, ax, ay, flip, kk, part = 0.55) => {
      const im = img(k), a = SB.ART[k], s = (a.h ? a.h / im.height : a.w / im.width) * kk, w = im.width * s, h = im.height * s;
      const c = document.createElement("canvas"); c.width = c.height = N; const cx = c.getContext("2d"); cx.drawImage(im, 0, 0, N, N);
      const d = cx.getImageData(0, 0, N, N).data, x0 = x - (flip ? 1 - ax : ax) * w, y0 = y - ay * h;
      for (let v = 0; v < N * part; v++) for (let u = 0; u < N; u++) if (d[(v * N + u) * 4 + 3] > 128 && artAt(x0 + ((flip ? N - 1 - u : u) + 0.5) * w / N, y0 + (v + 0.5) * h / N)) return true;
      return false;
    };
    // Everything on the floor is rooted in it. `place` only notes it down; `settle` draws it all once the floor is laid
    // out: stalagmites first, then mushrooms, then moss, so they overlap the right way round.
    const placed = [], place = (k, x, y, flip, kk) => placed.push({ k, x, y, flip, kk });
    const low = (x, y, w) => { let g = -1e9; for (let d = -w; d <= w; d += 4) g = Math.max(g, ground(x + d, y)); return g; }; // the lowest drawn ground within w of x
    const inFake = (x, y, w) => [-1, 1].some((d) => fake.has((Math.round(y / T) - 1) * L.w + Math.floor((x + d * (w / 2 + 12)) / T))); // a secret wall's piece would be drawn over it
    const note = (k, x, y, w, h, flip, foot) => decor.push({ k, x, y, w, h, flip, foot });
    // a picture on its own canvas at RES, toned and mirrored, with room for `pad` world px round it
    const toned = (im, w, h, flip, filter, pad = 0) => {
      const o = document.createElement("canvas"); o.width = Math.ceil((w + pad * 2) * RES); o.height = Math.ceil((h + pad * 2) * RES);
      const c = o.getContext("2d"); c.setTransform(RES, 0, 0, RES, pad * RES, pad * RES); c.filter = filter;
      if (flip) { c.translate(w, 0); c.scale(-1, 1); }
      c.drawImage(im, 0, 0, w, h); c.setTransform(1, 0, 0, 1, 0, 0); c.filter = "none";
      return c;
    };
    // rock in front of it: everything standing on the floor comes up from behind the ledge's outline
    const behind = (c, x0, y0) => { c.globalCompositeOperation = "destination-out"; c.drawImage(stoneC, -Math.round(x0 * RES), -Math.round(y0 * RES)); blit(ctx, c.canvas, x0, y0); };
    const snap = (v) => Math.round(v * RES) / RES;
    // the bottom of a picture in 24 columns, as a share of its height (0: empty column)
    const bottoms = {}, bottom = (k) => bottoms[k] ??= (() => {
      const im = img(k), c = document.createElement("canvas"); c.width = 24; c.height = 96; const cx = c.getContext("2d", { willReadFrequently: true }); cx.drawImage(im, 0, 0, 24, 96);
      const d = cx.getImageData(0, 0, 24, 96).data; return Array.from({ length: 24 }, (_, u) => { for (let v = 95; v >= 0; v--) if (d[(v * 24 + u) * 4 + 3] > 60) return (v + 1) / 96; return 0; });
    })();
    // a stalagmite cluster stands behind the ledge's edge, sunk until no part of its foot shows; a thin ink rim brings
    // its own pen line up to the weight of the rock's
    const RIM = 0.8, STONE = ["brightness(0.95)", "brightness(0.82) saturate(1.15)", "brightness(0.93)", "brightness(0.82) saturate(1.1)"][area]; // (as light as the area's rock)
    const putStal = (p) => {
      const last = placed.filter((q) => q.v && Math.abs(q.x - p.x) < 9 * T && Math.abs(q.y - p.y) < 4 * T);
      const first = Math.floor(rng(seed * 53 + Math.round(p.x))() * 6), order = [0, 1, 2, 3, 4, 5].map((i) => ((first + i) % 6) + 1);
      const used = (v) => placed.filter((q) => q.v === v).length;
      order.sort((a, b) => used(a) - used(b)); // (never a neighbour's twin)
      const inTheWay = (x, w) => { // a secret wall's piece or a bridge's stem is drawn over it
        const r = Math.round(p.y / T), c0 = Math.floor((x - w / 2 - 30) / T), c1 = Math.floor((x + w / 2 + 30) / T);
        for (let c = c0; c <= c1; c++) { for (let q = r - 3; q <= r + 1; q++) if (fake.has(q * L.w + c) || L.bridges.some((b) => b.cells.includes(q * L.w + c))) return true; }
        return false;
      };
      for (const f of [1, 0.85, 0.7]) for (const v of order) for (const dx of [0, -8, 8, -16, 16, -24, 24]) {
        const k = `d_stal${area}_${v}`, im = img(k), kk = p.kk * f, h = SB.ART[k].h * kk, w = im.width * h / im.height, x = p.x + dx, x0 = snap(x - w / 2), g = low(x, p.y, w * 0.4), b = bottom(k);
        if (last.some((q) => q.v === v && Math.abs(q.x - x) < 5 * T) || inTheWay(x, w)) continue;
        // (how deep: the whole lower edge at least 4 px inside the rock's outline)
        let sink = 4; const hid = () => b.every((q, u) => { if (!q) return true; const X = x0 + ((p.flip ? 23 - u : u) + 0.5) * w / 24, Y = g + sink - h * (1 - q); return inkAt(X, Y + RIM) && inkAt(X, Y - 4); });
        while (sink <= 26 && !hid()) sink += 2;
        if (sink > 26) continue;
        const y = g + sink, y0 = snap(y - h);
        if (crosses(k, x, y, 0.5, 1, p.flip, kk, 1 - (sink + 24) / h)) continue;
        p.x = x; p.v = v;
        const a = toned(im, w, h, p.flip, STONE, 2), o = document.createElement("canvas"); o.width = a.canvas.width; o.height = a.canvas.height;
        const c = o.getContext("2d");
        for (let i = 0; i < 16; i++) c.drawImage(a.canvas, Math.cos(i * Math.PI / 8) * RIM * RES, Math.sin(i * Math.PI / 8) * RIM * RES);
        c.globalCompositeOperation = "source-in"; c.fillStyle = "#17121c"; c.fillRect(0, 0, o.width, o.height);
        c.globalCompositeOperation = "source-over"; c.drawImage(a.canvas, 0, 0);
        behind(c, x0 - 2, y0 - 2);
        note(k, x0, y0, w, h, p.flip, [x, g + 2]);
        return;
      }
    };
    // mushrooms stand where the ledge is flattest near their spot, so only the very foot of the stems is behind its edge
    const putShroom = (p) => {
      const k = "d_shroom", im = img(k), h = SB.ART[k].h * p.kk, w = im.width * h / im.height, slope = (x) => { let a = 1e9, b = -1e9; for (let d = -w * 0.36; d <= w * 0.36; d += 3) { const g = ground(x + d, p.y); a = Math.min(a, g); b = Math.max(b, g); } return b - a; };
      let dx = 0; for (const d of [4, -4, 8, -8, 12, -12, 16, -16, 20, -20]) if (slope(p.x + d) < slope(p.x + dx) && !placed.some((q) => q !== p && Math.abs(q.y - p.y) < T && Math.abs(q.x - p.x - d) < 30 && Math.abs(q.x - p.x - d) < Math.abs(q.x - p.x))) dx = d;
      p.x += dx;
      const y = low(p.x, p.y, w * 0.36) + 2;
      if (inFake(p.x, p.y, w) || crosses(k, p.x, y, 0.5, 1, p.flip, p.kk)) return;
      const x0 = snap(p.x - w / 2), y0 = snap(y - h);
      behind(toned(im, w, h, p.flip, "saturate(0.7) brightness(0.9)"), x0, y0);
      note(k, x0, y0, w, h, p.flip, [p.x, y]);
    };
    // moss lies over the ledge's edge: each column is moved up or down with the ground under it, so it drapes over the bumps
    const MOSS = ["saturate(0.55) brightness(0.85)", "saturate(0.5) brightness(0.78) hue-rotate(28deg)", "saturate(0.5) brightness(0.85)", "saturate(0.45) brightness(0.7) hue-rotate(34deg)"][area];
    const putMoss = (p) => {
      const k = "d_moss", im = img(k), w = SB.ART[k].w * p.kk, h = im.height * w / im.width;
      for (let d = 0; d <= 20; d += 4) { const s = [1, -1].find((q) => !inFake(p.x + q * d, p.y, w)); if (s) { p.x += s * d; break; } }
      if (inFake(p.x, p.y, w)) return;
      const x0 = p.x - w / 2, a = toned(im, w, h, p.flip, MOSS).canvas;
      // (a wall beside it is not ground)
      const at = (x) => { let s = 0, n = 0; for (let d = -6; d <= 6; d += 2) { const g = ground(x + d, p.y); if (g > p.y - 28) { s += g; n++; } } return n ? s / n : null; }, mid = at(p.x) ?? p.y - 14;
      let top = 1e9, bot = -1e9;
      for (let u = 0; u < a.width; u++) {
        const y = Math.max(mid - 12, Math.min(mid + 12, at(x0 + (u + 0.5) / RES) ?? mid)) + 11 - h;
        ctx.drawImage(a, u, 0, 1, a.height, x0 + u / RES, y, 1 / RES + 0.02, h); top = Math.min(top, y); bot = Math.max(bot, y + h);
      }
      note(k, x0, top, w, bot - top, p.flip, [p.x, mid + 5]);
    };
    const settle = () => { for (const [k, f] of [["stal", putStal], ["shroom", putShroom], ["moss", putMoss]]) placed.filter((p) => p.k === k).forEach(f); };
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
        else if (k < 0.1) place("stal", x, r * T, fl, sz);
        else if (k < 0.2) place("shroom", x, r * T, fl, sz);
        else if (k < 0.56) place("moss", x, r * T, fl, sz);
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
    settle();
    // For Play, to root its own sprites in the rock (only while the scene is set up: it holds the full-size canvases).
    // lip: the rock in the box (x, y, w, h), its outline moved down by `shift`, cut to `shape` (a picture filling the box)
    const lip = (k, x, y, w, h, shift = 0, shape = null) => {
      x = Math.floor(x); y = Math.floor(y); w = Math.ceil(w); h = Math.ceil(h);
      const o = canvas(scene, k, w, h), c = o.ctx, tx = document.createElement("canvas"); tx.width = o.tex.width; tx.height = o.tex.height;
      blit(c, mask(6, solid, w, h, x, y - shift));
      c.globalCompositeOperation = "source-in"; c.fillStyle = "#17121c"; c.fillRect(0, 0, w, h); c.globalCompositeOperation = "source-over";
      const t = tx.getContext("2d"); t.drawImage(rockTex.canvas, -Math.round(x * RES), -Math.round(y * RES));
      t.globalCompositeOperation = "destination-in"; t.drawImage(mask(0, solid, w, h, x, y - shift), 0, 0);
      blit(c, tx);
      if (shape) { c.globalCompositeOperation = "destination-in"; c.drawImage(shape, 0, 0, w, h); }
      o.tex.refresh();
      return { key: k, x, y };
    };
    // a sprite's picture without what the rock hides: its point (px, py) sits at (x, y), turned by `turn` quarter turns
    const tuck = (k, src, s, x, y, px, py, turn) => {
      const im = img(src), o = texCanvas(scene, k, im.width, im.height), c = o.ctx;
      c.drawImage(im, 0, 0); c.globalCompositeOperation = "destination-out";
      c.translate(px * im.width, py * im.height); c.rotate(-turn * Math.PI / 2); c.scale(s, s); c.translate(-x, -y); c.drawImage(stoneC, 0, 0, W, H);
      o.tex.refresh();
      return k;
    };
    // cut into GPU-friendly chunks; neighbours share 4 px, or a hairline of the background shows between them when
    // the camera stops between two pixels
    const chunks = [], C = 2048, STEP = C - 4;
    for (let y = 0; y < main.height; y += STEP) for (let x = 0; x < main.width; x += STEP) {
      const k = `${key}_c${chunks.length}`, w = Math.min(C, main.width - x), h = Math.min(C, main.height - y);
      const o = texCanvas(scene, k, w, h);
      o.ctx.drawImage(main, x, y, w, h, 0, 0, w, h);
      o.tex.refresh();
      chunks.push({ key: k, x: x / RES, y: y / RES });
    }
    return { res: RES, chunks, decor, lip, tuck, inkAt, art: { w: art.w, h: art.h, d: art.d }, rock: new URLSearchParams(location.search).has("audit") ? mask(6, solid) : null };
  };
})(window);

