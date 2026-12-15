// Test pilot for ?auto and Node tests. Plans a path over air tiles (Dijkstra, avoiding spider threads and
// stalactite drop zones where it can), flies it with the keyboard scheme, and pings when something it needs
// (a lost friend, a gem, a sleepy bridge) is in reach. SB.autoPilot(w, { noPing: true }) never pings: the
// tests use it to prove a level cannot be cleared without pinging.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  function costMap(w) {
    const L = w.L, cost = new Float32Array(L.w * L.h).fill(1);
    for (let r = 0; r < L.h; r++) for (let c = 0; c < L.w; c++) {
      const i = r * L.w + c;
      if (L.solid[i]) { cost[i] = Infinity; continue; }
      // stay off walls: corners clip the bat box
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => w.solidAt(c + dc, r + dr))) cost[i] += 2;
    }
    for (const s of L.spiders) for (let r = Math.floor(s.top / SB.C.T); r <= s.r + 1; r++) for (let dc = -1; dc <= 1; dc++) {
      const c = s.c + dc;
      if (c >= 0 && c < L.w && r < L.h && !L.solid[r * L.w + c]) cost[r * L.w + c] += dc ? 6 : 40;
    }
    // a stalactite falls on whoever lingers under it: cross its column, don't fly along it
    for (const s of L.stal) {
      cost[s.r * L.w + s.c] += 40;
      for (let r = s.r + 1; r < L.h && r <= s.r + SB.C.STAL_REACH && !L.solid[r * L.w + s.c]; r++) cost[r * L.w + s.c] += r === s.r + 1 ? 30 : 6;
    }
    for (const d of L.drips) for (let r = d.r; r < L.h && !L.solid[r * L.w + d.c]; r++) cost[r * L.w + d.c] += 3;
    return cost;
  }

  function path(w, cost, from, to) {
    const L = w.L, T = SB.C.T, n = L.w * L.h;
    const idx = (p) => Math.floor(p.y / T) * L.w + Math.floor(p.x / T);
    const s = idx(from), g = idx(to), dist = new Float32Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
    dist[s] = 0;
    const open = [s];
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (dist[open[i]] < dist[open[bi]]) bi = i;
      const u = open[bi];
      open[bi] = open[open.length - 1]; open.pop();
      if (done[u]) continue;
      done[u] = 1;
      if (u === g) break;
      const uc = u % L.w, ur = (u / L.w) | 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = uc + dc, r = ur + dr;
        if (c < 0 || r < 0 || c >= L.w || r >= L.h) continue;
        const v = r * L.w + c, nd = dist[u] + cost[v];
        if (nd < dist[v]) { dist[v] = nd; prev[v] = u; open.push(v); }
      }
    }
    if (dist[g] === Infinity) return null;
    const out = [];
    for (let u = g; u !== -1; u = prev[u]) out.push({ x: (u % L.w + 0.5) * T, y: (((u / L.w) | 0) + 0.5) * T });
    return out.reverse();
  }

  SB.planPath = (w, from, to) => path(w, costMap(w), from, to);
  SB.autoPilot = function (world, opts = {}) {
    const T = SB.C.T, cost = costMap(world);
    const st = { lastPing: -99, route: null, replan: 0, goal: null };
    return function intent() {
      const w = world, b = w.bat;
      const line = w.line();
      const lost = w.friends.filter((f) => f.state === "lost");
      // goal: a sleepy bridge a walker in the line is waiting at, else the nearest lost friend or gem, else the nest
      let goal;
      const bridge = w.bridges.find((br) => !br.lit && line.some((f) => f.wait === "gap" && Math.abs(f.x - br.x) < T * 3));
      // gems first (no friends trailing behind yet), then the friends
      const gems = opts.skipGems ? [] : w.gems.filter((g) => !g.got);
      const wants = gems.length ? gems : lost.map((f) => ({ x: f.x, y: f.y - (SB.KINDS[f.kind].move === "walk" ? 4 : 0) }));
      if (bridge) goal = { x: bridge.x, y: bridge.y - T * 1.5 };
      else if (wants.length) goal = wants.reduce((a, c) => (Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? c : a));
      else goal = { x: w.L.nest.x, y: w.L.nest.y - T * 1.4 }; // just above the nest (it is solid for Pip)
      // a walker left standing on a ledge (Pip flew down past it): fly back to it and lead it again
      for (const f of line) {
        const still = SB.KINDS[f.kind].move === "walk" && Math.abs(f.vx) < 5 && !f.wait && Math.hypot(f.x - b.x, f.y - b.y) > 2.5 * T;
        st.still = st.still || {};
        st.still[f.id] = still ? (st.still[f.id] || 0) + 1 / 60 : 0;
        if (st.still[f.id] > 2) { goal = { x: f.x, y: f.y - T }; if (Math.hypot(f.x - b.x, f.y - T - b.y) < T) st.still[f.id] = 0; }
      }
      if (w.t >= st.replan || !st.route || st.goal?.x !== goal.x || st.goal?.y !== goal.y) {
        st.route = path(w, cost, b, goal) || [goal];
        st.goal = goal;
        st.replan = w.t + 0.3;
      }
      // aim two tiles ahead on the route
      let k = 0;
      st.route.forEach((p, i) => { if (Math.hypot(p.x - b.x, p.y - b.y) < Math.hypot(st.route[k].x - b.x, st.route[k].y - b.y)) k = i; });
      const aim = st.route[Math.min(k + 2, st.route.length - 1)];
      // wait for walkers that fell behind, and for a spider right ahead to climb away
      const behind = line.some((f) => !f.wait && (SB.KINDS[f.kind].move === "walk" ? Math.abs(f.x - b.x) : Math.hypot(f.x - b.x, f.y - b.y)) > 300);
      const spider = w.spiders.find((s) => Math.abs(s.x - aim.x) < T * 1.6 && Math.abs(s.x - b.x) > T * 0.7 && Math.abs(s.x - b.x) < T * 2.5 && b.y + SB.C.BAT_HH > s.top && s.y + SB.C.SPIDER_R + 10 > b.y - SB.C.BAT_HH && Math.sign(s.x - b.x) === Math.sign(aim.x - b.x));
      const hold = behind || spider;
      let wantY = hold ? Math.min(b.y, aim.y) : aim.y;
      // a spider ahead: duck under its lowest point when there is room, else wait for it to climb
      if (spider) {
        const under = spider.low + SB.C.SPIDER_R + SB.C.BAT_HH + 8;
        if (!w.solidAt(Math.floor(b.x / T), Math.floor((under + SB.C.BAT_HH) / T)) && !w.solidAt(Math.floor(spider.x / T), Math.floor((under + SB.C.BAT_HH) / T))) wantY = under;
      }
      // passing a spider's thread: stay below the spider where it is now (never fly up into it)
      for (const s of w.spiders) {
        const below = s.y + SB.C.SPIDER_R + SB.C.BAT_HH + 50;
        if (Math.abs(s.x - b.x) < T * 1.6 && b.y + SB.C.BAT_HH > s.top && !w.solidAt(Math.floor(b.x / T), Math.floor((below + SB.C.BAT_HH) / T))) wantY = Math.max(wantY, below);
      }
      // Pip flies: steer straight at the aim (hold x while waiting); mx / my are the same as arrow keys
      const dx = hold ? 0 : aim.x - b.x, dy = wantY - b.y;
      const it = { mode: "steer", steer: { x: dx, y: dy }, mx: Math.abs(dx) > 10 ? Math.sign(dx) : 0, my: Math.abs(dy) > 10 ? Math.sign(dy) : 0, ping: false };
      it.wantY = wantY;
      const R = SB.C.PING_R * 0.8, inReach = (o) => Math.hypot(o.x - b.x, o.y - b.y) < R;
      const walkers = line.some((f) => SB.KINDS[f.kind].ability !== "hop" && SB.KINDS[f.kind].move === "walk");
      const need = w.friends.some((f) => !f.found && inReach(f)) || w.gems.some((g) => !g.seen && inReach(g)) || (walkers && w.bridges.some((br) => !br.lit && inReach(br)));
      if (!opts.noPing && need && w.pingsLeft > 0 && w.t - st.lastPing > 0.6) { it.ping = true; st.lastPing = w.t; }
      it.aim = aim;
      return it;
    };
  };
})(typeof window !== "undefined" ? window : globalThis);
