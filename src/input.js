// Three control schemes turn into one intent per sim step: { mode, mx, my, flap, hold, ping, steer }.
//   keys: WASD / arrows fly (W/Up flaps, hold to hover), Space pings; on a touch screen, four on-screen buttons
//   tap:  tap = flap with a forward drift (tap left or right of Pip to turn), press-and-hold 0.3 s = ping
//   drag: hold and drag toward where Pip should fly, quick tap = ping
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const MODE = { keys: "flap", tap: "drift", drag: "steer" };
  SB.SCHEMES = ["keys", "tap", "drag"];
  SB.SCHEME_LABEL = { keys: "Keys: arrows fly, Space pings", tap: "Tap: tap left or right of Pip to flap that way, hold pings", drag: "Drag: drag to fly, tap pings" };
  SB.touch = () => matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).has("buttons");

  class Input {
    constructor(scene, scheme) {
      this.scene = scene;
      this.scheme = scheme;
      this.flapQ = false;
      this.pingQ = false;
      this.down = null;
      this.btns = { left: null, right: null, up: null, ping: null }; // pointer id holding each on-screen button
      this.btnPos = {};
      scene.input.addPointer(3);
      const kb = scene.input.keyboard;
      this.k = kb.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE");
      kb.on("keydown-UP", () => (this.flapQ = true));
      kb.on("keydown-W", () => (this.flapQ = true));
      kb.on("keydown-SPACE", () => (this.pingQ = true));
      scene.input.on("pointerdown", (q) => {
        const p = { id: q.id, ...SB.px(q) }, b = this.buttonAt(p);
        if (b) {
          this.btns[b] = p.id;
          if (b === "up") this.flapQ = true;
          if (b === "ping") this.pingQ = true;
          return;
        }
        if (scene.uiHit?.(p)) return;
        this.down = { id: p.id, t: scene.time.now, x: p.x, y: p.y, moved: false, pinged: false };
        if (this.scheme === "tap") { this.flapQ = true; this.tapX = p.x; }
      });
      scene.input.on("pointermove", (q) => {
        const p = { id: q.id, ...SB.px(q) };
        if (this.down?.id === p.id && Math.hypot(p.x - this.down.x, p.y - this.down.y) > 14) this.down.moved = true;
      });
      const up = (p) => {
        for (const b in this.btns) if (this.btns[b] === p.id) this.btns[b] = null;
        const d = this.down;
        if (!d || d.id !== p.id) return;
        this.down = null;
        if (this.scheme === "drag" && !d.moved && this.scene.time.now - d.t < 250) this.pingQ = true;
      };
      scene.input.on("pointerup", up);
      scene.input.on("pointerupoutside", up);
    }

    get showButtons() { return this.scheme === "keys" && SB.touch(); }

    // on-screen buttons for the keys scheme on phones, G.s (16 px) from the edges and from each other:
    // left/right bottom-left, flap bottom-right with the ping bell above it
    layout(W, H) {
      const r = Math.max(34, Math.min(56, Math.min(W, H) * 0.09)), g = 16, y = H - g - r;
      this.btnR = r;
      this.btnPos = { left: [g + r, y], right: [g + 3 * r + g, y], up: [W - g - r, y], ping: [W - g - r, y - 2 * r - g] };
      this.padBottom = 2 * r + 2 * g; // the camera keeps this strip under the cave free for the thumbs
    }

    buttonAt(p) {
      if (!this.showButtons) return null;
      for (const b in this.btnPos) if (Math.hypot(p.x - this.btnPos[b][0], p.y - this.btnPos[b][1]) < this.btnR * 1.15) return b;
      return null;
    }

    // batScreen: Pip's position on screen, for drag steering
    intent(batScreen) {
      const k = this.k, B = this.btns, it = { mode: MODE[this.scheme], mx: 0, my: 0, flap: this.flapQ, hold: false, ping: this.pingQ, steer: null };
      // tap scheme: a tap on Pip's left or right flaps him that way, a tap on (or above / below) him flaps straight up
      if (this.tapX !== undefined) it.dir = Math.abs(this.tapX - batScreen.x) > 40 ? Math.sign(this.tapX - batScreen.x) : 0;
      this.flapQ = this.pingQ = false; this.tapX = undefined;
      it.mx = (k.RIGHT.isDown || k.D.isDown || B.right !== null ? 1 : 0) - (k.LEFT.isDown || k.A.isDown || B.left !== null ? 1 : 0);
      it.my = k.DOWN.isDown || k.S.isDown ? 1 : 0;
      it.hold = k.UP.isDown || k.W.isDown || B.up !== null;
      const d = this.down, now = this.scene.time.now;
      if (d && this.scheme === "tap" && !d.pinged && now - d.t >= 300) { d.pinged = true; it.ping = true; }
      if (d && this.scheme === "drag" && (d.moved || now - d.t > 200)) {
        const p = SB.px(this.scene.input.manager.pointers.find((q) => q.id === d.id) || this.scene.input.activePointer);
        it.steer = { x: p.x - batScreen.x, y: p.y - batScreen.y };
      }
      // keyboard still steers in drag mode
      if (it.mode === "steer" && !it.steer && (it.mx || it.hold || it.my)) it.steer = { x: it.mx * 100, y: (it.my - (it.hold ? 1 : 0)) * 100 };
      return it;
    }
  }

  SB.Input = Input;
  SB.defaultScheme = () => {
    try { const s = localStorage.getItem("scaredybat.scheme"); if (SB.SCHEMES.includes(s)) return s; } catch { /* private mode */ }
    return SB.touch() ? "drag" : "keys";
  };
  SB.saveScheme = (s) => { try { localStorage.setItem("scaredybat.scheme", s); } catch { /* private mode */ } };
})(window);
