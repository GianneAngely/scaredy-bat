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
    gems(i) { return this.load().gems?.[i] || 0; },
    setGems(i, n) { const d = this.load(); d.gems = d.gems || {}; if ((d.gems[i] || 0) < n) { d.gems[i] = n; this.write(d); } },
    totalGems() { return Object.values(this.load().gems || {}).reduce((a, b) => a + b, 0); },
    reset() { this.write({ stars: {} }); },
    seen(story) { return !!this.load().seen?.[story]; },
    setSeen(story) { const d = this.load(); d.seen = { ...d.seen, [story]: 1 }; this.write(d); },
  };

  // UI scale for a W x H screen: from the short side, never below 0.9, so a 30 px button stays at least 48 px
  // tall (finger size) on a phone, and never above 1.25 on big screens
  SB.uiScale = (W, H) => Math.max(0.9, Math.min(1.25, Math.min(W, H) / 600));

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
    const size = Math.round((opts.size || 30) * SB.textK());
    const t = scene.add.text(0, -size * 0.06, label, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: "700", color: "#1d1622" }).setOrigin(0.5);
    const w = Math.max(opts.minW || 0, t.width + size * 1.5), h = Math.max(size * 1.75, 50); // 50: a finger-sized target
    const bg = SB.slice(scene, opts.cream ? "btn_cream" : "btn", w, h);
    const c = scene.add.container(0, 0, [bg, t]).setSize(w, h).setInteractive({ useHandCursor: true });
    c.bg = bg; c.label = t;
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); SB.audio.init(); SB.audio.play("click"); fn(); });
    c.on("pointerover", () => bg.setTint(0xfff3dc));
    c.on("pointerout", () => bg.clearTint());
    return c;
  };

  // a round icon button (gear, sound): Flow-made icon, tap area a little bigger than the icon
  // a slider for a 0-1 value: a Flow-made round knob on a track; onChange(v) while dragging, tap anywhere on it
  SB.slider = function (scene, width, value, onChange) {
    const h = 56, track = scene.add.rectangle(0, 0, width, 12, 0x1d1622, 0.85).setStrokeStyle(2, 0x1d1622);
    const fill = scene.add.rectangle(-width / 2, 0, width * value, 12, 0xf6c445).setOrigin(0, 0.5);
    const knob = scene.add.image(0, 0, "btn_round");
    knob.setScale(40 / knob.height);
    const c = scene.add.container(0, 0, [track, fill, knob]).setSize(width + 40, h).setInteractive({ useHandCursor: true, draggable: true });
    const set = (v, fire = true) => {
      v = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
      c.value = v; fill.width = width * v; knob.x = -width / 2 + width * v;
      if (fire) onChange(v);
    };
    const at = (p) => { const m = c.getWorldTransformMatrix(), lx = (p.x - m.tx) / m.scaleX; set((lx + width / 2) / width); };
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); at(p); });
    c.on("drag", (p) => at(p));
    set(value, false);
    c.setValue = (v) => set(v, false);
    return c;
  };

  SB.iconButton = function (scene, key, size, fn) {
    const img = scene.add.image(0, 0, key);
    img.setScale(size / img.height);
    const c = scene.add.container(0, 0, [img]).setSize(size * 1.2, size * 1.2).setInteractive({ useHandCursor: true });
    c.img = img;
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); SB.audio.init(); SB.audio.play("click"); fn(); });
    return c;
  };
})(window);
