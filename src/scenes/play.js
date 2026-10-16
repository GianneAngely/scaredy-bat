// Play scene: one cave level. The sim runs at a fixed 60 Hz; this scene draws it and the darkness over it.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const Q = new URLSearchParams(location.search);
  const DT = 1 / 60, FONT = "Gaegu, sans-serif", PAD = 160; // PAD: darkness margin so a camera jump never shows an unlit edge

  class Play extends Phaser.Scene {
    constructor() { super("Play"); }

    init(data) {
      this.levelIdx = data?.level ?? Number(Q.get("level") ?? 0);
      this.started = data?.started || Q.has("auto") || Q.has("go");
    }

    create() {
      const def = SB.LEVELS[this.levelIdx];
      const w = this.w = new SB.World(def), L = w.L, T = SB.C.T;
      SB.play = this;
      this.acc = 0;
      this.flapT = 0;
      this.hudObjs = [];
      SB.drawCave(this, "cave", L, this.levelIdx + 1);
      SB.drawBat(this);
      SB.drawFriend(this, "moley");
      SB.drawProps(this);

      this.add.image(0, 0, "cave").setOrigin(0).setDepth(0);
      this.add.image(L.nest.x, L.nest.y + 6, "nest").setOrigin(0.5, 0.75).setDepth(4);
      this.mush = w.mushrooms.map((m) => this.add.image(m.x, m.y + 4, "mush0").setOrigin(0.5, 1).setScale(0.8).setDepth(3));
      this.friendS = w.friends.map((f) => this.add.image(f.x, f.y, "moley").setScale(0.55).setDepth(5));
      this.bat = this.add.image(w.bat.x, w.bat.y, "bat1").setScale(0.34).setDepth(30);

      // darkness: a render texture covering the camera view, refilled and erased by lights every frame
      this.brush = this.make.image({ key: "brush", add: false });
      this.rings = this.add.graphics().setDepth(21);
      this.noDark = Q.has("light");

      const cam = this.cameras.main;
      cam.setBounds(0, 0, L.w * T, L.h * T);
      cam.startFollow(this.bat, true, 0.12, 0.12);
      cam.setBackgroundColor(SB.PAL.night);
      this.ui = this.cameras.add(0, 0, this.scale.width, this.scale.height);

      this.input2 = new SB.Input(this, SB.defaultScheme());
      this.pilot = Q.has("auto") ? SB.autoPilot(w) : null;
      this.buildHud();
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.input.keyboard.on("keydown-C", () => this.cycleScheme());
      this.input.keyboard.on("keydown-R", () => this.restart());
      this.layout();
      if (!this.started) this.showStart();
    }

    // HUD objects render only on the zoom-1 ui camera; everything else only on the main camera
    hud(o) { this.hudObjs.push(o); this.cameras.main.ignore(o); return o; }
    worldObj(o) { this.ui.ignore(o); return o; }

    buildHud() {
      const def = this.w.def;
      this.bells = [];
      for (let i = 0; i < def.pings; i++) this.bells.push(this.hud(this.add.image(0, 0, "bell1").setScale(0.62).setDepth(100)));
      this.friendIcon = this.hud(this.add.image(0, 0, "moley").setScale(0.5).setDepth(100));
      this.friendTxt = this.hud(this.add.text(0, 0, "", { fontFamily: FONT, fontSize: "34px", fontStyle: "700", color: "#ffffff" }).setOrigin(0, 0.5).setDepth(100));
      this.schemeTxt = this.hud(this.add.text(0, 0, "", { fontFamily: FONT, fontSize: "22px", color: "#fff3dc", backgroundColor: "rgba(20,18,36,.6)", padding: { x: 10, y: 4 } })
        .setOrigin(0, 1).setDepth(100).setInteractive({ useHandCursor: true }));
      this.schemeTxt.on("pointerdown", () => this.cycleScheme());
      this.ui.ignore(this.children.list.filter((o) => !this.hudObjs.includes(o)));
      this.refreshHud();
    }

    uiHit(p) { return this.schemeTxt.getBounds().contains(p.x, p.y) || !!this.overlay; }

    cycleScheme() {
      const s = SB.SCHEMES[(SB.SCHEMES.indexOf(this.input2.scheme) + 1) % SB.SCHEMES.length];
      this.input2.scheme = s;
      SB.saveScheme(s);
      this.refreshHud();
    }

    refreshHud() {
      const w = this.w;
      this.bells.forEach((b, i) => b.setTexture(i < w.pingsLeft ? "bell1" : "bell0"));
      this.friendTxt.setText(`${w.friends.filter((f) => f.state === "home").length}/${w.friends.length}`);
      this.schemeTxt.setText(`controls (C): ${SB.SCHEME_LABEL[this.input2.scheme]}`);
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, T = SB.C.T, cam = this.cameras.main;
      cam.setSize(W, H);
      cam.setZoom(Math.min(H / (12 * T), W / (9 * T)));
      this.ui.setSize(W, H);
      const s = Math.min(1, W / 700);
      this.bells.forEach((b, i) => b.setPosition(30 + i * 40 * s, 32).setScale(0.62 * s));
      this.friendTxt.setPosition(W - 70 * s, 34).setScale(s);
      this.friendIcon.setPosition(W - 100 * s, 32).setScale(0.5 * s);
      this.schemeTxt.setPosition(12, H - 12).setScale(s);
      // RenderTexture.resize keeps the old backing texture in Phaser 3.90, so make a fresh one per size
      const dw = Math.ceil(W / cam.zoom) + 2 * PAD, dh = Math.ceil(H / cam.zoom) + 2 * PAD;
      if (!this.dark || this.dark.width !== dw || this.dark.height !== dh) {
        this.dark?.destroy();
        this.dark = this.worldObj(this.add.renderTexture(0, 0, dw, dh).setOrigin(0).setDepth(20));
      }
      this.overlay?.layout();
    }

    showStart() {
      this.makeOverlay([
        ["Scaredy Bat", 76, "#f6c445"],
        ["Moley is lost in the dark!", 34, "#fff3dc"],
        ["Ping to find Moley, then lead the way home to the nest.", 26, "#fff3dc"],
        [SB.SCHEME_LABEL[this.input2.scheme] + "   (C to change)", 24, "#3fc5b2"],
        ["tap or press any key to start", 30, "#ff6fb5"],
      ], () => { this.started = true; });
    }

    showClear(stars) {
      const w = this.w;
      SB.audio.play("clear");
      this.makeOverlay([
        ["Home safe!", 72, "#f6c445"],
        ["★".repeat(stars) + "☆".repeat(3 - stars), 70, "#f6c445"],
        [`pings used ${w.pingsUsed} (goal ${w.def.target})   bumps ${w.bumps}`, 28, "#fff3dc"],
        ["tap or press any key to play again", 30, "#ff6fb5"],
      ], () => this.restart(), 900);
    }

    makeOverlay(lines, onClose, delay = 0) {
      const objs = [this.add.rectangle(0, 0, 10, 10, 0x141224, 0.78).setOrigin(0).setDepth(200)];
      for (const [text, size, color] of lines) objs.push(this.add.text(0, 0, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: "700", color, align: "center", wordWrap: { width: 600 } }).setOrigin(0.5).setDepth(201));
      objs.forEach((o) => this.hud(o));
      const ov = this.overlay = {
        objs,
        layout: () => {
          const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 680);
          objs[0].setSize(W, H);
          const hs = objs.slice(1).map((o) => o.setScale(s).displayHeight + 14 * s);
          let y = H / 2 - hs.reduce((a, b) => a + b, 0) / 2;
          objs.slice(1).forEach((o, i) => { o.setPosition(W / 2, y + hs[i] / 2); y += hs[i]; });
        },
      };
      ov.layout();
      const close = () => {
        if (this.overlay !== ov) return;
        SB.audio.init();
        objs.forEach((o) => o.destroy());
        this.overlay = null;
        this.input.off("pointerdown", close);
        this.input.keyboard.off("keydown", close);
        onClose();
      };
      this.time.delayedCall(delay, () => { this.input.on("pointerdown", close); this.input.keyboard.on("keydown", close); });
    }

    restart() { this.scene.restart({ level: this.levelIdx, started: true }); }

    update(time, delta) {
      const w = this.w, cam = this.cameras.main;
      if (this.started && !this.overlay && !w.done) {
        this.acc = Math.min(this.acc + delta / 1000, 0.1);
        while (this.acc >= DT) {
          this.acc -= DT;
          const bs = { x: (w.bat.x - cam.worldView.x) * cam.zoom, y: (w.bat.y - cam.worldView.y) * cam.zoom };
          w.step(DT, this.pilot ? this.pilot() : this.input2.intent(bs));
        }
      }
      this.handleEvents();
      this.draw(delta / 1000);
    }

    handleEvents() {
      const w = this.w;
      for (const e of w.events.splice(0)) {
        if (["ping", "empty", "flap", "found", "join", "bump", "home", "mushroom"].includes(e.type)) SB.audio.play(e.type);
        if (e.type === "flap") this.flapT = 0.28;
        if (e.type === "found") this.pop("!", e.x, e.y - 40, "#f6c445");
        if (e.type === "bump") this.pop("eek!", e.x, e.y - 30, "#ff6fb5");
        if (e.type === "home") this.pop("home!", e.x, e.y - 40, "#3fc5b2");
        if (e.type === "clear") this.time.delayedCall(700, () => this.showClear(e.stars));
      }
      this.refreshHud();
    }

    pop(text, x, y, color) {
      const t = this.worldObj(this.add.text(x, y, text, { fontFamily: FONT, fontSize: "30px", fontStyle: "700", color, stroke: "#1d1622", strokeThickness: 6 }).setOrigin(0.5).setDepth(40));
      this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }

    draw(dt) {
      const w = this.w, b = w.bat, cam = this.cameras.main, T = SB.C.T;
      const lights = w.lights();
      const lit = lights.some((l) => l.r > 120 && l.a > 0.3 && Math.hypot(l.x - b.x, l.y - b.y) < l.r * 0.7);
      // Pip: flap frames, tilt with speed, trembles when nothing bright is near
      this.flapT -= dt;
      const flapping = this.flapT > 0 || (this.input2.scheme === "drag" && Math.hypot(b.vx, b.vy) > 40);
      const frame = flapping ? [0, 1, 2, 1][Math.floor(this.time.now / 70) % 4] : b.vy > 120 ? 0 : 1;
      this.bat.setTexture(`bat${frame}`);
      const shake = lit ? 0 : 1.3;
      this.bat.setPosition(b.x + (Math.random() - 0.5) * shake, b.y + (Math.random() - 0.5) * shake);
      this.bat.setRotation(Phaser.Math.Clamp(b.vx / 1600, -0.15, 0.15));
      this.bat.setAlpha(b.invuln > 0 && Math.floor(this.time.now / 90) % 2 ? 0.4 : 1);

      const nest = w.L.nest;
      let homeK = 0;
      w.friends.forEach((f, i) => {
        const s = this.friendS[i];
        if (f.state === "home") s.setPosition(nest.x - 20 + homeK++ * 22, nest.y - 22).setFlipX(false);
        else s.setPosition(f.x, f.y + (f.state === "line" && Math.abs(f.vx) > 10 ? -Math.abs(Math.sin(this.time.now / 90)) * 4 : 0));
        if (f.vx) s.setFlipX(f.vx < 0);
        s.setDepth(f.found ? 25 : 5);
      });
      this.mush.forEach((s, i) => s.setTexture(w.mushrooms[i].lit ? "mush1" : "mush0"));

      // darkness
      const v = cam.worldView, dark = this.dark;
      dark.setPosition(v.x - PAD, v.y - PAD);
      dark.clear();
      if (!this.noDark) {
        dark.fill(0x1c1f3a, 0.97);
        const br = this.brush, ox = -dark.x, oy = -dark.y;
        const stamp = (x, y, r, a) => {
          if (x + r < v.x || x - r > v.right || y + r < v.y || y - r > v.bottom || a <= 0.01) return;
          br.setScale((r * 2.5) / 256).setAlpha(a);
          dark.erase(br, x + ox, y + oy);
        };
        // walls remember the echo for a moment
        const L = w.L;
        for (const i of L.edges) {
          const k = w.reveal(i);
          if (k > 0.01) stamp((i % L.w + 0.5) * T, (Math.floor(i / L.w) + 0.5) * T, T * 0.7, k * 0.32);
        }
        for (const l of lights) stamp(l.x, l.y, l.r, l.a);
      }
      // echo rings: gold, coral, teal
      const g = this.rings.clear();
      for (const p of w.pings) {
        const age = w.t - p.t0, r = w.pingRadius(p), a = Math.max(0, 1 - age / (SB.C.PING_GROW + 0.7));
        [[0xf6c445, 0], [0xf0705a, 16], [0x3fc5b2, 32]].forEach(([c, d]) => {
          if (r - d > 10) { g.lineStyle(6, c, a); g.strokeCircle(p.x, p.y, r - d); }
        });
      }
      if (Q.has("debug")) {
        g.lineStyle(2, 0x00ff00, 1).strokeRect(b.x - SB.C.BAT_HW, b.y - SB.C.BAT_HH, SB.C.BAT_HW * 2, SB.C.BAT_HH * 2);
        for (const f of w.friends) g.strokeRect(f.x - SB.C.F_HW, f.y - SB.C.F_HH, SB.C.F_HW * 2, SB.C.F_HH * 2);
      }
    }
  }

  SB.Play = Play;
})(window);
