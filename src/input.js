// Three control schemes turn into one intent per sim step: { mode, mx, my, flap, hold, ping, steer }.
//   keys: WASD / arrows fly (W/Up flaps, hold to hover), Space pings
//   tap:  tap = flap with a forward drift, press-and-hold 0.3 s = ping
//   drag: hold and drag toward where Pip should fly, quick tap = ping
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  const MODE = { keys: "flap", tap: "drift", drag: "steer" };
  SB.SCHEMES = ["keys", "tap", "drag"];
  SB.SCHEME_LABEL = { keys: "Keys: arrows fly, Space pings", tap: "One button: tap flaps, hold pings", drag: "Drag: drag to fly, tap pings" };

  class Input {
    constructor(scene, scheme) {
      this.scene = scene;
      this.scheme = scheme;
      this.flapQ = false;
      this.pingQ = false;
      this.down = null;
      const kb = scene.input.keyboard;
      this.k = kb.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE");
      kb.on("keydown-UP", () => (this.flapQ = true));
      kb.on("keydown-W", () => (this.flapQ = true));
      kb.on("keydown-SPACE", () => (this.pingQ = true));
      scene.input.on("pointerdown", (p) => {
        if (scene.uiHit?.(p)) return;
        this.down = { t: scene.time.now, x: p.x, y: p.y, moved: false, pinged: false };
        if (this.scheme === "tap") this.flapQ = true;
      });
      scene.input.on("pointermove", (p) => {
        if (this.down && Math.hypot(p.x - this.down.x, p.y - this.down.y) > 14) this.down.moved = true;
      });
      scene.input.on("pointerup", () => {
        const d = this.down;
        this.down = null;
        if (d && this.scheme === "drag" && !d.moved && this.scene.time.now - d.t < 250) this.pingQ = true;
      });
    }

    // batScreen: Pip's position on screen, for drag steering
    intent(batScreen) {
      const k = this.k, it = { mode: MODE[this.scheme], mx: 0, my: 0, flap: this.flapQ, hold: false, ping: this.pingQ, steer: null };
      this.flapQ = this.pingQ = false;
      it.mx = (k.RIGHT.isDown || k.D.isDown ? 1 : 0) - (k.LEFT.isDown || k.A.isDown ? 1 : 0);
      it.my = k.DOWN.isDown || k.S.isDown ? 1 : 0;
      it.hold = k.UP.isDown || k.W.isDown;
      const d = this.down, now = this.scene.time.now;
      if (d && this.scheme === "tap" && !d.pinged && now - d.t >= 300) { d.pinged = true; it.ping = true; }
      if (d && this.scheme === "drag" && (d.moved || now - d.t > 200)) {
        const p = this.scene.input.activePointer;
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
    return matchMedia("(pointer: coarse)").matches ? "drag" : "keys";
  };
  SB.saveScheme = (s) => { try { localStorage.setItem("scaredybat.scheme", s); } catch { /* private mode */ } };
})(window);
