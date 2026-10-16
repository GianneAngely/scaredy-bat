// Play scene: one cave level. The sim runs at a fixed 60 Hz; this scene draws it and the darkness over it.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const Q = new URLSearchParams(location.search);
  const DT = 1 / 60, PAD = 160; // PAD: darkness margin so a camera jump never shows an unlit edge
  const RAINBOW = [0xf6c445, 0xf0705a, 0xff6fb5, 0x3fc5b2, 0x7cc86a];
  const SOUNDS = ["ping", "empty", "flap", "found", "join", "bump", "home", "mushroom", "shake", "crash", "spider", "douse", "splash", "firefly"];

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
      this.overlay = null;
      this.dark = null;
      SB.drawCave(this, "cave", L, this.levelIdx + 1, def.area);
      SB.drawBat(this);
      SB.drawFriends(this);
      SB.drawProps(this);

      this.add.image(0, 0, "cave").setOrigin(0).setDepth(0);
      this.add.image(L.nest.x, L.nest.y + 6, "nest").setOrigin(0.5, 0.75).setDepth(4);
      this.mush = w.mushrooms.map((m) => this.add.image(m.x, m.y + 4, "mush0").setOrigin(0.5, 1).setScale(0.8).setDepth(3));
      this.stalS = w.stal.map((s) => this.add.image(s.x, s.y0, "stal").setOrigin(0.5, 0).setDepth(6));
      this.threads = this.add.graphics().setDepth(6);
      this.spiderS = w.spiders.map((s) => this.add.image(s.x, s.y, "spider").setScale(0.7).setDepth(7));
      this.drips = this.add.graphics().setDepth(8);
      this.friendS = w.friends.map((f) => this.add.image(f.x, f.y, `f_${f.kind}`).setScale(0.55).setDepth(5));
      this.flyS = w.fireflies.map((f) => this.add.image(f.x, f.y, "firefly").setScale(0.7).setDepth(26));
      this.bat = this.add.image(w.bat.x, w.bat.y, "bat1").setScale(SB.PIP_SCALE).setDepth(30);
      this.pingT = 0;
      this.windG = this.add.graphics().setDepth(22);
      this.windCells = [];
      for (let i = 0; i < L.wind.length; i++) if (L.wind[i]) this.windCells.push(i);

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
      this.input.keyboard.on("keydown-R", () => !this.overlay && this.restart());
      this.input.keyboard.on("keydown-ESC", () => this.scene.start("Select"));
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
      this.friendIcons = this.w.friends.map((f) => this.hud(this.add.image(0, 0, `f_${f.kind}`).setScale(0.42).setDepth(100)));
      this.levelTxt = this.hud(this.add.text(0, 0, `${this.levelIdx + 1}. ${def.name}`, { fontFamily: SB.FONT, fontSize: "26px", fontStyle: "700", color: "#fff3dc" }).setOrigin(0.5, 0).setDepth(100).setAlpha(0.8));
      this.schemeTxt = this.hud(this.add.text(0, 0, "", { fontFamily: SB.FONT, fontSize: "22px", color: "#fff3dc", backgroundColor: "rgba(20,18,36,.6)", padding: { x: 10, y: 4 } })
        .setOrigin(0, 1).setDepth(100).setInteractive({ useHandCursor: true }));
      this.schemeTxt.on("pointerdown", () => this.cycleScheme());
      this.menuBtn = this.hud(this.add.text(0, 0, "levels", { fontFamily: SB.FONT, fontSize: "22px", color: "#fff3dc", backgroundColor: "rgba(20,18,36,.6)", padding: { x: 10, y: 4 } })
        .setOrigin(1, 1).setDepth(100).setInteractive({ useHandCursor: true }));
      this.menuBtn.on("pointerdown", () => this.scene.start("Select"));
      this.btnG = this.hud(this.add.graphics().setDepth(99));
      this.ui.ignore(this.children.list.filter((o) => !this.hudObjs.includes(o)));
      this.refreshHud();
    }

    uiHit(p) { return [this.schemeTxt, this.menuBtn].some((o) => o.getBounds().contains(p.x, p.y)) || !!this.overlay; }

    cycleScheme() {
      const s = SB.SCHEMES[(SB.SCHEMES.indexOf(this.input2.scheme) + 1) % SB.SCHEMES.length];
      this.input2.scheme = s;
      SB.saveScheme(s);
      this.refreshHud();
      this.layout();
    }

    refreshHud() {
      const w = this.w;
      this.bells.forEach((b, i) => b.setTexture(i < w.pingsLeft ? "bell1" : "bell0"));
      this.friendIcons.forEach((ic, i) => ic.setAlpha(w.friends[i].state === "home" ? 1 : w.friends[i].found ? 0.6 : 0.25));
      this.schemeTxt.setText(`controls (C): ${SB.SCHEME_LABEL[this.input2.scheme]}`);
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, T = SB.C.T, cam = this.cameras.main;
      cam.setSize(W, H);
      cam.setZoom(Math.min(H / (12 * T), W / (11 * T)));
      this.ui.setSize(W, H);
      const s = Math.min(1, W / 700);
      this.bells.forEach((b, i) => b.setPosition(30 + i * 40 * s, 32).setScale(0.62 * s));
      this.friendIcons.forEach((ic, i) => ic.setPosition(W - 30 * s - (this.friendIcons.length - 1 - i) * 44 * s, 32).setScale(0.42 * s));
      this.levelTxt.setPosition(W / 2, W < 600 ? 58 : 10).setScale(s);
      this.input2.layout(W, H);
      const btn = this.input2.showButtons;
      this.schemeTxt.setPosition(12, btn ? H - this.input2.btnR * 2.9 : H - 12).setScale(s);
      this.menuBtn.setPosition(W - 12, btn ? H - this.input2.btnR * 4.6 : H - 12).setScale(s);
      this.drawButtons();
      // RenderTexture.resize keeps the old backing texture in Phaser 3.90, so make a fresh one per size
      const dw = Math.ceil(W / cam.zoom) + 2 * PAD, dh = Math.ceil(H / cam.zoom) + 2 * PAD;
      if (!this.dark || this.dark.width !== dw || this.dark.height !== dh) {
        this.dark?.destroy();
        this.dark = this.worldObj(this.add.renderTexture(0, 0, dw, dh).setOrigin(0).setDepth(20));
      }
      this.overlay?.layout();
    }

    drawButtons() {
      const g = this.btnG.clear(), inp = this.input2;
      if (!inp.showButtons) return;
      const r = inp.btnR, glyph = { left: "◀", right: "▶", up: "▲", ping: "🔔" };
      this.btnLabels?.forEach((t) => t.destroy());
      this.btnLabels = [];
      for (const b in inp.btnPos) {
        const [x, y] = inp.btnPos[b];
        g.fillStyle(0x1d1622, 0.45).fillCircle(x, y, r);
        g.lineStyle(4, b === "ping" ? 0xf6c445 : 0xfff3dc, 0.8).strokeCircle(x, y, r);
        this.btnLabels.push(this.hud(this.add.text(x, y, glyph[b], { fontFamily: SB.FONT, fontSize: `${r * 0.8}px`, color: "#fff3dc" }).setOrigin(0.5).setDepth(100).setAlpha(0.85)));
      }
    }

    showStart() {
      this.makeOverlay([
        [`${this.levelIdx + 1}. ${this.w.def.name}`, 60, "#f6c445"],
        [SB.AREAS[this.w.def.area], 28, "#3fc5b2"],
        [this.intro(), 28, "#fff3dc"],
        [SB.SCHEME_LABEL[this.input2.scheme] + "   (C to change)", 22, "#fff3dc"],
        ["tap or press any key to start", 28, "#ff6fb5"],
      ], [], () => { this.started = true; });
    }

    intro() {
      const names = this.w.friends.map((f) => f.name);
      const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      return `Find ${who} and lead the way home to the nest.`;
    }

    showClear(stars) {
      const w = this.w, last = this.levelIdx >= SB.LEVELS.length - 1;
      SB.save.setStars(this.levelIdx, stars);
      SB.audio.play("clear");
      const buttons = [];
      if (!last) buttons.push(["Next", () => this.scene.restart({ level: this.levelIdx + 1 })]);
      buttons.push(["Again", () => this.restart()], ["Levels", () => this.scene.start("Select")]);
      this.makeOverlay([
        [last ? "Everyone is home!" : "Home safe!", 64, "#f6c445"],
        ["★".repeat(stars) + "☆".repeat(3 - stars), 64, "#f6c445"],
        [`pings used ${w.pingsUsed} (goal ${w.def.target})   bumps ${w.bumps}`, 26, "#fff3dc"],
      ], buttons);
    }

    // centred stack of text lines plus a row of buttons; with no buttons, any tap/key closes it
    makeOverlay(lines, buttons, onClose) {
      const objs = [this.add.rectangle(0, 0, 10, 10, 0x141224, 0.78).setOrigin(0).setDepth(200).setInteractive()];
      for (const [text, size, color] of lines) objs.push(this.add.text(0, 0, text, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: "700", color, align: "center", wordWrap: { width: 620 } }).setOrigin(0.5).setDepth(201));
      const btns = buttons.map(([label, fn]) => SB.button(this, label, () => { close(); fn(); }, { size: 30, minW: 140 }).setDepth(202));
      [...objs, ...btns].forEach((o) => this.hud(o));
      const ov = this.overlay = {
        layout: () => {
          const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 680);
          objs[0].setSize(W, H);
          const texts = objs.slice(1), hs = texts.map((o) => o.setScale(s).displayHeight + 14 * s);
          const bh = btns.length ? 90 * s : 0;
          let y = H / 2 - (hs.reduce((a, b) => a + b, 0) + bh) / 2;
          texts.forEach((o, i) => { o.setPosition(W / 2, y + hs[i] / 2); y += hs[i]; });
          const gap = 160 * s;
          btns.forEach((b, i) => b.setScale(s).setPosition(W / 2 + (i - (btns.length - 1) / 2) * gap, y + bh / 2));
        },
      };
      ov.layout();
      const close = () => {
        if (this.overlay !== ov) return;
        SB.audio.init();
        [...objs, ...btns].forEach((o) => o.destroy());
        this.overlay = null;
        this.input.off("pointerdown", anyClose);
        this.input.keyboard.off("keydown", keyClose);
        onClose?.();
      };
      const anyClose = () => { if (!buttons.length) close(); };
      const keyClose = (e) => {
        if (!buttons.length) return close();
        if (e.key === "Enter" || e.key === " ") { close(); buttons[0][1](); }
      };
      this.time.delayedCall(buttons.length ? 600 : 0, () => { this.input.on("pointerdown", anyClose); this.input.keyboard.on("keydown", keyClose); });
    }

    restart() { this.scene.restart({ level: this.levelIdx, started: true }); }

    update(time, delta) {
      const w = this.w, cam = this.cameras.main;
      if (this.started && !this.overlay && !w.done) {
        this.acc = Math.min(this.acc + delta / 1000, 0.1);
        while (this.acc >= DT) {
          this.acc -= DT;
          const bs = { x: (w.bat.x - cam.worldView.x) * cam.zoom, y: (w.bat.y - cam.worldView.y) * cam.zoom };
          const gust = w.gustOn();
          w.step(DT, this.pilot ? this.pilot() : this.input2.intent(bs));
          if (!gust && w.gustOn() && this.windCells.length) SB.audio.play("gust");
        }
      }
      this.handleEvents();
      this.draw(delta / 1000);
    }

    handleEvents() {
      const w = this.w;
      for (const e of w.events.splice(0)) {
        if (SOUNDS.includes(e.type)) SB.audio.play(e.type);
        if (e.type === "flap") this.flapT = 0.28;
        if (e.type === "ping") this.pingT = 0.4;
        if (e.type === "found") this.pop("!", e.x, e.y - 40, "#f6c445");
        if (e.type === "spider" && w.t - (this.eekT ?? -9) > 1) { this.eekT = w.t; this.pop("eek!", w.bat.x, w.bat.y - 34, "#ff6fb5"); }
        if (e.type === "bump") this.pop("eek!", e.x, e.y - 30, "#ff6fb5");
        if (e.type === "douse") this.pop("drip!", e.x, e.y - 30, "#3fc5b2");
        if (e.type === "home") this.pop("home!", e.x, e.y - 40, "#3fc5b2");
        if (e.type === "crash") this.cameras.main.shake(120, 0.004);
        if (e.type === "clear") this.time.delayedCall(700, () => this.showClear(e.stars));
      }
      this.refreshHud();
    }

    pop(text, x, y, color) {
      const t = this.worldObj(this.add.text(x, y, text, { fontFamily: SB.FONT, fontSize: "30px", fontStyle: "700", color, stroke: "#1d1622", strokeThickness: 6 }).setOrigin(0.5).setDepth(40));
      this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }

    draw(dt) {
      const w = this.w, b = w.bat, cam = this.cameras.main, T = SB.C.T, now = this.time.now;
      const lights = w.lights();
      const lit = lights.some((l) => l.r > 120 && l.a > 0.3 && Math.hypot(l.x - b.x, l.y - b.y) < l.r * 0.7);
      // Pip: flap frames, tilt with speed, trembles when nothing bright is near
      this.flapT -= dt;
      const flapping = this.flapT > 0 || (this.input2.scheme === "drag" && Math.hypot(b.vx, b.vy) > 40);
      this.pingT -= dt;
      // poses: ping (mouth open), scared (wrapped in wings) when it is dark and Pip is nearly still, else flying
      const still = Math.hypot(b.vx, b.vy) < 45 && !flapping;
      const frame = flapping ? [0, 1, 2, 1][Math.floor(now / 70) % 4] : b.vy > 120 ? 0 : 1;
      this.bat.setTexture(this.pingT > 0 ? "batPing" : !lit && still ? "batScared" : `bat${frame}`);
      const shake = lit ? 0 : 1.3;
      this.bat.setPosition(b.x + (Math.random() - 0.5) * shake, b.y + (Math.random() - 0.5) * shake);
      this.bat.setRotation(Phaser.Math.Clamp(b.vx / 1600, -0.15, 0.15));
      this.bat.setAlpha(b.invuln > 0 && Math.floor(now / 90) % 2 ? 0.4 : 1);

      // friends: each kind moves a little differently (placeholder gaits)
      const nest = w.L.nest;
      let homeK = 0;
      w.friends.forEach((f, i) => {
        const s = this.friendS[i], gait = SB.KINDS[f.kind].gait, moving = f.state === "line" && Math.abs(f.vx) > 10;
        let dy = 0, sx = 1;
        if (gait === "fly") dy = Math.sin(now / 160 + i) * 4;
        else if (moving && gait === "walk") dy = -Math.abs(Math.sin(now / 90)) * 4;
        else if (moving && gait === "hop") dy = -Math.abs(Math.sin(now / 150)) * 12;
        else if (moving && gait === "crawl") dy = Math.sin(now / 40) * 1.5;
        else if (moving && gait === "slide") sx = 1 + Math.sin(now / 120) * 0.08;
        if (f.state === "home") s.setPosition(nest.x - 30 + (homeK++ % 5) * 15, nest.y - 22 - (gait === "fly" ? 20 : 0)).setScale(0.45);
        else s.setPosition(f.x, f.y + dy).setScale(0.55 * sx, 0.55);
        if (Math.abs(f.vx) > 5) s.setFlipX(f.vx < 0);
        s.setDepth(f.found ? 25 : 5);
      });
      this.mush.forEach((s, i) => s.setTexture(w.mushrooms[i].lit ? "mush1" : "mush0"));

      // hazards
      w.stal.forEach((s, i) => {
        const img = this.stalS[i];
        img.setVisible(s.state !== "gone");
        img.setPosition(s.x + (s.state === "shake" ? Math.sin(now / 25) * 2.5 : 0), s.y);
      });
      const th = this.threads.clear().lineStyle(2, 0xfff3dc, 0.6);
      w.spiders.forEach((s, i) => { th.lineBetween(s.x, s.top - 6, s.x, s.y - 8); this.spiderS[i].setPosition(s.x, s.y); });
      const dg = this.drips.clear().fillStyle(0x3fc5b2, 1).lineStyle(2, 0x1d1622, 1);
      for (const d of w.drops) { dg.fillCircle(d.x, d.y, 5); dg.strokeCircle(d.x, d.y, 5); }
      w.fireflies.forEach((f, i) => this.flyS[i].setPosition(f.x, f.y).setAlpha(0.75 + Math.sin(now / 120 + i) * 0.25));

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
      // rainbow echo rings: sketchy arcs with small gaps, each colour a little further in
      const g = this.rings.clear();
      for (const p of w.pings) {
        const age = w.t - p.t0, r = w.pingRadius(p), a = Math.max(0, 1 - age / (SB.C.PING_GROW + 0.8));
        RAINBOW.forEach((c, k) => {
          const rr = r - k * 13;
          if (rr < 12) return;
          g.lineStyle(k % 2 ? 4 : 6, c, a);
          for (let j = 0; j < 5; j++) {
            const a0 = j * 1.2566 + k * 0.5 + p.t0, wob = Math.sin(j * 3.1 + k) * 4;
            g.beginPath(); g.arc(p.x, p.y, rr + wob, a0, a0 + 1.05); g.strokePath();
          }
        });
      }
      // wind streaks show over the dark while a gust blows
      const wg = this.windG.clear();
      if (w.gustOn()) {
        wg.lineStyle(3, 0xfff3dc, 0.22);
        const L = w.L;
        for (const i of this.windCells) {
          const c = i % L.w, r = Math.floor(i / L.w);
          if ((c * 7 + r * 3) % 5) continue;
          const x = c * T, y = r * T, k = ((now / 600 + (c * 0.37 + r * 0.61)) % 1) * T, dir = L.wind[i];
          if (dir === 3) wg.lineBetween(x + T / 2, y + T - k, x + T / 2, y + T - k - 22);
          else { const s = dir === 1 ? -1 : 1, x0 = s > 0 ? x + k : x + T - k; wg.lineBetween(x0, y + T / 2, x0 + s * 22, y + T / 2); }
        }
      }
      if (Q.has("debug")) {
        g.lineStyle(2, 0x00ff00, 1).strokeRect(b.x - SB.C.BAT_HW, b.y - SB.C.BAT_HH, SB.C.BAT_HW * 2, SB.C.BAT_HH * 2);
        for (const f of w.friends) g.strokeRect(f.x - SB.C.F_HW, f.y - SB.C.F_HH, SB.C.F_HW * 2, SB.C.F_HH * 2);
      }
    }
  }

  SB.Play = Play;
})(window);
