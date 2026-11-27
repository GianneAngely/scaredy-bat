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

  // Flow-made cave: the area's back-wall painting and rock texture (mirror-tiled so seams never show), the rock
  // cut to the level's shape with a dark ink rim, and Flow-made decor sprites (moss, stalagmites, crystals,
  // mushrooms, cobwebs) set along floors, ceilings and corners. Nothing here hurts Pip.
  SB.drawCave = function (scene, key, L, seed = 1, area = 0) {
    const { rng, canvas, blob } = SB.art;
    const T = SB.C.T, W = L.w * T, H = L.h * T, img = (k) => scene.textures.get(k).getSourceImage();
    const { tex, ctx } = canvas(scene, key, W, H);
    const solid = (c, r) => c < 0 || r < 0 || c >= L.w || r >= L.h || L.solid[r * L.w + c] === 1;
    const tile = (c2, im, tw) => {
      const th = (im.height * tw) / im.width;
      for (let j = 0; j * th < H; j++) for (let i = 0; i * tw < W; i++) {
        c2.save(); c2.translate(i * tw + (i % 2 ? tw : 0), j * th + (j % 2 ? th : 0)); c2.scale(i % 2 ? -1 : 1, j % 2 ? -1 : 1);
        c2.drawImage(im, 0, 0, tw, th); c2.restore();
      }
    };
    // break up the mirror pattern: soft-edged patches cut from random spots of the same texture
    const breakUp = (c2, im, tw, size, sd) => {
      const k = tw / im.width, P = Math.round(size), pr = rng(sd);
      const patch = document.createElement("canvas"); patch.width = patch.height = P;
      const pc = patch.getContext("2d");
      for (let n = 0; n < ((W * H) / (P * P)) * 1.6; n++) {
        const sx = pr() * Math.max(1, im.width - P / k), sy = pr() * Math.max(1, im.height - P / k);
        pc.globalCompositeOperation = "source-over"; pc.clearRect(0, 0, P, P);
        pc.drawImage(im, sx, sy, P / k, P / k, 0, 0, P, P);
        const g = pc.createRadialGradient(P / 2, P / 2, P * 0.25, P / 2, P / 2, P / 2);
        g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)");
        pc.globalCompositeOperation = "destination-in"; pc.fillStyle = g; pc.fillRect(0, 0, P, P);
        c2.drawImage(patch, pr() * W - P / 2, pr() * H - P / 2);
      }
    };
    const layer = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c.getContext("2d"); };
    // back wall
    tile(ctx, img(`bg_${area}`), 20 * T);
    breakUp(ctx, img(`bg_${area}`), 20 * T, 9 * T, seed * 17 + area);
    // push the back wall back: a wash of the area's air colour, so the rock in front reads clearly
    ctx.globalAlpha = 0.72; ctx.fillStyle = SB.AREA_PAL[area].airDeep; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
    // rock mask from wobbly blobs per rock tile (inner tiles filled square so there are no pinholes)
    const mask = (grow) => {
      const m = layer(), rand = rng(seed * 7919);
      m.fillStyle = "#000";
      for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
        if (!solid(c, r)) continue;
        let inner = true;
        for (let dr = -1; dr <= 1 && inner; dr++) for (let dc = -1; dc <= 1; dc++) if (!solid(c + dc, r + dr)) { inner = false; break; }
        if (inner) { m.fillRect(c * T - 2, r * T - 2, T + 4, T + 4); rand(); rand(); continue; }
        blob(m, (c + 0.5) * T + (rand() - 0.5) * 6, (r + 0.5) * T + (rand() - 0.5) * 6, T * 0.74 + grow, rand, 8, 0.16);
        m.fill();
      }
      return m.canvas;
    };
    const rim = layer();
    rim.drawImage(mask(6), 0, 0);
    rim.globalCompositeOperation = "source-in"; rim.fillStyle = "#17121c"; rim.fillRect(0, 0, W, H);
    ctx.drawImage(rim.canvas, 0, 0);
    const rock = layer();
    tile(rock, img(`rock_${area}`), 5 * T);
    breakUp(rock, img(`rock_${area}`), 5 * T, 4 * T, seed * 131 + area);
    rock.globalCompositeOperation = "destination-in";
    rock.drawImage(mask(0), 0, 0);
    ctx.drawImage(rock.canvas, 0, 0);

    // decor, kept away from gameplay things
    const busy = new Set(), mark = (x, y, w = 1) => { for (let dc = -w; dc <= w; dc++) busy.add(`${Math.floor(x / T) + dc},${Math.floor(y / T)}`); };
    mark(L.nest.x, L.nest.y - 1, 2); mark(L.start.x, L.start.y);
    L.mushrooms.forEach((m) => mark(m.x, m.y - 1));
    L.friends.forEach((f) => mark(f.x, f.y));
    L.stal.forEach((s) => mark(s.x, s.y0 + 1));
    L.drips.forEach((d) => mark(d.x, d.y0 + 1));
    for (let i = 0; i < L.mark.length; i++) if (L.mark[i]) { const c = i % L.w, r = Math.floor(i / L.w); busy.add(`${c},${r}`); busy.add(`${c},${r - 1}`); busy.add(`${c - 1},${r}`); busy.add(`${c + 1},${r}`); }
    L.dirt.forEach((i) => { const c = i % L.w, r = Math.floor(i / L.w); busy.add(`${c},${r - 1}`); busy.add(`${c - 1},${r}`); busy.add(`${c + 1},${r}`); });
    const put = (k, x, y, ax, ay, flip, kk = 1) => {
      const im = img(k), a = SB.ART[k], s = (a.h ? a.h / im.height : a.w / im.width) * kk;
      ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
      ctx.drawImage(im, -im.width * s * ax, -im.height * s * ay, im.width * s, im.height * s); ctx.restore();
    };
    const rand = rng(seed * 31 + 7), webs = area === 2 ? 0.8 : 0.25, drips = area === 1 ? 0.5 : 0.3;
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      // floor: the rock tile below is solid, this one is air
      if (solid(c, r) && !solid(c, r - 1) && !busy.has(`${c},${r - 1}`)) {
        const x = (c + 0.5) * T + (rand() - 0.5) * 14, y = r * T + 8, k = rand(), fl = rand() < 0.5, sz = 0.8 + rand() * 0.4;
        if (k < 0.1) put("d_stalagmite", x, y, 0.5, 0.94, fl, sz);
        else if (k < 0.18) put("d_crystal", x, y, 0.5, 0.92, fl, sz);
        else if (k < 0.24) put("d_shroom", x, y, 0.5, 0.92, fl, sz);
        else if (k < 0.6) put("d_moss", x, y, 0.5, 0.7, fl, sz);
      }
      // ceiling
      if (!solid(c, r) && solid(c, r - 1) && !busy.has(`${c},${r}`) && rand() < drips) put("d_mossdrip", (c + 0.5) * T + (rand() - 0.5) * 12, r * T - 8, 0.5, 0.12, rand() < 0.5, 0.8 + rand() * 0.4);
      // corner cobwebs where a ceiling meets a wall
      if (c > 0 && c < L.w - 1 && !solid(c, r) && solid(c, r - 1)) {
        const side = solid(c - 1, r) ? -1 : solid(c + 1, r) ? 1 : 0;
        if (side && !busy.has(`${c},${r}`) && rand() < webs) put("d_cobweb", side < 0 ? c * T - 4 : (c + 1) * T + 4, r * T - 4, 0, 0, side > 0, 0.8 + rand() * 0.5);
      }
    }
    // drip sources: a hanging drop under the ceiling stain
    for (const d of L.drips) put("drop", d.x, d.y0 + 2, 0.5, 0.2, false, 1.2);
    tex.refresh();
    return tex;
  };
})(window);

