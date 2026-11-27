// Shared UI bits: save data, settings, Flow-made doodle buttons and panels.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  SB.FONT = "Gaegu, sans-serif";
  SB.NIGHT = 0x1c1f3a;
  const KEY = "scaredybat.v1";

  SB.save = {
    load() { try { return JSON.parse(localStorage.getItem(KEY)) || { stars: {} }; } catch { return { stars: {} }; } },
    write(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ } },
    stars(i) { return this.load().stars[i] || 0; },
    setStars(i, n) {
      const d = this.load();
      if ((d.stars[i] || 0) >= n) return;
      d.stars[i] = n;
      this.write(d);
    },
    unlocked(i) { return i === 0 || this.stars(i - 1) > 0; },
    seen(story) { return !!this.load().seen?.[story]; },
    setSeen(story) { const d = this.load(); d.seen = { ...d.seen, [story]: 1 }; this.write(d); },
  };

  // a Flow-made sticker stretched to w x h without stretching its rounded corners
  SB.slice = function (scene, key, w, h, corner = 0.42) {
    const src = scene.textures.get(key).getSourceImage(), k = h / src.height, c = Math.round(src.height * corner);
    const cx = Math.min(c, Math.floor(src.width / 2) - 1);
    return scene.add.nineslice(0, 0, key, undefined, Math.max(src.width * 0.2, w / k), src.height, cx, cx, c, c).setScale(k);
  };

  // a Flow-made paper card that keeps its ink outline at a fixed weight whatever its size; card.fit(w, h)
  SB.panel = function (scene) {
    const src = scene.textures.get("panel").getSourceImage(), c = Math.round(src.height * 0.3), k = 1.1;
    const card = scene.add.nineslice(0, 0, "panel", undefined, src.width, src.height, c, c, c, c).setScale(k);
    card.fit = (w, h) => card.setSize(Math.max(2 * c + 2, w / k), Math.max(2 * c + 2, h / k));
    return card;
  };

  // a doodle button: returns a container with .setScale/.setPosition; fn runs on tap
  SB.button = function (scene, label, fn, opts = {}) {
    const size = opts.size || 30;
    const t = scene.add.text(0, -size * 0.06, label, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: "700", color: "#1d1622" }).setOrigin(0.5);
    const w = Math.max(opts.minW || 0, t.width + size * 1.5), h = size * 1.75;
    const bg = SB.slice(scene, opts.cream ? "btn_cream" : "btn", w, h);
    const c = scene.add.container(0, 0, [bg, t]).setSize(w, h).setInteractive({ useHandCursor: true });
    c.bg = bg; c.label = t;
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); SB.audio.init(); SB.audio.play("click"); fn(); });
    c.on("pointerover", () => bg.setTint(0xfff3dc));
    c.on("pointerout", () => bg.clearTint());
    return c;
  };

  // a round icon button (gear, sound): Flow-made icon, tap area a little bigger than the icon
  SB.iconButton = function (scene, key, size, fn) {
    const img = scene.add.image(0, 0, key);
    img.setScale(size / img.height);
    const c = scene.add.container(0, 0, [img]).setSize(size * 1.2, size * 1.2).setInteractive({ useHandCursor: true });
    c.img = img;
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); SB.audio.init(); SB.audio.play("click"); fn(); });
    return c;
  };
})(window);
