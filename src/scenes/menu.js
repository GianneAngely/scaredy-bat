// Title and level select. Placeholder doodle look until the M3 art pass.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  class Title extends Phaser.Scene {
    constructor() { super("Title"); }

    create() {
      SB.drawBat(this);
      SB.drawFriends(this);
      SB.drawProps(this);
      this.cameras.main.setBackgroundColor(SB.PAL.night);
      this.glow = this.add.image(0, 0, "brush").setTint(0xf6c445).setAlpha(0.18);
      this.bat = this.add.image(0, 0, "bat1");
      this.pals = ["moley", "ribbit", "tiny", "shelly", "dusty"].map((k) => this.add.image(0, 0, `f_${k}`));
      this.title = this.add.text(0, 0, "Scaredy Bat", { fontFamily: SB.FONT, fontSize: "96px", fontStyle: "700", color: "#f6c445", stroke: "#1d1622", strokeThickness: 10 }).setOrigin(0.5);
      this.sub = this.add.text(0, 0, "a little bat who is scared of the dark", { fontFamily: SB.FONT, fontSize: "30px", color: "#fff3dc" }).setOrigin(0.5);
      this.play = SB.button(this, "Play", () => this.scene.start("Select"), { size: 40, minW: 200 });
      this.input.keyboard.once("keydown", () => this.scene.start("Select"));
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.layout();
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 760, H / 620);
      this.cameras.main.setSize(W, H);
      this.glow.setPosition(W / 2, H * 0.36).setScale(3.2 * s);
      this.bat.setPosition(W / 2, H * 0.3).setScale(SB.PIP_SCALE * 3.4 * s);
      this.title.setPosition(W / 2, H * 0.52).setScale(s);
      this.sub.setPosition(W / 2, H * 0.52 + 70 * s).setScale(s);
      this.play.setPosition(W / 2, H * 0.52 + 150 * s).setScale(s);
      this.pals.forEach((p, i) => p.setPosition(W / 2 + (i - 2) * 80 * s, H * 0.52 + 240 * s).setScale(0.6 * s));
    }

    update(t) {
      this.bat.setTexture(`bat${[0, 1, 2, 1][Math.floor(t / 110) % 4]}`);
      this.bat.y = this.scale.height * 0.3 + Math.sin(t / 400) * 8;
      this.pals.forEach((p, i) => (p.y = this.scale.height * 0.52 + 240 * Math.min(1, this.scale.width / 760, this.scale.height / 620) - Math.abs(Math.sin(t / 200 + i)) * 6));
    }
  }

  class Select extends Phaser.Scene {
    constructor() { super("Select"); }

    create() {
      SB.drawFriends(this);
      this.cameras.main.setBackgroundColor(SB.PAL.night);
      this.head = this.add.text(0, 0, "Pick a cave", { fontFamily: SB.FONT, fontSize: "56px", fontStyle: "700", color: "#f6c445" }).setOrigin(0.5);
      this.back = SB.button(this, "Back", () => this.scene.start("Title"), { size: 24, fill: 0xfff3dc });
      const areaKind = ["moley", "shelly", "tiny", "dusty"];
      this.rows = SB.AREAS.map((name, a) => ({
        label: this.add.text(0, 0, name, { fontFamily: SB.FONT, fontSize: "30px", fontStyle: "700", color: "#3fc5b2" }).setOrigin(0, 0.5),
        icon: this.add.image(0, 0, `f_${areaKind[a]}`).setScale(0.5),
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
      const open = SB.save.unlocked(i), stars = SB.save.stars(i);
      const g = this.add.graphics();
      const size = 92;
      g.fillStyle(0x1d1622, 1).fillRoundedRect(-size / 2 + 3, -size / 2 + 5, size, size, 22);
      g.fillStyle(open ? 0xfff3dc : 0x4a4a68, 1).fillRoundedRect(-size / 2, -size / 2, size, size, 22);
      g.lineStyle(4, 0x1d1622, 1).strokeRoundedRect(-size / 2, -size / 2, size, size, 22);
      const n = this.add.text(0, open ? -10 : 0, String(i + 1), { fontFamily: SB.FONT, fontSize: "40px", fontStyle: "700", color: open ? "#1d1622" : "#2b2b44" }).setOrigin(0.5);
      const st = this.add.text(0, 26, open ? "★".repeat(stars) + "☆".repeat(3 - stars) : "", { fontFamily: SB.FONT, fontSize: "22px", color: "#e0a21a" }).setOrigin(0.5);
      const c = this.add.container(0, 0, [g, n, st]).setSize(size, size);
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
        if (portrait) {
          r.icon.setPosition(W / 2 - cellGap * 2 - 4, y).setScale(0.4 * s);
          r.label.setPosition(W / 2 - cellGap * 2 + 26 * s, y).setScale(s);
          y += 30 * s;
          r.cells.forEach((c, i) => c.setPosition(x0 + i * cellGap, y + cellGap / 2).setScale(s));
          y += cellGap * 1.1 + 34 * s;
        } else {
          r.icon.setPosition(x0 - 300 * s, y).setScale(0.5 * s);
          r.label.setPosition(x0 - 270 * s, y).setScale(s);
          r.cells.forEach((c, i) => c.setPosition(x0 + i * cellGap, y).setScale(s));
          y += cellGap * 1.05;
        }
      }
    }
  }

  SB.Title = Title;
  SB.Select = Select;
})(window);
