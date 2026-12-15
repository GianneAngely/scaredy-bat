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

  const start = () => {
    // HD: the canvas has SB.D device pixels per CSS pixel and is zoomed back down; every scene lays out in CSS px
    // (SB.vw / SB.vh) and its cameras zoom by SB.D (SB.cam), so nothing is drawn at 1x and stretched on a 2x screen
    SB.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "game",
      backgroundColor: "#1c1f3a",
      scale: { mode: Phaser.Scale.NONE, width: Math.round(innerWidth * SB.D), height: Math.round(innerHeight * SB.D), zoom: 1 / SB.D },
      render: { antialias: true, roundPixels: false},
      // draw order: later scenes draw on top (Settings opens over Pause, Confirm over both)
      scene: [Boot, SB.Title, SB.Select, SB.Play, SB.Story, SB.Pause, SB.Settings, SB.Confirm],
    });
    const fit = () => SB.game.scale.resize(Math.round(innerWidth * SB.D), Math.round(innerHeight * SB.D));
    addEventListener("resize", fit);
    addEventListener("orientationchange", () => setTimeout(fit, 120));
  };
  Promise.race([Promise.all([document.fonts.load('700 30px "Gaegu"'), document.fonts.load('30px "Gaegu"')]), new Promise((r) => setTimeout(r, 1500))]).finally(start);
})();
