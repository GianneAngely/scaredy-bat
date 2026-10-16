// Doodle art drawn in code onto canvases (placeholder until the M3 art pass): thick ink outlines, flat colours.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  const PAL = SB.PAL = {
    ink: "#1d1622", night: "#1c1f3a", air: "#5a4157", airDeep: "#4c3549", rock: "#7d6476", rockDeep: "#69525f",
    moss: "#73c255", coral: "#f0705a", teal: "#3fc5b2", gold: "#f6c445", pink: "#ff6fb5", cream: "#fff3dc",
    bat: "#2a2830", moley: "#f4a0bb", helmet: "#f6c445",
  };

  function rng(seed) {
    let a = seed | 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function canvas(scene, key, w, h) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, w, h);
    return { tex, ctx: tex.getContext() };
  }

  // wobbly closed outline through points, as a doodle pen would draw it
  function blob(ctx, cx, cy, r, rand, n = 9, wob = 0.18) {
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, rr = r * (1 - wob / 2 + rand() * wob);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(p[0], p[1], mx, my);
    }
    ctx.closePath();
  }

  // the cave: back wall, rock as a union of wobbly blobs (ink pass, then fill pass), moss, stalactite hazards
  SB.drawCave = function (scene, key, L, seed = 1) {
    const T = SB.C.T, W = L.w * T, H = L.h * T;
    const { tex, ctx } = canvas(scene, key, W, H);
    const solid = (c, r) => c < 0 || r < 0 || c >= L.w || r >= L.h || L.solid[r * L.w + c];
    let rand = rng(seed);
    ctx.fillStyle = PAL.air;
    ctx.fillRect(0, 0, W, H);
    // back-wall doodles: big darker lumps and a few crack strokes
    for (let i = 0; i < L.w * 0.8; i++) {
      ctx.fillStyle = PAL.airDeep;
      blob(ctx, rand() * W, rand() * H, T * (0.6 + rand() * 1.4), rand, 8, 0.4);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(29,22,34,.35)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let i = 0; i < L.w * 0.6; i++) {
      let x = rand() * W, y = rand() * H;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 3; k++) { x += (rand() - 0.5) * 50; y += 10 + rand() * 25; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    // rock: ink pass draws every tile blob slightly larger, fill pass covers the inside, so only the outer edge keeps ink
    const tiles = [];
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) if (solid(c, r)) tiles.push([c, r, rand() * 1e9]);
    for (const [pass, extra, color] of [[0, 4, PAL.ink], [1, 0, PAL.rock]]) {
      ctx.fillStyle = color;
      for (const [c, r, s] of tiles) {
        const rr = rng(s);
        blob(ctx, (c + 0.5) * T + (rr() - 0.5) * 6, (r + 0.5) * T + (rr() - 0.5) * 6, T * 0.74 + extra, rr, 8, 0.16);
        ctx.fill();
      }
      if (pass === 1) {
        // solid squares under fully enclosed tiles hide the specks between blobs
        for (const [c, r] of tiles) {
          let inner = true;
          for (let dr = -1; dr <= 1 && inner; dr++) for (let dc = -1; dc <= 1; dc++) if (!solid(c + dc, r + dr)) { inner = false; break; }
          if (inner) ctx.fillRect(c * T - 1, r * T - 1, T + 2, T + 2);
        }
        // deep rock is a shade darker
        ctx.fillStyle = PAL.rockDeep;
        for (const [c, r, s] of tiles) {
          let deep = true;
          for (let dr = -2; dr <= 2 && deep; dr++) for (let dc = -2; dc <= 2; dc++) if (!solid(c + dc, r + dr)) { deep = false; break; }
          if (!deep) continue;
          const rr = rng(s + 1);
          blob(ctx, (c + 0.5) * T, (r + 0.5) * T, T * 0.8, rr, 8, 0.2);
          ctx.fill();
        }
      }
    }
    rand = rng(seed + 7);
    // moss on floors, teal drips under ceilings
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = PAL.ink;
    for (let r = 1; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      if (solid(c, r) && !solid(c, r - 1) && rand() < 0.55) {
        ctx.fillStyle = PAL.moss;
        ctx.save(); ctx.translate((c + 0.5) * T, r * T + 2); ctx.scale(1, 0.4);
        blob(ctx, 0, 0, T * (0.3 + rand() * 0.25), rand, 7, 0.4);
        ctx.restore(); ctx.fill(); ctx.stroke();
      }
      if (solid(c, r - 1) && !solid(c, r) && rand() < 0.3) {
        const x = (c + 0.2 + rand() * 0.6) * T, len = 10 + rand() * 18;
        ctx.fillStyle = PAL.teal;
        ctx.beginPath();
        ctx.moveTo(x - 6, r * T - 2);
        ctx.quadraticCurveTo(x - 4, r * T + len * 0.6, x, r * T + len);
        ctx.quadraticCurveTo(x + 4, r * T + len * 0.6, x + 6, r * T - 2);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
    }
    // stalactite hazards: coral spikes with a dark stripe
    for (const h of L.hazards) {
      const x = h.x, y = h.y - 6, len = T * 0.85;
      ctx.fillStyle = PAL.coral;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x - 17, y);
      ctx.quadraticCurveTo(x - 9, y + len * 0.55, x + 1, y + len);
      ctx.quadraticCurveTo(x + 8, y + len * 0.5, x + 17, y);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 3, y + 8);
      ctx.lineTo(x - 1, y + len * 0.55);
      ctx.stroke();
    }
    tex.refresh();
    return tex;
  };

  // Pip: classic bat-icon silhouette, small head, wings rising in arcs, 3 scallops per side. lift > 0 = wings up.
  function batPath(ctx, lift) {
    const L = lift;
    const wing = (s) => {
      const tip = [s * 60, -24 - L], f1 = [s * 47, 2 - L * 0.45], f2 = [s * 32, 8 - L * 0.2], base = [s * 11, 10];
      ctx.moveTo(s * 8, -6);
      ctx.quadraticCurveTo(s * 30, -34 - L * 1.1, tip[0], tip[1]);
      const sc = (a, b) => ctx.quadraticCurveTo((a[0] + b[0]) / 2 - s * 1, (a[1] + b[1]) / 2 - 10, b[0], b[1]);
      sc(tip, f1); sc(f1, f2); sc(f2, base);
      ctx.closePath();
    };
    ctx.beginPath(); wing(1); wing(-1);
    ctx.ellipse(0, 3, 13, 16, 0, 0, Math.PI * 2);
    ctx.moveTo(10, -13);
    ctx.arc(0, -13, 10, 0, Math.PI * 2);
    for (const s of [1, -1]) { ctx.moveTo(s * 3, -20); ctx.lineTo(s * 10, -33); ctx.lineTo(s * 10, -16); ctx.closePath(); }
  }

  function batFace(ctx, scared) {
    for (const s of [1, -1]) {
      ctx.fillStyle = PAL.cream;
      ctx.beginPath(); ctx.ellipse(s * 4.5, -14, 3.6, scared ? 4.4 : 3.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.ink;
      ctx.beginPath(); ctx.arc(s * 4.3, -13.4, 2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s * 3.6, -14.6, 0.9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.cream;
      ctx.beginPath(); ctx.moveTo(s * 1, -7); ctx.lineTo(s * 3.6, -7); ctx.lineTo(s * 2.3, -4.2); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,111,181,.55)";
    for (const s of [1, -1]) { ctx.beginPath(); ctx.ellipse(s * 8, -9.5, 2.4, 1.4, 0, 0, Math.PI * 2); ctx.fill(); }
  }

  const S = 2; // texture supersampling
  SB.drawBat = function (scene) {
    const lifts = [12, 0, -14];
    lifts.forEach((lift, i) => {
      const { tex, ctx } = canvas(scene, `bat${i}`, 140 * S, 100 * S);
      ctx.setTransform(S, 0, 0, S, 70 * S, 52 * S);
      ctx.lineJoin = "round";
      batPath(ctx, lift);
      ctx.strokeStyle = PAL.ink; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = PAL.bat; ctx.fill();
      // finger lines
      ctx.strokeStyle = "#45424f"; ctx.lineWidth = 1.6;
      for (const s of [1, -1]) for (const [fx, fy] of [[47, 2 - lift * 0.45], [32, 8 - lift * 0.2]]) {
        ctx.beginPath(); ctx.moveTo(s * 12, -4); ctx.lineTo(s * fx, fy - 6); ctx.stroke();
      }
      batFace(ctx, false);
      tex.refresh();
    });
  };

  // Moley placeholder: pink mole with a mining helmet
  SB.drawFriend = function (scene, key) {
    const { tex, ctx } = canvas(scene, key, 64 * S, 64 * S);
    ctx.setTransform(S, 0, 0, S, 32 * S, 36 * S);
    ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.lineJoin = "round";
    ctx.fillStyle = PAL.moley;
    ctx.beginPath(); ctx.ellipse(0, 6, 17, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(14, 8, 7, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.ink;
    ctx.beginPath(); ctx.arc(20, 7, 2.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6, 2, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAL.helmet;
    ctx.beginPath(); ctx.ellipse(-1, -6, 15, 10, 0, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.cream;
    ctx.beginPath(); ctx.arc(10, -10, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PAL.moley;
    for (const x of [-9, 6]) { ctx.beginPath(); ctx.ellipse(x, 20, 6, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    tex.refresh();
  };

  SB.drawProps = function (scene) {
    // nest: straw bowl
    let { tex, ctx } = canvas(scene, "nest", 140, 70);
    ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.lineJoin = "round";
    ctx.fillStyle = "#e9b04c";
    ctx.beginPath(); ctx.moveTo(8, 18); ctx.quadraticCurveTo(14, 66, 70, 64); ctx.quadraticCurveTo(126, 66, 132, 18); ctx.quadraticCurveTo(70, 36, 8, 18); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 2.5;
    const rand = rng(3);
    for (let i = 0; i < 14; i++) { const x = 18 + rand() * 104; ctx.beginPath(); ctx.moveTo(x, 30 + rand() * 6); ctx.lineTo(x + (rand() - 0.5) * 30, 44 + rand() * 12); ctx.stroke(); }
    tex.refresh();
    // glow mushroom: unlit and lit
    for (const [k, cap] of [["mush0", "#9b6f8c"], ["mush1", PAL.pink]]) {
      ({ tex, ctx } = canvas(scene, k, 70, 70));
      ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.lineJoin = "round";
      ctx.fillStyle = PAL.cream;
      ctx.beginPath(); ctx.moveTo(28, 34); ctx.quadraticCurveTo(26, 56, 24, 66); ctx.lineTo(44, 66); ctx.quadraticCurveTo(41, 50, 40, 34); ctx.fill(); ctx.stroke();
      ctx.fillStyle = cap;
      ctx.beginPath(); ctx.moveTo(6, 38); ctx.quadraticCurveTo(10, 4, 34, 4); ctx.quadraticCurveTo(62, 4, 64, 38); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = PAL.cream;
      for (const [x, y, r] of [[22, 20, 5], [42, 14, 4], [50, 28, 4]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
      tex.refresh();
    }
    // soft light brush for erasing darkness
    ({ tex, ctx } = canvas(scene, "brush", 256, 256));
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    tex.refresh();
    // HUD bells: full and spent
    for (const [k, fill] of [["bell1", PAL.gold], ["bell0", null]]) {
      ({ tex, ctx } = canvas(scene, k, 64, 64));
      ctx.lineWidth = 4; ctx.strokeStyle = fill ? PAL.ink : "rgba(255,243,220,.45)"; ctx.lineJoin = "round";
      ctx.fillStyle = fill || "rgba(0,0,0,0)";
      ctx.beginPath(); ctx.moveTo(10, 48); ctx.quadraticCurveTo(16, 42, 16, 30); ctx.quadraticCurveTo(16, 10, 32, 10); ctx.quadraticCurveTo(48, 10, 48, 30); ctx.quadraticCurveTo(48, 42, 54, 48); ctx.closePath();
      if (fill) ctx.fill();
      ctx.stroke();
      ctx.beginPath(); ctx.arc(32, 53, 5, 0, Math.PI * 2); if (fill) ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(32, 7, 3.5, 0, Math.PI * 2); ctx.stroke();
      tex.refresh();
    }
  };
})(window);
