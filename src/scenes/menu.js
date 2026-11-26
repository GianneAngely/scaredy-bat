// Title, level select, settings and the wordless story panels.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const KINDS = ["moley", "ribbit", "tiny", "shelly", "dusty"];
  const txt = (scene, s, size, color, bold = true) => scene.add.text(0, 0, s, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: bold ? "700" : "400", color, stroke: "#1d1622", strokeThickness: Math.round(size / 6), align: "center" }).setOrigin(0.5);

  // cover-fit an image to W x H (fills the screen, crops the overflow)
  const cover = (img, W, H) => img.setScale(Math.max(W / img.width, H / img.height)).setPosition(W / 2, H / 2);

  class Title extends Phaser.Scene {
    constructor() { super("Title"); }

    create() {
      this.cameras.main.setBackgroundColor(SB.NIGHT);
      this.bg = this.add.image(0, 0, "title");
      this.shade = this.add.rectangle(0, 0, 10, 10, 0x141224, 0.35).setOrigin(0);
      this.bat = SB.fit(this.add.image(0, 0, "pip_mid"));
      this.pals = KINDS.map((k) => SB.fit(this.add.image(0, 0, `f_${k}`)).setOrigin(0.5, 1));
      this.title = txt(this, "Scaredy Bat", 104, "#f6c445");
      this.sub = txt(this, "a little bat who is scared of the dark", 30, "#fff3dc", false);
      this.play = SB.button(this, "Play", () => this.go(), { size: 42, minW: 220 });
      this.story = SB.button(this, "Story", () => this.scene.start("Story", { story: "intro", next: ["Title"] }), { size: 24, cream: true });
      this.gear = SB.iconButton(this, "icon_gear", 52, () => { this.scene.pause(); this.scene.launch("Settings", { from: "Title" }); });
      this.input.keyboard.once("keydown-ENTER", () => this.go());
      this.input.keyboard.once("keydown-SPACE", () => this.go());
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.layout();
    }

    // the intro story plays the first time, then the level select
    go() {
      if (SB.save.seen("intro")) this.scene.start("Select");
      else this.scene.start("Story", { story: "intro", next: ["Select"] });
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 760, H / 640);
      this.cameras.main.setSize(W, H);
      cover(this.bg, W, H);
      this.shade.setSize(W, H);
      this.batY = H * 0.24;
      this.bat.setPosition(W / 2, this.batY).setScale((SB.ART.pip_mid.w * 2.2 * s) / this.textures.get("pip_mid").getSourceImage().width);
      this.title.setPosition(W / 2, H * 0.47).setScale(s);
      this.sub.setPosition(W / 2, H * 0.47 + 72 * s).setScale(s);
      this.play.setPosition(W / 2, H * 0.47 + 150 * s).setScale(s);
      this.story.setPosition(W / 2, H * 0.47 + 225 * s).setScale(s);
      this.gear.setPosition(W - 44 * s, 44 * s).setScale(s);
      this.palY = Math.min(H - 20 * s, H * 0.47 + 330 * s);
      this.pals.forEach((p, i) => { p.setPosition(W / 2 + (i - 2) * 92 * s, this.palY).setScale((SB.ART[p.texture.key].h * 1.5 * s) / p.height); });
    }

    update(t) {
      const f = ["pip_up", "pip_mid", "pip_down", "pip_mid"][Math.floor(t / 110) % 4];
      this.bat.setTexture(f);
      this.bat.y = this.batY + Math.sin(t / 400) * 8;
      this.pals.forEach((p, i) => (p.y = this.palY - Math.abs(Math.sin(t / 200 + i)) * 6));
    }
  }

  class Select extends Phaser.Scene {
    constructor() { super("Select"); }

    create() {
      this.cameras.main.setBackgroundColor(SB.NIGHT);
      this.bg = this.add.image(0, 0, "bg_0").setAlpha(0.5);
      this.head = txt(this, "Pick a cave", 56, "#f6c445");
      this.back = SB.button(this, "Back", () => this.scene.start("Title"), { size: 24, cream: true });
      const areaKind = ["moley", "shelly", "tiny", "dusty"];
      this.rows = SB.AREAS.map((name, a) => ({
        label: this.add.text(0, 0, name, { fontFamily: SB.FONT, fontSize: "30px", fontStyle: "700", color: "#3fc5b2", stroke: "#1d1622", strokeThickness: 5 }).setOrigin(0, 0.5),
        icon: SB.fit(this.add.image(0, 0, `f_${areaKind[a]}`)),
        cells: SB.LEVELS.map((l, i) => [l, i]).filter(([l]) => l.area === a).map(([l, i]) => this.cell(i)),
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
        parts.push(this.add.text(0, -12, String(i + 1), { fontFamily: SB.FONT, fontSize: "40px", fontStyle: "700", color: "#1d1622" }).setOrigin(0.5));
        for (let k = 0; k < 3; k++) { const st = this.add.image((k - 1) * 22, 26, k < stars ? "star_on" : "star_off"); parts.push(st.setScale(22 / st.height)); }
      }
      const c = this.add.container(0, 0, parts).setSize(size, size);
      if (open) {
        c.setInteractive({ useHandCursor: true });
        c.on("pointerdown", () => { SB.audio.init(); SB.audio.play("click"); this.start(i); });
      }
      return c;
    }

    start(i) { this.scene.start("Play", { level: i }); }

    layout() {
      const W = this.scale.width, H = this.scale.height;
      this.cameras.main.setSize(W, H);
      cover(this.bg, W, H);
      const portrait = H > W;
      // landscape: label column + 5 cells per row; portrait: label above each row
      const cellGap = portrait ? Math.min(W / 5.4, (H - 300) / 4.8) : Math.min((W - 340) / 5.4, (H - 150) / 4.4);
      const s = Math.min(1.2, cellGap / 104);
      // portrait: Back sits above the title so the two never overlap
      const hs = Math.min(1, s * 1.2), headY = portrait ? 96 : 46 * hs;
      this.head.setPosition(W / 2, headY).setScale(hs);
      this.back.setPosition(portrait ? 56 : 60 * s + 20, portrait ? 40 : headY).setScale(portrait ? 0.9 : Math.min(1, s * 1.1));
      let y = headY + 64 * hs + (portrait ? 0 : cellGap / 2 - 20);
      const x0 = portrait ? W / 2 - cellGap * 2 : Math.max(330 * s, (W - cellGap * 4 + 290 * s) / 2);
      for (const r of this.rows) {
        const ih = (h) => h / r.icon.height;
        if (portrait) {
          r.icon.setPosition(W / 2 - cellGap * 2 - 4, y).setScale(ih(34 * s));
          r.label.setPosition(W / 2 - cellGap * 2 + 26 * s, y).setScale(s);
          y += 30 * s;
          r.cells.forEach((c, i) => c.setPosition(x0 + i * cellGap, y + cellGap / 2).setScale(s));
          y += cellGap * 1.1 + 34 * s;
        } else {
          r.icon.setPosition(x0 - 300 * s, y).setScale(ih(44 * s));
          r.label.setPosition(x0 - 270 * s, y).setScale(s);
          r.cells.forEach((c, i) => c.setPosition(x0 + i * cellGap, y).setScale(s));
          y += cellGap * 1.05;
        }
      }
    }
  }

  // Settings: control scheme and sound. Opens on top of the Title or a paused Play scene.
  class Settings extends Phaser.Scene {
    constructor() { super("Settings"); }

    init(data) { this.from = data?.from || "Title"; }

    create() {
      this.dim = this.add.rectangle(0, 0, 10, 10, 0x141224, 0.75).setOrigin(0).setInteractive();
      this.card = SB.slice(this, "panel", 600, 520, 0.3);
      this.head = txt(this, "Settings", 52, "#f6c445");
      this.ctlLabel = txt(this, "Controls", 30, "#3fc5b2");
      this.schemeBtns = SB.SCHEMES.map((s) => SB.button(this, { keys: "Keys", tap: "One button", drag: "Drag" }[s], () => { SB.saveScheme(s); this.refresh(); }, { size: 24, minW: 150, cream: true }));
      this.help = txt(this, "", 22, "#fff3dc", false);
      this.sndLabel = txt(this, "Sound", 30, "#3fc5b2");
      this.sndBtn = SB.button(this, "", () => { SB.audio.setMuted(!SB.audio.pref()); SB.audio.init(); SB.audio.play("click"); this.refresh(); }, { size: 24, minW: 150, cream: true });
      this.sndIcon = this.add.image(0, 0, "icon_sound");
      this.close = SB.button(this, "Done", () => this.done(), { size: 30, minW: 160 });
      this.input.keyboard.on("keydown-ESC", () => this.done());
      this.input.keyboard.on("keydown-ENTER", () => this.done());
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.refresh();
      this.layout();
    }

    refresh() {
      const cur = SB.defaultScheme();
      SB.SCHEMES.forEach((s, i) => { const b = this.schemeBtns[i]; b.bg.setTint(s === cur ? 0xffd35c : 0xffffff); b.label.setColor(s === cur ? "#1d1622" : "#6b6380"); });
      this.help.setText(SB.SCHEME_LABEL[cur]);
      const m = SB.audio.pref(); // the player's choice (tests force silence with ?mute regardless)
      this.sndBtn.label.setText(m ? "Off" : "On");
      this.sndIcon.setTexture(m ? "icon_mute" : "icon_sound");
    }

    done() {
      this.scene.stop();
      this.scene.resume(this.from);
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 660, H / 600);
      this.cameras.main.setSize(W, H);
      this.dim.setSize(W, H);
      const cy = H / 2, cw = Math.min(W - 16, 620 * s), ch = 520 * s;
      const k = ch / this.card.height;
      this.card.setScale(k).setSize(cw / k, this.card.height).setPosition(W / 2, cy);
      this.head.setPosition(W / 2, cy - 205 * s).setScale(s);
      this.ctlLabel.setPosition(W / 2, cy - 135 * s).setScale(s);
      const gap = Math.min(175 * s, (cw - 30) / 3);
      this.schemeBtns.forEach((b, i) => b.setPosition(W / 2 + (i - 1) * gap, cy - 80 * s).setScale(Math.min(s, gap / 175)));
      this.help.setPosition(W / 2, cy - 30 * s).setScale(s);
      this.sndLabel.setPosition(W / 2 - 60 * s, cy + 40 * s).setScale(s);
      this.sndBtn.setPosition(W / 2 + 70 * s, cy + 40 * s).setScale(s);
      this.sndIcon.setPosition(W / 2 - 140 * s, cy + 40 * s).setScale((44 * s) / this.sndIcon.height);
      this.close.setPosition(W / 2, cy + 170 * s).setScale(s);
    }
  }

  // Story: wordless doodle panels, one at a time; tap / key for the next one, Skip ends it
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
      this.dots = this.keys.map(() => this.add.image(0, 0, "star_off"));
      this.skip = SB.button(this, "Skip", () => this.end(), { size: 22, cream: true });
      this.hint = txt(this, "tap to go on", 24, "#fff3dc", false).setAlpha(0.7);
      this.input.on("pointerdown", () => this.advance());
      this.input.keyboard.on("keydown", (e) => (e.key === "Escape" ? this.end() : this.advance()));
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.show(0);
    }

    show(k) {
      this.k = k;
      this.img.setTexture(this.keys[k]).setAlpha(0);
      this.tweens.add({ targets: this.img, alpha: 1, duration: 450 });
      this.dots.forEach((d, i) => d.setTexture(i <= k ? "star_on" : "star_off"));
      this.shownAt = this.time.now;
      this.layout();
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
      this.scene.start(this.next[0], this.next[1]);
    }

    layout() {
      const W = this.scale.width, H = this.scale.height;
      this.cameras.main.setSize(W, H);
      // contain-fit with room for the dots below
      const s = Math.min((W - 24) / this.img.width, (H - 110) / this.img.height);
      this.img.setScale(s).setPosition(W / 2, (H - 60) / 2);
      const ds = Math.min(1, W / 600);
      this.dots.forEach((d, i) => d.setScale((26 * ds) / d.height).setPosition(W / 2 + (i - (this.dots.length - 1) / 2) * 36 * ds, H - 34));
      this.skip.setPosition(W - 60 * ds - 8, H - 34).setScale(ds);
      this.hint.setPosition(70 * ds + 10, H - 34).setScale(ds);
    }
  }

  SB.Title = Title;
  SB.Select = Select;
  SB.Settings = Settings;
  SB.Story = Story;
})(window);
