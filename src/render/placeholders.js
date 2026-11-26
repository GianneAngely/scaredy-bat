// DEV ONLY until the Flow art is packed: fills any missing art key with the old code-drawn M3 pieces or a flat
// stand-in so the game runs. Never shipped: tools/build-zip.sh refuses to zip while this file is in index.html.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  SB.placeholders = function (scene) {
    const missing = Object.keys(SB.ART).filter((k) => !scene.textures.exists(k));
    if (!missing.length) return;
    console.warn("placeholder art for", missing.length, "keys");
    SB.drawBat?.(scene); SB.drawFriends?.(scene); SB.drawProps?.(scene);
    const alias = { pip_up: "bat0", pip_mid: "bat1", pip_down: "bat2", pip_ping: "batPing", pip_scared: "batScared", pip_happy: "bat1", mush_off: "mush0", mush_on: "mush1", bell_on: "bell1", bell_off: "bell0" };
    for (const k of missing) {
      const from = alias[k] || (scene.textures.exists(k + "_old") ? k + "_old" : null);
      const t = scene.textures.createCanvas(k, 64, 64), ctx = t.getContext();
      if (from && scene.textures.exists(from)) {
        const src = scene.textures.get(from).getSourceImage();
        t.setSize(src.width, src.height); ctx.drawImage(src, 0, 0);
      } else {
        ctx.fillStyle = k.startsWith("st_") || k.startsWith("bg_") || k === "title" ? "#4a3f52" : k.startsWith("rock_") ? "#5e4f58" : "#f6c445";
        ctx.fillRect(0, 0, 64, 64); ctx.fillStyle = "#1d1622"; ctx.font = "10px sans-serif"; ctx.fillText(k, 2, 34);
      }
      t.refresh();
    }
  };
})(window);
