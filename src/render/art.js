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

  const S = 2; // texture supersampling
  SB.art = { rng, canvas, blob }; // shared with cave.js and pip.js

  // Friend placeholders (simple shapes until the friend designs are picked). Textures f_<kind>, facing right.
  const FRIEND = {
    moley(ctx) {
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
    },
    ribbit(ctx) {
      ctx.fillStyle = "#8fe3b8";
      ctx.beginPath(); ctx.ellipse(0, 8, 19, 13, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      for (const x of [-8, 8]) { ctx.beginPath(); ctx.arc(x, -4, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = PAL.ink;
      for (const x of [-7, 9]) { ctx.beginPath(); ctx.arc(x, -4, 2.6, 0, Math.PI * 2); ctx.fill(); }
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(2, 8, 7, 0.2, Math.PI - 0.2); ctx.stroke(); ctx.lineWidth = 4;
      ctx.fillStyle = "#8fe3b8";
      for (const x of [-14, 12]) { ctx.beginPath(); ctx.ellipse(x, 21, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    },
    tiny(ctx) {
      ctx.lineWidth = 3;
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.moveTo(s * 8, 8 + i * 4); ctx.quadraticCurveTo(s * 20, 2 + i * 6, s * 22, 20 + i * 2); ctx.stroke();
      }
      ctx.lineWidth = 4;
      ctx.fillStyle = "#c9a6ef";
      blob(ctx, 0, 8, 15, rng(5), 14, 0.25); ctx.fill(); ctx.stroke();
      ctx.fillStyle = PAL.cream;
      for (const x of [-5, 6]) { ctx.beginPath(); ctx.arc(x, 4, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = PAL.ink;
      for (const x of [-4, 7]) { ctx.beginPath(); ctx.arc(x, 5, 2, 0, Math.PI * 2); ctx.fill(); }
    },
    shelly(ctx) {
      ctx.fillStyle = "#ffc29a";
      ctx.beginPath(); ctx.moveTo(-20, 20); ctx.lineTo(18, 20); ctx.quadraticCurveTo(26, 20, 24, 6); ctx.quadraticCurveTo(22, 0, 16, 4); ctx.lineTo(12, 14); ctx.lineTo(-20, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.5; for (const dx of [0, 5]) { ctx.beginPath(); ctx.moveTo(18 + dx, 4); ctx.lineTo(16 + dx * 1.6, -6); ctx.stroke(); } ctx.lineWidth = 4;
      ctx.fillStyle = "#4fc9b8";
      ctx.beginPath(); ctx.arc(-3, 2, 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 3; ctx.beginPath();
      for (let a = 0; a < 10; a += 0.2) { const r = 12 - a * 1.1; ctx.lineTo(-3 + Math.cos(a) * r, 2 + Math.sin(a) * r); }
      ctx.stroke(); ctx.lineWidth = 4;
      ctx.fillStyle = PAL.ink; ctx.beginPath(); ctx.arc(21, 9, 2, 0, Math.PI * 2); ctx.fill();
    },
    dusty(ctx) {
      ctx.fillStyle = "#ffe27a";
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(s * 15, -2, 14, 11, s * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(s * 12, 14, 9, 7, -s * 0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = "#fff1cf";
      ctx.beginPath(); ctx.ellipse(0, 6, 8, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2.5; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 3, -6); ctx.quadraticCurveTo(s * 6, -16, s * 12, -18); ctx.stroke(); } ctx.lineWidth = 4;
      ctx.fillStyle = PAL.ink; for (const x of [-3, 3]) { ctx.beginPath(); ctx.arc(x, 0, 1.8, 0, Math.PI * 2); ctx.fill(); }
    },
  };
  SB.drawFriends = function (scene) {
    for (const kind of Object.keys(FRIEND)) {
      const { tex, ctx } = canvas(scene, `f_${kind}`, 64 * S, 64 * S);
      ctx.setTransform(S, 0, 0, S, 32 * S, 34 * S);
      ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.lineJoin = "round"; ctx.lineCap = "round";
      FRIEND[kind](ctx);
      tex.refresh();
    }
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
    // falling stalactite: coral spike, origin at its top
    ({ tex, ctx } = canvas(scene, "stal", 44, 48));
    ctx.lineWidth = 4; ctx.strokeStyle = PAL.ink; ctx.lineJoin = "round"; ctx.fillStyle = PAL.coral;
    ctx.beginPath(); ctx.moveTo(4, 2); ctx.quadraticCurveTo(12, 24, 22, 44); ctx.quadraticCurveTo(29, 22, 40, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(18, 9); ctx.lineTo(20, 26); ctx.stroke();
    tex.refresh();
    // cave spider (the scary kind): dark body, red-ringed eyes
    ({ tex, ctx } = canvas(scene, "spider", 64, 56));
    ctx.translate(32, 28); ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; ctx.lineCap = "round";
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(s * 6, -4 + i * 4); ctx.quadraticCurveTo(s * 20, -14 + i * 8, s * 28, 2 + i * 7); ctx.stroke(); }
    ctx.fillStyle = "#3a2f45"; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#fff3dc"; for (const x of [-5, 5]) { ctx.beginPath(); ctx.arc(x, -2, 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = "#e23d4b"; for (const x of [-5, 5]) { ctx.beginPath(); ctx.arc(x, -1, 2, 0, Math.PI * 2); ctx.fill(); }
    tex.refresh();
    // firefly
    ({ tex, ctx } = canvas(scene, "firefly", 32, 32));
    ctx.translate(16, 16); ctx.lineWidth = 2.5; ctx.strokeStyle = PAL.ink;
    ctx.fillStyle = "rgba(255,255,255,.85)"; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * 6, -5, 6, 4, s * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = "#ffe95c"; ctx.beginPath(); ctx.arc(0, 3, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    tex.refresh();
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
