// Play scene: one cave level. The sim runs at a fixed 60 Hz; this scene draws it, the darkness over it, the HUD
// and all the feedback (dust, squash, sparkles, confetti, screen shake; less of it with "reduce motion").
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const Q = new URLSearchParams(location.search);
  const DT = 1 / 60, PAD = 160; // PAD: darkness margin so a camera jump never shows an unlit edge
  const RAINBOW = [0xf6c445, 0xf0705a, 0xff6fb5, 0x3fc5b2, 0x7cc86a];
  const SOUNDS = ["ping", "empty", "recharge", "wall", "join", "bump", "home", "mushroom", "shake", "crash", "spider", "douse", "splash", "firefly", "dig", "hop", "bridge", "gemseen", "secret"];
  const AREA_END = { 4: "area1", 9: "area2", 14: "area3", 19: "ending" };
  const DANGER = 0xff4f9a; // every hazard glows this pink; nothing else in the cave does
  const INK = "#1d1622";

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
      Object.assign(this, { acc: 0, freezeT: 0, flapT: 0, happyT: 0, scaredT: 0, pingT: 0, hudObjs: [], overlay: null, dark: null, sq: { x: 1, y: 1 } });
      const cave = SB.drawCave(this, "cave", L, this.levelIdx + 1, def.area), k = 1 / cave.res;
      for (const c of cave.chunks) this.add.image(c.x, c.y, c.key).setOrigin(0).setScale(k).setDepth(0);
      // secret walls look like rock until a ping finds them
      this.secretS = w.secrets.map((s, i) => { const d = this.textures.get(`cave_s${i}`).customData; return this.add.image(d.ox, d.oy, `cave_s${i}`).setOrigin(0).setScale(k).setDepth(1); });
      SB.fit(this.add.image(L.nest.x, L.nest.y + 8, "nest").setOrigin(0.5, 0.78).setDepth(4));
      this.mush = w.mushrooms.map((m) => SB.fit(this.add.image(m.x, m.y + 4, "mush_off").setOrigin(0.5, 1).setDepth(3)));
      // soft dirt: frames of the quilted soil texture, one per tile
      this.dirtS = new Map(L.dirt.map((i) => [i, this.add.image((i % L.w) * T - 20, Math.floor(i / L.w) * T - 20, "cave_dirt", `d${i}`).setOrigin(0).setScale(k).setDepth(2)]));
      // wet puddles: a three-slice of the Flow puddle (round ends, the middle stretched along the run)
      for (const run of runs(L, SB.MARK.WET).filter((r) => w.solidAt(r.c0, r.r1 + 1))) {
        // lies on the floor: centred on the floor's ink line (the rock blobs reach ~10 px above the tile edge)
        const src = this.textures.get("puddle").getSourceImage(), k = 16 / src.height, wpx = (run.c1 - run.c0 + 1) * T + 8;
        this.add.nineslice((run.c0 + run.c1 + 1) / 2 * T, (run.r1 + 1) * T - 9, "puddle", undefined, wpx / k, src.height, src.width * 0.28, src.width * 0.28, 0, 0).setScale(k).setOrigin(0.5, 0.5).setDepth(3);
      }
      // web strands: the Flow strand repeated down the run (never stretched)
      for (const run of runs(L, SB.MARK.WEB, true)) {
        const src = this.textures.get("web").getSourceImage(), k = SB.ART.web.w / src.width;
        this.add.tileSprite((run.c0 + 0.3) * T, run.r0 * T - 10, SB.ART.web.w, (run.r1 - run.r0 + 1) * T + 14, "web").setTileScale(k, k).setOrigin(0.5, 0).setDepth(3);
      }
      this.bridgeS = w.bridges.map((b) => {
        const n = b.cells.length, img = this.add.image(b.x, b.y - 8, "bridge_off").setOrigin(0.5, 0.25).setDepth(3);
        return img.setScale(((n + 0.7) * T) / img.width);
      });
      const glow = (o) => { o.preFX?.setPadding(10); o.preFX?.addGlow(DANGER, 3, 0, false, 0.1, 8); return o; };
      this.stalS = w.stal.map((s) => glow(SB.fit(this.add.image(s.x, s.y0 - 4, "stal").setOrigin(0.5, 0).setDepth(6))));
      this.threadG = this.add.graphics().setDepth(6);
      this.spiderS = w.spiders.map((s) => glow(SB.fit(this.add.image(s.x, s.y, "spider").setDepth(7))));
      this.dripS = L.drips.map((d) => glow(SB.fit(this.add.image(d.x, d.y0 + 2, "drop").setOrigin(0.5, 0.2).setDepth(6))));
      this.dropS = [];
      this.gemS = w.gems.map((g) => { const im = SB.fit(this.add.image(g.x, g.y, "d_crystal").setDepth(24).setVisible(false)); im.preFX?.setPadding(10); im.preFX?.addGlow(0xbfeaff, 2, 0, false, 0.1, 8); return im; });
      this.friendS = w.friends.map((f) => SB.fit(this.add.image(f.x, f.y + SB.C.F_HH, `f_${f.kind}`).setOrigin(0.5, 1).setDepth(5).setVisible(false)));
      this.friendBorn = w.friends.map(() => -9); // when each friend was found (for its happy bounce)
      this.bubbles = w.friends.map(() => this.add.text(0, 0, "?", { fontFamily: SB.FONT, fontSize: "30px", fontStyle: "700", color: "#fff3dc", stroke: INK, strokeThickness: 6 }).setOrigin(0.5).setDepth(41).setVisible(false));
      this.flyS = w.fireflies.map((f) => SB.fit(this.add.image(f.x, f.y, "firefly").setDepth(26)));
      // a soft light behind Pip keeps the dark bat readable on the dark cave
      this.halo = this.add.image(0, 0, "brush").setDepth(29).setTint(0xfff3dc).setAlpha(0.22).setScale(0.5);
      this.bat = SB.fit(this.add.image(w.bat.x, w.bat.y, "pip_mid").setDepth(30));
      this.windG = this.add.graphics().setDepth(22);
      this.windCells = [];
      for (let i = 0; i < L.wind.length; i++) if (L.wind[i]) this.windCells.push(i);
      this.dust = this.add.particles(0, 0, "dot", { lifespan: 500, speed: { min: 20, max: 70 }, scale: { start: 0.5, end: 0 }, alpha: { start: 0.55, end: 0 }, tint: 0xd9cbb5, emitting: false }).setDepth(29);
      this.sparks = this.add.particles(0, 0, "dot", { lifespan: 700, speed: { min: 60, max: 180 }, scale: { start: 0.45, end: 0 }, alpha: { start: 1, end: 0 }, tint: [0xfff3dc, 0xbfeaff, 0xf6c445], blendMode: "ADD", emitting: false }).setDepth(42);
      this.confetti = this.add.particles(0, 0, "chip", { lifespan: 1600, speed: { min: 140, max: 320 }, angle: { min: 225, max: 315 }, gravityY: 420, rotate: { min: 0, max: 360 }, scale: { start: 1.1, end: 0.7 }, tint: RAINBOW, emitting: false }).setDepth(43);

      // darkness: a render texture covering the camera view, refilled and erased by lights every frame
      this.brush = this.make.image({ key: "brush", add: false });
      this.rings = this.add.graphics().setDepth(21);
      this.noDark = Q.has("light");

      const cam = this.cameras.main;
      cam.startFollow(this.bat, true, 0.12, 0.12);
      cam.setBackgroundColor(SB.NIGHT);
      this.ui = SB.cam(this.cameras.add(0, 0, 10, 10));

      this.input2 = new SB.Input(this, SB.defaultScheme());
      this.pilot = Q.has("auto") ? SB.autoPilot(w, { noPing: Q.has("noping") }) : null; // ?auto&noping: proof that pinging is needed
      this.buildHud();
      this.scale.on("resize", this.layout, this);
      const hidden = () => this.started && !this.overlay && !this.w.done && !this.pilot && this.pauseGame();
      this.game.events.on("hidden", hidden);
      this.events.once("shutdown", () => { this.scale.off("resize", this.layout, this); this.game.events.off("hidden", hidden); });
      this.events.on("resume", () => { this.input2.scheme = SB.defaultScheme(); this.acc = 0; this.rebuildHudText(); this.layout(); });
      this.input.keyboard.on("keydown-C", () => this.cycleScheme());
      this.input.keyboard.on("keydown-R", () => !this.overlay && this.restart());
      this.input.keyboard.on("keydown-ESC", () => this.pauseGame());
      this.input.keyboard.on("keydown-P", () => this.pauseGame());
      this.layout();
      SB.audio.music();
      if (!this.started) this.showStart();
      if (this.started) this.cameras.main.fadeIn(SB.calm() ? 0 : 350, 28, 31, 58);
    }

    // HUD objects render only on the zoom-1 ui camera; everything else only on the main camera
    hud(o) { this.hudObjs.push(o); this.cameras.main.ignore(o); return o; }
    worldObj(o) { this.ui.ignore(o); return o; }
    hudText(s, size, color) {
      return this.hud(this.add.text(0, 0, s, { fontFamily: SB.FONT, fontSize: `${Math.round(size * SB.textK())}px`, fontStyle: "700", color, stroke: INK, strokeThickness: 6 }).setDepth(100));
    }

    buildHud() {
      const w = this.w;
      this.pauseBtn = this.hud(SB.button(this, "II", () => this.pauseGame(), { size: 28, minW: 56, cream: true }).setDepth(100));
      this.bellIcon = this.hud(SB.fit(this.add.image(0, 0, "bell_on")).setDepth(100));
      this.rechargeG = this.hud(this.add.graphics().setDepth(99));
      this.gemIcon = this.hud(this.add.image(0, 0, "d_crystal").setDepth(100));
      this.friendIcons = w.friends.map((f) => this.hud(SB.fit(this.add.image(0, 0, `f_${f.kind}`)).setDepth(100)));
      this.rebuildHudText();
      this.btnS = {};
      this.ui.ignore(this.children.list.filter((o) => !this.hudObjs.includes(o)));
      this.refreshHud();
    }

    // texts are rebuilt when the text size setting changes
    rebuildHudText() {
      for (const k of ["bellTxt", "gemTxt", "levelTxt"]) this[k]?.destroy();
      this.bellTxt = this.hudText("", 26, "#f6c445").setOrigin(0, 0.5);
      this.gemTxt = this.hudText("", 26, "#bfeaff").setOrigin(0, 0.5);
      this.levelTxt = this.hudText(`${this.levelIdx + 1}. ${this.w.def.name}`, 26, "#fff3dc").setOrigin(0.5, 0.5).setAlpha(0.9);
      this.refreshHud();
    }

    // spacing checks for tools/ui-audit.mjs: equal margins to the screen edges, and the card padding
    spacing() {
      const out = [{ name: "hud", kind: "edges", parts: [[this.pauseBtn, "l"], [this.pauseBtn, "t"], [this.friendIcons[this.friendIcons.length - 1], "r"]] }];
      if (this.input2.showButtons) out.push({ name: "touch", kind: "edges", parts: [[this.btnS.left[0], "l"], [this.btnS.left[0], "b"], [this.btnS.up[0], "r"], [this.btnS.up[0], "b"]] });
      if (this.overlay && this.cardCheck) out.push(this.cardCheck);
      if (this.tut?.cardCheck) out.push(this.tut.cardCheck);
      return out;
    }

    pauseGame() {
      if (this.overlay || this.w.done || this.scene.isPaused()) return;
      this.scene.pause();
      this.scene.launch("Pause", { level: this.levelIdx });
    }

    uiHit(p) { return this.pauseBtn.getBounds().contains(p.x, p.y) || !!this.overlay || !!this.tut?.skip.getBounds().contains(p.x, p.y); } // p in CSS px

    cycleScheme() {
      const s = SB.SCHEMES[(SB.SCHEMES.indexOf(this.input2.scheme) + 1) % SB.SCHEMES.length];
      this.input2.scheme = s;
      SB.saveScheme(s);
      this.layout();
      this.pop(SB.SCHEME_LABEL[s], this.w.bat.x, this.w.bat.y - 60, "#fff3dc");
    }

    refreshHud() {
      const w = this.w;
      this.bellTxt.setText(`×${w.pingsLeft}`).setColor(w.pingsLeft ? "#f6c445" : "#9a93ad");
      this.bellIcon.setTexture(w.pingsLeft ? "bell_on" : "bell_off");
      this.gemTxt.setText(`${w.gems.filter((g) => g.got).length}/${w.gems.length}`);
      // (an icon that is blinking or popping keeps its tween: setting alpha every frame hid the bump blink)
      this.friendIcons.forEach((ic, i) => !this.tweens.isTweening(ic) && ic.setAlpha(w.friends[i].state === "home" ? 1 : w.friends[i].found ? 0.7 : 0.3));
      // the next bell fills up as a ring around the bell icon
      const g = this.rechargeG.clear(), k = w.pingsLeft < w.pingsMax ? w.recharge / SB.C.RECHARGE : 0;
      if (k > 0) {
        g.lineStyle(5, 0x1d1622, 0.8).beginPath().arc(this.bellIcon.x, this.bellIcon.y, this.bellIcon.displayHeight * 0.62, 0, Math.PI * 2).strokePath();
        g.lineStyle(4, 0xf6c445, 1).beginPath().arc(this.bellIcon.x, this.bellIcon.y, this.bellIcon.displayHeight * 0.62, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2).strokePath();
      }
    }

    layout() {
      const W = SB.vw(), H = SB.vh(), T = SB.C.T, cam = this.cameras.main, L = this.w.L, D = SB.D;
      const u = SB.uiScale(W, H);
      cam.setSize(W * D, H * D);
      this.input2.layout(W, H);
      const btn = this.input2.showButtons;
      // phones in portrait see fewer tiles across but follow Pip up and down; with on-screen buttons the camera may
      // look below the cave floor so the thumbs never cover Pip, a friend or the nest
      const padS = btn ? this.input2.padBottom : 0;
      const want = H > W ? Math.min(H / (13 * T), W / (7.5 * T)) : Math.min(H / (12 * T), W / (11 * T));
      const zoom = Math.min(2, Math.max(want, (H - padS) / (L.h * T), W / (L.w * T)));
      this.tweens?.killTweensOf(cam);
      this.baseZoom = zoom;
      cam.setZoom(zoom * D);
      cam.setBounds(0, 0, L.w * T, L.h * T + padS / zoom);
      SB.cam(this.ui);
      // HUD row, G.s from the top, left and right edges: pause, bells, gems on the left; friends on the right;
      // level name centred between them (on its own row, G.xs below, when it does not fit)
      const G = SB.GAP;
      this.pauseBtn.setScale(u);
      const pb = SB.box(this.pauseBtn), y = G.s + pb.height / 2;
      this.pauseBtn.setPosition(G.s + pb.width / 2, y);
      this.bellIcon.setScale((40 * u) / this.bellIcon.height);
      this.bellIcon.setPosition(G.s + pb.width + G.s + this.bellIcon.displayWidth / 2, y);
      this.bellTxt.setScale(u).setPosition(this.bellIcon.x + this.bellIcon.displayWidth / 2 + G.xs / 2, y);
      this.gemIcon.setScale((36 * u) / this.gemIcon.height);
      this.gemIcon.setPosition(this.bellTxt.x + this.bellTxt.displayWidth + G.s + this.gemIcon.displayWidth / 2, y);
      this.gemTxt.setScale(u).setPosition(this.gemIcon.x + this.gemIcon.displayWidth / 2 + G.xs / 2, y);
      const n = this.friendIcons.length, fs = Math.min(40 * u, (W * 0.4 - G.xs * (n - 1)) / Math.max(1, n));
      let fx = W - G.s;
      for (let i = n - 1; i >= 0; i--) { const ic = this.friendIcons[i].setScale(fs / this.friendIcons[i].height); ic.setPosition(fx - ic.displayWidth / 2, y); fx -= ic.displayWidth + G.xs; }
      const leftEnd = this.gemTxt.x + this.gemTxt.displayWidth + G.s, rightStart = fx + G.xs - G.s;
      this.levelTxt.setScale(u);
      const fits = W / 2 - this.levelTxt.displayWidth / 2 > leftEnd && W / 2 + this.levelTxt.displayWidth / 2 < rightStart;
      this.levelTxt.setPosition(W / 2, fits ? y : y + pb.height / 2 + G.xs + this.levelTxt.displayHeight / 2);
      this.placeButtons();
      this.halo.setAlpha(Math.min(W, H) < 600 ? 0.32 : 0.22);
      // RenderTexture.resize keeps the old backing texture in Phaser 3.90, so make a fresh one per size
      const dw = Math.ceil(W / zoom) + 2 * PAD, dh = Math.ceil(H / zoom) + 2 * PAD;
      if (!this.dark || this.dark.width !== dw || this.dark.height !== dh) {
        this.dark?.destroy();
        this.dark = this.worldObj(this.add.renderTexture(0, 0, dw, dh).setOrigin(0).setDepth(20));
      }
      this.overlay?.layout();
      this.tut?.layout();
      this.missionT?.setPosition(this.gemIcon.x - this.gemIcon.displayWidth / 2, this.gemIcon.y + this.gemIcon.displayHeight / 2 + 14);
      this.refreshHud();
    }

    // on-screen buttons for the keys scheme on phones: Flow-made round buttons with a glyph
    placeButtons() {
      const inp = this.input2, glyph = { left: "◀", right: "▶", up: "▲", ping: "" };
      for (const b in glyph) {
        if (!this.btnS[b]) {
          const bg = this.hud(this.add.image(0, 0, b === "ping" ? "bell_on" : "btn_round").setDepth(99).setAlpha(0.8));
          const t = this.hud(this.add.text(0, 0, glyph[b], { fontFamily: SB.FONT, fontSize: "40px", fontStyle: "700", color: INK }).setOrigin(0.5).setDepth(100));
          this.btnS[b] = [bg, t];
        }
        const [bg, t] = this.btnS[b], show = inp.showButtons;
        bg.setVisible(show); t.setVisible(show);
        if (!show) continue;
        const [x, y] = inp.btnPos[b], r = inp.btnR;
        bg.setPosition(x, y).setScale((r * 2) / bg.height);
        t.setPosition(x, y).setFontSize(r * 0.8);
      }
    }

    pingHow() {
      const s = this.input2.scheme;
      return s === "keys" ? (this.input2.showButtons ? "tap the bell to ping" : "press Space to ping") : s === "tap" ? "hold to ping" : "tap to ping";
    }

    showStart() {
      const def = this.w.def, touch = SB.touch(), lines = [
        [`${this.levelIdx + 1}. ${def.name}`, 52, "#f6c445"],
        [SB.AREAS[def.area], 26, "#1f7f72"],
      ];
      if (def.tip) lines.push([def.tip, 26, INK]);
      // the side mission of every cave, said on its start card (and shown by the gem counter in the HUD)
      lines.push([{ mission: `Side mission: find the ${this.w.gems.length} hidden gems (only a ping shows them)` }]);
      if (this.levelIdx === 0) lines.push([`${SB.SCHEME_LABEL[this.input2.scheme]}`, 22, "#5d566e"]);
      lines.push([touch ? "tap to start" : "press any key to start", 26, "#c2367e"]);
      this.makeOverlay(lines, [], () => {
        this.started = true; this.cameras.main.fadeIn(SB.calm() ? 0 : 250, 28, 31, 58);
        if (this.wantsTutorial()) this.startTutorial(); else { this.missionTag(); if (this.levelIdx === 0) this.showHint(); }
      });
    }

    showClear(stars) {
      const w = this.w, i = this.levelIdx, last = i >= SB.LEVELS.length - 1, story = AREA_END[i];
      SB.save.setStars(i, stars);
      SB.save.setGems(i, w.gems.filter((g) => g.got).length);
      SB.audio.play("clear");
      const next = () => (story ? this.scene.start("Story", { story, next: last ? ["Select"] : ["Play", { level: i + 1 }] }) : this.scene.restart({ level: i + 1 }));
      const got = w.gems.filter((g) => g.got).length;
      this.makeOverlay([
        [last ? "Everyone is home!" : "Home safe!", 56, "#f6c445"],
        [{ stars }, 64],
        [{ check: true, text: "everyone home" }],
        [{ check: got === w.gems.length, text: `gems found ${got}/${w.gems.length}` }],
        [{ check: w.bumps === 0, text: w.bumps ? `bumps ${w.bumps}` : "no bumps" }],
      ], [[last ? "The end" : "Next", next], ["Again", () => this.restart()], ["Levels", () => this.scene.start("Select")]]);
    }

    // a centred card: text lines, a star row, check rows, and a row (or column, when narrow) of buttons;
    // with no buttons any tap or key closes it. Text wraps to the screen and is never smaller than 18 px.
    makeOverlay(lines, buttons, onClose) {
      const tk = SB.textK();
      const objs = [this.add.rectangle(0, 0, 10, 10, 0x141224, 0.72).setOrigin(0).setDepth(200).setInteractive()];
      const card = SB.panel(this).setDepth(200.5);
      const texts = [];
      for (const [item, size, color] of lines) {
        if (item.stars !== undefined) {
          const row = this.add.container(0, 0, [0, 1, 2].map((k) => { const im = this.add.image((k - 1) * 70, 0, k < item.stars ? "star_on" : "star_off"); return im.setScale(60 / im.height); })).setSize(210, 70).setDepth(201);
          row.list.forEach((im, k) => { const s1 = im.scale; im.setScale(0); this.tweens.add({ targets: im, scale: s1, delay: 300 + k * 260, duration: 420, ease: "Back.easeOut", onStart: () => k < item.stars && this.burst(im) }); });
          objs.push(row);
        } else if (item.mission !== undefined) {
          const t = this.add.text(14, 0, item.mission, { fontFamily: SB.FONT, fontSize: `${Math.round(24 * tk)}px`, fontStyle: "700", color: "#2a6f9e", align: "center", wordWrap: { width: 520 } }).setOrigin(0, 0.5);
          const gi = this.add.image(0, 0, "d_crystal"); gi.setScale(32 / gi.height);
          gi.setX(-(t.width + 14 + gi.displayWidth) / 2 + gi.displayWidth / 2); t.setX(gi.x + gi.displayWidth / 2 + 10);
          objs.push(this.add.container(0, 0, [gi, t]).setSize(t.width + gi.displayWidth + 24, Math.max(38, t.height)).setDepth(201));
        } else if (item.check !== undefined) {
          const st = this.add.image(-12, 0, item.check ? "star_on" : "star_off"), t = this.add.text(12, 0, item.text, { fontFamily: SB.FONT, fontSize: `${Math.round(26 * tk)}px`, fontStyle: "700", color: INK }).setOrigin(0, 0.5);
          st.setScale(30 / st.height).setX(-t.width / 2 - 8);
          t.setX(-t.width / 2 + 14);
          objs.push(this.add.container(0, 0, [st, t]).setSize(t.width + 50, 38).setDepth(201));
        } else {
          // headings keep their colour and ink outline; smaller text on the cream card is plain dark ink
          const big = size > 40;
          const t = this.add.text(0, 0, item, { fontFamily: SB.FONT, fontSize: `${Math.round(size * tk)}px`, fontStyle: "700", color, stroke: INK, strokeThickness: big ? 8 : 0, align: "center", wordWrap: { width: 600 } }).setOrigin(0.5).setDepth(201);
          t.baseSize = size * tk; texts.push(t); objs.push(t);
        }
      }
      const btns = buttons.map(([label, fn]) => SB.button(this, label, () => { close(); fn(); }, { size: 30, minW: 150 }).setDepth(202));
      [...objs, card, ...btns].forEach((o) => this.hud(o));
      const ov = this.overlay = {
        btns, // (tools/button-audit.mjs presses these)
        // a stack of lines (G.s apart), G.m before the buttons; the card wraps it with G.m padding (inside its ink) on every side
        // and sits in the middle of the screen. Shrinks until it fits, but never text below 18 px.
        layout: () => {
          const W = SB.vw(), H = SB.vh(), u = SB.uiScale(W, H), G = SB.GAP;
          objs[0].setSize(W, H);
          const items = objs.slice(1);
          // text may shrink to 0.72 (26 px lines stay above 18 px); buttons never below 0.9 (finger size)
          // still too tall at the smallest text (phone landscape): the lines close up to G.xs, the buttons G.s
          let gap = G.s;
          for (let s = Math.min(u, (W - 2 * SB.CARD_PAD - 2 * G.s) / 520), k = 0; k < 10; k++, s = Math.max(0.72, s * 0.9)) {
            s = Math.max(s, 0.72);
            for (const t of texts) t.setWordWrapWidth(Math.max(200, (W - 2 * SB.CARD_PAD - 2 * G.s) / s));
            items.forEach((o) => o.setScale(s));
            btns.forEach((b) => b.setScale(Math.max(s, 0.9)));
            let y = SB.stack(items, W / 2, 0, items.map((o, i) => (i === items.length - 1 ? (gap < G.s ? G.s : G.m) : gap)));
            const bw = btns.reduce((a, b) => a + SB.box(b).width, 0) + G.s * (btns.length - 1);
            if (bw <= W - 2 * SB.CARD_PAD - 2 * G.s) SB.row(btns, W / 2, y + SB.box(btns[0] || items[0]).height / 2);
            else SB.stack(btns, W / 2, y, G.s);
            if (SB.bbox([...items, ...btns]).height + 2 * SB.CARD_PAD <= H - 2 * G.s) break;
            if (s <= 0.72) { if (gap === G.xs) break; gap = G.xs; }
          }
          SB.centerOn([...items, ...btns], W / 2, H / 2);
          this.cardCheck = SB.wrap("card", card, [...items, ...btns]);
        },
      };
      ov.layout();
      const close = () => {
        if (this.overlay !== ov) return;
        SB.audio.init(); SB.audio.music();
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
      this.time.delayedCall(buttons.length ? 600 : 150, () => { this.input.on("pointerdown", anyClose); this.input.keyboard.on("keydown", keyClose); });
    }

    restart() { this.scene.restart({ level: this.levelIdx, started: true }); }

    update(time, delta) {
      const w = this.w, cam = this.cameras.main;
      this.freezeT -= delta / 1000; // a short hit-stop after a bump: the world holds still for a blink
      if (this.started && !this.overlay && !w.done && !(this.freezeT > 0)) {
        this.acc = Math.min(this.acc + delta / 1000, 0.1);
        while (this.acc >= DT) {
          this.acc -= DT;
          const bs = { x: (w.bat.x - cam.worldView.x) * cam.zoom / SB.D, y: (w.bat.y - cam.worldView.y) * cam.zoom / SB.D }; // CSS px
          const gust = w.gustOn();
          const toWorld = (p) => ({ x: cam.worldView.x + (p.x * SB.D) / cam.zoom, y: cam.worldView.y + (p.y * SB.D) / cam.zoom });
          const it = this.pilot ? this.pilot() : this.input2.intent(bs, toWorld);
          if (it.act) this.tut?.acted(it);
          w.step(DT, it);
          if (!gust && w.gustOn() && this.windCells.length) SB.audio.play("gust");
        }
      }
      this.handleEvents();
      if (this.started && !this.overlay) this.tut?.update();
      this.draw(delta / 1000);
    }

    shake(ms, k) { if (!SB.calm()) this.cameras.main.shake(ms, k); }
    squash(x, y, ms = 140) {
      this.tweens.killTweensOf(this.sq);
      this.sq.x = x; this.sq.y = y;
      this.tweens.add({ targets: this.sq, x: 1, y: 1, duration: ms, ease: "Back.easeOut" });
    }
    burst(o, n = 10) { const m = o.getWorldTransformMatrix?.(); if (m && this.ui) this.uiSparks(m.tx, m.ty, n); }
    // sparkles on the HUD layer (screen coordinates)
    uiSparks(x, y, n) {
      if (!this.hudSparks) this.hudSparks = this.hud(this.add.particles(0, 0, "dot", { lifespan: 600, speed: { min: 80, max: 220 }, scale: { start: 0.5, end: 0 }, tint: [0xf6c445, 0xfff3dc], blendMode: "ADD", emitting: false }).setDepth(300));
      this.hudSparks.explode(SB.calm() ? Math.ceil(n / 3) : n, x, y);
    }
    fx(emitter, n, x, y) { this.worldObj(emitter); emitter.explode(SB.calm() ? Math.ceil(n / 3) : n, x, y); }

    handleEvents() {
      const w = this.w, T = SB.C.T;
      for (const e of w.events.splice(0)) {
        if (SOUNDS.includes(e.type)) SB.audio.play(e.type);
        this.tut?.event(e);
        const f = e.id && w.friends.find((q) => q.id === e.id), fi = f ? w.friends.indexOf(f) : -1;
        switch (e.type) {
          case "ping":
            this.pingT = 0.4; this.squash(0.85, 1.18, 200); this.punch();
            this.tweens.add({ targets: this.bellIcon, angle: { from: -22, to: 0 }, duration: 380, ease: "Elastic.easeOut" });
            if (this.hint?.isPing) { const h = this.hint; this.hint = null; this.tweens.add({ targets: h, alpha: 0, duration: 300, onComplete: () => h.destroy() }); }
            break;
          case "wall": this.squash(e.dx ? 0.7 : 1.25, e.dx ? 1.25 : 0.7, 180); this.fx(this.dust, 5, e.x + e.dx * 18, e.y + e.dy * 14); this.shake(90, 0.003); break;
          case "found": {
            const s = this.friendS[fi];
            s.setVisible(true).setAlpha(0);
            this.tweens.add({ targets: s, alpha: 1, duration: 250 });
            this.friendBorn[fi] = this.time.now;
            this.pop("!", e.x, e.y - 44, "#f6c445"); SB.audio.squeak(f.kind); this.fx(this.sparks, 10, e.x, e.y);
                        break;
          }
          case "sniff":
            if (!this.tut && (this.levelIdx < 5 || !this.sniffed)) { this.pop("sniff…?", e.x, e.y - 40, "#c9c2dc", 22); this.showHint(); }
            this.sniffed = true; SB.audio.squeak(f.kind, 0.35); break;
          case "join": this.happy(e); this.iconPop(fi); if (this.levelIdx === 0 && !this.nestHinted && !this.tut) { this.nestHinted = true; this.showHint("now lead her home to the glowing nest"); } for (let k = 0; k < 3; k++) this.time.delayedCall(k * 120, () => this.pop("♥", e.x + (k - 1) * 16, e.y - 30, "#ff6fb5", 26)); break;
          case "home": this.happy(e); this.iconPop(fi); this.pop("home!", e.x, e.y - 40, "#3fc5b2"); this.fx(this.confetti, 24, w.L.nest.x, w.L.nest.y - T * 0.6); break;
          case "mushroom": this.happy(e); this.pop("bells ring again!", e.x, e.y - 70, "#f6c445", 22); this.fx(this.sparks, 12, e.x, e.y - 30); this.bellPop(); break;
          case "spider": if (w.t - (this.eekT ?? -9) > 1) { this.eekT = w.t; this.pop("eek!", w.bat.x, w.bat.y - 34, "#ff6fb5"); SB.audio.squeak("pip"); this.scaredT = 0.8; } break;
          case "bump": this.bumped(e); break;
          case "douse": this.pop("drip!", e.x, e.y - 30, "#3fc5b2"); break;
          case "crash": this.shake(120, 0.004); this.fx(this.dust, 6, e.x, e.y); break;
          case "dig": this.crumbs(e.x, e.y); break;
          case "dug": this.dug(); break;
          case "bridge": { const b = w.bridges.findIndex((x) => x.x === e.x && x.y === e.y); this.bridgeS[b]?.setTexture("bridge_on"); this.pop("✿", e.x, e.y - 20, "#ff9fd0"); this.fx(this.sparks, 8, e.x, e.y); break; }
          case "gemseen": { const k = w.gems.findIndex((g) => g.x === e.x && g.y === e.y), im = this.gemS[k], s1 = im.scale; im.setVisible(true).setScale(0); this.tweens.add({ targets: im, scale: s1, duration: 380, ease: "Back.easeOut" }); this.fx(this.sparks, 6, e.x, e.y); break; }
          case "gem": this.gemGot(e); break;
          case "secret": {
            const k = w.secrets.findIndex((s) => s.x === e.x && s.y === e.y);
            this.tweens.add({ targets: this.secretS[k], alpha: 0.18, duration: 700 });
            this.pop("secret!", e.x, e.y - 30, "#bfeaff", 24); this.fx(this.dust, 10, e.x, e.y);
            break;
          }
          case "empty":
            this.pop(`no pings! wait ${Math.ceil(e.wait)}s`, w.bat.x, w.bat.y - 44, "#c9c2dc", 22); this.scaredT = 0.6;
            this.tweens.add({ targets: this.bellIcon, angle: { from: -18, to: 18 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => this.bellIcon.setAngle(0) });
            break;
          case "recharge": this.bellPop(); break;
          case "clear": this.fx(this.confetti, 50, w.L.nest.x, w.L.nest.y - T); this.time.delayedCall(900, () => this.showClear(e.stars)); break;
        }
      }
      this.refreshHud();
    }

    // first levels: a little hint under Pip until he pings (or another short hint, for 5 s)
    showHint(text) {
      if (this.hint && !text) return;
      if (this.hint) { this.tweens.killTweensOf(this.hint); this.hint.destroy(); }
      this.hint = this.worldObj(this.add.text(0, 0, text || this.pingHow(), { fontFamily: SB.FONT, fontSize: `${Math.round(24 * SB.textK())}px`, fontStyle: "700", color: "#fff3dc", stroke: INK, strokeThickness: 6 }).setOrigin(0.5).setDepth(45));
      const h = this.hint;
      h.isPing = !text;
      this.time.delayedCall(5000, () => { if (this.hint === h) this.tweens.add({ targets: h, alpha: 0, duration: 400, onComplete: () => { h.destroy(); if (this.hint === h) this.hint = null; } }); });
    }

    // a friend's HUD icon pops with a few sparkles when it joins the line or gets home
    iconPop(i) {
      const ic = this.friendIcons[i];
      if (!ic) return;
      const s1 = ic.scale;
      this.tweens.killTweensOf(ic);
      ic.setAlpha(1);
      this.tweens.add({ targets: ic, scale: { from: s1 * 1.5, to: s1 }, duration: 420, ease: "Back.easeOut", onComplete: () => this.refreshHud() });
      this.uiSparks(ic.x, ic.y, 8);
    }

    // a small camera push-in on every ping (not with reduce motion)
    punch() {
      if (SB.calm()) return;
      const cam = this.cameras.main;
      this.tweens.killTweensOf(cam);
      cam.setZoom(this.baseZoom * SB.D * 1.025);
      this.tweens.add({ targets: cam, zoom: this.baseZoom * SB.D, duration: 260, ease: "Quad.easeOut" });
    }

    bellPop() { this.tweens.add({ targets: this.bellIcon, scale: { from: this.bellIcon.scale * 1.35, to: this.bellIcon.scale }, duration: 260, ease: "Back.easeOut" }); }

    // the side mission tag: the gem counter in the HUD pulses and says what it is for a few seconds
    missionTag() {
      if (this.pilot) return;
      const t = this.hudText(`side mission: ${this.w.gems.length} gems`, 20, "#bfeaff").setOrigin(0, 0.5);
      const place = () => t.setScale(SB.uiScale(SB.vw(), SB.vh())).setPosition(this.gemIcon.x - this.gemIcon.displayWidth / 2, this.gemIcon.y + this.gemIcon.displayHeight / 2 + 14);
      place(); this.missionT = t;
      this.tweens.add({ targets: this.gemIcon, scale: { from: this.gemIcon.scale * 1.35, to: this.gemIcon.scale }, duration: 450, yoyo: false, repeat: 2, ease: "Sine.easeOut" });
      this.time.delayedCall(4500, () => this.tweens.add({ targets: t, alpha: 0, duration: 500, onComplete: () => { t.destroy(); if (this.missionT === t) this.missionT = null; } }));
    }

    gemGot(e) {
      if (e.n === this.w.gems.length) this.time.delayedCall(500, () => this.pop("side mission done!", this.w.bat.x, this.w.bat.y - 60, "#bfeaff", 26));
      const k = this.w.gems.findIndex((g) => g.x === e.x && g.y === e.y), im = this.gemS[k];
      SB.audio.gem(e.n);
      this.fx(this.sparks, 16, e.x, e.y);
      this.pop(["one!", "two!", "three!"][e.n - 1] || "gem!", e.x, e.y - 34, "#bfeaff", 24);
      this.tweens.add({ targets: im, y: e.y - 40, scale: im.scale * 1.4, alpha: 0, duration: 450, ease: "Quad.easeOut", onComplete: () => im.setVisible(false) });
      this.tweens.add({ targets: this.gemIcon, scale: { from: this.gemIcon.scale * 1.5, to: this.gemIcon.scale }, duration: 300, ease: "Back.easeOut" });
      this.uiSparks(this.gemIcon.x, this.gemIcon.y, 8);
    }

    // a bump: flash, shake, Pip fades back to the last lit mushroom, and the last friend runs back home crying
    bumped(e) {
      const w = this.w;
      if (!SB.calm()) this.freezeT = 0.09;
      this.pop("eek!", e.x, e.y - 30, "#ff6fb5"); SB.audio.squeak("pip");
      this.shake(220, 0.008);
      // a soft pink blush fades over the screen (instead of a hard full-screen flash)
      if (!SB.calm()) { const f = this.hud(this.add.rectangle(0, 0, SB.vw(), SB.vh(), 0xff6fb5, 0.22).setOrigin(0).setDepth(150)); this.tweens.add({ targets: f, alpha: 0, duration: 650, ease: "Sine.easeOut", onComplete: () => f.destroy() }); }
      this.scaredT = 1;
      if (e.friend) {
        const i = w.friends.findIndex((f) => f.id === e.friend), f = w.friends[i], s = this.friendS[i];
        const ghost = this.worldObj(this.add.image(e.fx, e.fy + SB.C.F_HH, s.texture.key).setOrigin(0.5, 1).setScale(s.scaleX, s.scaleY).setDepth(25));
        const q = this.worldObj(this.add.text(e.fx, e.fy - 30, "?!", { fontFamily: SB.FONT, fontSize: "28px", fontStyle: "700", color: "#ff9fd0", stroke: INK, strokeThickness: 6 }).setOrigin(0.5).setDepth(41));
        s.setAlpha(0);
        const ms = Math.min(1400, 300 + Math.hypot(f.ox - e.fx, f.oy - e.fy) * 1.2);
        this.tweens.add({ targets: [ghost, q], x: f.ox, duration: ms, ease: "Sine.easeInOut" });
        this.tweens.add({ targets: ghost, y: f.oy + SB.C.F_HH, duration: ms, ease: "Sine.easeInOut" });
        this.tweens.add({ targets: q, y: f.oy - 30, duration: ms, ease: "Sine.easeInOut", onComplete: () => { ghost.destroy(); q.destroy(); s.setAlpha(1); } });
        this.tweens.add({ targets: this.friendIcons[i], alpha: 0.15, duration: 120, yoyo: true, repeat: 4 });
      }
    }

    // happy wiggle: a joined friend, a friend home, a lit mushroom
    happy(e) {
      this.happyT = 0.7;
      const i = this.w.friends.findIndex((f) => f.id === e.id);
      if (i >= 0) this.friendBorn[i] = this.time.now; // the same happy bounce as when found (draw() plays it)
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
        this.crumbs(img.x + 44, img.y + 44);
      }
    }

    pop(text, x, y, color, size = 30) {
      const t = this.worldObj(this.add.text(x, y, text, { fontFamily: SB.FONT, fontSize: `${Math.round(size * SB.textK())}px`, fontStyle: "700", color, stroke: INK, strokeThickness: 6 }).setOrigin(0.5).setDepth(40));
      this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1200, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
    }

    draw(dt) {
      const w = this.w, b = w.bat, cam = this.cameras.main, T = SB.C.T, now = this.time.now, calm = SB.calm();
      const lights = w.lights();
      const lit = lights.some((l) => l.r > 120 && l.a > 0.3 && Math.hypot(l.x - b.x, l.y - b.y) < l.r * 0.7);
      // Pip: flap frames, tilt with speed; scared (wrapped in his wings, shivering, a sweat drop) when it is dark
      // and he is nearly still or a spider just showed up; a happy wiggle when a friend joins
      this.pingT -= dt; this.happyT -= dt; this.scaredT -= dt;
      // Pip always flaps: slow wing beats while he hovers, faster when he flies. Flying sideways he turns his head
      // that way (3/4 art facing right, mirrored for left); hovering he faces the viewer
      const speed = Math.hypot(b.vx, b.vy), side = Math.abs(b.vx) > 60;
      const still = speed < 45;
      const scared = this.scaredT > 0 || (!lit && still && this.started && !this.tut);
      const beat = Math.floor(now / (speed > 60 ? 75 : 130)) % 4;
      const frame = (side ? ["pip_side_up", "pip_side_mid", "pip_side_down", "pip_side_mid"] : ["pip_up", "pip_mid", "pip_down", "pip_mid"])[calm ? 1 : beat];
      const tex = this.pingT > 0 ? "pip_ping" : this.happyT > 0 ? "pip_happy" : scared ? "pip_scared" : frame;
      if (this.bat.texture.key !== tex) this.bat.setTexture(tex);
      SB.fit(this.bat, tex);
      this.bat.setScale(this.bat.scaleX * this.sq.x, this.bat.scaleY * this.sq.y);
      const shake = calm ? 0 : scared ? 2 : lit ? 0 : 0.8, bob = calm ? 0 : Math.sin(now / 260) * 2.5;
      this.bat.setPosition(b.x + (Math.random() - 0.5) * shake, b.y + bob + (Math.random() - 0.5) * shake);
      this.bat.setRotation(this.happyT > 0 && !calm ? Math.sin(now / 45) * 0.16 : Phaser.Math.Clamp(b.vx / 1600, -0.15, 0.15));
      this.bat.setFlipX(tex.startsWith("pip_side") && b.face < 0);
      this.bat.setAlpha(b.invuln > 0 && Math.floor(now / 90) % 2 ? 0.4 : 1);
      this.halo.setPosition(b.x, b.y);
      this.hint?.setPosition(b.x, b.y + 52);

      // friends: each kind moves a little differently; "?" when waiting at something only another friend can pass
      const nest = w.L.nest;
      let homeK = 0;
      const homeN = w.friends.filter((f) => f.state === "home").length;
      w.friends.forEach((f, i) => {
        const s = this.friendS[i], gait = SB.KINDS[f.kind].gait, moving = f.state === "line" && Math.abs(f.vx) > 10;
        // friends are never statues: they breathe (a slow squash), look around (a small sway), do a happy bounce
        // right after they are found, hop now and then while they wait in the line, and cheer at the nest
        let dy = 0, sx = 1, sy = 1, ang = 0;
        const ph = now / 1000 + i * 1.37, sinceFound = (now - this.friendBorn[i]) / 1000;
        if (!calm) { sy = 1 + Math.sin(ph * 3.4) * 0.035; sx = 1 - Math.sin(ph * 3.4) * 0.025; ang = Math.sin(ph * 0.9) * 3; }
        if (gait === "fly") dy = Math.sin(now / 160 + i) * 4;
        else if (f.climbing) ang = -90 * Math.sign(f.vx || 1);
        else if (moving && gait === "walk") { dy = -Math.abs(Math.sin(now / 90)) * 4; ang = Math.sin(now / 90) * 5; }
        else if (moving && gait === "hop") dy = -Math.abs(Math.sin(now / 150)) * 10;
        else if (moving && gait === "crawl") dy = Math.sin(now / 40) * 1.5;
        else if (moving && gait === "slide") sx = 1 + Math.sin(now / 120) * 0.08;
        else if (!calm && f.state === "line" && (ph % 4) < 0.35) dy = -Math.sin(((ph % 4) / 0.35) * Math.PI) * 9; // a little hop while waiting
        if (!calm && sinceFound < 0.9) { dy -= Math.abs(Math.sin(sinceFound * Math.PI * 3.3)) * 18 * (1 - sinceFound / 0.9); }
        if (f.wait === "wet" && !calm) ang = Math.sin(now / 30) * 4;
        const k = SB.ART[`f_${f.kind}`].h / s.height;
        // at the nest the friends sit in a row (two rows when there are many), never on top of each other
        if (f.state === "home") {
          const per = homeN > 3 ? 3 : homeN, row = Math.floor(homeK / per), col = homeK % per, n = Math.min(per, homeN - row * per);
          homeK++;
          const cheer = calm ? 0 : -Math.max(0, Math.sin(ph * 2.6)) * 7; // happy little hops at home
          s.setPosition(nest.x + (col - (n - 1) / 2) * 36, nest.y - 8 - row * 26 - (gait === "fly" ? 24 : 0) + cheer).setScale(k * 0.8 * sx, k * 0.8 * sy);
          s.setDepth(25 - row * 0.1);
        } else { s.setPosition(f.x, f.y + SB.C.F_HH + dy).setScale(k * sx, k * sy); s.setDepth(f.found ? 25 : 5); }
        s.setAngle(ang);
        const q = this.bubbles[i], waiting = f.state === "line" && f.wait && f.wait !== "wall";
        q.setVisible(waiting).setPosition(f.x, f.y - 34 - Math.abs(Math.sin(now / 250)) * 6).setText(f.wait === "wet" ? "eek" : "?");
      });
      this.mush.forEach((s, i) => s.setTexture(w.mushrooms[i].lit ? "mush_on" : "mush_off"));
      w.gems.forEach((g, i) => { if (!g.got) this.gemS[i].setY(g.y + Math.sin(now / 300 + i) * 3); });

      // hazards always move a little: stalactites sway, spiders swing, drops wobble
      w.stal.forEach((s, i) => {
        const img = this.stalS[i];
        img.setVisible(s.state !== "gone");
        img.setPosition(s.x + (s.state === "shake" ? Math.sin(now / 25) * 2.5 : 0), s.y - 4).setAngle(s.state === "hang" ? Math.sin(now / 500 + i) * 3 : 0);
      });
      const tg = this.threadG.clear().lineStyle(2, 0xe8e2f0, 0.8);
      w.spiders.forEach((s, i) => {
        this.spiderS[i].setPosition(s.x, s.y).setAngle(Math.sin(now / 300 + i) * 6);
        tg.lineBetween(s.x, s.top - 6, s.x, s.y - 10);
      });
      this.dripS.forEach((d, i) => d.setScale(SB.fit(d).scaleX * (1 + Math.sin(now / 260 + i) * 0.08)));
      while (this.dropS.length < w.drops.length) {
        const d = SB.fit(this.add.image(0, 0, "drop").setDepth(8));
        d.preFX?.addGlow(DANGER, 3, 0, false, 0.1, 6);
        this.dropS.push(this.worldObj(d));
      }
      this.dropS.forEach((d, i) => { const o = w.drops[i]; d.setVisible(!!o); if (o) d.setPosition(o.x, o.y); });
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
      // echo rings: three soft rings roll slowly out from where Pip pinged, each a gentle wave (the radius ripples
      // a little around the circle and the ripple drifts), easing out and fading; one still ring with reduce motion
      const g = this.rings.clear(), RING_T = 1.6, RING_C = [0xf6c445, 0xff9fd0, 0x3fc5b2];
      for (const p of w.pings) {
        const age = w.t - p.t0;
        RING_C.forEach((c, k) => {
          const t = (age - k * 0.16) / RING_T;
          if (t <= 0 || t >= 1) return;
          const e = 1 - Math.pow(1 - t, 3), r = 24 + (SB.C.PING_R - 24) * e - k * 10, a = (1 - t) * (k ? 0.5 : 0.7);
          if (r < 12) return;
          g.lineStyle(k ? 3 : 4, c, a).beginPath();
          for (let j = 0; j <= 72; j++) {
            const th = (j / 72) * Math.PI * 2, rr = r + (calm ? 0 : Math.sin(th * 5 + age * 1.6 + k) * 4 * (1 - t));
            const x = p.x + Math.cos(th) * rr, y = p.y + Math.sin(th) * rr;
            if (j) g.lineTo(x, y); else g.moveTo(x, y);
          }
          g.strokePath();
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
