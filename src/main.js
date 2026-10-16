// Scaredy Bat boot: wait for the Gaegu font, then start Phaser.
(function () {
  "use strict";
  const start = () => {
    window.SB.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: "game",
      backgroundColor: "#1c1f3a",
      scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
      render: { antialias: true, roundPixels: false },
      scene: [window.SB.Play],
    });
  };
  Promise.race([Promise.all([document.fonts.load('700 30px "Gaegu"'), document.fonts.load('30px "Gaegu"')]), new Promise((r) => setTimeout(r, 1500))]).finally(start);
})();
