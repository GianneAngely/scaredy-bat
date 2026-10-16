// Test pilot for ?auto and Node tests: flies the level's waypoints with the keyboard scheme and pings sparingly.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  SB.autoPilot = function (world) {
    const T = SB.C.T, pts = world.def.auto.map(([c, r]) => ({ x: (c + 0.5) * T, y: (r + 0.5) * T }));
    const st = { i: 0, lastPing: -99 };
    return function intent() {
      const b = world.bat, wp = pts[Math.min(st.i, pts.length - 1)];
      if (Math.hypot(wp.x - b.x, wp.y - b.y) < 40 && st.i < pts.length - 1) st.i++;
      // wait for the line to catch up before turning back home
      const line = world.line(), far = line.some((f) => Math.abs(f.x - b.x) > 260);
      const dx = wp.x - b.x;
      const it = { mode: "flap", mx: far ? 0 : Math.abs(dx) > 16 ? Math.sign(dx) : 0, my: 0, hold: false, flap: false, ping: false };
      if (b.y > wp.y + 8 && b.vy > -40) it.flap = true;
      const lost = world.friends.find((f) => !f.found && Math.hypot(f.x - b.x, f.y - b.y) < 300);
      const quiet = world.t - st.lastPing > 5;
      if ((world.pingsUsed === 0 && world.t > 0.5) || (lost && quiet)) { it.ping = true; st.lastPing = world.t; }
      st.wp = st.i;
      return it;
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
