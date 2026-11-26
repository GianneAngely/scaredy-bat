// The cave, drawn in code after concept/doodle/cave2-2.jpg: dark rock with thick ink edges and sketchy cracks,
// a lighter back wall, colourful moss that drips from ceilings, coral stalagmites, crystal clusters and webs.
// One palette per area. Hazards (falling stalactites, spiders, drips) are separate sprites, so nothing here hurts.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const INK = "#1d1622";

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

  SB.drawCaveOld = function (scene, key, L, seed = 1, area = 0) {
    const { rng, canvas, blob } = SB.art;
    const P = SB.AREA_PAL[area], T = SB.C.T, W = L.w * T, H = L.h * T;
    const { tex, ctx } = canvas(scene, key, W, H);
    const solid = (c, r) => c < 0 || r < 0 || c >= L.w || r >= L.h || L.solid[r * L.w + c] === 1;
    const busy = new Set(); // tiles where gameplay things sit: keep decor away
    const mark = (x, y) => { for (let dc = -1; dc <= 1; dc++) busy.add(`${Math.floor(x / T) + dc},${Math.floor(y / T)}`); };
    mark(L.nest.x, L.nest.y - 1); mark(L.start.x, L.start.y);
    L.mushrooms.forEach((m) => mark(m.x, m.y - 1));
    L.friends.forEach((f) => mark(f.x, f.y));
    L.stal.forEach((s) => mark(s.x, s.y0 + 1));
    L.drips.forEach((d) => mark(d.x, d.y0 + 1));
    let rand = rng(seed * 7919);
    ctx.lineCap = ctx.lineJoin = "round";

    // back wall: flat colour, big lighter hollows, darker lumps, sketchy hatching
    ctx.fillStyle = P.air;
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < L.w * 0.25; i++) {
      ctx.fillStyle = P.airLight;
      blob(ctx, rand() * W, rand() * H, T * (2 + rand() * 2.5), rand, 9, 0.35);
      ctx.fill();
    }
    for (let i = 0; i < L.w * 0.5; i++) {
      ctx.fillStyle = P.airDeep;
      blob(ctx, rand() * W, rand() * H, T * (0.5 + rand() * 1.1), rand, 8, 0.45);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(20,14,26,.22)";
    ctx.lineWidth = 2;
    for (let i = 0; i < L.w * 0.9; i++) {
      const x = rand() * W, y = rand() * H, a = -0.9 + rand() * 0.3;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(x + k * 7, y);
        ctx.lineTo(x + k * 7 + Math.cos(a) * 18, y + Math.sin(a) * 18);
        ctx.stroke();
      }
    }
    if (P.stars) {
      for (let i = 0; i < L.w * 1.2; i++) {
        const x = rand() * W, y = rand() * H * 0.6, r = 1.4 + rand() * 2.4;
        ctx.fillStyle = rand() < 0.2 ? "#f6c445" : "rgba(255,243,220,.7)";
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // rock: union of wobbly blobs, ink pass then fill pass
    const tiles = [];
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) if (solid(c, r)) tiles.push([c, r, rand() * 1e9]);
    for (const [extra, color] of [[5, INK], [0, P.rock]]) {
      ctx.fillStyle = color;
      for (const [c, r, s] of tiles) {
        const rr = rng(s);
        blob(ctx, (c + 0.5) * T + (rr() - 0.5) * 6, (r + 0.5) * T + (rr() - 0.5) * 6, T * 0.74 + extra, rr, 8, 0.16);
        ctx.fill();
      }
    }
    for (const [c, r] of tiles) {
      let inner = true;
      for (let dr = -1; dr <= 1 && inner; dr++) for (let dc = -1; dc <= 1; dc++) if (!solid(c + dc, r + dr)) { inner = false; break; }
      if (inner) ctx.fillRect(c * T - 1, r * T - 1, T + 2, T + 2);
    }
    // lighter top faces on floors and ledges
    ctx.fillStyle = P.rockTop;
    for (const [c, r, s] of tiles) {
      if (solid(c, r - 1)) continue;
      const rr = rng(s + 3);
      ctx.save(); ctx.translate((c + 0.5) * T, r * T + 12); ctx.scale(1, 0.32);
      blob(ctx, 0, 0, T * 0.62, rr, 7, 0.2);
      ctx.restore(); ctx.fill();
    }
    // sketchy cracks and pebble ticks inside the rock, near its edges
    ctx.strokeStyle = "rgba(20,14,26,.5)";
    ctx.lineWidth = 2.2;
    for (const [c, r, s] of tiles) {
      const rr = rng(s + 5);
      if (rr() > 0.22) continue;
      let near = false;
      for (let d = -2; d <= 2 && !near; d++) near = !solid(c + d, r) || !solid(c, r + d);
      if (!near) continue;
      let x = (c + rr()) * T, y = (r + rr()) * T;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (rr() - 0.5) * 22; y += (rr() - 0.5) * 22; ctx.lineTo(x, y); }
      ctx.stroke();
    }

    rand = rng(seed * 31 + 7);
    ctx.strokeStyle = INK;
    // floor decor: coral stalagmites (always pointing up, never a hazard), crystal clusters, moss tufts
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (!solid(c, r) || solid(c, r - 1) || busy.has(`${c},${r - 1}`)) continue;
      const x = (c + 0.5) * T + (rand() - 0.5) * 14, y = r * T + 6, k = rand();
      ctx.lineWidth = 3.5;
      if (k < 0.12) {
        const h = T * (0.7 + rand() * 0.8), w = T * (0.28 + rand() * 0.12);
        ctx.fillStyle = P.accent;
        ctx.beginPath();
        ctx.moveTo(x - w, y);
        ctx.quadraticCurveTo(x - w * 0.6, y - h * 0.6, x - w * 0.15, y - h);
        ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.9, x + w * 0.25, y - h * 0.55);
        ctx.quadraticCurveTo(x + w * 0.5, y - h * 0.7, x + w * 0.55, y - h * 0.45);
        ctx.quadraticCurveTo(x + w * 0.8, y - h * 0.2, x + w, y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - w * 0.2, y - h * 0.3); ctx.lineTo(x - w * 0.1, y - h * 0.75); ctx.stroke();
      } else if (k < 0.2) {
        ctx.fillStyle = P.crystal;
        [[-9, 0.9, -0.35], [0, 1.25, 0], [9, 0.8, 0.4]].forEach(([dx, hk, tilt]) => {
          const h = T * 0.55 * hk, bx = x + dx;
          ctx.save(); ctx.translate(bx, y); ctx.rotate(tilt);
          ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-5, -h * 0.75); ctx.lineTo(0, -h); ctx.lineTo(5, -h * 0.75); ctx.lineTo(5, 0); ctx.closePath();
          ctx.fill(); ctx.stroke();
          ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(0, -2); ctx.stroke(); ctx.lineWidth = 3.5;
          ctx.restore();
        });
      } else if (k < 0.6) {
        // moss tuft: a bumpy dome hugging the floor edge
        const w = T * (0.32 + rand() * 0.28), n = 3 + Math.floor(rand() * 3), base = y - 3;
        ctx.fillStyle = P.moss;
        ctx.beginPath();
        ctx.moveTo(x - w, base + 4);
        for (let i = 0; i < n; i++) {
          const x0 = x - w + (2 * w * i) / n, x1 = x - w + (2 * w * (i + 1)) / n, hump = 7 + rand() * 9 - Math.abs(i - (n - 1) / 2) * 3;
          ctx.quadraticCurveTo((x0 + x1) / 2, base - hump * 1.6, x1, base + (i === n - 1 ? 4 : 0));
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    // ceiling decor: moss that drips, teal beads (more in the Dripping Hall)
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (solid(c, r) || !solid(c, r - 1) || busy.has(`${c},${r}`)) continue;
      const x = (c + 0.5) * T + (rand() - 0.5) * 12, y = r * T - 4, k = rand();
      ctx.lineWidth = 3;
      if (k < 0.3) {
        const w = T * (0.3 + rand() * 0.2), drop = 10 + rand() * 22;
        ctx.fillStyle = P.moss;
        ctx.beginPath();
        ctx.moveTo(x - w, y);
        ctx.quadraticCurveTo(x - w * 0.8, y + 12, x - w * 0.35, y + 10);
        ctx.lineTo(x - 3, y + drop);
        ctx.lineTo(x + 3, y + drop);
        ctx.lineTo(x + 4, y + 11);
        ctx.quadraticCurveTo(x + w * 0.9, y + 10, x + w, y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // the drip ends in a round bead, so it never reads as a spike
        ctx.beginPath(); ctx.arc(x, y + drop + 3, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (k < (P.drips ? 0.55 : 0.4)) {
        const len = 8 + rand() * 16;
        ctx.fillStyle = "#3fc5b2";
        ctx.beginPath();
        ctx.moveTo(x - 4, y);
        ctx.quadraticCurveTo(x - 6, y + len, x, y + len + 5);
        ctx.quadraticCurveTo(x + 6, y + len, x + 4, y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
    // webs in inside corners (ceiling meets wall); every area gets a few, the Spider Garden lots
    ctx.strokeStyle = "rgba(255,243,220,.5)";
    ctx.lineWidth = 1.4;
    for (let r = 1; r < L.h; r++) for (let c = 1; c < L.w - 1; c++) {
      if (solid(c, r) || !solid(c, r - 1)) continue;
      const side = solid(c - 1, r) ? -1 : solid(c + 1, r) ? 1 : 0;
      if (!side || rand() > (P.webs ? 0.8 : 0.25)) continue;
      const ox = side < 0 ? c * T : (c + 1) * T, oy = r * T, R = T * (0.8 + rand() * 0.6);
      for (let i = 0; i <= 4; i++) {
        const a = (i / 4) * (Math.PI / 2);
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox - side * Math.cos(a) * R, oy + Math.sin(a) * R); ctx.stroke();
      }
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 4; i++) {
          const a = (i / 4) * (Math.PI / 2), rr = (R * k) / 3.4;
          const px = ox - side * Math.cos(a) * rr, py = oy + Math.sin(a) * rr;
          if (i === 0) ctx.moveTo(px, py); else ctx.quadraticCurveTo((px + ox - side * Math.cos(a - 0.2) * rr * 0.9) / 2, (py + oy + Math.sin(a - 0.2) * rr * 0.9) / 2, px, py);
        }
        ctx.stroke();
      }
    }
    // drip sources: a dark wet stain on the ceiling with a hanging teal bead
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    for (const d of L.drips) {
      ctx.fillStyle = "rgba(10,25,40,.55)";
      ctx.beginPath(); ctx.ellipse(d.x, d.y0 - 6, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3fc5b2";
      ctx.beginPath(); ctx.arc(d.x, d.y0 + 5, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    tex.refresh();
    return tex;
  };

  // Flow-made cave: the area's back-wall painting and rock texture (mirror-tiled so seams never show), the rock
  // cut to the level's shape with a dark ink rim, and Flow-made decor sprites (moss, stalagmites, crystals,
  // mushrooms, cobwebs) set along floors, ceilings and corners. Nothing here hurts Pip.
  SB.drawCave = function (scene, key, L, seed = 1, area = 0) {
    const need = [`bg_${area}`, `rock_${area}`, "d_moss", "d_mossdrip", "d_stalagmite", "d_crystal", "d_shroom", "d_cobweb"];
    if (!need.every((k) => SB.ART_DATA?.[k])) return SB.drawCaveOld(scene, key, L, seed, area);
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
    const layer = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return c.getContext("2d"); };
    // back wall
    tile(ctx, img(`bg_${area}`), 14 * T);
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
    tile(rock, img(`rock_${area}`), 8 * T);
    rock.globalCompositeOperation = "destination-in";
    rock.drawImage(mask(0), 0, 0);
    ctx.drawImage(rock.canvas, 0, 0);

    // decor, kept away from gameplay things
    const busy = new Set(), mark = (x, y) => { for (let dc = -1; dc <= 1; dc++) busy.add(`${Math.floor(x / T) + dc},${Math.floor(y / T)}`); };
    mark(L.nest.x, L.nest.y - 1); mark(L.start.x, L.start.y);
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

