// Play scene: one cave level. The sim runs at a fixed 60 Hz; this scene draws it and the darkness over it.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const Q = new URLSearchParams(location.search);
  const DT = 1 / 60, PAD = 160; // PAD: darkness margin so a camera jump never shows an unlit edge
  const RAINBOW = [0xf6c445, 0xf0705a, 0xff6fb5, 0x3fc5b2, 0x7cc86a];
  const SOUNDS = ["ping", "empty", "flap", "join", "bump", "home", "mushroom", "shake", "crash", "spider", "douse", "splash", "firefly", "dig", "hop", "bridge"];
  const AREA_END = { 4: "area1", 9: "area2", 14: "area3", 19: "ending" };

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
      this.happyT = 0;
      this.scaredT = 0;
      this.hudObjs = [];
      this.overlay = null;
      this.dark = null;
      SB.drawCave(this, "cave", L, this.levelIdx + 1, def.area);

      this.add.image(0, 0, "cave").setOrigin(0).setDepth(0);
      SB.fit(this.add.image(L.nest.x, L.nest.y + 8, "nest").setOrigin(0.5, 0.78).setDepth(4));
      this.mush = w.mushrooms.map((m) => SB.fit(this.add.image(m.x, m.y + 4, "mush_off").setOrigin(0.5, 1).setDepth(3)));
      // ability tiles: soft dirt blocks, wet puddles, web strands, mushroom bridges
      this.dirtS = new Map(L.dirt.map((i) => [i, SB.fit(this.add.image((i % L.w + 0.5) * T, (Math.floor(i / L.w) + 0.5) * T, "dirt").setDepth(2).setAngle(((i * 37) % 4) * 90))]));
      for (const run of runs(L, SB.MARK.WET).filter((r) => w.solidAt(r.c0, r.r1 + 1))) {
        const x = (run.c0 + run.c1 + 1) / 2 * T, y = (run.r1 + 1) * T + 6;
        this.add.image(x, y, "puddle").setOrigin(0.5, 0.8).setDepth(3).setDisplaySize((run.c1 - run.c0 + 1.3) * T, 22);
      }
      for (const run of runs(L, SB.MARK.WEB, true)) {
        const img = this.add.image((run.c0 + 0.25) * T, run.r0 * T - 10, "web").setOrigin(0.5, 0).setDepth(3);
        img.setDisplaySize(SB.ART.web.w, (run.r1 - run.r0 + 1) * T + 14);
      }
      this.bridgeS = w.bridges.map((b) => {
        const n = b.cells.length, img = this.add.image(b.x, b.y - 8, "bridge_off").setOrigin(0.5, 0.25).setDepth(3);
        img.setScale(((n + 0.7) * T) / img.width);
        return img;
      });
      this.stalS = w.stal.map((s) => SB.fit(this.add.image(s.x, s.y0 - 4, "stal").setOrigin(0.5, 0).setDepth(6)));
      this.threads = w.spiders.map((s) => this.add.image(s.x, s.top - 8, "web").setOrigin(0.5, 0).setDepth(6).setAlpha(0.85));
      this.spiderS = w.spiders.map((s) => SB.fit(this.add.image(s.x, s.y, "spider").setDepth(7)));
      this.dropS = [];
      this.friendS = w.friends.map((f) => SB.fit(this.add.image(f.x, f.y + SB.C.F_HH, `f_${f.kind}`).setOrigin(0.5, 1).setDepth(5).setFlipX(!!SB.FACES_LEFT[f.kind])));
      this.bubbles = w.friends.map(() => this.add.text(0, 0, "?", { fontFamily: SB.FONT, fontSize: "30px", fontStyle: "700", color: "#fff3dc", stroke: "#1d1622", strokeThickness: 6 }).setOrigin(0.5).setDepth(41).setVisible(false));
      this.flyS = w.fireflies.map((f) => SB.fit(this.add.image(f.x, f.y, "firefly").setDepth(26)));
      // a soft light behind Pip keeps the dark bat readable on the dark cave
      this.halo = this.add.image(0, 0, "brush").setDepth(29).setTint(0xfff3dc).setAlpha(0.22).setScale(0.62);
      this.bat = SB.fit(this.add.image(w.bat.x, w.bat.y, "pip_mid").setDepth(30));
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
      cam.setBackgroundColor(SB.NIGHT);
      this.ui = this.cameras.add(0, 0, this.scale.width, this.scale.height);

      this.input2 = new SB.Input(this, SB.defaultScheme());
      this.pilot = Q.has("auto") ? SB.autoPilot(w) : null;
      this.buildHud();
      this.scale.on("resize", this.layout, this);
      this.events.once("shutdown", () => this.scale.off("resize", this.layout, this));
      this.events.on("resume", () => { this.input2.scheme = SB.defaultScheme(); this.refreshHud(); this.layout(); });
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
      for (let i = 0; i < def.pings; i++) this.bells.push(this.hud(SB.fit(this.add.image(0, 0, "bell_on")).setDepth(100)));
      this.goal = this.hud(this.add.text(0, 0, `goal: ${def.target} pings`, { fontFamily: SB.FONT, fontSize: "20px", fontStyle: "700", color: "#f6c445", stroke: "#1d1622", strokeThickness: 5 }).setOrigin(0, 0.5).setDepth(100));
      this.friendIcons = this.w.friends.map((f) => this.hud(SB.fit(this.add.image(0, 0, `f_${f.kind}`)).setDepth(100)));
      this.levelTxt = this.hud(this.add.text(0, 0, `${this.levelIdx + 1}. ${def.name}`, { fontFamily: SB.FONT, fontSize: "26px", fontStyle: "700", color: "#fff3dc", stroke: "#1d1622", strokeThickness: 5 }).setOrigin(0.5, 0).setDepth(100).setAlpha(0.85));
      this.gear = this.hud(SB.iconButton(this, "icon_gear", 44, () => this.openSettings()).setDepth(100));
      this.menuBtn = this.hud(SB.button(this, "levels", () => this.scene.start("Select"), { size: 20, cream: true }).setDepth(100));
      this.btnS = {};
      this.ui.ignore(this.children.list.filter((o) => !this.hudObjs.includes(o)));
      this.refreshHud();
    }

    openSettings() {
      if (this.scene.isPaused()) return;
      this.scene.pause();
      this.scene.launch("Settings", { from: "Play" });
    }

    uiHit(p) { return [this.gear, this.menuBtn].some((o) => o.getBounds().contains(p.x, p.y)) || !!this.overlay; }

    cycleScheme() {
      const s = SB.SCHEMES[(SB.SCHEMES.indexOf(this.input2.scheme) + 1) % SB.SCHEMES.length];
      this.input2.scheme = s;
      SB.saveScheme(s);
      this.refreshHud();
      this.layout();
      this.pop(SB.SCHEME_LABEL[s], this.w.bat.x, this.w.bat.y - 60, "#fff3dc");
    }

    refreshHud() {
      const w = this.w;
      this.bells.forEach((b, i) => b.setTexture(i < w.pingsLeft ? "bell_on" : "bell_off"));
      this.goal.setColor(w.pingsUsed <= w.def.target ? "#f6c445" : "#9a93ad");
      this.friendIcons.forEach((ic, i) => ic.setAlpha(w.friends[i].state === "home" ? 1 : w.friends[i].found ? 0.65 : 0.28));
    }

    layout() {
      const W = this.scale.width, H = this.scale.height, T = SB.C.T, cam = this.cameras.main;
      cam.setSize(W, H);
      // about 11 x 12 tiles in view, but never so far out that the screen shows past the cave's edge
      const L = this.w.L;
      cam.setZoom(Math.min(2, Math.max(Math.min(H / (12 * T), W / (11 * T)), H / (L.h * T), W / (L.w * T))));
      this.ui.setSize(W, H);
      const s = Math.min(1, W / 700), narrow = W < 600;
      const bellH = 34 * s;
      this.bells.forEach((b, i) => { b.setScale(bellH / b.height); b.setPosition(26 + i * 34 * s, 30); });
      this.goal.setScale(s).setPosition(14, 30 + 32 * s);
      this.friendIcons.forEach((ic, i) => { ic.setScale((40 * s) / ic.height); ic.setPosition(W - 30 * s - (this.friendIcons.length - 1 - i) * 46 * s, 34); });
      this.levelTxt.setPosition(W / 2, narrow ? 66 * s + 40 : 10).setScale(s);
      this.input2.layout(W, H);
      const btn = this.input2.showButtons;
      this.gear.setScale(s).setPosition(30 * s + 6, btn ? H - this.input2.btnR * 3.1 : H - 32 * s);
      this.menuBtn.setScale(s).setPosition(W - 50 * s - 6, btn ? H - this.input2.btnR * 4.7 : H - 26 * s);
      this.placeButtons();
      // phones: Pip is small on screen, so his cream glow is a little stronger
      this.halo.setAlpha(Math.min(W, H) < 600 ? 0.34 : 0.22).setScale(Math.min(W, H) < 600 ? 0.72 : 0.62);
      // RenderTexture.resize keeps the old backing texture in Phaser 3.90, so make a fresh one per size
      const dw = Math.ceil(W / cam.zoom) + 2 * PAD, dh = Math.ceil(H / cam.zoom) + 2 * PAD;
      if (!this.dark || this.dark.width !== dw || this.dark.height !== dh) {
        this.dark?.destroy();
        this.dark = this.worldObj(this.add.renderTexture(0, 0, dw, dh).setOrigin(0).setDepth(20));
      }
      this.overlay?.layout();
    }

    // on-screen buttons for the keys scheme on phones: Flow-made round buttons with a glyph
    placeButtons() {
      const inp = this.input2, glyph = { left: "◀", right: "▶", up: "▲", ping: "" };
      for (const b in glyph) {
        if (!this.btnS[b]) {
          const bg = this.hud(this.add.image(0, 0, b === "ping" ? "bell_on" : "btn_round").setDepth(99).setAlpha(0.85));
          const t = this.hud(this.add.text(0, 0, glyph[b], { fontFamily: SB.FONT, fontSize: "40px", fontStyle: "700", color: "#1d1622" }).setOrigin(0.5).setDepth(100));
          this.btnS[b] = [bg, t];
        }
        const [bg, t] = this.btnS[b], show = inp.showButtons;
        bg.setVisible(show); t.setVisible(show);
        if (!show) continue;
        const [x, y] = inp.btnPos[b], r = inp.btnR;
        bg.setPosition(x, y).setScale((r * 2 * (b === "ping" ? 0.95 : 1)) / bg.height);
        t.setPosition(x, y).setFontSize(r * 0.8);
      }
    }

    showStart() {
      const def = this.w.def, lines = [
        [`${this.levelIdx + 1}. ${def.name}`, 60, "#f6c445"],
        [SB.AREAS[def.area], 28, "#3fc5b2"],
        [this.intro(), 28, "#fff3dc"],
      ];
      if (def.tip) lines.push([def.tip, 26, "#ff9fd0"]);
      lines.push([SB.SCHEME_LABEL[this.input2.scheme], 22, "#c9c2dc"], ["tap or press any key to start", 28, "#ff6fb5"]);
      this.makeOverlay(lines, [], () => { this.started = true; });
    }

    intro() {
      const names = this.w.friends.map((f) => f.name);
      const who = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
      return `Find ${who} and lead the way home to the nest.`;
    }

    showClear(stars) {
      const w = this.w, i = this.levelIdx, last = i >= SB.LEVELS.length - 1, story = AREA_END[i];
      SB.save.setStars(i, stars);
      SB.audio.play("clear");
      const next = () => (story ? this.scene.start("Story", { story, next: last ? ["Select"] : ["Play", { level: i + 1 }] }) : this.scene.restart({ level: i + 1 }));
      const buttons = [];
      buttons.push([last ? "The end" : "Next", next]);
      buttons.push(["Again", () => this.restart()], ["Levels", () => this.scene.start("Select")]);
      this.makeOverlay([
        [last ? "Everyone is home!" : "Home safe!", 64, "#f6c445"],
        [{ stars }, 64],
        [`pings used ${w.pingsUsed} (goal ${w.def.target})   bumps ${w.bumps}`, 26, "#fff3dc"],
      ], buttons);
    }

    // centred stack of text lines (or a star row) plus a row of buttons; with no buttons, any tap/key closes it
    makeOverlay(lines, buttons, onClose) {
      const objs = [this.add.rectangle(0, 0, 10, 10, 0x141224, 0.72).setOrigin(0).setDepth(200).setInteractive()];
      const card = SB.panel(this).setDepth(200.5);
      for (const [text, size, color] of lines) {
        if (text.stars !== undefined) {
          const row = this.add.container(0, 0, [0, 1, 2].map((k) => { const im = this.add.image((k - 1) * 70, 0, k < text.stars ? "star_on" : "star_off"); return im.setScale(60 / im.height); })).setSize(200, size).setDepth(201);
          row.list.forEach((im, k) => { im.setScale(0); this.tweens.add({ targets: im, scale: 60 / im.height, delay: 250 + k * 220, duration: 380, ease: "Back.easeOut" }); });
          objs.push(row);
        } else objs.push(this.add.text(0, 0, text, { fontFamily: SB.FONT, fontSize: `${size}px`, fontStyle: "700", color, stroke: "#1d1622", strokeThickness: size > 40 ? 8 : 5, align: "center", wordWrap: { width: 600 } }).setOrigin(0.5).setDepth(201));
      }
      const btns = buttons.map(([label, fn]) => SB.button(this, label, () => { close(); fn(); }, { size: 30, minW: 140 }).setDepth(202));
      [...objs, card, ...btns].forEach((o) => this.hud(o));
      const ov = this.overlay = {
        layout: () => {
          const W = this.scale.width, H = this.scale.height, s = Math.min(1, W / 700, H / 560);
          objs[0].setSize(W, H);
          const items = objs.slice(1), hs = items.map((o) => (o.setScale?.(s), (o.displayHeight || o.height * s) + 14 * s));
          const bh = btns.length ? 90 * s : 0, total = hs.reduce((a, b) => a + b, 0) + bh;
          let y = H / 2 - total / 2;
          items.forEach((o, i) => { o.setPosition(W / 2, y + hs[i] / 2); y += hs[i]; });
          const gap = 165 * s;
          btns.forEach((b, i) => b.setScale(s).setPosition(W / 2 + (i - (btns.length - 1) / 2) * gap, y + bh / 2));
          const cw = Math.min(W - 16, Math.max(...items.map((o) => o.displayWidth || o.width * s), btns.length * gap) + 70 * s);
          card.fit(cw, total + 50 * s);
          card.setPosition(W / 2, H / 2);
        },
      };
      ov.layout();
      const close = () => {
        if (this.overlay !== ov) return;
        SB.audio.init();
        [...objs, card, ...btns].forEach((o) => o.destroy());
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
        if (e.type === "found") { this.pop("!", e.x, e.y - 40, "#f6c445"); SB.audio.squeak(w.friends.find((f) => f.id === e.id).kind); }
        if (e.type === "join" || e.type === "home" || e.type === "mushroom") this.happy(e);
        if (e.type === "spider" && w.t - (this.eekT ?? -9) > 1) { this.eekT = w.t; this.pop("eek!", w.bat.x, w.bat.y - 34, "#ff6fb5"); SB.audio.squeak("pip"); this.scaredT = 0.8; }
        if (e.type === "bump") { this.pop("eek!", e.x, e.y - 30, "#ff6fb5"); SB.audio.squeak("pip"); this.cameras.main.shake(140, 0.005); }
        if (e.type === "douse") this.pop("drip!", e.x, e.y - 30, "#3fc5b2");
        if (e.type === "home") this.pop("home!", e.x, e.y - 40, "#3fc5b2");
        if (e.type === "crash") this.cameras.main.shake(120, 0.004);
        if (e.type === "dig") this.crumbs(e.x, e.y);
        if (e.type === "dug") this.dug();
        if (e.type === "bridge") { const b = this.w.bridges.findIndex((x) => x.x === e.x && x.y === e.y); this.bridgeS[b]?.setTexture("bridge_on"); this.pop("✿", e.x, e.y - 20, "#ff9fd0"); }
        if (e.type === "clear") this.time.delayedCall(700, () => this.showClear(e.stars));
      }
      this.refreshHud();
    }

    // happy wiggle: a joined friend, a friend home, a lit mushroom
    happy(e) {
      this.happyT = 0.7;
      const i = this.w.friends.findIndex((f) => f.id === e.id);
      if (i >= 0) this.tweens.add({ targets: this.friendS[i], y: "-=14", duration: 140, yoyo: true, repeat: 1, ease: "Quad.easeOut" });
    }

    crumbs(x, y) {
      for (let k = 0; k < 6; k++) {
        const c = this.worldObj(SB.fit(this.add.image(x, y, "crumb").setDepth(8).setAngle(k * 60)));
        this.tweens.add({ targets: c, x: x + (Math.random() - 0.5) * 70, y: y - 20 - Math.random() * 30, angle: c.angle + 180, alpha: 0, duration: 600, ease: "Quad.easeOut", onComplete: () => c.destroy() });
      }
    }

    dug() {
      for (const [i, img] of this.dirtS) if (this.w.solid[i] === 0 && img.visible) {
        img.visible = false;
        this.crumbs(img.x, img.y);
      }
    }

    pop(text, x, y, color) {
      const t = this.worldObj(this.add.text(x, y, text, { fontFamily: SB.FONT, fontSize: "30px", fontStyle: "700", color, stroke: "#1d1622", strokeThickness: 6 }).setOrigin(0.5).setDepth(40));
      this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1100, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }

    draw(dt) {
      const w = this.w, b = w.bat, cam = this.cameras.main, T = SB.C.T, now = this.time.now;
      const lights = w.lights();
      const lit = lights.some((l) => l.r > 120 && l.a > 0.3 && Math.hypot(l.x - b.x, l.y - b.y) < l.r * 0.7);
      // Pip: flap frames, tilt with speed; scared (wrapped in his wings, shivering, a sweat drop) when it is dark
      // and he is nearly still or a spider just showed up; a happy wiggle when a friend joins
      this.flapT -= dt; this.pingT -= dt; this.happyT -= dt; this.scaredT -= dt;
      const flapping = this.flapT > 0 || (this.input2.scheme === "drag" && Math.hypot(b.vx, b.vy) > 40);
      const still = Math.hypot(b.vx, b.vy) < 45 && !flapping;
      const scared = this.scaredT > 0 || (!lit && still && this.started);
      const frame = flapping ? ["pip_up", "pip_mid", "pip_down", "pip_mid"][Math.floor(now / 70) % 4] : b.vy > 120 ? "pip_up" : "pip_mid";
      const tex = this.pingT > 0 ? "pip_ping" : this.happyT > 0 ? "pip_happy" : scared ? "pip_scared" : frame;
      if (this.bat.texture.key !== tex) SB.fit(this.bat.setTexture(tex), tex);
      const shake = scared ? 2.2 : lit ? 0 : 0.9;
      this.bat.setPosition(b.x + (Math.random() - 0.5) * shake, b.y + (Math.random() - 0.5) * shake);
      this.bat.setRotation(this.happyT > 0 ? Math.sin(now / 45) * 0.16 : Phaser.Math.Clamp(b.vx / 1600, -0.15, 0.15));
      this.bat.setFlipX(b.face < 0 && tex !== "pip_scared");
      this.bat.setAlpha(b.invuln > 0 && Math.floor(now / 90) % 2 ? 0.4 : 1);
      this.halo.setPosition(b.x, b.y);

      // friends: each kind moves a little differently; "?" when waiting at something only another friend can pass
      const nest = w.L.nest;
      let homeK = 0;
      w.friends.forEach((f, i) => {
        const s = this.friendS[i], gait = SB.KINDS[f.kind].gait, moving = f.state === "line" && Math.abs(f.vx) > 10;
        let dy = 0, sx = 1, ang = 0;
        if (gait === "fly") dy = Math.sin(now / 160 + i) * 4;
        else if (f.climbing) ang = -90 * Math.sign(f.vx || 1);
        else if (moving && gait === "walk") { dy = -Math.abs(Math.sin(now / 90)) * 4; ang = Math.sin(now / 90) * 5; }
        else if (moving && gait === "hop") dy = -Math.abs(Math.sin(now / 150)) * 10;
        else if (moving && gait === "crawl") dy = Math.sin(now / 40) * 1.5;
        else if (moving && gait === "slide") sx = 1 + Math.sin(now / 120) * 0.08;
        if (f.wait === "wet") ang = Math.sin(now / 30) * 4;
        const k = SB.ART[`f_${f.kind}`].h / s.height;
        if (f.state === "home") s.setPosition(nest.x - 36 + (homeK++ % 5) * 18, nest.y - 10 - (gait === "fly" ? 26 : 0) + Math.sin(now / 200 + i) * 2).setScale(k * 0.85);
        else s.setPosition(f.x, f.y + SB.C.F_HH + dy).setScale(k * sx, k);
        s.setAngle(ang);
        if (Math.abs(f.vx) > 5) s.setFlipX((f.vx < 0) !== !!SB.FACES_LEFT[f.kind]);
        s.setDepth(f.found ? 25 : 5);
        const q = this.bubbles[i], waiting = f.state === "line" && f.wait && f.wait !== "wall";
        q.setVisible(waiting).setPosition(f.x, f.y - 34 - Math.abs(Math.sin(now / 250)) * 6).setText(f.wait === "wet" ? "eek" : "?");
      });
      this.mush.forEach((s, i) => s.setTexture(w.mushrooms[i].lit ? "mush_on" : "mush_off"));

      // hazards
      w.stal.forEach((s, i) => {
        const img = this.stalS[i];
        img.setVisible(s.state !== "gone");
        img.setPosition(s.x + (s.state === "shake" ? Math.sin(now / 25) * 2.5 : 0), s.y - 4);
      });
      w.spiders.forEach((s, i) => {
        this.spiderS[i].setPosition(s.x, s.y).setAngle(Math.sin(now / 300 + i) * 6);
        this.threads[i].setDisplaySize(6, Math.max(4, s.y - s.top - 4));
      });
      while (this.dropS.length < w.drops.length) this.dropS.push(SB.fit(this.add.image(0, 0, "drop").setDepth(8)));
      this.dropS.forEach((d, i) => { const o = w.drops[i]; d.setVisible(!!o); if (o) d.setPosition(o.x, o.y); });
      this.ui.ignore(this.dropS);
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
        for (const br2 of w.bridges) if (br2.lit) stamp(br2.x, br2.y, 70, 0.55);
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

  // runs of a mark: horizontal runs (rows), or vertical runs (columns) when vertical is set
  function runs(L, mark, vertical = false) {
    const out = [], seen = new Set();
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      const i = r * L.w + c;
      if (L.mark[i] !== mark || seen.has(i)) continue;
      let c1 = c, r1 = r;
      if (vertical) while (r1 + 1 < L.h && L.mark[(r1 + 1) * L.w + c] === mark) r1++;
      else while (c1 + 1 < L.w && L.mark[r * L.w + c1 + 1] === mark) c1++;
      for (let rr = r; rr <= r1; rr++) for (let cc = c; cc <= c1; cc++) seen.add(rr * L.w + cc);
      out.push({ c0: c, c1, r0: r, r1 });
    }
    return out;
  }

  SB.Play = Play;
})(window);
