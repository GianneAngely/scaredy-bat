// Shared UI bits: save data, doodle buttons, centred text stacks.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  SB.FONT = "Gaegu, sans-serif";
  const KEY = "scaredybat.v1";

  SB.save = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)) || { stars: {} }; } catch { return { stars: {} }; } },
    stars(i) { return this.load().stars[i] || 0; },
    setStars(i, n) {
      const d = this.load();
      if ((d.stars[i] || 0) >= n) return;
      d.stars[i] = n;
      try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ }
    },
    unlocked(i) { return i === 0 || this.stars(i - 1) > 0; },
  };

  // a rounded, ink-outlined button: returns a container with .setScale/.setPosition; fn runs on tap
  SB.button = function (scene, label, fn, opts = {}) {
    const size = opts.size || 30, padX = size * 0.7, padY = size * 0.28;
    const t = scene.add.text(0, 0, label, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: "700", color: opts.color || "#1d1622" }).setOrigin(0.5);
    const w = Math.max(opts.minW || 0, t.width + padX * 2), h = t.height + padY * 2;
    const g = scene.add.graphics();
    g.fillStyle(0x1d1622, 1).fillRoundedRect(-w / 2 + 3, -h / 2 + 5, w, h, h * 0.4);
    g.fillStyle(opts.fill ?? 0xf6c445, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h * 0.4);
    g.lineStyle(4, 0x1d1622, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h * 0.4);
    const c = scene.add.container(0, 0, [g, t]).setSize(w, h).setInteractive({ useHandCursor: true });
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); SB.audio.init(); SB.audio.play("click"); fn(); });
    c.on("pointerover", () => g.setAlpha(0.85));
    c.on("pointerout", () => g.setAlpha(1));
    return c;
  };
})(window);
