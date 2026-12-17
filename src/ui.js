// Shared UI bits: save data, settings, Flow-made doodle buttons and panels.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  SB.FONT = "Gaegu, sans-serif";
  // device pixels per CSS pixel the game draws at (1 on plain screens, 2 on retina and phones)
  SB.D = Math.min(2, Math.max(1, root.devicePixelRatio || 1));
  SB.vw = () => SB.game.scale.width / SB.D; // the screen in CSS px: every layout works in these
  SB.vh = () => SB.game.scale.height / SB.D;
  // a camera that shows CSS-px world coordinates at full device resolution (origin top-left)
  SB.cam = (cam) => cam.setOrigin(0, 0).setSize(SB.game.scale.width, SB.game.scale.height).setZoom(SB.D);
  // a pointer in CSS px (Phaser reports device px)
  SB.px = (p) => ({ x: p.x / SB.D, y: p.y / SB.D });
  // text is rasterised at device resolution too
  const addText = Phaser.GameObjects.GameObjectFactory.prototype.text;
  // Phaser sizes text from "|MÉqgy"; Gaegu's É accent sits ~16 px above any letter we write, which left empty space on
  // top of every text box and made cards look top-heavy. Plain text measures with plain letters (♥ ✿ ◀ ▶ ▲ keep the default).
  const plain = (t) => /^[\x20-\x7E×…\n]*$/.test([].concat(t ?? "").join("\n"));
  Phaser.GameObjects.GameObjectFactory.prototype.text = function (x, y, t, style = {}) { return addText.call(this, x, y, t, { resolution: SB.D, ...(plain(t) ? { testString: "|Mdflgjqy" } : {}), ...style }); };
  // word wrap leaves the space it broke at on the end of the line, so centred lines sat half a space left of centre
  // and the text box reached a space past the last letter (uneven card padding)
  const wrap = Phaser.GameObjects.Text.prototype.basicWordWrap;
  Phaser.GameObjects.Text.prototype.basicWordWrap = function (...a) { return wrap.apply(this, a).replace(/ +\n/g, "\n").replace(/ +$/, ""); };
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

  // The one spacing scale: every margin, padding and gap in every layout is one of these (CSS px, not scaled).
  // Panels get G.m inner padding on all four sides; groups are G.m apart, items in a group G.s, tight pairs G.xs.
  const G = SB.GAP = { xs: 8, s: 16, m: 24, l: 32 };
  SB.CARD_PAD = G.m + 14; // a card's padding plus its ink border (SB.panel inset), for fitting cards on screen

  // the box a layout reasons about: a button's tap area (its container size), else what is drawn
  SB.box = (o) => {
    if (o.type === "Container" && o.width) { const w = o.width * Math.abs(o.scaleX), h = o.height * Math.abs(o.scaleY); return new Phaser.Geom.Rectangle(o.x - w / 2, o.y - h / 2, w, h); }
    return o.getBounds();
  };
  SB.bbox = (items) => {
    const bs = items.filter((o) => o.visible !== false).map(SB.box);
    const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y)), x1 = Math.max(...bs.map((b) => b.right)), y1 = Math.max(...bs.map((b) => b.bottom));
    return new Phaser.Geom.Rectangle(x0, y0, x1 - x0, y1 - y0);
  };
  // a soft echo ring (radius rad(angle), width w) as one seamless band: a see-through line stroke doubles up where its
  // segments meet and shows little ticks all around the ring
  SB.ring = (g, cx, cy, rad, w, color, alpha) => {
    g.fillStyle(color, alpha);
    let p = null;
    for (let j = 0; j <= 96; j++) {
      const th = (j % 96) / 96 * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), r = rad(th);
      const q = [cx + c * (r - w / 2), cy + s * (r - w / 2), cx + c * (r + w / 2), cy + s * (r + w / 2)];
      if (p) g.fillTriangle(p[0], p[1], p[2], p[3], q[0], q[1]).fillTriangle(p[2], p[3], q[2], q[3], q[0], q[1]);
      p = q;
    }
  };
  // move a group so its bounding box is centred on (cx, cy)
  SB.centerOn = (items, cx, cy) => {
    const b = SB.bbox(items), dx = cx - b.centerX, dy = cy - b.centerY;
    items.forEach((o) => o.setPosition(o.x + dx, o.y + dy));
  };
  // stack items top to bottom from y (centred on x), each followed by its gap; returns the y after the last one
  SB.stack = (items, x, y, gaps) => {
    items.forEach((o, i) => {
      if (o.visible === false) return;
      const h = SB.box(o).height;
      o.setPosition(x, y + h / 2);
      y += h + (Array.isArray(gaps) ? gaps[i] ?? G.s : gaps);
    });
    return y;
  };
  // a row of items side by side, centred on (cx, cy), G.s apart
  SB.row = (items, cx, cy, gap = G.s) => {
    const ws = items.map((o) => SB.box(o).width), tw = ws.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
    let x = cx - tw / 2;
    items.forEach((o, i) => { o.setPosition(x + ws[i] / 2, cy); x += ws[i] + gap; });
    return tw;
  };
  // fit a panel around its content with the same padding on all four sides; returns the spacing check for it
  // (pad is measured from the inside of the card's ink border, which is card.inset px in from its bounds)
  SB.wrap = (name, card, items, pad = G.m) => {
    const b = SB.bbox(items), p = pad + (card.inset || 0);
    card.fit(b.width + 2 * p, b.height + 2 * p);
    card.setPosition(b.centerX, b.centerY);
    return { name, kind: "panel", card, pad: p, items };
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
    card.inset = Math.round(13 * k); // the Flow card has 6 px of clear edge and a 7 px ink line (source px)
    return card;
  };

  // a doodle button: returns a container with .setScale/.setPosition; fn runs on tap
  // a card's main action (opts.primary) is teal, the ping's colour: the Flow button recoloured, same ink outline;
  // the other choices on that card are cream (opts.cream)
  SB.primaryTex = function (scene) {
    if (!scene.textures.exists("btn_primary")) {
      const src = scene.textures.get("btn").getSourceImage(), c = scene.textures.createCanvas("btn_primary", src.width, src.height), x = c.getContext();
      x.drawImage(SB.art.tone(src, "hue-rotate(110deg) brightness(0.92)"), 0, 0); c.refresh();
    }
    return "btn_primary";
  };
  SB.button = function (scene, label, fn, opts = {}) {
    const size = Math.round((opts.size || 30) * SB.textK());
    const t = scene.add.text(0, -size * 0.06, label, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: "700", color: "#1d1622" }).setOrigin(0.5);
    const w = Math.max(opts.minW || 0, t.width + size * 1.5), h = Math.max(size * 1.75, 50); // 50: a finger-sized target
    const bg = SB.slice(scene, opts.primary ? SB.primaryTex(scene) : opts.cream ? "btn_cream" : "btn", w, h);
    const c = scene.add.container(0, 0, [bg, t]).setSize(w, h).setInteractive({ useHandCursor: true });
    c.bg = bg; c.label = t;
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); SB.audio.init(); SB.audio.play("click"); fn(); });
    // set its width (before scaling), to line a button up with its neighbours; the label shrinks only if it must
    c.setW = (nw) => { bg.setSize(nw / bg.scaleX, bg.height); c.setSize(nw, h); c.input.hitArea.width = nw; t.setScale(Math.min(1, (nw - size * 0.7) / t.width)); return c; };
    c.base = 0xffffff; // its colour at rest (the chosen option in Settings is yellow)
    c.on("pointerover", () => c.base === 0xffffff && bg.setTint(0xfff3dc));
    c.on("pointerout", () => bg.setTint(c.base));
    return c;
  };

  // a round icon button (gear, sound): Flow-made icon, tap area a little bigger than the icon
  // a slider for a 0-1 value: a Flow-made round knob that stays inside its track, so the track's ends line up with the
  // ink edges of the buttons around it (E: the clear edge of the button picture); onChange(v) while dragging, tap anywhere on it
  SB.slider = function (scene, width, value, onChange) {
    const h = 50, K = 20, E = 4, track = scene.add.rectangle(0, 0, width - 2 * E, 12, 0x1d1622, 0.85).setStrokeStyle(2, 0x1d1622);
    const fill = scene.add.rectangle(0, 0, 10, 10, 0xf6c445).setOrigin(0, 0.5);
    const knob = scene.add.image(0, 0, "btn_round");
    knob.setScale(2 * K / knob.height);
    const c = scene.add.container(0, 0, [track, fill, knob]).setSize(width, h).setInteractive({ useHandCursor: true, draggable: true });
    const x0 = () => E + K - width / 2, run = () => width - 2 * (E + K); // the knob's leftmost place and how far it goes
    const set = (v, fire = true) => {
      v = Math.max(0, Math.min(1, Math.round(v * 20) / 20));
      c.value = v; knob.x = x0() + run() * v; fill.setPosition(E + 1 - width / 2, 0).setSize(knob.x - fill.x, 10);
      if (fire) onChange(v);
    };
    const at = (p) => { const m = c.getWorldTransformMatrix(), lx = (SB.px(p).x - m.tx) / m.scaleX; set((lx - x0()) / run()); };
    c.on("pointerdown", (p, x, y, e) => { e?.stopPropagation(); at(p); });
    c.on("drag", (p) => at(p));
    set(value, false);
    c.setValue = (v) => set(v, false);
    c.setW = (nw) => { width = nw; track.setSize(nw - 2 * E, 12); c.setSize(nw, h); c.input.hitArea.width = nw; set(c.value, false); return c; };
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
