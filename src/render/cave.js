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

  // Flow-made cave: the area's back-wall painting and rock texture (quilted from random patches so no seam or
  // mirror shows), the rock cut to the level's shape with a dark ink rim, and Flow-made decor sprites (moss,
  // stalagmites, mushrooms, cobwebs) set along floors and corners. Decor is toned down toward the rock colour so it
  // never reads as a hazard (hazards keep their bright colours and a pink glow). Blue crystals are not decor: they
  // are the gems. Also makes `${key}_dirt` (soft dirt, quilted brown soil with frames "d<i>" per tile) and
  // `${key}_s<k>` (each secret wall drawn as rock, faded out in Play once a ping finds it).
  SB.drawCave = function (scene, key, L, seed = 1, area = 0) {
    const { rng, canvas, blob } = SB.art;
    const T = SB.C.T, W = L.w * T, H = L.h * T, img = (k) => scene.textures.get(k).getSourceImage();
    const { tex, ctx } = canvas(scene, key, W, H);
    const fake = new Set(L.fake);
    const solid = (c, r) => c < 0 || r < 0 || c >= L.w || r >= L.h || L.solid[r * L.w + c] === 1;
    // Fill the canvas from a Flow texture with no repeat and no mirror: overlapping soft-edged patches cut
    // from random spots of the texture, laid on a jittered grid in random order so every point sits inside a
    // patch's solid core. tw: how wide the whole texture image is drawn; size: patch size in px.
    const quilt = (c2, im, tw, size, sd) => quiltBox(c2, im, tw, size, sd, 0, 0, W, H);
    const quiltBox = (c2, im, tw, size, sd, X0, Y0, BW, BH) => {
      const k = tw / im.width, P = Math.round(size), S = P * 0.55, pr = rng(sd);
      const patch = document.createElement("canvas"); patch.width = patch.height = P;
      const pc = patch.getContext("2d");
      const spots = [];
      for (let y = Y0 - S / 2; y < Y0 + BH + S; y += S) for (let x = X0 - S / 2; x < X0 + BW + S; x += S) spots.push([x + (pr() - 0.5) * S * 0.1, y + (pr() - 0.5) * S * 0.1, pr()]);
      spots.sort((a, b) => a[2] - b[2]);
      for (const [x, y] of spots) {
        const sx = pr() * Math.max(1, im.width - P / k), sy = pr() * Math.max(1, im.height - P / k);
        pc.globalCompositeOperation = "source-over"; pc.clearRect(0, 0, P, P);
        pc.drawImage(im, sx, sy, P / k, P / k, 0, 0, P, P);
        const g = pc.createRadialGradient(P / 2, P / 2, P * 0.46, P / 2, P / 2, P / 2);
        g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
        pc.globalCompositeOperation = "destination-in"; pc.fillStyle = g; pc.fillRect(0, 0, P, P);
        c2.drawImage(patch, x - P / 2, y - P / 2);
      }
    };
    const layer = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c.getContext("2d"); };
    // back wall
    quilt(ctx, img(`bg_${area}`), 20 * T, 9 * T, seed * 17 + area);
    // push the back wall back: a wash of the area's air colour, so the rock in front reads clearly
    ctx.globalAlpha = 0.72; ctx.fillStyle = SB.AREA_PAL[area].airDeep; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    // rock mask from wobbly blobs per rock tile (inner tiles filled square so there are no pinholes)
    const mask = (grow, is = solid, wide = W, high = H, ox = 0, oy = 0) => {
      const m = document.createElement("canvas"); m.width = wide; m.height = high;
      const mc = m.getContext("2d");
      mc.translate(-ox, -oy);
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
    };
    // a rock-like piece over the tiles where is(c, r) on its own texture: ink rim + quilted texture
    const piece = (k, is, cells, tw, sd) => {
      const cs = cells.map((i) => [i % L.w, Math.floor(i / L.w)]);
      const ox = Math.min(...cs.map(([c]) => c)) * T - T, oy = Math.min(...cs.map(([, r]) => r)) * T - T;
      const pw = (Math.max(...cs.map(([c]) => c)) + 2) * T - ox, ph = (Math.max(...cs.map(([, r]) => r)) + 2) * T - oy;
      const out = canvas(scene, k, pw, ph);
      const rim = document.createElement("canvas"); rim.width = pw; rim.height = ph;
      const rc = rim.getContext("2d");
      rc.drawImage(mask(6, is, pw, ph, ox, oy), 0, 0);
      rc.globalCompositeOperation = "source-in"; rc.fillStyle = "#17121c"; rc.fillRect(0, 0, pw, ph);
      out.ctx.drawImage(rim, 0, 0);
      const tx = document.createElement("canvas"); tx.width = pw; tx.height = ph;
      const tc = tx.getContext("2d");
      tc.translate(-ox, -oy);
      quiltBox(tc, tw.im, tw.w, 4 * T, sd, ox, oy, pw, ph);
      tc.setTransform(1, 0, 0, 1, 0, 0);
      tc.globalCompositeOperation = "destination-in";
      tc.drawImage(mask(0, is, pw, ph, ox, oy), 0, 0);
      out.ctx.drawImage(tx, 0, 0);
      out.tex.customData = { ox, oy };
      return out;
    };
    const bgCopy = layer(); bgCopy.drawImage(ctx.canvas, 0, 0);
    const rockTex = layer();
    quilt(rockTex, img(`rock_${area}`), 7 * T, 4 * T, seed * 131 + area);
    const stone = (is) => {
      const out = layer();
      out.drawImage(mask(6, is), 0, 0);
      out.globalCompositeOperation = "source-in"; out.fillStyle = "#17121c"; out.fillRect(0, 0, W, H);
      const rock = layer(); rock.drawImage(rockTex.canvas, 0, 0);
      rock.globalCompositeOperation = "destination-in"; rock.drawImage(mask(0, is), 0, 0);
      out.globalCompositeOperation = "source-over"; out.drawImage(rock.canvas, 0, 0);
      return out.canvas;
    };
    ctx.drawImage(stone(solid), 0, 0);
    // secret walls: the same cave with the secret tiles drawn as rock, cut out around each secret, laid over the
    // open air the cave shows there (Play fades it out once a ping finds it)
    if (L.secrets.length) {
      const full = layer(); full.drawImage(bgCopy.canvas, 0, 0); full.drawImage(stone((c, r) => solid(c, r) || fake.has(r * L.w + c)), 0, 0);
      L.secrets.forEach((sec, k) => {
        const cs = sec.cells.map((i) => [i % L.w, Math.floor(i / L.w)]);
        const ox = Math.min(...cs.map(([c]) => c)) * T - T, oy = Math.min(...cs.map(([, r]) => r)) * T - T;
        const pw = (Math.max(...cs.map(([c]) => c)) + 2) * T - ox, ph = (Math.max(...cs.map(([, r]) => r)) + 2) * T - oy;
        const out = canvas(scene, `${key}_s${k}`, pw, ph), set = new Set(sec.cells);
        out.ctx.drawImage(mask(14, (c, r) => set.has(r * L.w + c), pw, ph, ox, oy), 0, 0);
        out.ctx.globalCompositeOperation = "source-in";
        out.ctx.drawImage(full.canvas, -ox, -oy);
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
      for (const i of L.dirt) d.tex.add(`d${i}`, 0, (i % L.w) * T - ox - 20, Math.floor(i / L.w) * T - oy - 20, T + 40, T + 40);
      d.tex.refresh();
    }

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
    const put = (k, x, y, ax, ay, flip, kk = 1) => {
      const im = img(k), a = SB.ART[k], s = (a.h ? a.h / im.height : a.w / im.width) * kk;
      ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
      ctx.filter = k === "d_stalagmite" ? "saturate(0.15) brightness(0.72)" : k === "d_moss" ? "saturate(0.55) brightness(0.85)" : "saturate(0.7) brightness(0.9)";
      ctx.drawImage(im, -im.width * s * ax, -im.height * s * ay, im.width * s, im.height * s); ctx.restore();
    };
    const rand = rng(seed * 31 + 7), webs = area === 2 ? 0.8 : 0.25;
    L.gems.forEach((g) => mark(g.x, g.y + T)); L.secrets.forEach((sec) => sec.cells.forEach((i) => busy.add(`${i % L.w},${Math.floor(i / L.w) - 1}`)));
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      // floor: the rock tile below is solid, this one is air
      if (solid(c, r) && !solid(c, r - 1) && !busy.has(`${c},${r - 1}`)) {
        const x = (c + 0.5) * T + (rand() - 0.5) * 14, y = r * T + 8, k = rand(), fl = rand() < 0.5, sz = 0.8 + rand() * 0.4;
        if (k < 0.1) put("d_stalagmite", x, y, 0.5, 0.94, fl, sz);
        else if (k < 0.2) put("d_shroom", x, y, 0.5, 0.92, fl, sz);
        else if (k < 0.56) put("d_moss", x, y, 0.5, 0.7, fl, sz);
        rand(); rand();
      }
      // corner cobwebs where a ceiling meets a wall
      if (c > 0 && c < L.w - 1 && !solid(c, r) && solid(c, r - 1)) {
        const side = solid(c - 1, r) ? -1 : solid(c + 1, r) ? 1 : 0;
        if (side && !busy.has(`${c},${r}`) && rand() < webs) put("d_cobweb", side < 0 ? c * T - 4 : (c + 1) * T + 4, r * T - 4, 0, 0, side > 0, 0.8 + rand() * 0.5);
      }
    }
    ctx.filter = "none";
    tex.refresh();
    return tex;
  };
})(window);

