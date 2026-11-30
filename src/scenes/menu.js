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
      this.sub = txt(this, "a little bat who is scared of the dark", 30, "#fff3dc", false);
      this.play = SB.button(this, "Play", () => this.go(), { size: 42, minW: 220 });
      this.story = SB.button(this, "Story", () => this.scene.start("Story", { story: "intro", next: ["Title"] }), { size: 28, cream: true, minW: 110 });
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
      [this.sub, this.play, this.story, this.gear].forEach((o, i) => { o.setAlpha(0); this.tweens.add({ targets: o, alpha: 1, delay: 900 + i * 150, duration: 400 }); });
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
      // Pip's echo keeps pinging out of the key art, and fireflies drift through the cave
      const g = this.rings.clear(), [rx, ry, rr] = a.ring;
      const cx = this.bg.x + (rx - 0.5) * this.bg.displayWidth, cy = this.bg.y + (ry - this.bg.originY) * this.bg.displayHeight, R = rr * this.bg.displayWidth;
      if (!calm) for (let k = 0; k < 2; k++) {
        const p = ((time / 2600 + k / 2) % 1), r = R * (1.05 + p * 1.6);
        [0xf6c445, 0xff6fb5, 0x3fc5b2].forEach((c, j) => { g.lineStyle(4, c, (1 - p) * 0.55); g.beginPath(); g.arc(cx, cy, r - j * 9, j + p * 3, j + p * 3 + 4.4); g.strokePath(); });
      }
      const W = this.scale.width, H = this.scale.height;
      this.flies.forEach((f, i) => {
        const p = f.getData("p"), t = time / 1000 * (calm ? 0.2 : 1);
        f.setPosition(W * (0.5 + 0.42 * Math.sin(t * 0.13 + p * 2.3)), H * (0.45 + 0.3 * Math.sin(t * 0.21 + p)) + Math.sin(t * 3 + p) * 6).setAlpha(0.6 + Math.sin(t * 5 + i) * 0.3);
      });
      if (!calm) this.title.list.forEach((t, i) => { if (!this.tweens.isTweening(t)) t.setAngle(Math.sin(time / 500 + i * 0.7) * 3); });
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, u = SB.uiScale(W, H);
      this.cameras.main.setSize(W, H);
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
      // title, subtitle and Play stack in the band between the rings and the friends
      const b0 = top + a.band[0] * dh, b1 = top + a.band[1] * dh, band = b1 - b0;
      const k = Math.min(u, (W - 64) / this.title.width, band / 290);
      const showSub = band > 200 && W > 340;
      this.title.setScale(Math.max(0.42, k));
      this.sub.setVisible(showSub).setScale(Math.max(0.6, k)).setWordWrapWidth((W - 40) / Math.max(0.6, k));
      this.play.setScale(Math.max(0.9, Math.min(u, k * 1.1)));
      const hT = this.title.height * this.title.scale, hS = showSub ? this.sub.displayHeight + 8 : 0, hP = this.play.height * this.play.scale;
      let y = b0 + Math.max(0, (band - hT - hS - hP - 24) / 2);
      this.title.setPosition(W / 2, y + hT / 2); y += hT + 4;
      this.sub.setPosition(W / 2, y + hS / 2); y += hS + 20;
      this.play.setPosition(W / 2, y + hP / 2);
      this.story.setScale(u).setPosition(16 + this.story.width * u / 2, 16 + this.story.height * u / 2);
      this.gear.setScale(u).setPosition(W - 16 - this.gear.width * u / 2, 16 + this.gear.height * u / 2);
    }
  }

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
        this.msg.setText(`Finish cave ${i} first`).setPosition(this.scale.width / 2, Math.min(this.scale.height - 30, c.y + c.displayHeight * 0.75)).setAlpha(1);
        this.tweens.killTweensOf(this.msg);
        this.tweens.add({ targets: this.msg, alpha: 0, delay: 1400, duration: 400 });
      });
      return c;
    }

    start(i) { this.scene.start("Play", { level: i }); }

    layout() {
      const W = this.scale.width, H = this.scale.height, u = SB.uiScale(W, H);
      this.cameras.main.setSize(W, H);
      this.bg.setScale(Math.max(W / this.bg.width, H / this.bg.height)).setPosition(W / 2, H / 2);
      // header: Back on the left, gems on the right, title in the middle (own line when narrow)
      this.back.setScale(u).setPosition(16 + this.back.width * u / 2, 16 + this.back.height * u / 2);
      this.gems.setScale(u).setPosition(W - 16 - 60 * u, this.back.y);
      const hs = Math.min(u, (W - 40) / this.head.width);
      const headOwnLine = this.head.width * hs > W - 2 * (this.back.width * u + 40);
      this.head.setScale(hs).setPosition(W / 2, headOwnLine ? this.back.y + 56 * u : this.back.y);
      const top = this.head.y + this.head.displayHeight / 2 + 8;
      // areas as blocks (label above a row of 5 caves); 1 column, or 2 when the screen is wide and short
      const cols = W / H > 1.5 && H < 700 ? 2 : 1, perCol = 4 / cols;
      const colW = W / cols;
      const cell = Math.max(64, Math.min(130, (colW - 32) / 5.3, (H - top - 16) / perCol / 1.5));
      const s = cell / 104, labelH = 36 * s + 4, blockH = labelH + cell * 1.08;
      const y0 = top + Math.max(0, (H - top - blockH * perCol) / 2);
      this.rows.forEach((r, a) => {
        const cx = (a % cols) * colW + colW / 2, by = y0 + Math.floor(a / cols) * blockH;
        const x0 = cx - cell * 2;
        r.icon.setPosition(x0 - cell * 0.35, by + labelH / 2).setScale((32 * Math.max(s, 0.7)) / r.icon.height);
        r.label.setPosition(x0 - cell * 0.1, by + labelH / 2).setScale(Math.max(0.75, s));
        r.cells.forEach((c, i) => c.setPosition(x0 + i * cell * 1.0, by + labelH + cell / 2).setScale(s * 0.95));
      });
    }
  }

  // a card with rows; used by Settings and Pause. Content scrolls when it does not fit (drag or wheel).
  class Card extends Phaser.Scene {
    makeCard() {
      this.born = this.time.now;
      this.dim = this.add.rectangle(0, 0, 10, 10, 0x141224, 0.78).setOrigin(0).setScrollFactor(0);
      this.card = SB.panel(this);
      this.scrollMax = 0;
      this.input.on("wheel", (p, o, dx, dy) => this.scrollBy(dy));
      this.input.on("pointerdown", (p, over) => { this.drag = over.length ? null : { y: p.y, s: this.cameras.main.scrollY }; });
      this.input.on("pointermove", (p) => { if (this.drag && p.isDown) this.cameras.main.scrollY = Math.max(0, Math.min(this.scrollMax, this.drag.s - (p.y - this.drag.y))); });
      this.input.on("pointerup", () => (this.drag = null));
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
    }
    // keys pressed while the card was opening (the Esc that opened it) do not close it again
    key(name, fn) { this.input.keyboard.on(`keydown-${name}`, () => this.time.now - this.born > 250 && fn()); }
    scrollBy(dy) { this.cameras.main.scrollY = Math.max(0, Math.min(this.scrollMax, this.cameras.main.scrollY + dy)); }
    // fits the card around content of height h (top at y0) and sets the scroll range
    fitCard(W, H, cw, y0, h) {
      this.dim.setSize(W, H);
      this.card.fit(cw, h);
      this.card.setPosition(W / 2, y0 + h / 2);
      this.scrollMax = Math.max(0, y0 + h + 4 - H);
      this.cameras.main.scrollY = Math.min(this.cameras.main.scrollY, this.scrollMax);
    }
  }

  // Settings: music and sound volume, controls, reduce motion, text size, full screen, reset progress.
  // Opens on top of the Title, the Pause card or (tests) on its own. Every choice is saved at once.
  class Settings extends Card {
    constructor() { super("Settings"); }

    init(data) { this.from = data?.from || "Title"; }

    create() {
      this.cameras.main.setSize(this.scale.width, this.scale.height);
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
        const b = SB.button(this, label, () => { fn(v); this.refresh(); }, { size: 26, minW: 96, cream: true });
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
      const extra = [];
      if (this.scale.fullscreenAvailable) extra.push(SB.button(this, "Full screen", () => this.scale.toggleFullscreen(), { size: 26, cream: true, minW: 150 }));
      extra.push(SB.button(this, "Reset stars", () => this.confirmReset(), { size: 26, cream: true, minW: 140 }));
      this.extra = extra;
      this.close = SB.button(this, "Done", () => this.done(), { size: 32, minW: 130 });
      this.refresh();
    }

    confirmReset() {
      this.scene.pause();
      this.scene.launch("Confirm", { from: "Settings", text: "Reset every star and gem?\nThis cannot be undone.", yes: "Reset", no: "Keep", onYes: () => { SB.save.reset(); } });
    }

    refresh() {
      for (const r of this.rowsDef) for (const b of r.ctl) if (b.cur) {
        const on = b.cur() === b.v;
        b.bg.setTint(on ? 0xffd35c : 0xffffff); b.label.setColor(on ? INK : "#5d566e");
      }
      this.help.setText(SB.SCHEME_LABEL[SB.defaultScheme()]);
    }

    done() {
      this.scene.stop();
      this.scene.resume(this.from);
    }

    // lays out at scale u; when the card is taller than the screen it lays out again a little smaller (never
    // below 0.9, the finger-size limit) and only then lets the card scroll
    layout(uu) {
      const W = this.scale.width, H = this.scale.height, u = uu ?? SB.uiScale(W, H);
      this.cameras.main.setSize(W, H);
      // wide: label column + controls; narrow: label above its controls (buttons wrap into lines);
      // short and wide (phone landscape): two columns side by side
      const twoCol = H < 560 && W > 700;
      const cw = Math.min(W - 12, (twoCol ? 900 : 760) * u), y0 = Math.max(8, Math.min(40, H * 0.04));
      this.head.setScale(u).setPosition(W / 2, y0 + 44 * u);
      const top = y0 + 80 * u;
      const col = (rows, cx, width, wide, y) => {
        const inner = width - 56 * u, labelW = wide ? Math.min(170 * u, width * 0.3) : 0, ctlW = inner - labelW, left = cx - inner / 2;
        for (const r of rows) {
          if (r.btns) {
            // a row of buttons side by side when they fit, else one under the other
            const ws = r.btns.map((b) => b.width * u), side = ws.reduce((a, b) => a + b + 12, -12) <= inner;
            let x = cx - (side ? ws.reduce((a, b) => a + b + 12, -12) : 0) / 2;
            r.btns.forEach((b, i) => { b.setScale(u).setPosition(side ? x + ws[i] / 2 : cx, y + 32 * u); if (side) x += ws[i] + 12; else y += 64 * u; });
            if (side) y += 68 * u;
            continue;
          }
          r.t.setScale(u).setOrigin(wide ? 0 : 0.5, 0.5);
          if (!wide) { r.t.setPosition(cx, y + 14 * u); y += 32 * u; }
          const items = r.ctl.map((c) => ({ c, w: (c.width || 280) * u + 10 * u, h: (c.height || 48) * u }));
          const lines = [[]]; let lw = 0;
          for (const it of items) { if (lw + it.w > ctlW && lines.at(-1).length) { lines.push([]); lw = 0; } lines.at(-1).push(it); lw += it.w; }
          const lh = Math.max(...items.map((i) => i.h)) + 10 * u, x0 = wide ? left + labelW : left;
          if (wide) r.t.setPosition(left, y + lh / 2);
          lines.forEach((ln) => {
            let x = x0 + (ctlW - ln.reduce((a, i) => a + i.w, 0)) / 2;
            ln.forEach((i) => { i.c.setScale(u).setPosition(x + i.w / 2, y + lh / 2); x += i.w; });
            y += lh;
          });
          if (r.help) { this.help.setScale(u).setWordWrapWidth(inner / u).setPosition(cx, y + 14 * u); y += this.help.displayHeight + 12 * u; }
          y += (wide ? 6 : 1) * u;
        }
        return y;
      };
      const R = this.rowsDef, ex = { btns: this.extra }, done = { btns: [this.close] }, both = { btns: [...this.extra, this.close] };
      let end;
      if (twoCol) end = Math.max(col([R[0], R[1], R[3], R[4]], W / 2 - cw / 4, cw / 2, true, top), col([R[2], ex, done], W / 2 + cw / 4, cw / 2, false, top));
      else end = col([...R, cw > 640 ? ex : both, ...(cw > 640 ? [done] : [])], W / 2, cw, cw > 640, top);
      if (uu === undefined && end + 12 * u > H - 8 && u > 0.9) return this.layout(Math.max(0.9, u * (H - 8 - y0) / (end + 12 * u - y0)));
      this.fitCard(W, H, cw, y0, end - y0 + 12 * u);
    }
  }

  // Pause: big buttons, far from the play controls. Leaving the level asks first.
  class Pause extends Card {
    constructor() { super("Pause"); }

    init(data) { this.level = data?.level ?? 0; }

    create() {
      this.cameras.main.setSize(this.scale.width, this.scale.height);
      this.makeCard();
      this.head = txt(this, "Paused", 56, "#f6c445");
      this.btns = [
        SB.button(this, "Resume", () => this.resume(), { size: 34, minW: 240 }),
        SB.button(this, "Restart", () => { this.scene.stop(); this.scene.get("Play").restart(); }, { size: 30, minW: 240, cream: true }),
        SB.button(this, "Settings", () => { this.scene.pause(); this.scene.launch("Settings", { from: "Pause" }); }, { size: 30, minW: 240, cream: true }),
        SB.button(this, "Leave level", () => this.leave(), { size: 30, minW: 240, cream: true }),
      ];
      this.hint = ink(this, "Esc / P: resume   R: restart", 24, false);
      this.key("ESC", () => this.resume());
      this.key("P", () => this.resume());
      this.key("R", () => { this.scene.stop(); this.scene.get("Play").restart(); });
      this.events.on("resume", () => this.layout());
      this.layout();
    }

    resume() { this.scene.stop(); this.scene.resume("Play"); }

    leave() {
      this.scene.pause();
      this.scene.launch("Confirm", { from: "Pause", text: "Leave this level?\nFriends you found will run back.", yes: "Leave", no: "Stay", onYes: () => { this.scene.stop("Play"); this.scene.start("Select"); } });
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, u = SB.uiScale(W, H);
      this.cameras.main.setSize(W, H);
      const bh = 70 * u, h = 100 * u + this.btns.length * bh + (SB.touch() ? 20 : 60) * u;
      const y0 = Math.max(8, (H - h) / 2);
      this.head.setScale(u).setPosition(W / 2, y0 + 50 * u);
      this.btns.forEach((b, i) => b.setScale(u).setPosition(W / 2, y0 + 110 * u + i * bh + bh / 2 - 10 * u));
      this.hint.setVisible(!SB.touch()).setScale(u).setPosition(W / 2, y0 + h - 34 * u);
      this.fitCard(W, H, Math.min(W - 12, 420 * u), y0, h);
    }
  }

  // Confirm: a yes/no card on top of another scene
  class Confirm extends Card {
    constructor() { super("Confirm"); }
    init(data) { this.d = data; }
    create() {
      this.cameras.main.setSize(this.scale.width, this.scale.height);
      this.makeCard();
      this.q = ink(this, this.d.text, 30);
      this.yes = SB.button(this, this.d.yes, () => { this.scene.stop(); this.d.onYes(); if (this.scene.isActive(this.d.from) || this.scene.isPaused(this.d.from)) this.scene.resume(this.d.from); }, { size: 30, minW: 150 });
      this.no = SB.button(this, this.d.no, () => this.cancel(), { size: 30, minW: 150, cream: true });
      this.key("ESC", () => this.cancel());
      this.layout();
    }
    cancel() { this.scene.stop(); this.scene.resume(this.d.from); }
    layout() {
      const W = this.scale.width, H = this.scale.height, u = SB.uiScale(W, H), cw = Math.min(W - 12, 520 * u);
      this.cameras.main.setSize(W, H);
      this.q.setScale(u).setWordWrapWidth((cw - 40) / u);
      const h = this.q.displayHeight + 140 * u, y0 = (H - h) / 2;
      this.q.setPosition(W / 2, y0 + 24 * u + this.q.displayHeight / 2);
      const by = y0 + h - 56 * u, gap = Math.min(180 * u, cw / 2 - 10);
      this.yes.setScale(u).setPosition(W / 2 + gap / 2 + 4, by);
      this.no.setScale(u).setPosition(W / 2 - gap / 2 - 4, by);
      this.fitCard(W, H, cw, y0, h);
    }
  }

  // Story: wordless doodle panels, one at a time, slowly drifting; tap / key for the next one, Skip ends it
  class Story extends Phaser.Scene {
    constructor() { super("Story"); }

    init(data) {
      this.story = data?.story || "intro";
      this.next = data?.next || ["Select"];
      this.k = 0;
    }

    create() {
      this.cameras.main.setBackgroundColor(0x141224);
      this.keys = SB.STORIES[this.story];
      this.img = this.add.image(0, 0, this.keys[0]);
      this.old = this.add.image(0, 0, this.keys[0]).setVisible(false);
      this.dots = this.add.graphics();
      this.skip = SB.button(this, "Skip", () => this.end(), { size: 28, cream: true, minW: 110 });
      this.hint = txt(this, SB.touch() ? "tap to go on" : "click or press a key", 24, "#fff3dc", false).setAlpha(0.75);
      this.input.on("pointerdown", () => this.advance());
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
      if (k > 0) { this.old.setTexture(this.keys[prev]).setVisible(true).setAlpha(1).setScale(this.img.scale).setPosition(this.img.x, this.img.y); this.tweens.add({ targets: this.old, alpha: 0, duration: 450 }); }
      this.img.setTexture(this.keys[k]).setAlpha(0);
      this.tweens.add({ targets: this.img, alpha: 1, duration: 450 });
      this.shownAt = this.time.now;
      this.layout();
      // a slow push-in on every panel (not with reduce motion)
      if (!SB.calm()) this.tweens.add({ targets: this.img, scale: this.img.scale * 1.05, duration: 6000, ease: "Sine.easeOut" });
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
      const W = this.scale.width, H = this.scale.height, u = SB.uiScale(W, H);
      this.cameras.main.setSize(W, H);
      // contain-fit with room for the bottom bar
      // the panel fills the width (16 px margin) or the height above the bottom bar, whichever is smaller, and sits
      // in the middle of the screen; on tall phones the hint goes just under the panel
      const bar = 70 * u, s = Math.min((W - 32) / this.img.width, (H - 2 * bar - 16) / this.img.height);
      const tall = H > W * 1.3;
      this.img.setScale(s).setPosition(W / 2, tall ? H / 2 : (H - bar) / 2);
      const y = H - bar / 2, n = this.keys.length, g = this.dots.clear();
      // page dots: plain circles (stars mean score in this game)
      for (let i = 0; i < n; i++) {
        const x = W / 2 + (i - (n - 1) / 2) * 26 * u;
        g.fillStyle(i <= this.k ? 0xf6c445 : 0x5d566e, 1).fillCircle(x, y, 8 * u).lineStyle(2, 0x1d1622, 1).strokeCircle(x, y, 8 * u);
      }
      this.skip.setScale(u).setPosition(W - 12 - this.skip.width * u / 2, y);
      if (tall) this.hint.setScale(u).setVisible(true).setPosition(W / 2, this.img.y + this.img.height * s / 2 + 30 * u);
      else this.hint.setScale(u).setVisible(W > 520).setPosition(12 + this.hint.width * u / 2, y);
    }
  }

  SB.Title = Title;
  SB.Select = Select;
  SB.Settings = Settings;
  SB.Pause = Pause;
  SB.Confirm = Confirm;
  SB.Story = Story;
})(window);
