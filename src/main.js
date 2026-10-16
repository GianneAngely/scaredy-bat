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
      // ?level / ?auto / ?go jump straight into a level (used by the headless checks)
      scene: /[?&](level|auto|go)\b/.test(location.search) ? [window.SB.Play, window.SB.Title, window.SB.Select] : [window.SB.Title, window.SB.Select, window.SB.Play],
    });
  };
  Promise.race([Promise.all([document.fonts.load('700 30px "Gaegu"'), document.fonts.load('30px "Gaegu"')]), new Promise((r) => setTimeout(r, 1500))]).finally(start);
})();
