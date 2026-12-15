// Guided first cave: one prompt at a time on a paper card under the HUD, each waiting until the
// player has done it (fly, ping, find a friend, lead it, grab a gem for the side mission, pause, go home).
// Runs in cave 1 until it is finished or skipped once (SB.save "tutorial"); ?tutorial forces it.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const INK = "#1d1622";
  const Q = new URLSearchParams(location.search);

  // what each step says for each control scheme (keysTouch: the on-screen buttons on a phone)
  const say = {
    fly: { keys: "Fly with the arrow keys or W A S D. Pip stays up by himself!", keysTouch: "Fly with the arrow buttons. Pip stays up by himself!", drag: "Hold a finger down and drag the way Pip should fly.", tap: "Tap where Pip should fly." },
    ping: { keys: "Press Space to ping.", keysTouch: "Tap the bell button to ping.", drag: "Quick tap anywhere to ping.", tap: "Press and hold anywhere to ping." },
  };
  const STEPS = [
    { id: "fly", text: (s) => say.fly[s], done: (t) => t.moved > 140 },
    { id: "ping", text: (s) => say.ping[s] + " Your echo lights up the dark for a moment.", done: (t) => t.seen.ping },
    { id: "find", text: () => "Find Moley! Fly around and ping until you see him.", done: (t) => t.w.friends.some((f) => f.found) },
    { id: "join", text: () => "Fly close to Moley. Friends you reach follow you!", done: (t) => t.w.friends.some((f) => f.state === "line" || f.state === "home") },
    { id: "gem", text: () => "Side mission: gems sparkle in a ping. Fly into one to grab it (3 gems = a star).", done: (t) => t.w.gems.some((g) => g.got) },
    { id: "pause", text: (s, touch) => (touch ? "Need a break? Tap II to pause, then Resume." : "Need a break? Press Esc (or click II) to pause, then Resume."), done: (t) => t.seen.resume },
    { id: "home", text: () => "Now lead Moley home to the glowing nest. Don't bump into the pink spikes!", done: (t) => t.w.done },
  ];

  const P = SB.Play.prototype;

  P.wantsTutorial = function () { return !this.pilot && this.levelIdx === 0 && (Q.has("tutorial") || !SB.save.seen("tutorial")); };

  P.startTutorial = function () {
    const scene = this, w = this.w;
    const t = this.tut = { w, k: -1, moved: 0, seen: {}, last: { x: w.bat.x, y: w.bat.y } };
    const card = this.hud(SB.panel(this).setDepth(150));
    const text = this.hudText("", 26, INK).setDepth(151).setOrigin(0.5).setStroke(INK, 0).setAlign("center");
    const step = this.hudText("", 18, "#7a6f8e").setDepth(151).setOrigin(0.5).setStroke(INK, 0);
    const skip = this.hud(SB.button(this, "Skip tutorial", () => t.finish(), { size: 20, cream: true, minW: 120 }).setDepth(152));
    Object.assign(t, { card, text, step, skip });
    t.scheme = () => (scene.input2.scheme === "keys" && scene.input2.showButtons ? "keysTouch" : scene.input2.scheme);
    t.show = () => {
      const s = STEPS[t.k];
      text.setText(s.text(t.scheme(), SB.touch()));
      step.setText(`tutorial ${t.k + 1} / ${STEPS.length}`);
      t.layout();
      if (!SB.calm()) { [card, text, step, skip].forEach((o) => o.setAlpha(0.02)); scene.tweens.add({ targets: [card, text, step, skip], alpha: 1, duration: 300 }); }
    };
    t.next = () => {
      while (t.k + 1 < STEPS.length) {
        t.k++;
        if (!STEPS[t.k].done(t)) { t.show(); return; }
      }
      t.finish(true);
    };
    // top centre under the HUD; the card wraps step, text, Skip
    t.layout = () => {
      if (!t.card.active) return;
      const W = SB.vw(), H = SB.vh(), G = SB.GAP, u = Math.max(0.8, Math.min(1, SB.uiScale(W, H)));
      const maxW = Math.min(W - 2 * G.s - 2 * SB.CARD_PAD, 640);
      text.setScale(u).setWordWrapWidth(maxW / u);
      step.setScale(u); skip.setScale(Math.max(0.9, u));
      const items = [step, text, skip];
      SB.stack(items, W / 2, 0, [G.xs, G.s]);
      // just under the HUD row (G.s below it), so the cave floor, the nest and the thumbs stay free
      const hudBottom = Math.max(SB.box(scene.pauseBtn).bottom, scene.levelTxt.y + scene.levelTxt.displayHeight / 2);
      const top = hudBottom + G.s + SB.CARD_PAD, bb = SB.bbox(items);
      items.forEach((o) => o.setY(o.y + top - bb.y));
      t.cardCheck = SB.wrap("tutorial", card, items);
    };
    t.event = (e) => { if (e.type === "ping") t.seen.ping = true; };
    t.acted = () => {};
    t.update = () => {
      if (t.k < 0 || t.k >= STEPS.length) return;
      const b = w.bat;
      t.moved += Math.hypot(b.x - t.last.x, b.y - t.last.y); t.last = { x: b.x, y: b.y };
      if (STEPS[t.k].done(t)) { SB.audio.play("join"); t.next(); }
    };
    t.finish = (all) => {
      SB.save.setSeen("tutorial");
      [card, text, step, skip].forEach((o) => o.destroy());
      scene.tut = null;
      if (!all) scene.missionTag();
    };
    this.events.on("resume", () => { if (this.tut === t) t.seen.resume = true; });
    this.events.once("shutdown", () => { if (this.tut === t) this.tut = null; });
    t.next();
  };
})(window);
