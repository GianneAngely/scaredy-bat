// Guided first cave: one short prompt at a time on a paper strip in the HUD row (never over the cave, where Pip and
// his friends are), each waiting until the player has done it: fly, ping, (4 s, once a ping lights a spike) pink glow
// means danger, grab a gem when one shows up, find Moley, reach her, lead her home. Runs in cave 1 until the cave is
// cleared or it is skipped once (SB.save "tutorial"); ?tutorial forces it.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const INK = "#1d1622";
  const Q = new URLSearchParams(location.search);

  // what each step says for each control scheme (keysTouch: the on-screen buttons on a phone)
  const say = {
    fly: { keys: "Fly with the arrow keys or WASD.", keysTouch: "Fly with the arrow buttons.", drag: "Press and hold where Pip should fly.", tap: "Tap where Pip should fly." },
    ping: { keys: "Press Space to ping and light up the dark.", keysTouch: "Tap the bell to ping and light up the dark.", drag: "Quick tap to ping and light up the dark.", tap: "Press and hold to ping and light up the dark." },
  };
  const following = (t) => t.w.friends.some((f) => f.state !== "lost");
  // the prompt on screen is the first one here that is wanted now (when) and not done yet
  const STEPS = [
    { id: "fly", text: (s) => say.fly[s], done: (t) => t.moved > 80 },
    { id: "ping", text: (s) => say.ping[s], done: (t) => t.pinged },
    { id: "pink", text: () => "Pink glow means danger. Keep away!", when: (t) => t.pinkT !== null, done: (t) => t.w.t > t.pinkT + 4 },
    { id: "gem", text: () => "A gem! Fly into it. Every cave hides 3.", when: (t) => !following(t) && t.w.gems.some((g) => g.seen), done: (t) => t.w.gems.some((g) => g.got) },
    { id: "find", text: () => "Fly around and ping to find Moley.", done: (t) => t.w.friends.some((f) => f.found) },
    { id: "join", text: () => "There she is! Fly close to her.", done: following },
    { id: "home", text: () => "Lead her home to the glowing nest.", done: (t) => t.w.done },
  ];

  const P = SB.Play.prototype;

  P.wantsTutorial = function () { return !this.pilot && this.levelIdx === 0 && !Q.has("go") && (Q.has("tutorial") || !SB.save.seen("tutorial")); };

  P.startTutorial = function () {
    const scene = this, w = this.w;
    const t = this.tut = { w, step: null, moved: 0, pinged: false, pinkT: null, last: { x: w.bat.x, y: w.bat.y } };
    const card = this.hud(SB.slice(this, "btn_cream", 200, 50).setDepth(150));
    const text = this.hudText("", 26, INK).setDepth(151).setOrigin(0.5).setStroke(INK, 0).setAlign("center");
    const skip = this.hud(SB.button(this, "Skip", () => t.finish(), { size: 22, cream: true, minW: 72 }).setDepth(152));
    Object.assign(t, { card, text, skip });
    t.scheme = () => (scene.input2.scheme === "keys" && scene.input2.showButtons ? "keysTouch" : scene.input2.scheme);
    t.show = (step) => {
      const first = !t.step;
      t.step = step;
      if (step.id === "pink") t.pinkT = w.t;
      text.setText(step.text(t.scheme()));
      scene.layout();
      if (!first) SB.audio.play("join");
      if (!SB.calm()) { const all = [card, text, skip]; all.forEach((o) => o.setAlpha(0.02)); scene.tweens.add({ targets: all, alpha: 1, duration: 300 }); }
    };
    // The strip and Skip side by side in the HUD row, centred on the screen, in place of the cave's name (x0..x1: the free
    // room between the gem counter and the friends); on a narrow phone in the row below it. At most two lines.
    t.layout = (x0, x1, y, rowBottom) => {
      const W = SB.vw(), G = SB.GAP, u = Math.max(0.8, Math.min(1, SB.uiScale(W, SB.vh())));
      const pad = G.s + 3; // (a little more than G.s: the paper has a clear edge)
      text.setText(t.step.text(t.scheme())).setScale(u);
      skip.setScale(Math.max(0.9, u));
      const sk = SB.box(skip), own = x1 - x0 < 440;
      if (own) { x0 = G.s; x1 = W - G.s; }
      let wrap = Math.min(700, x1 - x0 - sk.width - G.xs - 2 * pad) / u;
      text.setWordWrapWidth(wrap);
      // (two lines of about the same length, never one word alone on the second)
      const lines = text.getWrappedText().length;
      if (lines > 1) { while (wrap > 120 && text.setWordWrapWidth(wrap - 10).getWrappedText().length === lines) wrap -= 10; text.setWordWrapWidth(wrap); }
      const b = text.getBounds(), h = b.height + 2 * pad, w2 = b.width + 2 * pad, tot = w2 + G.xs + sk.width;
      const left = Math.max(x0, Math.min(x1 - tot, (W - tot) / 2)), cy = own ? rowBottom + G.xs + h / 2 : Math.max(y, G.xs + h / 2);
      const src = card.texture.getSourceImage(), k = sk.height / src.height;
      card.setScale(k).setSize(w2 / k, h / k).setPosition(left + w2 / 2, cy);
      text.setPosition(left + w2 / 2, cy);
      skip.setPosition(left + w2 + G.xs + sk.width / 2, cy);
      t.cardCheck = { name: "tutorial", kind: "panel", card, pad, items: [text] };
    };
    t.event = (e) => {
      if (e.type !== "ping") return;
      t.pinged = true;
      if (t.pinkT === null && w.stal.some((s) => s.state === "hang" && Math.hypot(s.x - e.x, s.y - e.y) < SB.C.PING_R + SB.C.T)) t.pinkT = Infinity; // a spike lit up (the light's soft edge included)
    };
    t.update = () => {
      const b = w.bat;
      t.moved += Math.hypot(b.x - t.last.x, b.y - t.last.y); t.last = { x: b.x, y: b.y };
      if (w.done) { t.finish(); return; }
      const step = STEPS.find((s) => (!s.when || s.when(t)) && !s.done(t));
      if (step && step !== t.step) t.show(step);
    };
    t.finish = () => {
      SB.save.setSeen("tutorial");
      [card, text, skip].forEach((o) => o.destroy());
      scene.tut = null;
      if (!w.done) scene.missionTag();
      scene.layout(); // (the cave's name comes back)
    };
    t.show(STEPS[0]);
  };
})(window);
