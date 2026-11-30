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
    SB.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "game",
      backgroundColor: "#1c1f3a",
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      render: { antialias: true, roundPixels: false},
      scene: [Boot, SB.Title, SB.Select, SB.Play, SB.Story, SB.Settings, SB.Pause, SB.Confirm],
    });
  };
  Promise.race([Promise.all([document.fonts.load('700 30px "Gaegu"'), document.fonts.load('30px "Gaegu"')]), new Promise((r) => setTimeout(r, 1500))]).finally(start);
})();
