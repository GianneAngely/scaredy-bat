// Title, level select, settings, pause, a yes/no confirm, and the wordless story panels.
// Every button is at least 48 px tall on a phone (SB.uiScale never goes below 0.9); text on cream cards is dark ink.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const INK = "#1d1622";
  const txt = (scene, s, size, color, bold = true, stroke = true) => scene.add.text(0, 0, s, { fontFamily: SB.FONT, fontSize: `${Math.round(size * SB.textK())}px`, fontStyle: bold ? "700" : "400", color, stroke: INK, strokeThickness: stroke ? Math.round(size / 6) : 0, align: "center" }).setOrigin(0.5);
  const ink = (scene, s, size, bold = true) => txt(scene, s, size, INK, bold, false);

  // Title key art: where Pip's rings and the friends sit in each picture (fractions of the art), used to keep
  // both in view on any screen and to place the title in the band between them
  const ART = {
    title: { ring: [0.494, 0.27, 0.106], keep: [0.07, 0.9], band: [0.40, 0.66] },
    title_tall: { ring: [0.51, 0.175, 0.246], keep: [0.06, 0.985], band: [0.33, 0.84] },
  };

  class Title extends Phaser.Scene {
    constructor() { super("Title"); }

    create() {
      this.cameras.main.setBackgroundColor(SB.NIGHT);
      this.bg = this.add.image(0, 0, "title");
      this.rings = this.add.graphics();
      this.flies = [0, 1, 2, 3, 4].map((i) => SB.fit(this.add.image(0, 0, "firefly")).setAlpha(0.9).setData("p", i * 1.7));
      this.title = this.add.container(0, 0, [..."Scaredy Bat"].map((ch) => txt(this, ch, 104, "#f6c445")));
      let x = 0;
      for (const t of this.title.list) { t.setOrigin(0, 0.5).setX(x); x += t.width * 0.86; }
      for (const t of this.title.list) t.x -= x / 2;
      this.title.setSize(x, 110);
      this.ends = this.add.graphics();
      this.sub = txt(this, "a little bat who is scared of the dark", 30, "#fff3dc", false);
      this.play = SB.button(this, "Play", () => this.go(), { size: 42, minW: 220 });
      this.gear = SB.button(this, "Settings", () => { this.scene.pause(); this.scene.launch("Settings", { from: "Title" }); }, { size: 28, cream: true, minW: 110 });
      this.input.keyboard.once("keydown-ENTER", () => this.go());
      this.input.keyboard.once("keydown-SPACE", () => this.go());
      this.input.once("pointerdown", () => { SB.audio.init(); SB.audio.music(); });
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.layout();
      // the first seconds: the title drops in letter by letter, the Play button breathes
      const calm = SB.calm();
      this.title.list.forEach((t, i) => { const y0 = t.y; t.y = y0 - 80; t.setAlpha(0); this.tweens.add({ targets: t, y: y0, alpha: 1, delay: 200 + i * 60, duration: calm ? 1 : 600, ease: "Bounce.easeOut" }); });
      // (never from alpha 0: Phaser skips input on invisible objects, so an early click on Play did nothing)
      [this.sub, this.play, this.gear].forEach((o, i) => { o.setAlpha(0.02); this.tweens.add({ targets: o, alpha: 1, delay: 300 + i * 120, duration: 400 }); });
      if (!calm) this.tweens.add({ targets: this.play, scale: { from: this.play.scale, to: this.play.scale * 1.06 }, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: 1500 });
    }

    go() {
      SB.audio.init(); SB.audio.music();
      if (SB.save.seen("intro")) this.scene.start("Select");
      else this.scene.start("Story", { story: "intro", next: ["Play", { level: 0 }] });
    }

    update(time) {
      const a = this.art, calm = SB.calm();
      if (!a) return;
      // Pip softly pings: every 2.8 s a set of four soft rings in the game's ping colours (gold, pink, lilac, teal)
      // rolls slowly out from him, easing out, each a gentle wave, fading in and out (a faint wide glow under a
      // thin line, so no hard edge). Drawn under the title and buttons; none with reduce motion. Fireflies drift.
      const g = this.rings.clear(), [rx, ry, rr] = a.ring;
      const cx = this.bg.x + (rx - 0.5) * this.bg.displayWidth, cy = this.bg.y + (ry - this.bg.originY) * this.bg.displayHeight, R = rr * this.bg.displayWidth;
      if (!calm) {
        const EVERY = 2800, LIFE = 3.2, COL = [0xffc21a, 0xff5fae, 0xa772ff, 0x18d0b4], lw = Math.max(5, R / 13);
        for (let n = Math.floor(time / EVERY); n >= Math.floor(time / EVERY) - 1; n--) {
          const age = (time - n * EVERY) / 1000;
          COL.forEach((c, k) => {
            const t = (age - k * 0.22) / LIFE;
            if (t <= 0 || t >= 1) return;
            const e = 1 - Math.pow(1 - t, 3), r = R * (0.75 + e * 2.4) - k * lw * 1.6;
            const al = Math.min(1, t / 0.12) * Math.pow(1 - t, 1.4) * (k ? 0.82 : 0.9);
            if (r < R * 0.6 || al < 0.01) return;
            const rad = (th) => r + Math.sin(th * 5 + age * 1.4 + k) * lw * 0.6 * (1 - t * 0.6);
            for (const [w, aa] of [[lw * 2.2, al * 0.22], [lw, al * 0.75], [lw * 0.45, al]]) SB.ring(g, cx, cy, rad, w, c, aa);
          });
        }
      }
      const W = SB.vw(), H = SB.vh();
      this.flies.forEach((f, i) => {
        const p = f.getData("p"), t = time / 1000 * (calm ? 0.2 : 1);
        f.setPosition(W * (0.5 + 0.42 * Math.sin(t * 0.13 + p * 2.3)), H * (0.45 + 0.3 * Math.sin(t * 0.21 + p)) + Math.sin(t * 3 + p) * 6).setAlpha(0.6 + Math.sin(t * 5 + i) * 0.3);
      });
      if (!calm) this.title.list.forEach((t, i) => { if (!this.tweens.isTweening(t)) t.setAngle(Math.sin(time / 500 + i * 0.7) * 3); });
    }

    layout() {
      const W = SB.vw(), H = SB.vh(), u = SB.uiScale(W, H);
      SB.cam(this.cameras.main);
      // the tall art only on phone-shaped portrait screens; tablets get the wide art (both keep Pip and friends)
      const key = W / H < 0.68 ? "title_tall" : "title", a = this.art = ART[key];
      this.bg.setTexture(key).setOrigin(0.5, 0);
      const iw = this.bg.width, ih = this.bg.height;
      let s = Math.max(W / iw, H / ih);
      // keep the rings and the friends in view: shrink a little if both cannot fit, then centre on them
      const span = (a.keep[1] - a.keep[0]) * ih;
      if (span * s > H) s = H / span;
      this.bg.setScale(s);
      const dh = ih * s, top = Math.min(0, Math.max(H - dh, H / 2 - ((a.keep[0] + a.keep[1]) / 2) * dh));
      this.bg.setPosition(W / 2, top);
      // a very low screen is wider than the art: its two ends fade into the night
      const gap = (W - iw * s) / 2, fade = Math.min(150, W * 0.16), n = SB.NIGHT, e = this.ends.clear();
      if (gap > 1) e.fillGradientStyle(n, n, n, n, 1, 0, 1, 0).fillRect(gap - 1, 0, fade, H).fillGradientStyle(n, n, n, n, 0, 1, 0, 1).fillRect(W - gap - fade + 1, 0, fade, H);
      // title, subtitle and Play stack (G.xs, then G.m apart), centred in the band between the rings and the friends;
      // Settings sits G.s from the top and right edges
      const G = SB.GAP, b0 = top + a.band[0] * dh, b1 = top + a.band[1] * dh, band = b1 - b0;
      const k = Math.min(u, (W - 2 * G.l) / this.title.width, band / 290);
      const showSub = band > 200 && W > 340;
      this.title.setScale(Math.max(0.42, k));
      this.sub.setVisible(showSub).setScale(Math.max(0.6, k)).setWordWrapWidth((W - 2 * G.l) / Math.max(0.6, k));
      this.play.setScale(Math.max(0.9, Math.min(u, k * 1.1)));
      const stack = showSub ? [this.title, this.sub, this.play] : [this.title, this.play];
      SB.stack(stack, W / 2, 0, showSub ? [G.xs, G.m] : [G.m]);
      SB.centerOn(stack, W / 2, (b0 + b1) / 2);
      this.gear.setScale(u);
      const gb = SB.box(this.gear);
      this.gear.setPosition(W - G.s - gb.width / 2, G.s + gb.height / 2);
    }
  }

  Title.prototype.spacing = function () { return [{ name: "corners", kind: "edges", parts: [[this.gear, "r"], [this.gear, "t"]] }]; };

  class Select extends Phaser.Scene {
    constructor() { super("Select"); }

    create() {
      this.cameras.main.setBackgroundColor(SB.NIGHT);
      this.bg = this.add.image(0, 0, "bg_0").setAlpha(0.5);
      this.head = txt(this, "Pick a cave", 56, "#f6c445");
      this.gems = this.add.container(0, 0, [this.add.image(-40, 0, "d_crystal"), txt(this, `${SB.save.totalGems()}/${SB.LEVELS.length * 3}`, 30, "#bfeaff").setOrigin(0, 0.5).setX(-18)]);
      this.gems.list[0].setScale(38 / this.gems.list[0].height);
      this.back = SB.button(this, "Back", () => this.scene.start("Title"), { size: 28, cream: true, minW: 100 });
      this.msg = txt(this, "", 28, "#fff3dc").setDepth(10).setAlpha(0);
      const areaKind = ["moley", "shelly", "tiny", "dusty"];
      this.rows = SB.AREAS.map((name, a) => ({
        label: txt(this, name, 30, "#3fc5b2").setOrigin(0, 0.5),
        icon: SB.fit(this.add.image(0, 0, `f_${areaKind[a]}`)),
        cells: SB.LEVELS.map((l, i) => [l, i]).filter(([l]) => l.area === a).map(([, i]) => this.cell(i)),
      }));
      this.input.keyboard.on("keydown-ESC", () => this.scene.start("Title"));
      this.input.keyboard.on("keydown-ENTER", () => this.start(this.firstOpen()));
      // the next cave to play breathes, so a returning player sees at once where they left off
      // (none once every cave has stars: firstOpen() falls back to cave 1 then)
      const next = SB.LEVELS.some((_, i) => !SB.save.stars(i) && SB.save.unlocked(i)) && this.rows.flatMap((r) => r.cells)[this.firstOpen()];
      if (!SB.calm() && next) this.tweens.add({ targets: next, angle: { from: -4, to: 4 }, duration: 700, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.layout();
    }

    firstOpen() {
      for (let i = 0; i < SB.LEVELS.length; i++) if (!SB.save.stars(i) && SB.save.unlocked(i)) return i;
      return 0;
    }

    cell(i) {
      const open = SB.save.unlocked(i), stars = SB.save.stars(i), size = 92;
      const bg = this.add.image(0, 0, open ? "cell" : "cell_lock");
      bg.setScale(size / bg.height);
      const parts = [bg];
      if (open) {
        parts.push(this.add.text(0, -12, String(i + 1), { fontFamily: SB.FONT, fontSize: "40px", fontStyle: "700", color: INK }).setOrigin(0.5));
        for (let k = 0; k < 3; k++) { const st = this.add.image((k - 1) * 22, 26, k < stars ? "star_on" : "star_off"); parts.push(st.setScale(22 / st.height)); }
      }
      const c = this.add.container(0, 0, parts).setSize(size, size).setInteractive({ useHandCursor: true });
      c.on("pointerdown", () => {
        SB.audio.init();
        if (open) { SB.audio.play("click"); this.start(i); return; }
        // a locked cave wiggles and says what opens it
        SB.audio.play("locked");
        this.tweens.add({ targets: c, angle: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 3, onComplete: () => c.setAngle(0) });
        this.msg.setText(`Finish cave ${i} first`).setPosition(SB.vw() / 2, Math.min(SB.vh() - 30, c.y + c.displayHeight * 0.75)).setAlpha(1);
        this.tweens.killTweensOf(this.msg);
        this.tweens.add({ targets: this.msg, alpha: 0, delay: 1400, duration: 400 });
      });
      return c;
    }

    start(i) { this.scene.start("Play", { level: i }); }

    layout() {
      const W = SB.vw(), H = SB.vh(), u = SB.uiScale(W, H);
      SB.cam(this.cameras.main);
      this.bg.setScale(Math.max(W / this.bg.width, H / this.bg.height)).setPosition(W / 2, H / 2);
      // header G.s from the edges: Back left, gems right, title centred (on its own line, G.xs lower, if it
      // does not fit between them). Below it the caves: one block per area (icon + name, G.xs, a row of 5 caves
      // G.xs apart), blocks G.m apart, in 1 column or 2 (G.l apart) on wide short screens, centred in the space left.
      const G = SB.GAP;
      this.back.setScale(u);
      const bb = SB.box(this.back);
      this.back.setPosition(G.s + bb.width / 2, G.s + bb.height / 2);
      this.gems.setScale(u).setPosition(0, 0);
      const gb = this.gems.getBounds();
      this.gems.setPosition(W - G.s - gb.right, this.back.y - gb.centerY);
      const hs = Math.min(u, (W - 2 * G.l) / this.head.width);
      this.head.setScale(hs);
      const room = W - 2 * (G.s + Math.max(bb.width, gb.width) + G.s);
      const own = this.head.displayWidth > room;
      this.head.setPosition(W / 2, own ? G.s + bb.height + G.xs + this.head.displayHeight / 2 : this.back.y);
      const top = Math.max(G.s + bb.height, this.head.y + this.head.displayHeight / 2) + G.m, bottom = H - G.m;
      const cols = W / H > 1.5 && H < 700 ? 2 : 1, per = 4 / cols;
      const ls = Math.max(0.75, Math.min(u, 1)), labelH = this.rows[0].label.height * ls;
      const byW = ((W - 2 * G.s - (cols - 1) * G.l) / cols - 4 * G.xs) / 5;
      const byH = ((bottom - top) - per * (labelH + G.xs) - (per - 1) * G.m) / per;
      const cell = Math.max(48, Math.min(120, byW, byH)), blockW = 5 * cell + 4 * G.xs, blockH = labelH + G.xs + cell;
      const totW = cols * blockW + (cols - 1) * G.l, totH = per * blockH + (per - 1) * G.m;
      const x0 = (W - totW) / 2, y0 = top + Math.max(0, (bottom - top - totH) / 2);
      this.rows.forEach((r, a) => {
        const bx = x0 + (a % cols) * (blockW + G.l), by = y0 + Math.floor(a / cols) * (blockH + G.m);
        r.icon.setScale(labelH / r.icon.height).setPosition(bx + r.icon.displayWidth / 2, by + labelH / 2);
        r.label.setScale(ls).setPosition(bx + r.icon.displayWidth + G.xs, by + labelH / 2);
        r.cells.forEach((c, i) => c.setScale(cell / 92).setPosition(bx + cell / 2 + i * (cell + G.xs), by + labelH + G.xs + cell / 2));
      });
      this.area = new Phaser.Geom.Rectangle(0, top, W, bottom - top);
    }
  }

  Select.prototype.spacing = function () {
    return [
      { name: "header", kind: "edges", parts: [[this.back, "l"], [this.back, "t"], [this.gems, "r"]] },
      { name: "caves", kind: "area", box: this.area, items: this.rows.flatMap((r) => [r.icon, r.label, ...r.cells]) },
    ];
  };

  // a card with rows; used by Settings and Pause. Content scrolls when it does not fit (drag or wheel).
  class Card extends Phaser.Scene {
    makeCard() {
      this.born = this.time.now;
      this.dim = this.add.rectangle(0, 0, 10, 10, 0x141224, 0.78).setOrigin(0).setScrollFactor(0);
      this.card = SB.panel(this);
      this.scrollMax = 0;
      this.input.on("wheel", (p, o, dx, dy) => this.scrollBy(dy));
      this.input.on("pointerdown", (p, over) => { this.drag = over.length ? null : { y: SB.px(p).y, s: this.cameras.main.scrollY }; });
      this.input.on("pointermove", (p) => { if (this.drag && p.isDown) this.cameras.main.scrollY = Math.max(0, Math.min(this.scrollMax, this.drag.s - (SB.px(p).y - this.drag.y))); });
      this.input.on("pointerup", () => (this.drag = null));
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
    }
    // keys pressed while the card was opening (the Esc that opened it) do not close it again
    key(name, fn) { this.input.keyboard.on(`keydown-${name}`, () => this.time.now - this.born > 250 && fn()); }
    scrollBy(dy) { this.cameras.main.scrollY = Math.max(0, Math.min(this.scrollMax, this.cameras.main.scrollY + dy)); }
    // centres the content on the screen and wraps the card around it (pad, G.m by default, on all sides); when it is taller
    // than the screen it starts G.s + G.m from the top and the card scrolls
    wrapCard(items, pad = SB.GAP.m) {
      const W = SB.vw(), H = SB.vh(), G = SB.GAP;
      SB.cam(this.cameras.main);
      this.dim.setSize(W, H);
      SB.centerOn(items, W / 2, H / 2);
      const b = SB.bbox(items);
      const p = pad + SB.CARD_PAD - G.m, tall = b.height + 2 * p > H - 2 * G.xs;
      if (tall) items.forEach((o) => o.setY(o.y + G.s + p - b.y));
      this.cardCheck = SB.wrap(this.scene.key, this.card, items, pad);
      const cb = this.card.getBounds();
      this.scrollMax = tall ? Math.max(0, cb.bottom + G.s - H) : 0;
      this.cameras.main.scrollY = Math.min(this.cameras.main.scrollY, this.scrollMax);
    }
    spacing() { return this.cardCheck ? [this.cardCheck] : []; }
  }

  // Settings: music and sound volume, controls, reduce motion, text size, full screen, reset progress.
  // Opens on top of the Title, the Pause card or (tests) on its own. Every choice is saved at once.
  class Settings extends Card {
    constructor() { super("Settings"); }

    init(data) { this.from = data?.from || "Title"; }

    create() {
      SB.cam(this.cameras.main);
      this.makeCard();
      this.build();
      this.key("ESC", () => this.done());
      this.key("ENTER", () => this.done());
      this.layout();
    }

    build() {
      this.children.list.filter((o) => o !== this.dim && o !== this.card).forEach((o) => o.destroy());
      const P = SB.prefs;
      this.head = txt(this, "Settings", 52, "#f6c445");
      const seg = (opts, cur, fn) => opts.map(([v, label]) => {
        const b = SB.button(this, label, () => { fn(v); this.refresh(); this.layout(); }, { size: 26, minW: 96, cream: true });
        b.v = v; b.cur = cur; return b;
      });
      this.rowsDef = [
        { label: "Music", ctl: [SB.slider(this, 240, P.get("music"), (v) => { SB.audio.init(); SB.audio.music(); P.set("music", v); })] },
        { label: "Sound", ctl: [SB.slider(this, 240, P.get("sfx"), (v) => { SB.audio.init(); P.set("sfx", v); SB.audio.play("click"); })] },
        { label: "Controls", ctl: seg([["keys", "Keys"], ["tap", "Tap"], ["drag", "Drag"]], () => SB.defaultScheme(), (v) => SB.saveScheme(v)), help: true },
        { label: "Motion", ctl: seg([["full", "Full"], ["reduced", "Reduced"]], () => P.get("motion"), (v) => P.set("motion", v)) },
        { label: "Text", ctl: seg([["normal", "Normal"], ["large", "Large"]], () => P.get("text"), (v) => { P.set("text", v); this.build(); this.layout(); }) },
      ];
      this.rowsDef.forEach((r) => { r.t = ink(this, r.label, 30); });
      this.help = ink(this, "", 24, false);
      this.extra = [SB.button(this, "Reset stars", () => this.confirmReset(), { size: 26, cream: true })];
      // (browsers allow full screen only once the finger or mouse button is up again)
      if (this.sys.game.device.fullscreen.available) this.extra.unshift(SB.button(this, "Full screen", () => this.input.once("pointerup", () => this.scale.toggleFullscreen()), { size: 26, cream: true }));
      this.close = SB.button(this, "Done", () => this.done(), { size: 26, primary: true });
      this.refresh();
    }

    confirmReset() {
      this.scene.pause();
      this.scene.launch("Confirm", { from: "Settings", text: "Reset every star and gem?\nThis cannot be undone.", yes: "Reset", no: "Keep", onYes: () => { SB.save.reset(); } });
    }

    refresh() {
      for (const r of this.rowsDef) for (const b of r.ctl) if (b.cur) {
        const on = b.cur() === b.v;
        b.bg.setTint(b.base = on ? 0xffd35c : 0xffffff); b.label.setColor(on ? INK : "#5d566e");
      }
    }

    done() {
      this.scene.stop();
      this.scene.resume(this.from);
    }

    // Rows of label + controls on one grid: labels start at the card's left edge, and every control (slider or row of
    // equal buttons) starts and ends on the same two lines; the buttons at the bottom span the whole card.
    // Narrow cards put the label above its controls. Short screens (a phone lying down) have Done beside the title, so it is
    // always in sight, and wide ones get two columns G.l apart.
    layout() {
      const W = SB.vw(), H = SB.vh(), G = SB.GAP;
      const big = SB.textK() > 1, u = Math.max(0.9, Math.min(SB.uiScale(W, H), (H - 2 * G.s - 2 * SB.CARD_PAD) / (big ? 630 : 560)));
      const short = H < 560, twoCol = short && W > 640, full = W - 2 * G.s - 2 * SB.CARD_PAD;
      const colW = twoCol ? Math.min(420 * u, (full - G.l) / 2) : Math.min(full, (big ? 670 : 570) * u);
      const stacked = !twoCol && colW < 480, gap = stacked || twoCol ? G.xs : G.s, down = H < 400 ? G.xs : G.s; // (a phone's browser bar leaves little height)
      const R = this.rowsDef, foot = short ? this.extra : [...this.extra, this.close];
      [this.head, this.help, ...R.flatMap((r) => [r.t, ...r.ctl]), ...this.extra, this.close].forEach((o) => o.setScale(u));
      const rowH = Math.max(...R.flatMap((r) => r.ctl.map((c) => SB.box(c).height)));
      const labelW = stacked ? 0 : Math.max(...R.map((r) => r.t.displayWidth)) + G.m;
      // items of equal width filling the line from x to x + w
      const fill = (items, x, y, w, g = gap) => {
        const each = (w - g * (items.length - 1)) / items.length;
        items.forEach((o, i) => o.setW(each / u).setPosition(x + each / 2 + i * (each + g), y + rowH / 2));
        return y + rowH;
      };
      const row = (r, x, y) => {
        r.t.setOrigin(0, 0.5).setPosition(x, y + (stacked ? r.t.displayHeight : rowH) / 2);
        if (stacked) y += r.t.displayHeight + G.xs / 2;
        y = fill(r.ctl, x + labelW, y, colW - labelW);
        if (r.help) {
          const w = twoCol ? 2 * colW + G.l : colW - labelW; // under its buttons (one line if it can), or along the card
          const say = SB.SCHEME_LABEL[SB.defaultScheme()];
          this.help.setWordWrapWidth(0).setText(say);
          if (this.help.displayWidth > w) this.help.setText(say.replace(/([:,]) (?!.*, )/, "$1\n")); // else two lines, split at its comma
          this.help.setWordWrapWidth(w / u).setPosition(twoCol ? x + this.help.displayWidth / 2 : x + colW - w / 2, y + G.xs + this.help.displayHeight / 2);
          y += G.xs + this.help.displayHeight;
        }
        return y + down;
      };
      // the bottom buttons: all in one line, else Done on a line of its own
      const footer = (x, y) => {
        const oneLine = foot.every((b) => (b.label.width + 20) * u <= (colW - gap * (foot.length - 1)) / foot.length);
        return oneLine || short ? fill(foot, x, y, colW) : fill([this.close], x, fill(this.extra, x, y, colW) + G.s, colW);
      };
      const cardW = twoCol ? 2 * colW + G.l : colW, headH = short ? rowH : this.head.displayHeight, top = headH + (short ? down : G.m);
      this.head.setPosition(short ? this.head.displayWidth / 2 : cardW / 2, headH / 2);
      const cols = twoCol ? [[R[0], R[1], R[2]], [R[3], R[4]]] : [R]; // the bottom buttons sit on the third line of the second column
      const ends = cols.map((c, i) => c.reduce((y, r) => row(r, i * (colW + G.l), y), top));
      footer(cardW - colW, ends[cols.length - 1] + (short ? 0 : G.m - down));
      if (short) fill([this.close], cardW - Math.min(colW / 2, 160 * u), 0, Math.min(colW / 2, 160 * u));
      this.wrapCard([this.head, this.help, ...R.flatMap((r) => [r.t, ...r.ctl]), ...this.extra, this.close], short ? G.s : G.m);
      this.lines = cols.map((c) => ({ name: "controls", kind: "lines", rows: c.map((r) => r.ctl) }));
    }

    spacing() { return [...super.spacing(), ...(this.lines || [])]; }
  }

  // Pause: big buttons, far from the play controls. Leaving the level asks first.
  class Pause extends Card {
    constructor() { super("Pause"); }

    init(data) { this.level = data?.level ?? 0; }

    create() {
      SB.cam(this.cameras.main);
      this.makeCard();
      this.head = txt(this, "Paused", 56, "#f6c445");
      this.btns = [
        SB.button(this, "Resume", () => this.resume(), { size: 34, minW: 240, primary: true }),
        SB.button(this, "Restart", () => { this.scene.stop(); this.scene.get("Play").restart(); }, { size: 30, minW: 240, cream: true }),
        SB.button(this, "Settings", () => { this.scene.pause(); this.scene.launch("Settings", { from: "Pause" }); }, { size: 30, minW: 240, cream: true }),
        SB.button(this, "Leave level", () => this.leave(), { size: 30, minW: 240, cream: true }),
      ];
      this.hint = ink(this, "Esc / P: resume   R: restart", 24, false);
      this.key("ESC", () => this.resume());
      this.key("P", () => this.resume());
      this.key("ENTER", () => this.resume()); // (Resume is the card's main action)
      this.key("R", () => { this.scene.stop(); this.scene.get("Play").restart(); });
      this.events.on("resume", () => this.layout());
      this.layout();
    }

    resume() { this.scene.stop(); this.scene.resume("Play"); }

    leave() {
      this.scene.pause();
      this.scene.launch("Confirm", { from: "Pause", text: "Leave this level?\nFriends you found will run back.", yes: "Leave", no: "Stay", stay: false, onYes: () => { const m = SB.game.scene; m.stop("Pause"); m.stop("Play"); m.start("Select"); } });
    }

    // heading, G.m, four buttons G.s apart, G.m, the key hint (not on touch screens)
    layout() {
      const u = SB.uiScale(SB.vw(), SB.vh()), G = SB.GAP;
      this.hint.setVisible(!SB.touch());
      const items = [this.head, ...this.btns, this.hint].filter((o) => o.visible);
      items.forEach((o) => o.setScale(u));
      SB.stack(items, 0, 0, items.map((o, i) => (i === 0 || i === this.btns.length ? G.m : G.s)));
      // short screens (phone landscape): the buttons go in two rows of two
      if (SB.bbox(items).height + 2 * SB.CARD_PAD > SB.vh() - 2 * G.s) {
        let y = SB.box(this.head).bottom + G.m;
        for (const pair of [this.btns.slice(0, 2), this.btns.slice(2)]) { const h = SB.box(pair[0]).height; SB.row(pair, 0, y + h / 2); y += h + G.s; }
        if (this.hint.visible) this.hint.setPosition(0, y - G.s + G.m + this.hint.displayHeight / 2);
      }
      this.wrapCard(items);
    }
  }

  // Confirm: a yes/no card on top of another scene
  class Confirm extends Card {
    constructor() { super("Confirm"); }
    init(data) { this.d = data; }
    create() {
      SB.cam(this.cameras.main);
      this.makeCard();
      this.q = ink(this, this.d.text, 30);
      // yes: do it, then back to the card below (unless the action leaves, stay: false)
      this.yes = SB.button(this, this.d.yes, () => { this.scene.stop(); this.d.onYes(); if (this.d.stay !== false) this.scene.resume(this.d.from); }, { size: 30, minW: 150 });
      this.no = SB.button(this, this.d.no, () => this.cancel(), { size: 30, minW: 150, cream: true });
      this.key("ESC", () => this.cancel());
      this.layout();
    }
    cancel() { this.scene.stop(); this.scene.resume(this.d.from); }
    // the question, G.m, then Stay / Leave side by side (G.s apart), or one under the other on narrow screens
    layout() {
      const W = SB.vw(), H = SB.vh(), u = SB.uiScale(W, H), G = SB.GAP;
      this.q.setScale(u).setWordWrapWidth((Math.min(W, 640) - 2 * G.s - 2 * SB.CARD_PAD) / u);
      [this.no, this.yes].forEach((b) => b.setScale(u));
      const y = SB.stack([this.q], 0, 0, G.m), bw = SB.box(this.no).width + SB.box(this.yes).width + G.s;
      if (bw <= W - 2 * G.s - 2 * SB.CARD_PAD) SB.row([this.no, this.yes], 0, y + SB.box(this.no).height / 2);
      else SB.stack([this.no, this.yes], 0, y, G.s);
      this.wrapCard([this.q, this.no, this.yes]);
    }
  }

  // the intro tells the goal in plain words under its panels (the rules are taught in cave 1, see tutorial.js)
  SB.STORY_TEXT = {
    intro: [
      "Pip the little bat lives in a cozy nest with his five best friends.",
      "One stormy night, a big gust blew his friends away into the dark caves!",
      "Pip is scared of the dark... but his friends are lost and need him.",
      "So Pip pings! His echo lights up the cave for a moment and shows where his friends hide.",
    ],
  };

  // Story: doodle panels, one at a time, slowly drifting, with a line of text under each (the intro);
  // tap / click / any key for the next one, Skip (or Esc) ends it
  class Story extends Phaser.Scene {
    constructor() { super("Story"); }

    init(data) {
      this.story = data?.story || "intro";
      this.next = data?.next || ["Select"];
      this.k = 0;
      this.ended = false; // (the scene object lives on: without this only the first story of a session could end)
    }

    create() {
      this.cameras.main.setBackgroundColor(SB.NIGHT); // the same night as the page around it (the strip next to a phone's camera)
      this.texts = SB.STORY_TEXT[this.story] || [];
      // pages: every panel, plus text-only pages when the story has more lines than panels
      this.keys = SB.STORIES[this.story].concat(this.texts.slice(SB.STORIES[this.story].length).map(() => null));
      this.img = this.add.image(0, 0, this.keys[0]);
      this.cap = txt(this, "", 28, "#fff3dc", true);
      this.old = this.add.image(0, 0, this.keys[0]).setVisible(false);
      this.dots = this.add.graphics();
      this.skip = SB.button(this, "Skip", () => this.end(), { size: 28, cream: true, minW: 110 });
      this.hint = txt(this, SB.touch() ? "tap to go on" : "click or press a key", 24, "#fff3dc", false).setAlpha(0.75);
      this.input.on("pointerdown", (p, over) => { if (!over.includes(this.skip)) this.advance(); });
      this.input.keyboard.on("keydown", (e) => (e.key === "Escape" ? this.end() : this.advance()));
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      SB.audio.music();
      this.show(0);
    }

    show(k) {
      const prev = this.k;
      this.k = k;
      this.tweens.killTweensOf(this.img);
      const key = this.keys[k];
      this.cap.setText(this.texts[k] || "").setAlpha(0);
      this.tweens.add({ targets: this.cap, alpha: 1, duration: 450, delay: 150 });
      if (!key) { this.img.setVisible(false); this.old.setVisible(false); this.shownAt = this.time.now; this.layout(); return; }
      this.img.setVisible(true);
      if (k > 0 && this.keys[prev]) { this.old.setTexture(this.keys[prev]).setVisible(true).setAlpha(1).setScale(this.img.scale).setPosition(this.img.x, this.img.y); this.tweens.add({ targets: this.old, alpha: 0, duration: 450 }); }
      this.img.setTexture(key).setAlpha(0);
      this.tweens.add({ targets: this.img, alpha: 1, duration: 450 });
      this.shownAt = this.time.now;
      this.layout();
      // a slow push-in on every panel (not with reduce motion)
      // (not under a caption: the panel would grow toward it and off centre)
      if (!SB.calm() && SB.vh() <= SB.vw() * 1.3 && !this.texts[k]) this.tweens.add({ targets: this.img, scale: this.img.scale * 1.05, duration: 6000, ease: "Sine.easeOut" });
    }

    advance() {
      if (this.time.now - this.shownAt < 350) return;
      if (this.k + 1 < this.keys.length) this.show(this.k + 1);
      else this.end();
    }

    end() {
      if (this.ended) return;
      this.ended = true;
      SB.save.setSeen(this.story);
      this.cameras.main.fadeOut(SB.calm() ? 0 : 250, 20, 18, 36);
      this.time.delayedCall(SB.calm() ? 0 : 260, () => this.scene.start(this.next[0], this.next[1]));
    }

    layout() {
      const W = SB.vw(), H = SB.vh(), u = SB.uiScale(W, H);
      SB.cam(this.cameras.main);
      // bottom bar: Skip G.s from the right and bottom edges, the page dots centred on the same line, the hint
      // G.s from the left (on tall phones the hint sits G.s under the panel instead). The panel is as big as fits
      // with G.s around it and centred in the space above the bar.
      // (inside a page like itch.io the right corner holds the page's own full screen icon: both ends move in a little)
      const G = SB.GAP, side = window.top === window ? G.s : Math.max(G.s, 48);
      this.skip.setScale(u);
      const kb = SB.box(this.skip), bar = kb.height + 2 * G.s, y = H - G.s - kb.height / 2;
      this.skip.setPosition(W - side - kb.width / 2, y);
      const tall = H > W * 1.3, textOnly = !this.keys[this.k];
      this.hint.setScale(u).setVisible(tall || W > 520);
      const hintH = tall ? this.hint.displayHeight + G.s : 0;
      const n = this.keys.length, step = 16 * u + G.xs;
      let dx = W / 2, dy = y; // the middle of the page dots
      this.low = H < 500 && W > H * 1.5 && !textOnly;
      if (this.low) {
        // a phone lying down: the panel takes the full height. The words stand beside it with the dots under them, the hint
        // and Skip on the line below; a panel without words is in the middle, its dots above the hint on the left
        const words = !!this.cap.text, pic = H - 2 * G.s, x0 = side + pic + G.l, w = W - side - x0;
        this.img.setScale(pic / this.img.height).setPosition(words ? side + pic / 2 : W / 2, H / 2);
        this.cap.setVisible(words).setScale(1).setWordWrapWidth(Math.min(w, 480));
        const left = words ? x0 : side;
        this.hint.setVisible(!words || w > this.hint.displayWidth + kb.width + G.s).setPosition(left + this.hint.displayWidth / 2, y);
        this.area = words ? new Phaser.Geom.Rectangle(x0, 0, w, H - bar) : new Phaser.Geom.Rectangle(0, 0, W, H);
        if (words) {
          const tall = this.cap.displayHeight + G.m + 16 * u;
          dx = x0 + w / 2; dy = (H - bar + tall) / 2 - 8 * u;
          this.cap.setPosition(dx, (H - bar - tall) / 2 + this.cap.displayHeight / 2);
        } else { dx = side + (n * step - G.xs) / 2; dy = y - kb.height / 2 - G.s; }
        this.pageDots(n, dx, dy, step, u);
        return;
      }
      // the caption: wraps to the screen, G.s under the panel (or centred alone on a text-only page)
      const cs = Math.max(0.8, Math.min(u, 1.1));
      this.cap.setScale(cs).setWordWrapWidth((Math.min(W - 2 * G.l, textOnly ? 720 : 1000)) / cs).setVisible(!!this.cap.text);
      const capH = this.cap.visible && !textOnly ? this.cap.displayHeight + G.s : 0;
      const s = Math.min((W - 2 * G.s) / this.img.width, (H - bar - 2 * G.s - hintH - capH) / this.img.height);
      this.img.setScale(s);
      const col = textOnly ? [this.cap] : this.cap.visible ? [this.img, this.cap] : [this.img];
      if (tall) col.push(this.hint);
      SB.stack(col, W / 2, 0, G.s); SB.centerOn(col, W / 2, (H - bar) / 2);
      if (!tall) this.hint.setPosition(side + this.hint.displayWidth / 2, y);
      this.area = new Phaser.Geom.Rectangle(0, 0, W, H - bar);
      this.pageDots(n, dx, dy, step, u);
    }

    // page dots: plain circles (stars mean score in this game)
    pageDots(n, dx, dy, step, u) {
      const g = this.dots.clear();
      for (let i = 0; i < n; i++) {
        const x = dx + (i - (n - 1) / 2) * step;
        g.fillStyle(i <= this.k ? 0xf6c445 : 0x5d566e, 1).fillCircle(x, dy, 8 * u).lineStyle(2, 0x1d1622, 1).strokeCircle(x, dy, 8 * u);
      }
    }
  }

  Story.prototype.spacing = function () {
    return [
      { name: "skip", kind: "edges", parts: [[this.skip, "r"], [this.skip, "b"]] },
      { name: "panel", kind: "area", box: this.area, items: this.low ? [this.cap.visible ? { type: "", getBounds: () => { const b = this.cap.getBounds(); b.height += SB.GAP.m + 16 * SB.uiScale(SB.vw(), SB.vh()); return b; } } : this.img] : [this.keys[this.k] ? this.img : null, this.cap.visible ? this.cap : null, this.hint.visible && SB.vh() > SB.vw() * 1.3 ? this.hint : null].filter(Boolean) },
    ];
  };

  SB.Title = Title;
  SB.Select = Select;
  SB.Settings = Settings;
  SB.Pause = Pause;
  SB.Confirm = Confirm;
  SB.Story = Story;
})(window);
