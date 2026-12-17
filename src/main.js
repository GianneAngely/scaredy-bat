// Scaredy Bat boot: wait for the Gaegu font, start Phaser, decode the packed Flow art, then open the first scene.
//   ?level=N / ?auto / ?go   straight into a level (headless checks)
//   ?story=intro|area1|..    straight into a story
//   ?scene=Select|Settings   straight into a menu (Play: ?pause opens the pause card)
(function () {
  "use strict";
  const SB = window.SB, Q = new URLSearchParams(location.search);

  class Boot extends Phaser.Scene {
    constructor() { super("Boot"); }
    create() {
      SB.makeBrush(this);
      SB.loadArt(this, () => {
        document.getElementById("loading")?.remove();
        if (Q.has("story")) this.scene.start("Story", { story: Q.get("story"), next: ["Title"] });
        else if (/[?&](level|auto|go)\b/.test(location.search)) this.scene.start("Play");
        else if (Q.has("scene")) this.scene.start(Q.get("scene"), { from: "Title" });
        else this.scene.start("Title");
      });
    }
  }

  // Phones always play lying down. Held upright, the page shows the whole picture on its side (#lie in index.html): the player
  // only turns the phone, also with its auto-rotate switched off. Touches are turned with it.
  const upright = matchMedia("(pointer: coarse) and (orientation: portrait) and (max-width: 599px)");
  const size = () => {
    // (inside a page like itch.io the bottom corner of an upright phone holds the page's own icon: the game ends above it)
    const strip = upright.matches && window.top !== window ? 44 : 0;
    const w = Math.round(innerWidth * SB.D), h = Math.round((innerHeight - strip) * SB.D);
    return upright.matches ? { width: h, height: w } : { width: w, height: h };
  };
  const turnTouches = () => {
    const input = SB.game.input, plain = input.transformPointer;
    input.transformPointer = function (p, x, y, moved) {
      if (!upright.matches) return plain.call(this, p, x, y, moved);
      const s = this.scaleManager; // (Phaser measures the canvas as it lies on the page: undo that, then turn)
      plain.call(this, p, s.canvasBounds.left + y * SB.D / s.displayScale.x, s.canvasBounds.top + (innerWidth - x) * SB.D / s.displayScale.y, moved);
    };
  };

  const start = () => {
    // HD: the canvas has SB.D device pixels per CSS pixel and is zoomed back down; every scene lays out in CSS px
    // (SB.vw / SB.vh) and its cameras zoom by SB.D (SB.cam), so nothing is drawn at 1x and stretched on a 2x screen
    SB.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "lie",
      backgroundColor: "#1c1f3a",
      scale: { mode: Phaser.Scale.NONE, ...size(), zoom: 1 / SB.D, fullscreenTarget: "game" },
      render: { antialias: true, roundPixels: false},
      // draw order: later scenes draw on top (Settings opens over Pause, Confirm over both)
      scene: [Boot, SB.Title, SB.Select, SB.Play, SB.Story, SB.Pause, SB.Settings, SB.Confirm],
    });
    const fit = () => SB.game.scale.resize(size().width, size().height);
    SB.game.events.once("ready", turnTouches);
    addEventListener("resize", fit);
    document.addEventListener("fullscreenchange", () => { if (document.fullscreenElement && SB.touch()) screen.orientation?.lock?.("landscape").catch(() => {}); });
    addEventListener("orientationchange", () => setTimeout(fit, 120));
  };
  Promise.race([Promise.all([document.fonts.load('700 30px "Gaegu"'), document.fonts.load('30px "Gaegu"')]), new Promise((r) => setTimeout(r, 1500))]).finally(start);
})();
