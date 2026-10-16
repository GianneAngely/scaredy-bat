// Pip, drawn in code in the doodle style of concept/doodle/icon-sheet1-dark.jpg: a round charcoal bat-icon
// silhouette (round head, pointed ears, scalloped wings), thick ink outline, small eyes with bright highlights, two fangs.
// Textures: bat0 bat1 bat2 (wings up / level / down), batPing (mouth open), batScared (wrapped in wings).
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const INK = "#141018", FUR = "#2b2834", BONE = "#4b4658", CREAM = "#fff6e4";
  const S = 3, CW = 150, CH = 112, OX = 75, OY = 60; // canvas in "Pip units" * S
  SB.PIP_SCALE = 0.7 / S; // one Pip unit = 0.7 world px

  // wing outline for side s (1 right, -1 left); lift > 0 raises the tip
  function wing(ctx, s, L) {
    const tip = [s * 64, -22 - L], pts = [[s * 54, 4 - L * 0.55], [s * 40, 11 - L * 0.3], [s * 25, 15 - L * 0.12], [s * 11, 12]];
    ctx.moveTo(s * 8, -4);
    ctx.quadraticCurveTo(s * 28, -30 - L * 0.9, tip[0], tip[1]);
    let prev = tip;
    for (const p of pts) {
      ctx.quadraticCurveTo((prev[0] + p[0]) / 2 - s * 2, (prev[1] + p[1]) / 2 - 9, p[0], p[1]);
      prev = p;
    }
    ctx.closePath();
    return { tip, pts };
  }

  function ears(ctx, back = 0) {
    for (const s of [1, -1]) {
      ctx.moveTo(s * 3, -24);
      ctx.quadraticCurveTo(s * (9 + back), -31, s * (13 + back * 1.5), -37 + back * 2);
      ctx.quadraticCurveTo(s * (15 + back), -26, s * 12, -17);
      ctx.closePath();
    }
  }

  // ink pass (thick stroke of every shape) then fill pass: only the outer silhouette keeps its outline
  function silhouette(ctx, shapes) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    for (const f of shapes) { ctx.beginPath(); f(); ctx.stroke(); }
    ctx.fillStyle = FUR;
    for (const f of shapes) { ctx.beginPath(); f(); ctx.fill(); }
  }

  function face(ctx, mood) {
    // eyes: black with a big and a small highlight so they read on the dark fur
    for (const s of [1, -1]) {
      ctx.fillStyle = "#07050a";
      ctx.beginPath(); ctx.ellipse(s * 5.6, -12, mood === "scared" ? 3.2 : 2.7, mood === "scared" ? 3.8 : 3.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(s * 5.6 - 1, -13.3, 1.25, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s * 5.6 + 1, -10.6, 0.55, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "rgba(255,111,181,.45)";
    for (const s of [1, -1]) { ctx.beginPath(); ctx.ellipse(s * 10, -7.5, 2.6, 1.5, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    if (mood === "ping") {
      ctx.fillStyle = "#ff8fb1";
      ctx.beginPath(); ctx.ellipse(0, -4.5, 2.4, 2.8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }
    // little "w" mouth and two fangs
    ctx.beginPath(); ctx.moveTo(-3, -6.5); ctx.quadraticCurveTo(-1.5, -5, 0, -6.3); ctx.quadraticCurveTo(1.5, -5, 3, -6.5); ctx.stroke();
    ctx.fillStyle = CREAM;
    for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(s * 0.8, -6); ctx.lineTo(s * 2.8, -6); ctx.lineTo(s * 1.9, -3.3); ctx.closePath(); ctx.fill(); }
    if (mood === "scared") {
      ctx.lineWidth = 1.6;
      for (const s of [1, -1]) { ctx.beginPath(); ctx.moveTo(s * 3, -17.5); ctx.lineTo(s * 8.5, -16); ctx.stroke(); }
    }
  }

  function flyFrame(ctx, L, mood) {
    let bones = [];
    silhouette(ctx, [
      () => { bones.push(wing(ctx, 1, L)); },
      () => { bones.push(wing(ctx, -1, L)); },
      () => ctx.ellipse(0, 5, 14, 15, 0, 0, Math.PI * 2),
      () => ctx.arc(0, -12, 14, 0, Math.PI * 2),
      () => ears(ctx),
      () => { for (const s of [1, -1]) { ctx.moveTo(s * 9, 21); ctx.ellipse(s * 6, 21, 3, 2.4, 0, 0, Math.PI * 2); } },
    ]);
    bones = bones.slice(-2); // the fill pass redrew the wings; keep one set
    // wing bones: shoulder to wrist, wrist to the tip and to each scallop point
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    for (const [i, s] of [[0, 1], [1, -1]]) {
      const b = bones[i], wrist = [s * 27, -19 - L * 0.75];
      ctx.beginPath(); ctx.moveTo(s * 12, -3); ctx.lineTo(wrist[0], wrist[1]); ctx.stroke();
      for (const p of [b.tip, ...b.pts.slice(0, 3)]) { ctx.beginPath(); ctx.moveTo(wrist[0], wrist[1]); ctx.lineTo(p[0] * 0.92, p[1] - 3); ctx.stroke(); }
    }
    // chest fluff tick
    ctx.beginPath(); ctx.moveTo(-3, 4); ctx.lineTo(0, 7); ctx.lineTo(3, 4); ctx.stroke();
    face(ctx, mood);
  }

  function scaredFrame(ctx) {
    // wrapped in its own wings like a little cloak, ears pinned back, a sweat drop
    silhouette(ctx, [
      () => {
        ctx.moveTo(-15, -6);
        ctx.quadraticCurveTo(-21, 8, -17, 22);
        for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(-17 + i * 8.5 + 4.25, 26 - 6, -17 + (i + 1) * 8.5, 22 + (i % 2 ? -1 : 2));
        ctx.quadraticCurveTo(21, 8, 15, -6);
        ctx.closePath();
      },
      () => ctx.arc(0, -12, 14, 0, Math.PI * 2),
      () => ears(ctx, 3),
    ]);
    ctx.strokeStyle = BONE;
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-15, 2); ctx.quadraticCurveTo(-2, 8, 12, 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 6); ctx.lineTo(-4, 21); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 11); ctx.lineTo(7, 21); ctx.stroke();
    face(ctx, "scared");
    ctx.fillStyle = "#7fd8ff";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(17, -26); ctx.quadraticCurveTo(13, -19, 17, -17); ctx.quadraticCurveTo(21, -19, 17, -26); ctx.fill(); ctx.stroke();
  }

  SB.drawBat = function (scene) {
    const make = (key, f) => {
      const { tex, ctx } = SB.art.canvas(scene, key, CW * S, CH * S);
      ctx.setTransform(S, 0, 0, S, OX * S, OY * S);
      f(ctx);
      tex.refresh();
    };
    [14, 0, -16].forEach((L, i) => make(`bat${i}`, (ctx) => flyFrame(ctx, L, "fly")));
    make("batPing", (ctx) => flyFrame(ctx, 4, "ping"));
    make("batScared", scaredFrame);
  };
})(window);
