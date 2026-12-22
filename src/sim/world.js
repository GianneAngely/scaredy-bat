// Scaredy Bat simulation: pure JS, no Phaser, so it runs in Node tests too.
// World units are pixels; one tile is C.T px. step(dt, intent) advances a fixed step and appends to this.events.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  const C = SB.C = {
    T: 48,
    GRAV: 950, MAXFALL: 420, // for friends, stalactites and drops; Pip himself always flies
    STEER_SPEED: 250, STEER_ACC: 1400, STOP: 1100,
    PING_R: 340, PING_GROW: 0.3, PING_FADE: 1.8, REVEAL_HOLD: 4,
    BAT_HW: 19, BAT_HH: 13, F_HW: 13, F_HH: 13,
    WALK: 165, FLY: 360, HOP: 390, GAP: 64, JOIN: 110,
    NEST_CALL: 240, NEST_HW: 58, NEST_H: 46, NEST_BOWL: 40, NEST_FLOOR: 12, CAP_TOP: 7, CAP_BOT: 21, BAT_FEET: 6, GEM_SINK: 10, GEM_H: 40, MUSH_R: 75, INVULN: 1.2,
    STAL_SHAKE: 0.55, STAL_REACH: 7, STAL_REGROW: 7,
    SPIDER_R: 16, SPIDER_SPEED: 1.5,
    DRIP_EVERY: 2.4, DOUSE: 2.5, DRIP_TIP: 32, // (a drop lets go where the hanging drop's bulb is, below the ceiling)
    WIND: 520, GUST_ON: 2.2, GUST_OFF: 1.4,
    FIREFLY_LIGHT: 45,
    MOTH_LIGHT: 80, DIG: 0.35, CLIMB: 120,
    RECHARGE: 3.2, PING_CD: 0.45, GEM_R: 36, PIP_LIGHT: 85, SNIFF_R: 170, SPACE: 38,
  };
  const T = C.T;
  const approach = (v, to, d) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));
  const WIND_DIR = { "<": [-1, 0], ">": [1, 0], "^": [0, -1] };
  const MARK = { w: 1, "|": 2, "~": 3, "=": 4 }; // L.mark values
  SB.MARK = { WET: 1, WEB: 2, GAP: 3, BRIDGE: 4 };

  // Friend kinds. move: "walk" follows Pip along the cave floor, "fly" follows him in the air.
  // ability: dig (soft dirt), hop (gaps), climb (web strands), wet (crosses puddles), light (bigger light for Pip).
  // hooks: optional per-kind callbacks (onFound, onJoin, onStep, onHome).
  SB.KINDS = {
    moley: { name: "Moley", move: "walk", gait: "walk", ability: "dig", hooks: {} },
    ribbit: { name: "Ribbit", move: "walk", gait: "hop", ability: "hop", hooks: {} },
    tiny: { name: "Tiny", move: "walk", gait: "crawl", ability: "climb", hooks: {} },
    shelly: { name: "Shelly", move: "walk", gait: "slide", ability: "wet", hooks: {} },
    dusty: { name: "Dusty", move: "fly", gait: "fly", ability: "light", hooks: {} },
  };

  // Map legend: # rock, . air, P start, N nest, 1-5 friend (kind from def.friends), M glow mushroom,
  // v stalactite (falls when Pip passes under), s spider (lowest point of its thread), d drip, f firefly,
  // < > ^ wind (gusts push that way), x soft dirt (solid until Moley digs it), w wet puddle (walkers except
  // Shelly won't step in), | web strand (Tiny climbs it), ~ gap in the floor (only Ribbit hops it),
  // = sleepy mushroom bridge over a gap (walkable once a ping wakes it), g gem (hidden until a ping reaches it),
  // o secret wall (looks like rock until a ping reaches it; Pip and friends can pass it). Short rows are padded with rock.
  function parse(def) {
    const h = def.map.length, w = Math.max(...def.map.map((r) => r.length));
    const rows = def.map.map((r) => r.padEnd(w, "#"));
    const L = { w, h, solid: new Uint8Array(w * h), wind: new Int8Array(w * h), mark: new Uint8Array(w * h), dirt: [], bridges: [], stal: [], spiders: [], drips: [], fireflies: [], friends: [], mushrooms: [], gems: [], fake: [], secrets: [], edges: [], start: null, nest: null };
    const solidCh = (c, r) => r < 0 || r >= h || c < 0 || c >= w || rows[r][c] === "#";
    rows.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const x = (c + 0.5) * T, y = (r + 0.5) * T;
        const i = r * w + c;
        if (ch === "#") L.solid[i] = 1;
        else if (ch === "x") { L.solid[i] = 2; L.dirt.push(i); }
        else if (MARK[ch]) {
          L.mark[i] = MARK[ch];
          if (ch === "=") {
            const prev = L.bridges.find((b) => b.cells.includes(i - 1));
            if (prev) { prev.cells.push(i); prev.x = (prev.x + x + T * 0.5 * (prev.cells.length - 2)) / 2; }
            else L.bridges.push({ cells: [i], x, y: r * T + 8 });
          }
        }
        else if (ch === "P") L.start = { x, y };
        else if (ch === "N") L.nest = { x, y: (r + 1) * T };
        else if (ch === "M") L.mushrooms.push({ x, y: (r + 1) * T });
        else if (ch === "s" || ch === "v" || ch === "d") {
          // spiders, stalactites and drips hang from the ceiling above them (nothing floats)
          let top = r;
          while (top > 0 && !solidCh(c, top - 1)) top--;
          if (ch === "s") L.spiders.push({ c, r, x, top: top * T + 6, low: y, phase: (c * 1.7 + r) % 6.28 });
          else if (ch === "v") L.stal.push({ c, r: top, x, y0: top * T });
          else L.drips.push({ c, r: top, x: x + 6, y0: top * T + 4, phase: (c * 0.37) % C.DRIP_EVERY });
        }
        else if (ch === "f") L.fireflies.push({ x, y });
        else if (ch === "g") L.gems.push({ x, y });
        else if (ch === "o") L.fake.push(i);
        else if (WIND_DIR[ch]) L.wind[r * w + c] = "<>^".indexOf(ch) + 1;
        else if (ch >= "1" && ch <= "5") {
          const kind = def.friends?.[ch] ?? "moley";
          if (!SB.KINDS[kind]) throw new Error(`level ${def.name}: unknown friend kind ${kind}`);
          const fly = SB.KINDS[kind].move === "fly";
          L.friends.push({ id: ch, kind, name: SB.KINDS[kind].name, x, y: fly ? y : (r + 1) * T - C.F_HH });
        }
      });
    });
    // secret walls: connected groups of o tiles, each revealed as one
    const left = new Set(L.fake);
    while (left.size) {
      const first = left.values().next().value, cells = [], todo = [first];
      left.delete(first);
      while (todo.length) {
        const i = todo.pop(); cells.push(i);
        for (const j of [i - 1, i + 1, i - w, i + w]) if (left.has(j) && (Math.abs((j % w) - (i % w)) <= 1)) { left.delete(j); todo.push(j); }
      }
      const cx = cells.reduce((a, i) => a + (i % w) + 0.5, 0) / cells.length, cy = cells.reduce((a, i) => a + Math.floor(i / w) + 0.5, 0) / cells.length;
      L.secrets.push({ cells, x: cx * T, y: cy * T });
    }
    for (const b of L.bridges) b.x = (b.cells.reduce((a, i) => a + (i % w), 0) / b.cells.length + 0.5) * T;
    // rock tiles touching air: these keep a faint outline after a ping
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      if (L.solid[r * w + c] !== 1 && !L.fake.includes(r * w + c)) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => !solidCh(c + dc, r + dr) && c + dc >= 0 && c + dc < w && r + dr >= 0 && r + dr < h)) L.edges.push(r * w + c);
    }
    if (!L.start || !L.nest) throw new Error(`level ${def.name}: needs P and N`);
    snapGems(L);
    // the nest grows with the number of friends, so they all sit side by side in its bowl
    L.nest.k = L.friends.length <= 2 ? 1 : 1.3 + (L.friends.length - 3) * 0.3;
    if (!L.friends.length) throw new Error(`level ${def.name}: needs a friend`);
    return L;
  }

  // Gems grow out of the rock: each snaps from its map spot straight down, up, left or right (up to 3 tiles) to the
  // nearest rock surface whose air tile is free of other things (marks, mushrooms, the nest, hazards, friends, the
  // start), preferring a floor, then a wall, then a ceiling, and a spot with room around it (the rock's drawn outline
  // bulges up to ~24 px past its tiles): air in front of the gem's tip and on both its sides; with rock on one side
  // it moves 10 px away from it. g.dir: 0 grows up from a floor, 1 right from a wall on
  // its left, 2 down from a ceiling, 3 left from a wall on its right. (g.bx, g.by): the base, GEM_SINK px in from the
  // tile edge (the rock's ink outline bulges about that far out), so it sits a little into the rock; (g.x, g.y): the
  // gem's middle, where Pip picks it up.
  function snapGems(L) {
    const { w, h } = L, rock = (c, r) => c < 0 || r < 0 || c >= w || r >= h || (L.solid[r * w + c] === 1 && !L.fake.includes(r * w + c));
    const busy = new Set(), tile = (x, y) => `${Math.floor(x / T)},${Math.floor(y / T)}`;
    const near = (x, y, dc = 0, dr = 0) => { for (let a = -dc; a <= dc; a++) for (let b = -dr; b <= dr; b++) busy.add(`${Math.floor(x / T) + a},${Math.floor(y / T) + b}`); };
    for (let i = 0; i < w * h; i++) if (L.mark[i]) near((i % w + 0.5) * T, (Math.floor(i / w) + 0.5) * T);
    near(L.nest.x, L.nest.y - T / 2, 3, 1); near(L.start.x, L.start.y);
    L.mushrooms.forEach((m) => near(m.x, m.y - T / 2, 1, 1));
    L.stal.forEach((t) => near(t.x, t.y0 + T / 2, 0, 1));
    L.spiders.forEach((sp) => { for (let y = sp.top; y <= sp.low + T; y += T) near(sp.x, y); });
    L.drips.forEach((d) => near(d.x, d.y0 + T / 2, 0, 1));
    L.friends.forEach((f) => near(f.x, f.y));
    L.bridges.forEach((b) => b.cells.forEach((i) => near((i % w + 0.5) * T, (Math.floor(i / w) + 1.5) * T, 1, 1)));
    const DIRS = [[0, 1, 0], [-1, 0, 1], [1, 0, 3], [0, -1, 2]]; // step (dc, dr) toward the rock, and the gem's dir
    for (const g of L.gems) {
      const c0 = Math.floor(g.x / T), r0 = Math.floor(g.y / T);
      let best = null;
      DIRS.forEach(([dc, dr, dir], pref) => {
        for (let k = 0; k <= 3; k++) {
          const c = c0 + dc * k, r = r0 + dr * k;
          if (rock(c, r)) break;
          if (!rock(c + dc, r + dr)) continue;
          if (busy.has(`${c},${r}`)) break;
          const sides = [rock(c + dr, r + dc), rock(c - dr, r - dc)]; // (perpendicular to the normal)
          const score = k * 10 + pref + (rock(c - dc, r - dr) ? 50 : 0) + (sides[0] && sides[1] ? 30 : sides[0] || sides[1] ? 5 : 0);
          if (!best || score < best.score) best = { c, r, dir, score, shift: sides[0] === sides[1] ? 0 : sides[0] ? -10 : 10, along: [dr, dc] };
          break;
        }
      });
      if (!best) throw new Error(`a gem at tile ${c0},${r0} has no free rock surface within 3 tiles`);
      const { c, r, dir, shift, along } = best, S = C.GEM_SINK, cx = (c + 0.5) * T + along[0] * shift, cy = (r + 0.5) * T + along[1] * shift;
      [g.bx, g.by] = dir === 0 ? [cx, (r + 1) * T - S] : dir === 2 ? [cx, r * T + S] : dir === 1 ? [c * T + S, cy] : [(c + 1) * T - S, cy];
      const [nx, ny] = [[0, -1], [1, 0], [0, 1], [-1, 0]][dir];
      g.dir = dir; g.x = g.bx + nx * C.GEM_H / 2; g.y = g.by + ny * C.GEM_H / 2;
      near(g.x, g.y, 1, 1); // two gems never share a spot
    }
  }

  class World {
    constructor(def) {
      this.def = def;
      this.L = parse(def);
      this.solid = this.L.solid.slice(); // dirt tiles clear when Moley digs them
      this.bridges = this.L.bridges.map((b) => ({ ...b, lit: false }));
      this.bridgeAt = new Map();
      this.bridges.forEach((b) => b.cells.forEach((i) => this.bridgeAt.set(i, b)));
      this.digs = [];
      this.t = 0;
      this.events = [];
      this.pingsMax = def.pings;
      this.pingsLeft = def.pings;
      this.pingsUsed = 0;
      this.recharge = 0; // seconds toward the next bell
      this.pingCD = 0;
      this.gems = this.L.gems.map((g) => ({ ...g, seen: false, got: false }));
      this.secrets = this.L.secrets.map((s) => ({ ...s, found: false }));
      this.sniffAt = {};
      this.bumps = 0;
      this.pings = [];
      this.revealUntil = new Float32Array(this.L.w * this.L.h);
      this.bat = { x: this.L.start.x, y: this.L.start.y, vx: 0, vy: 0, face: 1, invuln: 0, doused: 0 };
      this.checkpoint = { x: this.L.start.x, y: this.L.start.y };
      this.friends = this.L.friends.map((f) => ({ ...f, ox: f.x, oy: f.y, vx: 0, vy: 0, state: "lost", found: false, grounded: false, stuck: false }));
      this.mushrooms = this.L.mushrooms.map((m) => ({ ...m, lit: false, seen: false }));
      this.stal = this.L.stal.map((s) => ({ ...s, y: s.y0, vy: 0, state: "hang", timer: 0 }));
      this.spiders = this.L.spiders.map((s) => ({ ...s, y: s.low, seen: false }));
      this.drops = [];
      this.dripNext = this.L.drips.map((d) => d.phase + 0.5);
      this.fireflies = this.L.fireflies.map((f) => ({ ...f, hx: f.x, hy: f.y, follow: false }));
      this.trail = [{ x: this.bat.x, y: this.bat.y }];
      this.done = false;
      this.stars = 0;
    }

    hook(f, name, ...args) { SB.KINDS[f.kind].hooks[name]?.(this, f, ...args); }

    solidAt(c, r) {
      if (c < 0 || r < 0 || c >= this.L.w || r >= this.L.h) return true;
      return this.solid[r * this.L.w + c] !== 0;
    }

    markAt(c, r) { return c < 0 || r < 0 || c >= this.L.w || r >= this.L.h ? 0 : this.L.mark[r * this.L.w + c]; }

    // walkers also stand on woken mushroom bridges
    walkSolid(c, r) {
      if (this.solidAt(c, r)) return true;
      return this.bridgeAt.get(r * this.L.w + c)?.lit === true;
    }

    boxHits(x, y, hw, hh, walker = false) {
      const c0 = Math.floor((x - hw) / T), c1 = Math.floor((x + hw - 0.01) / T);
      const r0 = Math.floor((y - hh) / T), r1 = Math.floor((y + hh - 0.01) / T);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (walker ? this.walkSolid(c, r) : this.solidAt(c, r)) return true;
      return false;
    }

    // axis-separated move; returns which axes were blocked
    move(o, dt, hw, hh, walker = false) {
      const hit = { x: false, y: false };
      const nx = o.x + o.vx * dt;
      if (this.boxHits(nx, o.y, hw, hh, walker)) {
        hit.x = true;
        o.x = o.vx > 0 ? Math.floor((nx + hw) / T) * T - hw - 0.01 : Math.ceil((nx - hw) / T) * T + hw + 0.01;
      } else o.x = nx;
      const ny = o.y + o.vy * dt;
      if (this.boxHits(o.x, ny, hw, hh, walker)) {
        hit.y = true;
        o.y = o.vy > 0 ? Math.floor((ny + hh) / T) * T - hh - 0.01 : Math.ceil((ny - hh) / T) * T + hh + 0.01;
      } else o.y = ny;
      return hit;
    }

    gustOn() { const p = C.GUST_ON + C.GUST_OFF; return this.t % p < C.GUST_ON; }
    windAt(x, y) {
      const c = Math.floor(x / T), r = Math.floor(y / T);
      if (c < 0 || r < 0 || c >= this.L.w || r >= this.L.h) return null;
      const k = this.L.wind[r * this.L.w + c];
      return k ? WIND_DIR["<>^"[k - 1]] : null;
    }

    step(dt, it = {}) {
      this.t += dt;
      // the cave is cleared: nothing counts any more, but the world does not freeze. Pings roll out and fade, drops land
      // and Pip glides to a stop
      if (this.done) { this.stepBat(dt, {}); this.stepPings(); this.stepHazards(dt); this.stepFireflies(dt); return; }
      this.pingCD = Math.max(0, this.pingCD - dt);
      if (this.pingsLeft < this.pingsMax) {
        if ((this.recharge += dt) >= C.RECHARGE) { this.recharge = 0; this.pingsLeft++; this.events.push({ type: "recharge" }); }
      } else this.recharge = 0;
      this.stepBat(dt, it);
      if (it.ping) this.ping();
      this.stepPings();
      this.stepHazards(dt);
      this.stepFriends(dt);
      this.stepFireflies(dt);
      for (const m of this.mushrooms) {
        if (!m.lit && Math.hypot(m.x - this.bat.x, m.y - T * 0.5 - this.bat.y) < C.MUSH_R) {
          m.lit = m.seen = true;
          this.checkpoint = { x: m.x, y: m.y - T * 1.5 };
          this.pingsLeft = this.pingsMax; this.recharge = 0; // a lit mushroom rings every bell again
          this.events.push({ type: "mushroom", x: m.x, y: m.y });
        }
      }
      for (const g of this.gems) if (g.seen && !g.got && Math.hypot(g.x - this.bat.x, g.y - this.bat.y) < C.GEM_R) {
        g.got = true;
        this.events.push({ type: "gem", x: g.x, y: g.y, n: this.gems.filter((q) => q.got).length });
      }
      this.digs = this.digs.filter((d) => {
        if ((d.t -= dt) > 0) return true;
        for (const i of d.cells) this.solid[i] = 0;
        this.events.push({ type: "dug", x: d.x, y: d.y });
        return false;
      });
    }

    wake(br) { br.lit = true; this.events.push({ type: "bridge", x: br.x, y: br.y }); }

    stepBat(dt, it) {
      const b = this.bat;
      b.invuln = Math.max(0, b.invuln - dt);
      b.doused = Math.max(0, b.doused - dt);
      // Pip always flies: he hovers where he is and every control steers him through the air (no gravity).
      // it.steer: a direction {x, y} (full speed from 90 px out, slower closer) or a world point {tx, ty} to fly to
      let st = it.steer;
      if (st && st.tx !== undefined) { const dx = st.tx - b.x, dy = st.ty - b.y; st = Math.hypot(dx, dy) > 4 ? { x: dx, y: dy, near: true } : null; }
      if (st) {
        const len = Math.hypot(st.x, st.y) || 1;
        const sp = C.STEER_SPEED * Math.min(1, len / (st.near ? 60 : 90));
        b.vx = approach(b.vx, (st.x / len) * sp, C.STEER_ACC * dt);
        b.vy = approach(b.vy, (st.y / len) * sp, C.STEER_ACC * dt);
      } else {
        b.vx = approach(b.vx, 0, C.STOP * dt);
        b.vy = approach(b.vy, 0, C.STOP * dt);
      }
      const wind = this.gustOn() && this.windAt(b.x, b.y);
      if (wind) { b.vx += wind[0] * C.WIND * dt; b.vy += wind[1] * C.WIND * dt; }
      if (Math.abs(b.vx) > 20) b.face = Math.sign(b.vx);
      const vx0 = b.vx, vy0 = b.vy;
      const hit = this.move(b, dt, C.BAT_HW, C.BAT_HH);
      if ((hit.x && Math.abs(vx0) > 140) || (hit.y && vy0 < -150)) this.events.push({ type: "wall", x: b.x, y: b.y, dx: hit.x ? Math.sign(vx0) : 0, dy: hit.y ? Math.sign(vy0) : 0 });
      // corner help: blocked by just the corner of a tile while flying into a gap, Pip slides around it
      // (up to 16 px off), so he never sticks under a shaft or beside a doorway he nearly fits
      if (st && (hit.x || hit.y)) {
        const sy = st.ty !== undefined ? st.ty - b.y : st.y, sx = st.tx !== undefined ? st.tx - b.x : st.x;
        const along = hit.y && Math.abs(sy) > 2 ? "y" : hit.x && Math.abs(sx) > 2 ? "x" : null;
        if (along) {
          const dir = Math.sign(along === "y" ? sy : sx);
          for (let d = 1; d <= 16; d++) {
            const s2 = [d, -d].find((o) => along === "y" ? !this.boxHits(b.x + o, b.y + dir * 3, C.BAT_HW, C.BAT_HH) && !this.boxHits(b.x + o, b.y, C.BAT_HW, C.BAT_HH) : !this.boxHits(b.x + dir * 3, b.y + o, C.BAT_HW, C.BAT_HH) && !this.boxHits(b.x, b.y + o, C.BAT_HW, C.BAT_HH));
            if (s2 !== undefined) { const m = Math.sign(s2) * Math.min(Math.abs(s2), 180 * dt); if (along === "y") b.x += m; else b.y += m; break; }
          }
        }
      }
      if (hit.x) b.vx = 0;
      if (hit.y) b.vy = 0;
      // the straw nest is solid for Pip, but its bowl is open at the top: he can settle into it. Three boxes (the
      // left and right straw rim, the bowl's floor), each pushing him out the shortest way (up, left or right)
      const n = this.L.nest, k = n.k || 1, hw = C.NEST_HW * k, a = C.NEST_BOWL * k, top = n.y - C.NEST_H * k;
      for (const [x0, x1, y0] of [[n.x - hw, n.x - a, top], [n.x + a, n.x + hw, top], [n.x - a, n.x + a, n.y - C.NEST_FLOOR * k]]) {
        if (!(b.x + C.BAT_HW > x0 && b.x - C.BAT_HW < x1 && b.y + C.BAT_HH > y0 && b.y - C.BAT_HH < n.y)) continue;
        const up = b.y + C.BAT_HH - y0, left = b.x + C.BAT_HW - x0, right = x1 - (b.x - C.BAT_HW);
        if (up <= Math.min(left, right)) { b.y -= up + 0.01; b.vy = Math.min(0, b.vy); }
        else if (left < right) { b.x -= left + 0.01; b.vx = Math.min(0, b.vx); }
        else { b.x += right + 0.01; b.vx = Math.max(0, b.vx); }
      }
      // mushroom bridge caps (asleep or awake) are solid for Pip: he sits on top, his feet on the cap's top edge
      for (const br of this.bridges) {
        const cs = br.cells.map((i) => i % this.L.w), r = Math.floor(br.cells[0] / this.L.w);
        const x0 = Math.min(...cs) * T - T * 0.35, x1 = (Math.max(...cs) + 1) * T + T * 0.35, y0 = r * T - C.CAP_TOP - C.BAT_FEET, y1 = r * T + C.CAP_BOT;
        if (!(b.x + C.BAT_HW > x0 && b.x - C.BAT_HW < x1 && b.y + C.BAT_HH > y0 && b.y - C.BAT_HH < y1)) continue;
        const up = b.y + C.BAT_HH - y0, down = y1 - (b.y - C.BAT_HH), left = b.x + C.BAT_HW - x0, right = x1 - (b.x - C.BAT_HW), m = Math.min(up, down, left, right);
        if (m === up) { b.y -= up + 0.01; b.vy = Math.min(0, b.vy); }
        else if (m === down) { b.y += down + 0.01; b.vy = Math.max(0, b.vy); }
        else if (m === left) { b.x -= left + 0.01; b.vx = Math.min(0, b.vx); }
        else { b.x += right + 0.01; b.vx = Math.max(0, b.vx); }
      }
      const last = this.trail[this.trail.length - 1];
      if (Math.hypot(b.x - last.x, b.y - last.y) > 6) {
        this.trail.push({ x: b.x, y: b.y });
        if (this.trail.length > 600) this.trail.shift();
      }
    }

    batTouches(x0, y0, x1, y1) {
      const b = this.bat;
      return b.x + C.BAT_HW > x0 && b.x - C.BAT_HW < x1 && b.y + C.BAT_HH > y0 && b.y - C.BAT_HH < y1;
    }

    stepHazards(dt) {
      const b = this.bat;
      let hit = null; // one bump per step, after every hazard has moved (an early return froze the rest while Pip blinked)
      for (const s of this.stal) {
        if (s.state === "hang" && !this.done && Math.abs(b.x - s.x) < T * 0.9 && b.y > s.y0 && b.y - s.y0 < C.STAL_REACH * T && this.clearBelow(s, b.y)) {
          s.state = "shake"; s.timer = C.STAL_SHAKE;
          this.events.push({ type: "shake", x: s.x, y: s.y0 });
        } else if (s.state === "shake" && (s.timer -= dt) <= 0) s.state = "fall";
        else if (s.state === "fall") {
          s.vy = Math.min(s.vy + C.GRAV * dt, 900);
          s.y += s.vy * dt;
          if (this.solidAt(s.c, Math.floor((s.y + T * 0.8) / T))) {
            s.state = "gone"; s.timer = C.STAL_REGROW;
            this.events.push({ type: "crash", x: s.x, y: s.y + T * 0.8 });
          }
        } else if (s.state === "gone" && (s.timer -= dt) <= 0) Object.assign(s, { state: "hang", y: s.y0, vy: 0 });
        if (s.state !== "gone" && this.batTouches(s.x - 12, s.y + 2, s.x + 12, s.y + T * 0.8)) hit = hit || "stalactite";
      }
      for (const s of this.spiders) {
        s.y = s.top + (s.low - s.top) * (0.5 - 0.5 * Math.cos(this.t * C.SPIDER_SPEED + s.phase));
        if (this.batTouches(s.x - C.SPIDER_R, s.y - C.SPIDER_R, s.x + C.SPIDER_R, s.y + C.SPIDER_R)) hit = hit || "spider";
      }
      this.L.drips.forEach((d, i) => {
        if (this.t >= this.dripNext[i]) { this.dripNext[i] += C.DRIP_EVERY; this.drops.push({ x: d.x, y: d.y0 + C.DRIP_TIP, vy: 0 }); }
      });
      this.drops = this.drops.filter((d) => {
        d.vy = Math.min(d.vy + C.GRAV * dt, 700);
        d.y += d.vy * dt;
        if (this.batTouches(d.x - 4, d.y - 6, d.x + 4, d.y + 6)) { this.douse(); return false; }
        if (this.solidAt(Math.floor(d.x / T), Math.floor(d.y / T))) { this.events.push({ type: "splash", x: d.x, y: d.y }); return false; }
        return true;
      });
      for (const f of this.fireflies) {
        if (!f.follow && Math.hypot(f.x - b.x, f.y - b.y) < 45) { f.follow = true; this.events.push({ type: "firefly", x: f.x, y: f.y }); }
      }
      if (hit) this.bump(hit);
    }

    clearBelow(s, y) {
      for (let r = s.r + 1; r * T < y; r++) if (this.solidAt(s.c, r)) return false;
      return true;
    }

    // a drop on Pip's head puts the light out early: active pings fade fast and his own glow dims
    douse() {
      if (this.done) return;
      this.bat.doused = C.DOUSE;
      const end = C.PING_GROW + C.PING_FADE;
      for (const p of this.pings) p.t0 = Math.min(p.t0, this.t - end + 0.25);
      this.events.push({ type: "douse", x: this.bat.x, y: this.bat.y });
    }

    bump(why) {
      const b = this.bat;
      if (b.invuln > 0 || this.done) return;
      this.bumps++;
      const line = this.line();
      const lost = line[line.length - 1];
      const from = lost && { x: lost.x, y: lost.y };
      if (lost) { lost.state = "lost"; lost.x = lost.ox; lost.y = lost.oy; lost.vx = lost.vy = 0; }
      this.events.push({ type: "bump", why, x: b.x, y: b.y, friend: lost?.id, fx: from?.x, fy: from?.y });
      Object.assign(b, { x: this.checkpoint.x, y: this.checkpoint.y, vx: 0, vy: 0, invuln: C.INVULN });
      this.trail = [{ x: b.x, y: b.y }];
    }

    line() { return this.friends.filter((f) => f.state === "line").sort((a, b) => a.joined - b.joined); }

    ping() {
      if (this.pingCD > 0) return false;
      this.pingCD = C.PING_CD;
      if (this.pingsLeft <= 0) { this.events.push({ type: "empty", wait: C.RECHARGE - this.recharge }); return false; }
      this.pingsLeft--;
      this.pingsUsed++;
      this.pings.push({ x: this.bat.x, y: this.bat.y, t0: this.t });
      this.events.push({ type: "ping", x: this.bat.x, y: this.bat.y });
      return true;
    }

    pingRadius(p) {
      const k = Math.min(1, (this.t - p.t0) / C.PING_GROW);
      return C.PING_R * (1 - (1 - k) ** 3);
    }

    stepPings() {
      const { w } = this.L;
      this.pings = this.pings.filter((p) => this.t - p.t0 < C.PING_GROW + C.PING_FADE);
      for (const p of this.pings) {
        if (this.t - p.t0 > C.PING_GROW + 0.05) continue;
        const r = this.pingRadius(p), near = (x, y) => Math.hypot(x - p.x, y - p.y) < r;
        const c0 = Math.max(0, Math.floor((p.x - r) / T)), c1 = Math.min(w - 1, Math.floor((p.x + r) / T));
        const r0 = Math.max(0, Math.floor((p.y - r) / T)), r1 = Math.min(this.L.h - 1, Math.floor((p.y + r) / T));
        for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
          if (near((cc + 0.5) * T, (rr + 0.5) * T)) this.revealUntil[rr * w + cc] = this.t + C.REVEAL_HOLD;
        }
        for (const f of this.friends) {
          if (!f.found && near(f.x, f.y)) { f.found = true; this.events.push({ type: "found", id: f.id, x: f.x, y: f.y }); this.hook(f, "onFound"); }
        }
        for (const s of this.spiders) {
          if (!s.seen && near(s.x, s.y)) { s.seen = true; this.events.push({ type: "spider", x: s.x, y: s.y }); }
        }
        for (const m of this.mushrooms) if (near(m.x, m.y)) m.seen = true;
        for (const br of this.bridges) if (!br.lit && near(br.x, br.y)) this.wake(br);
        for (const g of this.gems) if (!g.seen && near(g.x, g.y)) { g.seen = true; this.events.push({ type: "gemseen", x: g.x, y: g.y }); }
        for (const s of this.secrets) if (!s.found && s.cells.some((i) => near((i % w + 0.5) * T, (Math.floor(i / w) + 0.5) * T))) {
          s.found = true; this.events.push({ type: "secret", x: s.x, y: s.y });
        }
      }
    }

    // 0..1: how visible the after-image of tile i still is
    reveal(i) { return Math.max(0, Math.min(1, this.revealUntil[i] - this.t)); }

    // the point on Pip's trail k+1 gaps behind him
    trailPoint(k) {
      const want = C.GAP * (k + 1);
      let prev = this.trail[this.trail.length - 1], d = Math.hypot(this.bat.x - prev.x, this.bat.y - prev.y);
      for (let i = this.trail.length - 2; i >= 0; i--) {
        d += Math.hypot(prev.x - this.trail[i].x, prev.y - this.trail[i].y);
        prev = this.trail[i];
        if (d >= want) return prev;
      }
      return prev;
    }

    stepFriends(dt) {
      const b = this.bat, nest = this.L.nest;
      // with Pip this close to the nest (5 tiles, the nest in full view) the line heads into it on its own
      const atNest = Math.hypot(b.x - nest.x, b.y - nest.y) < C.NEST_CALL;
      for (const f of this.friends) {
        const d = Math.hypot(f.x - b.x, f.y - b.y);
        // a friend Pip has not pinged stays hidden in the dark: it only sniffles (a hint to ping, so not while a ping is out)
        if (f.state === "lost" && !f.found && d < C.SNIFF_R && !this.pings.length && this.t - (this.sniffAt[f.id] ?? -9) > 3) {
          this.sniffAt[f.id] = this.t;
          this.events.push({ type: "sniff", id: f.id, x: f.x, y: f.y });
        }
        if (f.state === "lost" && f.found && d < C.JOIN) {
          f.state = "line";
          f.joined = this.t;
          this.events.push({ type: "join", id: f.id, x: f.x, y: f.y });
          this.hook(f, "onJoin");
        }
      }
      let prev = null;
      this.line().forEach((f, k) => {
        const tp = atNest ? { x: nest.x, y: nest.y - T * 0.6 } : this.trailPoint(k);
        if (SB.KINDS[f.kind].move === "fly") this.fly(f, tp, dt);
        else {
          // walkers keep a little space from the walker ahead of them instead of piling onto one spot
          let tx = this.dirtAhead(f, tp.x);
          if (prev && Math.abs(prev.y - f.y) < T && Math.abs(tx - prev.x) < C.SPACE) tx = prev.x + (f.x < prev.x ? -C.SPACE : C.SPACE);
          this.walk(f, this.dropToward(f, tx, tp.y), dt);
          prev = f;
        }
        this.hook(f, "onStep", dt);
        // (home once it reaches the nest's straw: from there it hops into the bowl)
        const reach = T * 2.1 * Math.max(1, nest.k || 1);
        const home = SB.KINDS[f.kind].move === "fly"
          ? Math.hypot(f.x - nest.x, f.y - nest.y) < reach
          : Math.abs(f.x - nest.x) < reach && Math.abs(f.y + C.F_HH - nest.y) < T * 1.5;
        if (home) {
          f.state = "home";
          this.events.push({ type: "home", id: f.id, x: f.x, y: f.y });
          this.hook(f, "onHome");
        }
      });
      if (!this.done && this.friends.every((f) => f.state === "home")) {
        this.done = true;
        // stars: everyone home, every gem found (gems only show up in a ping), no bumps
        this.stars = 1 + (this.gems.every((g) => g.got) ? 1 : 0) + (this.bumps === 0 ? 1 : 0);
        this.events.push({ type: "clear", stars: this.stars });
      }
    }

    // walker on the cave floor: walks toward tx, hops a 1-tile step, waits at taller walls.
    // Abilities: Moley digs soft dirt, Ribbit hops gaps, Tiny climbs web strands, Shelly crosses wet puddles.
    // f.wait names what a walker is waiting at ("wall", "gap", "wet") so the HUD and the pilot can tell.
    walk(f, tx, dt) {
      const ab = SB.KINDS[f.kind].ability, dx = tx - f.x, dir = Math.abs(dx) > 8 ? Math.sign(dx) : 0;
      const feet = Math.floor((f.y + C.F_HH - 1) / T), col = Math.floor(f.x / T);
      const ahead = Math.floor((f.x + dir * (C.F_HW + 4)) / T);
      f.wait = null;
      f.vx = dir * C.WALK * Math.min(1, Math.abs(dx) / 60);
      if (f.hopping) f.vx = f.hopDir * C.WALK;
      if (dir && f.grounded && !f.hopping && ahead !== col) {
        const below = this.markAt(ahead, feet + 1), gap = (below === SB.MARK.GAP || below === SB.MARK.BRIDGE) && !this.walkSolid(ahead, feet + 1);
        const wet = this.markAt(ahead, feet) === SB.MARK.WET || this.markAt(ahead, feet + 1) === SB.MARK.WET;
        if (gap && ab === "hop") { f.vy = -C.HOP; f.hopping = true; f.hopDir = dir; f.vx = dir * C.WALK; this.events.push({ type: "hop", id: f.id, x: f.x, y: f.y }); }
        else if (gap) { f.vx = 0; f.wait = "gap"; }
        // Tiny's web pit: only she climbs out of one, so the others stop at its edge instead of falling in for good
        else if (ab !== "climb" && this.webPit(ahead, feet + 1, dir)) { f.vx = 0; f.wait = "gap"; }
        else if (wet && ab !== "wet") { f.vx = 0; f.wait = "wet"; }
      }
      const climbing = ab === "climb" && dir && this.markAt(col, feet) === SB.MARK.WEB && this.solidAt(ahead, feet);
      if (climbing) f.vy = -C.CLIMB;
      else f.vy = Math.min(f.vy + C.GRAV * dt, C.MAXFALL);
      const hit = this.move(f, dt, C.F_HW, C.F_HH, true);
      f.stuck = false;
      f.climbing = climbing;
      if (hit.y) {
        f.grounded = f.vy > 0;
        if (f.grounded) f.hopping = false;
        f.vy = 0;
      } else f.grounded = climbing;
      if (hit.x && f.grounded && !climbing) {
        const c = Math.floor((f.x + dir * (C.F_HW + 2)) / T);
        if (ab === "dig" && (this.solid[feet * this.L.w + c] === 2 || this.solid[(feet - 1) * this.L.w + c] === 2)) this.dig(f, c, feet);
        else if (!this.solidAt(c, feet - 1) && !this.solidAt(c, feet - 2) && !this.solidAt(Math.floor(f.x / T), feet - 2)) f.vy = -C.HOP;
        else { f.stuck = true; f.wait = "wall"; }
      }
    }

    // a hole in the floor (row r, from column c on in direction dir) with a web strand in it
    webPit(c, r, dir) {
      for (let k = 0; k < 8 && !this.walkSolid(c, r); k++, c += dir) if (this.markAt(c, r) === SB.MARK.WEB) return true;
      return false;
    }

    // Moley walks up to soft dirt that Pip is near (2 tiles) and digs it, also while he waits in front of it: the line
    // keeps a gap behind him, so she used to stand there doing nothing until he flew past the wall
    dirtAhead(f, tx) {
      if (SB.KINDS[f.kind].ability !== "dig") return tx;
      const b = this.bat, feet = Math.floor((f.y + C.F_HH - 1) / T), col = Math.floor(f.x / T);
      if (Math.abs((feet + 0.5) * T - b.y) > 4 * T) return tx;
      for (const dir of [1, -1]) {
        let c = col;
        while (Math.abs(c - col) < 6 && !this.solidAt(c, feet)) c += dir;
        const x = (c + 0.5) * T;
        if (this.solid[feet * this.L.w + c] === 2 && Math.abs(x - b.x) < 2.5 * T) return x + dir * T;
      }
      return tx;
    }

    // Pip is far below a walker that stands right over him: the walker heads for the nearest ledge edge
    // (within 4 tiles) and drops off it, instead of waiting on the ledge forever
    dropToward(f, tx, ty) {
      if (ty < f.y + 1.5 * T || Math.abs(tx - f.x) > 1.5 * T) return tx;
      const feet = Math.floor((f.y + C.F_HH - 1) / T), col = Math.floor(f.x / T);
      for (let d = 1; d <= 4; d++) for (const s of [Math.sign(tx - f.x) || 1, -(Math.sign(tx - f.x) || 1)]) {
        const c = col + s * d;
        let open = true;
        for (let k = 1; k <= d && open; k++) if (this.walkSolid(col + s * k, feet)) open = false;
        if (open && !this.walkSolid(c, feet + 1) && !this.markAt(c, feet + 1)) return (c + 0.5) * T + s * C.F_HW;
      }
      return tx;
    }

    // Moley clears the soft dirt in front of her (feet row and the row above) after a short dig
    dig(f, c, feet) {
      const cells = [feet, feet - 1].map((r) => r * this.L.w + c).filter((i) => this.solid[i] === 2 && !this.digs.some((d) => d.cells.includes(i)));
      if (!cells.length) return;
      this.digs.push({ cells, t: C.DIG, x: (c + 0.5) * T, y: feet * T });
      this.events.push({ type: "dig", id: f.id, x: (c + 0.5) * T, y: (feet + 0.5) * T });
    }

    // flyer: glides after its trail point (slower as it gets close), no gravity. FLY is its top speed on the screen; more
    // than 600 px away (after a bump took Pip back to a mushroom) it is out of sight and catches up faster
    fly(f, p, dt) {
      const dx = p.x - f.x, dy = p.y - f.y, d = Math.hypot(dx, dy) || 1, k = Math.min(4, (C.FLY + 4 * Math.max(0, d - 600)) / d);
      f.vx = dx * k; f.vy = dy * k;
      f.x += dx * k * dt;
      f.y += dy * k * dt;
    }

    stepFireflies(dt) {
      let k = 0;
      for (const f of this.fireflies) {
        if (!f.follow) { f.x = f.hx + Math.sin(this.t * 2 + f.hx) * 6; f.y = f.hy + Math.cos(this.t * 2.6 + f.hy) * 5; continue; }
        const a = this.t * 2.2 + k * 2.1, tx = this.bat.x + Math.cos(a) * 34, ty = this.bat.y - 10 + Math.sin(a) * 22;
        f.x += (tx - f.x) * Math.min(1, dt * 5);
        f.y += (ty - f.y) * Math.min(1, dt * 5);
        k++;
      }
    }

    // light sources for the darkness layer: {x, y, r, a}
    lights() {
      const out = [], b = this.bat, dim = b.doused > 0 ? 0.25 : 1;
      for (const p of this.pings) {
        const age = this.t - p.t0;
        out.push({ x: p.x, y: p.y, r: this.pingRadius(p), a: age < C.PING_GROW ? 1 : Math.max(0, 1 - (age - C.PING_GROW) / C.PING_FADE) });
      }
      out.push({ x: this.L.nest.x, y: this.L.nest.y - T * 0.4, r: 150 * Math.max(1, this.L.nest.k || 1), a: 0.85 });
      for (const m of this.mushrooms) if (m.lit) out.push({ x: m.x, y: m.y - T * 0.4, r: 140, a: 0.8 });
      for (const g of this.gems) if (g.seen && !g.got) out.push({ x: g.x, y: g.y, r: 46, a: 0.6 });
      for (const f of this.friends) if (f.found && f.state !== "home") out.push({ x: f.x, y: f.y, r: SB.KINDS[f.kind].ability === "light" ? 95 : 55, a: SB.KINDS[f.kind].ability === "light" ? 0.7 : 0.45 });
      for (const f of this.fireflies) if (!f.follow) out.push({ x: f.x, y: f.y, r: 34, a: 0.5 });
      const flies = this.fireflies.filter((f) => f.follow).length;
      const moth = this.friends.some((f) => f.state === "line" && SB.KINDS[f.kind].ability === "light");
      out.push({ x: b.x, y: b.y, r: C.PIP_LIGHT + flies * C.FIREFLY_LIGHT + (moth ? C.MOTH_LIGHT : 0), a: Math.min(0.85, 0.55 + flies * 0.1 + (moth ? 0.15 : 0)) * dim });
      return out;
    }
  }

  SB.parseLevel = parse;
  SB.World = World;
})(typeof window !== "undefined" ? window : globalThis);
