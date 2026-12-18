// Three control schemes turn into one intent per sim step: { mode, mx, my, ping, steer, act }.
// Pip always flies (15 Dec): he hovers in place by himself, and every scheme only steers him through the air.
//   keys: WASD / arrows fly in any direction, Space pings; on a touch screen, five on-screen buttons
//   tap:  tap where Pip should fly and he flies there; press and hold 0.3 s = ping
//   drag: Pip flies toward the held finger (or mouse) and follows it, quick tap = ping
// act (true for one step) says the player just used a control; the tutorial waits for it.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};
  SB.SCHEMES = ["keys", "tap", "drag"];
  SB.touch = () => matchMedia("(pointer: coarse)").matches || new URLSearchParams(location.search).has("buttons");
  SB.SCHEME_LABEL = { keys: SB.touch() ? "Keys: buttons on the screen" : "Keys: arrows or WASD, Space pings", tap: "Tap: tap to fly there, hold to ping", drag: "Drag: hold to fly there, tap to ping" };

  class Input {
    constructor(scene, scheme) {
      this.scene = scene;
      this.scheme = scheme;
      this.pingQ = false;
      this.down = null;
      this.target = null; // tap scheme: the world point Pip flies to
      this.btns = { left: null, right: null, up: null, down: null, ping: null }; // pointer id holding each on-screen button
      this.btnPos = {};
      scene.input.addPointer(3);
      const kb = scene.input.keyboard;
      this.k = kb.addKeys("LEFT,RIGHT,UP,DOWN,A,D,W,S,SPACE");
      kb.on("keydown-SPACE", () => (this.pingQ = true));
      scene.input.on("pointerdown", (q) => {
        const p = { id: q.id, ...SB.px(q) }, b = this.buttonAt(p);
        if (b) {
          this.btns[b] = p.id;
          if (b === "ping") this.pingQ = true;
          return;
        }
        if (scene.uiHit?.(p)) return;
        this.down = { id: p.id, t: scene.time.now, x: p.x, y: p.y, moved: false, pinged: false };
        if (this.scheme === "tap") this.tapAt = { x: p.x, y: p.y };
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
    // left / right bottom-left; down bottom-right with up above it and the ping bell to the left of down
    layout(W, H) {
      const r = Math.max(34, Math.min(56, Math.min(W, H) * 0.09)), g = 16, y = H - g - r;
      const xr = W - (window.top === window ? g : 48) - r; // (inside a page like itch.io that corner holds the page's own full screen icon)
      this.btnR = r;
      this.btnPos = { left: [g + r, y], right: [g + 3 * r + g, y], down: [xr, y], up: [xr, y - 2 * r - g], ping: [xr - 2 * r - g, y] };
      this.padBottom = 4 * r + 3 * g; // the camera keeps this strip under the cave free for the thumbs
    }

    buttonAt(p) {
      if (!this.showButtons) return null;
      for (const b in this.btnPos) if (Math.hypot(p.x - this.btnPos[b][0], p.y - this.btnPos[b][1]) < this.btnR * 1.15) return b;
      return null;
    }

    // batScreen: Pip's position on screen (CSS px); toWorld: screen point (CSS px) to a world point
    intent(batScreen, toWorld) {
      if (this.scene.time.now < (this.quietUntil || 0)) this.pingQ = false;
      const k = this.k, B = this.btns, it = { mode: "steer", mx: 0, my: 0, ping: this.pingQ, steer: null, act: this.pingQ };
      this.pingQ = false;
      it.mx = (k.RIGHT.isDown || k.D.isDown || B.right !== null ? 1 : 0) - (k.LEFT.isDown || k.A.isDown || B.left !== null ? 1 : 0);
      it.my = (k.DOWN.isDown || k.S.isDown || B.down !== null ? 1 : 0) - (k.UP.isDown || k.W.isDown || B.up !== null ? 1 : 0);
      const d = this.down, now = this.scene.time.now;
      if (this.tapAt) { if (toWorld) this.target = toWorld(this.tapAt); this.tapAt = null; it.act = true; }
      if (d && this.scheme === "tap" && !d.pinged && now - d.t >= 300) { d.pinged = true; it.ping = it.act = true; this.target = null; }
      if (d && this.scheme === "drag" && (d.moved || now - d.t > 200)) {
        const p = SB.px(this.scene.input.manager.pointers.find((q) => q.id === d.id) || this.scene.input.activePointer);
        it.steer = { x: p.x - batScreen.x, y: p.y - batScreen.y };
        it.act = true;
      }
      // the keyboard steers in every scheme (and cancels a tap target)
      if (it.mx || it.my) { it.steer = { x: it.mx * 100, y: it.my * 100 }; this.target = null; it.act = true; }
      else if (this.target) {
        it.goTo = this.target;
        it.steer = { tx: this.target.x, ty: this.target.y };
      }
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
