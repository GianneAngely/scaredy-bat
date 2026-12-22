// Play scene: one cave level. The sim runs at a fixed 60 Hz; this scene draws it, the darkness over it, the HUD
// and all the feedback (dust, squash, sparkles, the nest's glow, screen shake; less of it with "reduce motion").
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const Q = new URLSearchParams(location.search);
  const DT = 1 / 60, PAD = 160; // PAD: darkness margin so a camera jump never shows an unlit edge
  const SOUNDS = ["ping", "empty", "recharge", "wall", "join", "bump", "home", "mushroom", "shake", "crash", "spider", "douse", "splash", "firefly", "dig", "hop", "bridge", "gemseen", "secret"];
  const AREA_END = { 4: "area1", 9: "area2", 14: "area3", 19: "ending" };
  const DANGER = 0xff4f9a; // every hazard glows this pink; nothing else in the cave does
  const INK = "#1d1622";
  // a stalactite's picture starts this far above its ceiling tile's edge: the root is hidden in the rock, its tip is
  // 42 px below the edge (the sim's hit box ends at 38)
  const STAL_UP = 20, DRIP_UP = 2; // (how far stalactites and the drips' flat top edge start inside the ceiling)
  // how far walkers sink back onto the ground's ink line after being lifted clear of it, and how far above the floor
  // tile's edge feet are in a puddle (its picture reaches from 17 to 1 px above that edge)
  const FEET = 10, WET_FEET = -10;
  // the nest picture's bowl: its inner lip is an ellipse (fractions of the picture: centre, half width, half height,
  // measured on assets/art/nest.png); nestLipY(u) is the lip's lower edge at u across the picture (0..1), as a
  // fraction of the picture's height. The front rim is everything below that edge (its ink line included).
  const LIP = { cx: 0.4897, cy: 0.3593, a: 0.3075, b: 0.1481 };
  const nestLipY = (u) => { const q = (u - LIP.cx) / LIP.a; return LIP.cy + (Math.abs(q) < 1 ? LIP.b * Math.sqrt(1 - q * q) : 0); };
  // the glow mushroom's stem (mush_on, below its cap), as its own texture for the bridges' stems
  const stemTex = (scene) => {
    if (scene.textures.exists("bridge_stem")) return "bridge_stem";
    const src = scene.textures.get("mush_on").getSourceImage(), sx = src.width / 227, sy = src.height / 250;
    const c = document.createElement("canvas");
    c.width = Math.round(70 * sx); c.height = Math.round(95 * sy);
    c.getContext("2d").drawImage(src, 72 * sx, 155 * sy, c.width, c.height, 0, 0, c.width, c.height);
    scene.textures.addCanvas("bridge_stem", c);
    return "bridge_stem";
  };
  // a texture at most n px big as an alpha grid (cached), and the outline of its opaque part as points (fractions of
// its width and height): what Play.nudge tests against the solid art
const ALL_DIRS = [...Array(16)].map((_, a) => [Math.cos((a * Math.PI) / 8), Math.sin((a * Math.PI) / 8)]), UP_DIRS = [[0, -1]], SIDE_DIRS = [[1, 0], [-1, 0]];
const alphas = {}, rims = {};
const alphaOf = (scene, key, n = 64, frame) => {
  const id = key + "@" + n + "@" + (frame ?? "");
  if (alphas[id]) return alphas[id];
  const f = scene.textures.getFrame(key, frame), k = n / Math.max(f.cutWidth, f.cutHeight);
  const w = Math.max(2, Math.round(f.cutWidth * k)), h = Math.max(2, Math.round(f.cutHeight * k)), c = document.createElement("canvas");
  c.width = w; c.height = h; const x = c.getContext("2d"); x.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 128 ? 1 : 0;
  return (alphas[id] = { w, h, a });
};
const rimOf = (scene, key) => {
  if (rims[key]) return rims[key];
  const A = alphaOf(scene, key, 40), on = (u, v) => u >= 0 && v >= 0 && u < A.w && v < A.h && A.a[v * A.w + u], out = [];
  for (let v = 0; v < A.h; v++) for (let u = 0; u < A.w; u++) if (on(u, v) && !(on(u - 1, v) && on(u + 1, v) && on(u, v - 1) && on(u, v + 1))) out.push([(u + 0.5) / A.w, (v + 0.5) / A.h]);
  return (rims[key] = out);
};
const nestFront = (scene) => {
    if (scene.textures.exists("nest_front")) return "nest_front";
    const src = scene.textures.get("nest").getSourceImage(), c = document.createElement("canvas");
    c.width = src.width; c.height = src.height;
    const ctx = c.getContext("2d");
    ctx.drawImage(src, 0, 0);
    for (let x = 0; x < c.width; x++) ctx.clearRect(x, 0, 1, Math.max(0, nestLipY(x / c.width) * c.height - 4));
    scene.textures.addCanvas("nest_front", c);
    return "nest_front";
  };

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
      Object.assign(this, { acc: 0, freezeT: 0, flapT: 0, happyT: 0, scaredT: 0, pingT: 0, hudObjs: [], overlay: null, dark: null, sq: { x: 1, y: 1 },
        // the scene object outlives a restart (the next cave), what it drew does not: forget the last cave's objects
        hudSparks: null, hint: null, missionT: null, tut: null, eekT: -9, sniffed: false, nestHinted: false });
      const cave = this.cave = SB.drawCave(this, "cave", L, this.levelIdx + 1, def.area), k = 1 / cave.res;
      for (const c of cave.chunks) this.add.image(c.x, c.y, c.key).setOrigin(0).setScale(k).setDepth(0);
      // secret walls look like rock until a ping finds them
      this.secretS = w.secrets.map((s, i) => { const d = this.textures.get(`cave_s${i}`).customData; return this.add.image(d.ox, d.oy, `cave_s${i}`).setOrigin(0).setScale(k).setDepth(1); });
      // the nest: its whole picture behind whoever sits in it, and its front rim (the straw below the bowl's lip, cut
      // from the same picture) in front of them, so friends and Pip sit inside the bowl. It grows with the friends.
      this.nestBack = SB.fit(this.add.image(L.nest.x, L.nest.y + 8, "nest").setOrigin(0.5, 0.78).setDepth(4), "nest", L.nest.k || 1);
      this.nestFront = this.add.image(L.nest.x, L.nest.y + 8, nestFront(this)).setOrigin(0.5, 0.78).setScale(this.nestBack.scale).setDepth(4.6);
      // the nest sits in a hollow: the ledge's outline runs once more across the foot of the bowl
      const lipAt = (l, depth) => this.add.image(l.x, l.y, l.key).setOrigin(0).setScale(k).setDepth(depth);
      { const n = this.nestBack, x = n.x - n.displayWidth / 2, y = n.y - n.displayHeight * 0.78; let g = L.nest.y; while (cave.inkAt(n.x, g - 1)) g--;
        lipAt(cave.lip("cave_nest", x, y, n.displayWidth, n.displayHeight, y + n.displayHeight * 0.86 - g, this.textures.get("nest").getSourceImage()), 4.65); }
      // glow mushrooms: foot on the drawn ground, moved a little sideways if a wall's outline would cut into the cap
      this.mush = w.mushrooms.map((m) => {
        const o = SB.fit(this.add.image(m.x, this.groundY(m.x, m.y) + 6, "mush_off").setOrigin(0.5, 1).setDepth(3)), art = (x, y) => this.rockAt(x, y);
        const A = alphaOf(this, "mush_off"), cap = (dx) => { for (let v = 0; v < A.h / 2; v++) for (let u = 0; u < A.w; u++) if (A.a[v * A.w + u] && art(o.x + dx - o.displayWidth / 2 + ((u + 0.5) / A.w) * o.displayWidth, o.y - o.displayHeight + ((v + 0.5) / A.h) * o.displayHeight)) return true; return false; };
        const dx = [0, -6, 6, -12, 12, -18, 18].find((d) => !cap(d)) ?? 0;
        return o.setX(m.x + dx).setY(this.groundY(m.x + dx, m.y) + 10);
      });
      this.mush.forEach((o, i) => lipAt(cave.lip(`cave_mush${i}`, o.x - 20, o.y - 16, 40, 24), 3.1)); // (its foot is behind the ledge's edge)
      // soft dirt: frames of the quilted soil texture, one per tile
      this.dirtS = new Map(L.dirt.map((i) => [i, this.add.image((i % L.w) * T - 20, Math.floor(i / L.w) * T - 20, "cave_dirt", `d${i}`).setOrigin(0).setScale(k).setDepth(2)]));
      // wet puddles: a three-slice of the Flow puddle (round ends, the middle stretched along the run)
      this.puddleS = []; this.webS = []; this.stemS = []; // (tools/overlap-audit.mjs checks these)
      for (const run of runs(L, SB.MARK.WET).filter((r) => w.solidAt(r.c0, r.r1 + 1))) {
        // lies on the floor: centred on the floor's ink line (the rock blobs reach ~10 px above the tile edge)
        const src = this.textures.get("puddle").getSourceImage(), k = 16 / src.height, wpx = (run.c1 - run.c0 + 1) * T + 8;
        this.puddleS[this.puddleS.length] = this.add.nineslice((run.c0 + run.c1 + 1) / 2 * T, (run.r1 + 1) * T - 9, "puddle", undefined, wpx / k, src.height, src.width * 0.28, src.width * 0.28, 0, 0).setScale(k).setOrigin(0.5, 0.5).setDepth(3);
      }
      // web strands: the Flow strand repeated down the run (never stretched), from the ceiling or, on a ledge's wall,
      // from the ledge's lip (its top hooked into the drawn rock, never in the open)
      for (const run of runs(L, SB.MARK.WEB, true)) {
        const src = this.textures.get("web").getSourceImage(), k = SB.ART.web.w / src.width, x = (run.c0 + 0.3) * T, bot = (run.r1 + 1) * T + 4;
        let top = run.r0 * T - 10;
        while (top < bot - T && !this.rockAt(x - 8, top)) top += 2;
        this.webS[this.webS.length] = this.add.tileSprite(x, top - 2, SB.ART.web.w, bot - top + 2, "web").setTileScale(k, k).setOrigin(0.5, 0).setDepth(3);
      }
      // mushroom bridges: the cap over the gap, on a stem that grows from the gap's floor (the stem is cut from the
      // glow mushroom's own stem, its middle stretched; tucked under the cap, its foot a little into the floor)
      this.bridgeS = w.bridges.map((b) => {
        const n = b.cells.length, img = this.add.image(b.x, b.y - 8, "bridge_off").setOrigin(0.5, 0.25).setDepth(3);
        const r = Math.floor(b.cells[0] / L.w), c = b.cells[Math.floor((n - 1) / 2)] % L.w;
        let fr = r + 1;
        while (fr < L.h && !w.solidAt(c, fr)) fr++;
        const top = r * T + SB.C.CAP_BOT - 8, len = fr * T + 8 - top, st = this.textures.get(stemTex(this)).getSourceImage(), k = 26 / st.width;
        this.stemS[this.stemS.length] = this.add.nineslice(b.x, top, "bridge_stem", undefined, st.width, Math.max(st.height, len / k), 0, 0, 12, 44).setOrigin(0.5, 0).setScale(k).setDepth(2.9);
        lipAt(cave.lip(`cave_stem${this.stemS.length}`, b.x - 20, fr * T - 26, 40, 30), 2.95);
        return img.setScale(((n + 0.7) * T) / img.width);
      });
      const glow = (o) => { o.preFX?.setPadding(10); o.preFX?.addGlow(DANGER, 3, 0, false, 0.1, 8); return o; };
      this.stalS = w.stal.map((s) => glow(SB.fit(this.add.image(s.x, s.y0 - STAL_UP, "stal").setOrigin(0.5, 0).setDepth(6), "stal", 1.35)));
      // (they grow from behind the ceiling's edge)
      this.stalS.forEach((o, i) => lipAt(cave.lip(`cave_stal${i}`, o.x - 26, o.y - 10, 52, 50), 6.1));
      this.threadG = this.add.graphics().setDepth(6);
      this.spiderS = w.spiders.map((s) => glow(SB.fit(this.add.image(s.x, s.y, "spider").setDepth(7))));
      // drips: a drop of water forms on the ceiling itself (hand-inked frames hanging from a flat top edge that hides under
      // the ceiling's ink line: a wet film, a bead, a heavy drop, a stretched neck) and lets go. Hazards glow pink, the
      // hanging drop and the falling one alike; area 3 has cool blue-slate water
      this.dripKey = (f) => (def.area === 3 ? `drip3_${f}` : `drip_${f}`);
      this.dripS = L.drips.map((d, i) => {
        const o = SB.fit(this.add.image(d.x, d.y0 - DRIP_UP, this.dripKey(0)).setOrigin(0.5, 0).setDepth(6));
        lipAt(cave.lip(`cave_drip${i}`, o.x - 24, o.y - 8, 48, 30), 6.1);
        return glow(o);
      });
      this.dropS = [];
      // gems grow out of the rock (see snapGems in world.js): base on the surface, pointing away from it; a faint glow
      this.gemS = w.gems.map((g, i) => { const n = [[0, 1], [-1, 0], [0, -1], [1, 0]][g.dir], x = g.bx + n[0] * 3, y = g.by + n[1] * 3, src = this.textures.get("d_crystal").getSourceImage();
        const im = SB.fit(this.add.image(x, y, cave.tuck(`cave_gem${i}`, "d_crystal", src.height / SB.ART.d_crystal.h, x, y, 0.5, 0.94, g.dir)).setOrigin(0.5, 0.94).setAngle(g.dir * 90).setDepth(24).setVisible(false), "d_crystal"); im.preFX?.setPadding(8); im.preFX?.addGlow(0xbfeaff, 1.2, 0, false, 0.1, 6); return im; });
      cave.lip = cave.tuck = null; // (frees the full-size canvases)
      this.friendS = w.friends.map((f) => SB.fit(this.add.image(f.x, f.y + SB.C.F_HH, `f_${f.kind}`).setOrigin(0.5, 1).setDepth(5).setVisible(false)));
      this.friendBorn = w.friends.map(() => -9); // when each friend was found (for its happy bounce)
      this.homeOrder = []; this.homeFrom = []; this.nudges = {}; this.wallT = []; this.feet = []; // who came home in which order, and where each hopped in from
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
      this.glowT = -9; this.glowLen = 1; // when the nest last glowed warmer (a friend got home), and for how long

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
      const resumed = () => { this.input2.scheme = SB.defaultScheme(); this.acc = 0; this.rebuildHudText(); this.layout(); };
      this.events.on("resume", resumed);
      this.events.once("shutdown", () => { this.scale.off("resize", this.layout, this); this.game.events.off("hidden", hidden); this.events.off("resume", resumed); });
      this.input.keyboard.on("keydown-C", () => this.cycleScheme());
      this.input.keyboard.on("keydown-R", () => !this.overlay && this.restart());
      this.input.keyboard.on("keydown-ESC", () => this.pauseGame());
      this.input.keyboard.on("keydown-P", () => this.pauseGame());
      this.layout();
      SB.audio.music();
      if (!this.started) this.showStart();
      if (this.started) { this.cameras.main.fadeIn(SB.calm() ? 0 : 350, 28, 31, 58); if (this.wantsTutorial()) this.startTutorial(); } // (a restart keeps it)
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
      if (this.input2.showButtons) out.push({ name: "touch", kind: "edges", parts: [[this.btnS.left[0], "l"], [this.btnS.left[0], "b"], [this.btnS.down[0], "r"], [this.btnS.down[0], "b"]] });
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
      const leftEnd = this.gemTxt.x + this.gemTxt.displayWidth + G.s, below = y + pb.height / 2 + G.xs;
      // the friends on the right of the row; a crowd that would get tiny there (a phone upright) goes on a row of its own below
      const n = this.friendIcons.length, wide = this.friendIcons.reduce((k, ic) => k + ic.width / ic.height, 0), gaps = G.xs * (n - 1);
      let fs = Math.min(40 * u, (W - G.s - leftEnd - gaps) / wide), fy = y;
      const own = fs < 28 * u;
      if (own) { fs = Math.min(40 * u, (W - 2 * G.s - gaps) / wide); fy = below + fs / 2; }
      let fx = W - G.s;
      for (let i = n - 1; i >= 0; i--) { const ic = this.friendIcons[i].setScale(fs / this.friendIcons[i].height); ic.setPosition(fx - ic.displayWidth / 2, fy); fx -= ic.displayWidth + G.xs; }
      const rightStart = own ? W - G.s : fx + G.xs - G.s;
      this.levelTxt.setScale(u);
      const half = this.levelTxt.displayWidth / 2, fits = W / 2 - half > leftEnd && W / 2 + half < rightStart;
      this.levelTxt.setPosition(W / 2, fits ? y : below + this.levelTxt.displayHeight / 2);
      if (own && !fits) this.levelTxt.setPosition(G.s + half, fy); // (beside the friends, or left out: the start card says it too)
      this.levelTxt.setVisible(!this.tut && !(own && !fits && G.s + 2 * half > fx)); // (the tutorial's strip takes its place)
      this.tut?.layout(leftEnd, rightStart, y, y + pb.height / 2);
      this.placeButtons();
      this.halo.setAlpha(Math.min(W, H) < 600 ? 0.32 : 0.22);
      // RenderTexture.resize keeps the old backing texture in Phaser 3.90, so make a fresh one per size
      const dw = Math.ceil(W / zoom) + 2 * PAD, dh = Math.ceil(H / zoom) + 2 * PAD;
      if (!this.dark || this.dark.width !== dw || this.dark.height !== dh) {
        this.dark?.destroy();
        this.dark = this.worldObj(this.add.renderTexture(0, 0, dw, dh).setOrigin(0).setDepth(20));
      }
      this.overlay?.layout();
      const low = Math.max(this.gemIcon.y + this.gemIcon.displayHeight / 2, own ? fy + fs / 2 : 0, this.levelTxt.visible && !fits ? this.levelTxt.y + this.levelTxt.displayHeight / 2 : 0);
      this.missionT?.setScale(u).setPosition(this.gemIcon.x - this.gemIcon.displayWidth / 2, low + 14); // (under a second row, when there is one)
      this.refreshHud();
    }

    // on-screen buttons for the keys scheme on phones: Flow-made round buttons with a glyph
    placeButtons() {
      const inp = this.input2, glyph = { left: "◀", right: "▶", up: "▲", down: "▼", ping: "" };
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
      // the side mission of every cave, said on its start card (and shown by the gem counter in the HUD); the first time
      // in cave 1 the tutorial explains gems and controls one at a time instead
      if (!this.wantsTutorial()) {
        lines.push([`Side mission: find the ${this.w.gems.length} hidden gems (only a ping shows them)`, 26, "#2a6f9e"]);
        if (this.levelIdx === 0) lines.push([`${SB.SCHEME_LABEL[this.input2.scheme]}`, 22, "#5d566e"]);
      }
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
      ], [["Again", () => this.restart()], [last ? "The end" : "Next", next, true], ["Levels", () => this.scene.start("Select")]]); // (Next: the main action, in the middle)
    }

    // a centred card: text lines, a star row, check rows, and a row (or column, when narrow) of buttons;
    // with no buttons any tap or key closes it. Text wraps to the screen and is never smaller than 18 px.
    makeOverlay(lines, buttons, onClose) {
      const tk = SB.textK();
      const objs = [this.add.rectangle(0, 0, 10, 10, 0x141224, 0.72).setOrigin(0).setDepth(200).setInteractive()];
      const card = SB.panel(this).setDepth(200.5);
      const texts = [], checks = [];
      for (const [item, size, color] of lines) {
        if (item.stars !== undefined) {
          const row = this.add.container(0, 0, [0, 1, 2].map((k) => { const im = this.add.image((k - 1) * 70, 0, k < item.stars ? "star_on" : "star_off"); return im.setScale(60 / im.height); })).setSize(210, 70).setDepth(201);
          row.list.forEach((im, k) => { const s1 = im.scale; im.setScale(0); this.tweens.add({ targets: im, scale: s1, delay: 300 + k * 260, duration: 420, ease: "Back.easeOut", onStart: () => k < item.stars && this.burst(im) }); });
          objs.push(row);
        } else if (item.check !== undefined) {
          const st = this.add.image(-12, 0, item.check ? "star_on" : "star_off"), t = this.add.text(12, 0, item.text, { fontFamily: SB.FONT, fontSize: `${Math.round(26 * tk)}px`, fontStyle: "700", color: INK }).setOrigin(0, 0.5);
          st.setScale(30 / st.height);
          checks.push([st, t]);
          objs.push(this.add.container(0, 0, [st, t]).setDepth(201));
        } else {
          // headings keep their colour and ink outline; smaller text on the cream card is plain dark ink
          const big = size > 40;
          const t = this.add.text(0, 0, item, { fontFamily: SB.FONT, fontSize: `${Math.round(size * tk)}px`, fontStyle: "700", color, stroke: INK, strokeThickness: big ? 8 : 0, align: "center", wordWrap: { width: 600 } }).setOrigin(0.5).setDepth(201);
          t.baseSize = size * tk; texts.push(t); objs.push(t);
        }
      }
      // check rows: one width for all, so their stars line up in a column and their texts start together
      const cw = Math.max(...checks.map(([, t]) => t.width));
      const placeChecks = (low) => { for (const [st, t] of checks) { const w = low ? t.width : cw; st.setX(-w / 2 - 8); t.setX(-w / 2 + 14); st.parentContainer.setSize(w + 50, 38); } };
      const rows = checks.map(([st]) => st.parentContainer);
      // buttons: [label, fn, primary]; the primary one (teal) is the main action and what Enter picks, the others are cream
      const btns = buttons.map(([label, fn, primary]) => SB.button(this, label, () => { close(); fn(); }, { size: 30, minW: 150, primary, cream: !primary }).setDepth(202));
      const main = buttons.find((b) => b[2]) || buttons[0];
      [...objs, card, ...btns].forEach((o) => this.hud(o));
      const ov = this.overlay = {
        btns, // (tools/button-audit.mjs presses these)
        // a stack of lines (G.s apart), G.m before the buttons; the card wraps it with G.m padding (inside its ink) on every side
        // and sits in the middle of the screen. Shrinks until it fits, but never text below 18 px.
        layout: () => {
          const W = SB.vw(), H = SB.vh(), u = SB.uiScale(W, H), G = SB.GAP;
          objs[0].setSize(W, H);
          const items = objs.slice(1), low = H < 360 && rows.length; // (very low screens: the check rows stand side by side)
          const lines = low ? items.filter((o) => !rows.includes(o) || o === rows[0]) : items;
          // text may shrink to 0.72 (26 px lines stay above 18 px); buttons never below 0.9 (finger size)
          // still too tall at the smallest text (phone landscape): the lines close up to G.xs, the buttons G.s
          placeChecks(low);
          let gap = G.s;
          for (let s = Math.min(u, (W - 2 * SB.CARD_PAD - 2 * G.s) / 520), k = 0; k < 10; k++, s = Math.max(0.72, s * 0.9)) {
            s = Math.max(s, 0.72);
            for (const t of texts) t.setWordWrapWidth(Math.max(200, (W - 2 * SB.CARD_PAD - 2 * G.s) / s));
            items.forEach((o) => o.setScale(s));
            btns.forEach((b) => b.setScale(Math.max(s, 0.9)));
            let y = SB.stack(lines, W / 2, 0, lines.map((o, i) => (i === lines.length - 1 ? (gap < G.s ? G.s : G.m) : gap)));
            if (low) SB.row(rows, W / 2, rows[0].y, G.s);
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
        this.input2.quietUntil = this.time.now + 300; // the key or tap that closes a card does not also ping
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
        if (e.key === "Enter" || e.key === " ") { close(); main[1](); }
      };
      this.time.delayedCall(buttons.length ? 600 : 150, () => { this.input.on("pointerdown", anyClose); this.input.keyboard.on("keydown", keyClose); });
    }

    restart() { this.scene.restart({ level: this.levelIdx, started: true }); }

    update(time, delta) {
      const w = this.w, cam = this.cameras.main;
      this.freezeT -= delta / 1000; // a short hit-stop after a bump: the world holds still for a blink
      // (once the cave is cleared the world runs on until its last ping has faded, also behind the card)
      if (this.started && (!this.overlay || (w.done && w.pings.length)) && !(this.freezeT > 0)) {
        this.acc = Math.min(this.acc + delta / 1000, 0.1);
        while (this.acc >= DT) {
          this.acc -= DT;
          const bs = { x: (w.bat.x - cam.worldView.x) * cam.zoom / SB.D, y: (w.bat.y - cam.worldView.y) * cam.zoom / SB.D }; // CSS px
          const gust = w.gustOn();
          const toWorld = (p) => ({ x: cam.worldView.x + (p.x * SB.D) / cam.zoom, y: cam.worldView.y + (p.y * SB.D) / cam.zoom });
          const it = this.pilot ? this.pilot() : this.input2.intent(bs, toWorld);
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
            if (this.levelIdx < 5 || !this.sniffed) { this.pop("sniff…?", e.x, e.y - 40, "#c9c2dc", 22); if (!this.tut) this.showHint(); } // (the tutorial strip already says to ping)
            this.sniffed = true; SB.audio.squeak(f.kind, 0.35); break;
          case "join": this.happy(e); this.iconPop(fi); if (this.levelIdx === 0 && !this.nestHinted && !this.tut) { this.nestHinted = true; this.showHint("now lead her home to the glowing nest"); } for (let k = 0; k < 3; k++) this.time.delayedCall(k * 120, () => this.pop("♥", e.x + (k - 1) * 16, e.y - 30, "#ff6fb5", 26)); break;
          case "home": this.homeOrder.push(fi); this.homeFrom[fi] = [f.x, f.y + SB.C.F_HH, this.time.now]; this.happy(e); this.iconPop(fi); this.homePop?.active && this.homePop.destroy(); this.homePop = this.pop("home!", e.x, e.y - 40, "#3fc5b2"); /* (one at a time: friends close together would stack them) */ this.nestGlow(2, 1.8); break;
          case "mushroom": this.happy(e); this.pop("bells ring again!", e.x, e.y - 70, "#f6c445", 22); this.fx(this.sparks, 12, e.x, e.y - 30); this.bellPop(); break;
          case "spider": if (w.t - this.eekT > 1) { this.eekT = w.t; this.pop("eek!", w.bat.x, w.bat.y - 34, "#ff6fb5"); SB.audio.squeak("pip"); this.scaredT = 0.8; } break;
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
            this.pop(`no bells left! wait ${Math.ceil(e.wait)} s`, w.bat.x, w.bat.y - 44, "#c9c2dc", 22); this.scaredT = 0.6;
            this.tweens.add({ targets: this.bellIcon, angle: { from: -18, to: 18 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => this.bellIcon.setAngle(0) });
            break;
          case "recharge": this.bellPop(); break;
          case "clear": this.nestGlow(3, 2.6); this.time.delayedCall(900, () => this.showClear(e.stars)); break;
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
      this.missionT = t;
      this.layout(); // (puts it in its place)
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

    // a friend's width in the world as it stands (its idle picture at its in-game height)
    friendW(i) { const key = `f_${this.w.friends[i].kind}`, src = this.textures.get(key).getSourceImage(); return src.width * SB.ART[key].h / src.height; }

    // world y of the nest bowl's front lip at world x (where the front rim starts)
    nestLip(x) {
      const nb = this.nestBack, top = nb.y - nb.displayHeight * nb.originY;
      return top + nestLipY((x - (nb.x - nb.displayWidth / 2)) / nb.displayWidth) * nb.displayHeight;
    }

    // Sprites never sink into solid art. The sim collides on the tile grid, while the rock's drawn outline bulges up to
    // about 20 px past the tiles and a sprite is wider than its box, so each character's sprite is moved out of the art
    // by the smallest offset that clears it (tried only along dirs, up to 44 px; it stays nearest its last one, so it
    // does not jitter). Solid art: the rock with its ink outline, soft dirt, the mushroom bridges' caps, the nest (for
    // whoever is in front of it). Glow mushrooms and bridge stems are scenery: everyone passes in front of them.
    // world y of the drawn ground above a floor tile's top edge y at x (the rock's outline bulges up to ~24 px above it)
    groundY(x, y) { const A = this.cave.art; let g = y; while (g > y - 30 && A.d[Math.floor((g - 1) / 2) * A.w + Math.floor(x / 2)]) g -= 2; return g; }
    rockAt(x, y) { const A = this.cave.art, u = Math.floor(x / 2), v = Math.floor(y / 2); return u < 0 || v < 0 || u >= A.w || v >= A.h || A.d[v * A.w + u] === 1; }
    solidArt(withNest) {
      // (each stretched 2 px out on every side: a little room to spare, like the rock's)
      const box = (o) => { const b = o.getBounds(); return [b.x - 2, b.y - 2, b.right + 2, b.bottom + 2, alphaOf(this, o.texture.key, 128, o.frame.name === "__BASE" ? undefined : o.frame.name), o.flipX]; };
      // (soft dirt until it is dug; secret walls are not solid: everyone may pass them, that is the secret)
      const props = [...this.bridgeS, ...[...this.dirtS.values()].filter((o) => o.visible && o.alpha > 0.5)].map(box);
      if (withNest) props.push(box(this.nestBack));
      return (x, y) => {
        if (this.rockAt(x, y)) return true;
        for (const [x0, y0, x1, y1, P, f] of props) if (x >= x0 && x < x1 && y >= y0 && y < y1) {
          const pu = Math.floor(((x - x0) / (x1 - x0)) * P.w), pv = Math.floor(((y - y0) / (y1 - y0)) * P.h);
          if (P.a[pv * P.w + (f ? P.w - 1 - pu : pu)]) return true;
        }
        return false;
      };
    }
    nudge(o, id, dirs, art) {
      const pts = rimOf(this, o.texture.key), W = o.displayWidth, H = o.displayHeight, f = o.flipX;
      const x0 = o.x - o.originX * W, y0 = o.y - o.originY * H, prev = this.nudges[id] || [0, 0];
      const hits = (dx, dy) => { let n = 0; for (const [u, v] of pts) if (art(x0 + dx + (f ? 1 - u : u) * W, y0 + dy + v * H)) n++; return n; };
      const clear = (dx, dy) => { for (const [u, v] of pts) if (art(x0 + dx + (f ? 1 - u : u) * W, y0 + dy + v * H)) return false; return true; };
      let best = [0, 0], ok = true;
      if (!clear(0, 0)) {
        let bs = Infinity, least = Infinity;
        for (let r = 2; r <= 44 && r < bs; r += 2) for (const [ux, uy] of dirs) {
          const dx = ux * r, dy = uy * r, sc = r + 0.5 * Math.hypot(dx - prev[0], dy - prev[1]);
          if (sc < bs && clear(dx, dy)) { bs = sc; best = [dx, dy]; }
        }
        if (bs === Infinity) ok = false;
        if (!ok) for (let r = 2; r <= 44; r += 2) for (const [ux, uy] of dirs) { const n = hits(ux * r, uy * r); if (n < least) { least = n; best = [ux * r, uy * r]; } }
      }
      this.nudges[id] = best;
      o.setPosition(o.x + best[0], o.y + best[1]);
      return ok;
    }

    // happy wiggle: a joined friend, a friend home, a lit mushroom
    happy(e) {
      this.happyT = 0.7;
      const i = this.w.friends.findIndex((f) => f.id === e.id);
      if (i >= 0) this.friendBorn[i] = this.time.now; // the same happy bounce as when found (draw() plays it)
    }

    // someone is home: the nest's light swells warm and slow, then settles (drawn with the darkness), and a few fireflies
    // (the cave's own firefly picture) drift up from behind whoever sits there, each its own way, and fade; reduce motion: the glow only
    nestGlow(flies, secs) {
      const n = this.w.L.nest, nb = this.nestBack, T = SB.C.T;
      this.glowT = this.time.now; this.glowLen = secs * 1000;
      if (SB.calm()) return;
      for (let k = 0; k < flies; k++) {
        const x0 = n.x + (Math.random() - 0.5) * nb.displayWidth * 0.6, y0 = n.y - T * 0.3, rise = 70 + Math.random() * 70;
        const sway = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 14), ph = Math.random() * 6, dur = (1.9 + Math.random() * 1.3) * secs * 500; // ms
        const f = this.worldObj(SB.fit(this.add.image(x0, y0, "firefly").setDepth(4.2).setAlpha(0)));
        const s0 = f.scale * (0.6 + Math.random() * 0.2);
        const p = { t: 0 };
        this.tweens.add({ targets: p, t: 1, duration: dur, delay: k * 260 + Math.random() * 200, ease: "Sine.easeOut",
          onUpdate: () => { const t = p.t; f.setPosition(x0 + Math.sin(ph + t * 3.2) * sway * t, y0 - rise * t).setScale(s0).setFlipX(Math.cos(ph + t * 3.2) * sway < 0).setAlpha(Math.min(1, t * 5) * (1 - Math.max(0, (t - 0.6) / 0.4)) * 0.9); },
          onComplete: () => f.destroy() });
      }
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

    // a resting friend's rare small shift: in windows of its own length (3.1 s and up), about one in three has a 0.5 s
    // lean of a few degrees and back, at a random moment inside it (the same every frame: a hash, not Math.random)
    shuffle(i, now) {
      const len = 3100 + i * 830, n = Math.floor(now / len), h = (k) => { const v = Math.sin(n * 12.9898 + i * 78.233 + k) * 43758.5453; return v - Math.floor(v); };
      if (h(0) > 0.34) return 0;
      const t = (now - n * len - h(1) * (len - 600)) / 500;
      return t > 0 && t < 1 ? Math.sin(t * Math.PI) * (2.5 + h(2) * 2.5) * (h(3) < 0.5 ? 1 : -1) : 0;
    }

    // x moved in from the screen's sides as far as a text needs, so its ends are never cut off
    inView(t, x) {
      const v = this.cameras.main.worldView, m = t.displayWidth / 2 + SB.GAP.xs;
      return v.width > 2 * m ? Phaser.Math.Clamp(x, v.x + m, v.right - m) : v.centerX;
    }

    pop(text, x, y, color, size = 30) {
      const t = this.worldObj(this.add.text(x, y, text, { fontFamily: SB.FONT, fontSize: `${Math.round(size * SB.textK())}px`, fontStyle: "700", color, stroke: INK, strokeThickness: 6 }).setOrigin(0.5).setDepth(40));
      t.setX(this.inView(t, x));
      this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 1200, ease: "Cubic.easeOut", onComplete: () => t.destroy() });
      return t;
    }

    draw(dt) {
      const w = this.w, b = w.bat, cam = this.cameras.main, T = SB.C.T, now = this.time.now, calm = SB.calm();
      const lights = w.lights();
      const lit = lights.some((l) => l.r > 120 && l.a > 0.3 && Math.hypot(l.x - b.x, l.y - b.y) < l.r * 0.7);
      // Pip: flap frames, tilt with speed; scared (wrapped in his wings, a sweat drop) for a moment after a spider,
      // a bump or an empty bell; a happy wiggle when a friend joins
      this.pingT -= dt; this.happyT -= dt; this.scaredT -= dt;
      // Pip always flaps: slow wing beats while he hovers, faster when he flies. Flying sideways he turns his head
      // that way (3/4 art facing right, mirrored for left); hovering he faces the viewer
      const speed = Math.hypot(b.vx, b.vy), side = Math.abs(b.vx) > 60;
      const scared = this.scaredT > 0; // (a spider, a bump, no bells left) - otherwise he keeps flapping
      const inBowl = this.bat.depth <= 5 && speed < 60; // (last frame's depth: he sits in the nest's bowl)
      // (in the bowl he rests: wings still, only now and then one shake of them)
      const beat = inBowl && !this.shuffle(7, now) ? 1 : Math.floor(now / (speed > 60 ? 75 : inBowl ? 90 : 130)) % 4;
      const frame = (side ? ["pip_side_up", "pip_side_mid", "pip_side_down", "pip_side_mid"] : ["pip_up", "pip_mid", "pip_down", "pip_mid"])[calm ? 1 : beat];
      const tex = this.pingT > 0 ? "pip_ping" : this.happyT > 0 ? "pip_happy" : scared ? "pip_scared" : frame;
      if (this.bat.texture.key !== tex) this.bat.setTexture(tex);
      SB.fit(this.bat, tex);
      this.bat.setScale(this.bat.scaleX * this.sq.x, this.bat.scaleY * this.sq.y);
      const shake = calm ? 0 : scared ? 2 : lit ? 0 : 0.8, bob = calm || inBowl ? 0 : Math.sin(now / 260) * 2.5;
      this.bat.setPosition(b.x + (Math.random() - 0.5) * shake, b.y + bob + (Math.random() - 0.5) * shake);
      this.bat.setRotation(this.happyT > 0 && !calm && !inBowl ? Math.sin(now / 45) * 0.16 : Phaser.Math.Clamp(b.vx / 1600, -0.15, 0.15));
      this.bat.setFlipX(tex.startsWith("pip_side") && b.face < 0);
      // over the nest's bowl and below its top he is in the bowl: behind its front rim and behind the friends there (a
      // cuddle); anywhere else in front
      { const nb = this.nestBack; this.bat.setDepth(Math.abs(b.x - nb.x) < nb.displayWidth * LIP.a && b.y + SB.C.BAT_HH + SB.C.BAT_FEET > nb.y - nb.displayHeight * nb.originY ? 4.25 : 30); }
      this.halo.setDepth(this.bat.depth <= 5 ? 4.2 : 29); // (his soft light stays behind him, in the bowl too)
      const art = this.solidArt(true), artNoNest = this.solidArt(false);
      if (this.bat.depth <= 5) this.nudges.pip = [0, 0]; // (in the bowl the nest hides the ground)
      else if (!this.nudge(this.bat, "pip", ALL_DIRS, art)) {
        // a gap narrower than his open wings: he squeezes through with them tucked (the first narrower frame that fits)
        const px = this.bat.x - this.nudges.pip[0], py = this.bat.y - this.nudges.pip[1];
        for (const k of ["pip_side_down", "pip_side_up", "pip_down", "pip_up"]) {
          SB.fit(this.bat.setTexture(k).setPosition(px, py).setFlipX(b.face < 0 && k.startsWith("pip_side")), k);
          if (this.nudge(this.bat, "pip", ALL_DIRS, art)) break;
        }
      }
      this.bat.setAlpha(b.invuln > 0 && Math.floor(now / 90) % 2 ? 0.4 : 1);
      this.halo.setPosition(b.x + this.nudges.pip[0], b.y + this.nudges.pip[1]);
      if (this.hint) this.hint.setPosition(this.inView(this.hint, b.x), b.y + 52);

      // friends: walk / hop / crawl / slide / fly cycles in the direction they move (side, mirrored for left; away
      // from us when climbing or flying up; toward us flying down), the idle picture when they stand; "?" when waiting
      // at something only another friend can pass
      const nest = w.L.nest;
      // in the nest they sit side by side in the order they came home, centred, feet a third of their height below
      // the bowl's lip (the front rim covers them there)
      const home = this.homeOrder.filter((i) => w.friends[i].state === "home"), HK = 0.8, gap = 3;
      const wid = home.map((i) => this.friendW(i) * HK);
      let x0 = nest.x - (wid.reduce((a, v) => a + v, 0) + gap * Math.max(0, home.length - 1)) / 2;
      const slot = {};
      home.forEach((i, j) => { const x = x0 + wid[j] / 2; slot[i] = [x, this.nestLip(x) + SB.ART[`f_${w.friends[i].kind}`].h * HK * 0.32]; x0 += wid[j] + gap; });
      w.friends.forEach((f, i) => {
        const s = this.friendS[i], gait = SB.KINDS[f.kind].gait;
        const moving = f.state === "line" && !(this.wallT[i] > 0.8) && (f.climbing || Math.hypot(f.vx || 0, f.vy || 0) > 12);
        let key = `f_${f.kind}`, flip = false;
        if (moving) {
          const vert = gait === "fly" && Math.abs(f.vy) > Math.abs(f.vx) * 1.2;
          const dir = f.climbing || (vert && f.vy < 0) ? "back" : vert ? "front" : "side";
          const ms = { walk: 120, hop: 130, crawl: 90, slide: 170, fly: 95 }[gait] * (calm ? 1.6 : 1);
          key = `f_${f.kind}_${dir}_${[1, 2, 3, 2][Math.floor((now + i * 77) / ms) % 4]}`;
          flip = dir === "side" && f.vx < 0;
        }
        if (s.texture.key !== key) s.setTexture(key);
        s.setFlipX(flip);
        // never statues: standing friends breathe (a slow squash) and look around (a small sway), do a happy bounce
        // right after they are found, and hop now and then while they wait in the line (at the nest they rest)
        let dy = 0, sx = 1, sy = 1, ang = 0;
        const ph = now / 1000 + i * 1.37, sinceFound = (now - this.friendBorn[i]) / 1000;
        if (!calm && !moving) { sy = 1 + Math.sin(ph * 3.4) * 0.035; sx = 1 - Math.sin(ph * 3.4) * 0.025; ang = Math.sin(ph * 0.9) * 3; }
        if (gait === "fly") dy = Math.sin(now / 160 + i) * 4;
        else if (moving && gait === "hop") dy = -Math.abs(Math.sin(now / 150)) * 10;
        else if (!calm && f.state === "line" && !moving && (ph % 4) < 0.35) dy = -Math.sin(((ph % 4) / 0.35) * Math.PI) * 9; // a little hop while waiting
        if (!calm && sinceFound < 0.9) { dy -= Math.abs(Math.sin(sinceFound * Math.PI * 3.3)) * 18 * (1 - sinceFound / 0.9); }
        if (f.wait === "wet" && !calm) ang = Math.sin(now / 30) * 4;
        const k = SB.ART[`f_${f.kind}`].h / s.height;
        if (f.state === "home" && slot[i]) {
          // hops into its spot in the bowl (an arc from where it came home), sinks into the straw, then rests: it only
          // breathes (slow, faint, each at its own pace) and now and then shifts a little, at its own odd moments
          const [tx, ty] = slot[i], [fx, fy, t0] = this.homeFrom[i] || [tx, ty, 0], e = calm ? 1 : Math.min(1, (now - t0) / 450);
          const x = fx + (tx - fx) * e, y = fy + (ty - fy) * e - Math.sin(e * Math.PI) * 60;
          if (!calm && e === 1) {
            const rest = (now - t0 - 450) / 1000, settle = rest < 0.5 ? Math.sin((rest / 0.5) * Math.PI) * (1 - rest / 0.5) : 0;
            sy = 1 + Math.sin(rest * (1.5 + i * 0.27) + i) * 0.012 - settle * 0.07; sx = 1 + settle * 0.05;
            ang = this.shuffle(i, now) * (i % 2 ? 1 : -1);
          } else if (!calm) { sx = sy = 1; ang = 0; }
          s.setPosition(x, y).setScale(k * HK * sx, k * HK * sy);
          // in front of the nest (and around its straw) while hopping up, then between its back and its front rim
          s.setDepth(e < 0.5 ? 25 : 4.3);
          if (e < 0.5) this.nudge(s, i, ALL_DIRS, art);
        } else {
          s.setPosition(f.x, f.y + SB.C.F_HH + dy).setScale(k * sx, k * sy).setDepth(f.found ? 25 : 5);
          // walkers stand on the drawn ground (lifted out of the rock's outline), climbers step out from the wall, fliers
          // and anyone the first way does not free take the shortest way out
          const way = gait === "fly" ? ALL_DIRS : f.climbing ? SIDE_DIRS : UP_DIRS;
          if (!this.nudge(s, i, way, s.depth > 5 ? art : artNoNest) && way !== ALL_DIRS) {
            s.setPosition(f.x, f.y + SB.C.F_HH + dy); this.nudge(s, i, ALL_DIRS, s.depth > 5 ? art : artNoNest);
          }
          // the lift leaves air under the feet (a little room to spare, and the dips between the outline's bumps): walkers
          // sink back until they stand on the ink line, and Shelly sits in her puddle. Going down is eased, going up is not
          // (a late step would leave the feet inside the rock); pushed aside by a wall they do not sink
          if (gait !== "fly" && !f.climbing) {
            const floor = f.y + SB.C.F_HH, wet = w.markAt(Math.floor(f.x / T), Math.floor((floor - 2) / T)) === SB.MARK.WET;
            const [side, lift] = this.nudges[i], want = wet ? WET_FEET : lift + (side ? 0 : Math.min(FEET, -lift)), was = this.feet[i] ?? want;
            s.y = floor + dy + (this.feet[i] = Math.min(want + 1, was + (want - was) * Math.min(1, dt * 14)));
          } else this.feet[i] = undefined;
        }
        s.setAngle(ang);
        // (at a wall only after a moment, and only when Pip has gone on without it: a line that turns round touches walls too)
        this.wallT[i] = f.state === "line" && f.wait === "wall" && Math.hypot(f.x - b.x, f.y - b.y) > 3 * T ? (this.wallT[i] || 0) + dt : 0;
        const q = this.bubbles[i], waiting = f.state === "line" && f.wait && (f.wait !== "wall" || this.wallT[i] > 0.8);
        q.setVisible(waiting).setPosition(s.x, s.y - SB.ART[`f_${f.kind}`].h - 16 - Math.abs(Math.sin(now / 250)) * 6).setText(f.wait === "wet" ? "eek" : "?");
      });
      this.mush.forEach((s, i) => s.setTexture(w.mushrooms[i].lit ? "mush_on" : "mush_off"));
      // (gems sit still in the rock; they only twinkle a little)
      if (!calm) w.gems.forEach((g, i) => { if (!g.got && this.gemS[i].visible && !this.tweens.isTweening(this.gemS[i])) this.gemS[i].setAlpha(0.88 + Math.sin(now / 420 + i * 2) * 0.12); });

      // hazards always move a little: stalactites sway, spiders swing, drops wobble
      w.stal.forEach((s, i) => {
        const img = this.stalS[i];
        img.setVisible(s.state !== "gone");
        img.setPosition(s.x + (s.state === "shake" ? Math.sin(now / 25) * 2.5 : 0), s.y - STAL_UP).setAngle(s.state === "hang" ? Math.sin(now / 500 + i) * 3 : 0);
      });
      const tg = this.threadG.clear().lineStyle(2, 0xe8e2f0, 0.8);
      w.spiders.forEach((s, i) => {
        this.spiderS[i].setPosition(s.x, s.y).setAngle(Math.sin(now / 300 + i) * 6);
        tg.lineBetween(s.x, s.top - 6, s.x, s.y - 10);
      });
      // each drip shows the frame for how far its wait has got (the sim decides when it falls: dripNext)
      this.dripS.forEach((d, i) => {
        const p = 1 - (w.dripNext[i] - w.t) / SB.C.DRIP_EVERY, f = p < 0.12 ? 0 : p < 0.45 ? 1 : p < 0.8 ? 2 : 3;
        if (d.frameNo !== f) { d.frameNo = f; SB.fit(d.setTexture(this.dripKey(f))); }
      });
      while (this.dropS.length < w.drops.length) {
        const d = SB.fit(this.add.image(0, 0, this.dripKey("fall")).setDepth(8));
        d.preFX?.setPadding(10); d.preFX?.addGlow(DANGER, 3, 0, false, 0.1, 8);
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
        const gt = (now - this.glowT) / this.glowLen; // the nest's warm swell: up quickly, down slowly
        if (gt > 0 && gt < 1) { const k = gt < 0.25 ? Math.sin((gt / 0.25) * Math.PI / 2) : 1 - (gt - 0.25) / 0.75; stamp(w.L.nest.x, w.L.nest.y - T * 0.5, 150 * Math.max(1, w.L.nest.k || 1) * (1 + 0.35 * k * k), 0.6 * k * k); }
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
          SB.ring(g, p.x, p.y, (th) => r + (calm ? 0 : Math.sin(th * 5 + age * 1.6 + k) * 4 * (1 - t)), k ? 3 : 4, c, a);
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
