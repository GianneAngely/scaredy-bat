// Scaredy Bat simulation: pure JS, no Phaser, so it runs in Node tests too.
// World units are pixels; one tile is C.T px. step(dt, intent) advances a fixed step and appends to this.events.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  const C = SB.C = {
    T: 48,
    GRAV: 950, FLAP: 330, MAXFALL: 420, DIVE: 1.8,
    HOVER_G: 0.22, HOVER_MAX: 0.9, HOVER_FALL: 70,
    KB_SPEED: 230, KB_ACC: 900, DRIFT: 125, STEER_SPEED: 250, STEER_ACC: 800, SINK: 60,
    PING_R: 340, PING_GROW: 0.3, PING_FADE: 1.5, REVEAL_HOLD: 3,
    BAT_HW: 13, BAT_HH: 10, F_HW: 13, F_HH: 13,
    WALK: 165, HOP: 390, GAP: 64, JOIN: 110,
    NEST_R: 80, MUSH_R: 75, INVULN: 1.2,
  };
  const T = C.T;
  const approach = (v, to, d) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));

  function parse(def) {
    const rows = def.map, h = rows.length, w = rows[0].length;
    const L = { w, h, solid: new Uint8Array(w * h), hazards: [], friends: [], mushrooms: [], edges: [], start: null, nest: null };
    rows.forEach((row, r) => {
      if (row.length !== w) throw new Error(`level ${def.name}: row ${r} has ${row.length} cols, want ${w}`);
      [...row].forEach((ch, c) => {
        const x = (c + 0.5) * T, y = (r + 0.5) * T;
        if (ch === "#") L.solid[r * w + c] = 1;
        else if (ch === "P") L.start = { x, y };
        else if (ch === "N") L.nest = { x, y: (r + 1) * T };
        else if (ch === "M") L.mushrooms.push({ x, y: (r + 1) * T });
        else if (ch === "v") L.hazards.push({ c, r, x, y: r * T, kind: "stalactite" });
        else if (ch >= "1" && ch <= "5") L.friends.push({ id: ch, name: def.friends?.[ch] ?? `Friend ${ch}`, x, y: (r + 1) * T - C.F_HH });
      });
    });
    // rock tiles touching air: these keep a faint outline after a ping
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      if (!L.solid[r * w + c]) continue;
      const air = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => {
        const cc = c + dc, rr = r + dr;
        return cc >= 0 && rr >= 0 && cc < w && rr < h && !L.solid[rr * w + cc];
      });
      if (air) L.edges.push(r * w + c);
    }
    if (!L.start || !L.nest) throw new Error(`level ${def.name}: needs P and N`);
    return L;
  }

  class World {
    constructor(def) {
      this.def = def;
      this.L = parse(def);
      this.t = 0;
      this.events = [];
      this.pingsLeft = def.pings;
      this.pingsUsed = 0;
      this.bumps = 0;
      this.pings = [];
      this.revealUntil = new Float32Array(this.L.w * this.L.h);
      this.bat = { x: this.L.start.x, y: this.L.start.y, vx: 0, vy: 0, face: 1, hoverT: 0, invuln: 0 };
      this.checkpoint = { x: this.L.start.x, y: this.L.start.y };
      this.friends = this.L.friends.map((f) => ({ ...f, ox: f.x, oy: f.y, vx: 0, vy: 0, state: "lost", found: false, grounded: false, stuck: false }));
      this.mushrooms = this.L.mushrooms.map((m) => ({ ...m, lit: false, seen: false }));
      this.trail = [{ x: this.bat.x, y: this.bat.y }];
      this.done = false;
      this.stars = 0;
    }

    solidAt(c, r) {
      if (c < 0 || r < 0 || c >= this.L.w || r >= this.L.h) return true;
      return this.L.solid[r * this.L.w + c] === 1;
    }

    boxHits(x, y, hw, hh) {
      const c0 = Math.floor((x - hw) / T), c1 = Math.floor((x + hw - 0.01) / T);
      const r0 = Math.floor((y - hh) / T), r1 = Math.floor((y + hh - 0.01) / T);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.solidAt(c, r)) return true;
      return false;
    }

    // axis-separated move; returns which axes were blocked
    move(o, dt, hw, hh) {
      const hit = { x: false, y: false };
      const nx = o.x + o.vx * dt;
      if (this.boxHits(nx, o.y, hw, hh)) {
        hit.x = true;
        o.x = o.vx > 0 ? Math.floor((nx + hw) / T) * T - hw - 0.01 : Math.ceil((nx - hw) / T) * T + hw + 0.01;
      } else o.x = nx;
      const ny = o.y + o.vy * dt;
      if (this.boxHits(o.x, ny, hw, hh)) {
        hit.y = true;
        o.y = o.vy > 0 ? Math.floor((ny + hh) / T) * T - hh - 0.01 : Math.ceil((ny - hh) / T) * T + hh + 0.01;
      } else o.y = ny;
      return hit;
    }

    step(dt, it = {}) {
      if (this.done) return;
      this.t += dt;
      this.stepBat(dt, it);
      if (it.ping) this.ping();
      this.stepPings();
      this.stepFriends(dt);
      for (const m of this.mushrooms) {
        if (!m.lit && Math.hypot(m.x - this.bat.x, m.y - T * 0.5 - this.bat.y) < C.MUSH_R) {
          m.lit = m.seen = true;
          this.checkpoint = { x: m.x, y: m.y - T * 1.5 };
          this.events.push({ type: "mushroom", x: m.x, y: m.y });
        }
      }
    }

    stepBat(dt, it) {
      const b = this.bat;
      b.invuln = Math.max(0, b.invuln - dt);
      const mode = it.mode || "flap";
      if (mode === "steer") {
        if (it.steer) {
          const len = Math.hypot(it.steer.x, it.steer.y) || 1;
          const sp = C.STEER_SPEED * Math.min(1, len / 90);
          b.vx = approach(b.vx, (it.steer.x / len) * sp, C.STEER_ACC * dt);
          b.vy = approach(b.vy, (it.steer.y / len) * sp, C.STEER_ACC * dt);
        } else {
          b.vx = approach(b.vx, 0, 300 * dt);
          b.vy = approach(b.vy, C.SINK, 400 * dt);
        }
      } else {
        if (it.flap) {
          b.vy = -C.FLAP;
          b.hoverT = 0;
          this.events.push({ type: "flap" });
        }
        const hover = it.hold && b.hoverT < C.HOVER_MAX && b.vy > -60;
        if (hover) b.hoverT += dt;
        const g = C.GRAV * (hover ? C.HOVER_G : it.my > 0 ? C.DIVE : 1);
        b.vy = Math.min(b.vy + g * dt, hover ? C.HOVER_FALL : C.MAXFALL * (it.my > 0 ? 1.3 : 1));
        const target = mode === "drift" ? b.face * C.DRIFT : (it.mx || 0) * C.KB_SPEED;
        b.vx = approach(b.vx, target, C.KB_ACC * dt);
      }
      if (Math.abs(b.vx) > 20) b.face = Math.sign(b.vx);
      const hit = this.move(b, dt, C.BAT_HW, C.BAT_HH);
      if (hit.x) {
        if (mode === "drift") b.face = -b.face;
        b.vx = 0;
      }
      if (hit.y) b.vy = 0;
      const last = this.trail[this.trail.length - 1];
      if (Math.hypot(b.x - last.x, b.y - last.y) > 6) {
        this.trail.push({ x: b.x, y: b.y });
        if (this.trail.length > 400) this.trail.shift();
      }
      if (b.invuln <= 0) for (const h of this.L.hazards) {
        if (Math.abs(b.x - h.x) < C.BAT_HW + 12 && b.y + C.BAT_HH > h.y + 2 && b.y - C.BAT_HH < h.y + T * 0.8) { this.bump(h); break; }
      }
    }

    bump(h) {
      this.bumps++;
      const b = this.bat;
      const line = this.line();
      const lost = line[line.length - 1];
      if (lost) { lost.state = "lost"; lost.x = lost.ox; lost.y = lost.oy; lost.vx = lost.vy = 0; }
      this.events.push({ type: "bump", x: b.x, y: b.y, friend: lost?.id });
      Object.assign(b, { x: this.checkpoint.x, y: this.checkpoint.y, vx: 0, vy: 0, invuln: C.INVULN });
      this.trail = [{ x: b.x, y: b.y }];
    }

    line() { return this.friends.filter((f) => f.state === "line").sort((a, b) => a.joined - b.joined); }

    ping() {
      if (this.pingsLeft <= 0) { this.events.push({ type: "empty" }); return false; }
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
        const r = this.pingRadius(p);
        const c0 = Math.max(0, Math.floor((p.x - r) / T)), c1 = Math.min(w - 1, Math.floor((p.x + r) / T));
        const r0 = Math.max(0, Math.floor((p.y - r) / T)), r1 = Math.min(this.L.h - 1, Math.floor((p.y + r) / T));
        for (let rr = r0; rr <= r1; rr++) for (let cc = c0; cc <= c1; cc++) {
          if (Math.hypot((cc + 0.5) * T - p.x, (rr + 0.5) * T - p.y) < r) this.revealUntil[rr * w + cc] = this.t + C.REVEAL_HOLD;
        }
        for (const f of this.friends) {
          if (!f.found && Math.hypot(f.x - p.x, f.y - p.y) < r) { f.found = true; this.events.push({ type: "found", id: f.id, x: f.x, y: f.y }); }
        }
        for (const m of this.mushrooms) if (Math.hypot(m.x - p.x, m.y - p.y) < r) m.seen = true;
      }
    }

    // 0..1: how visible the after-image of tile i still is
    reveal(i) { return Math.max(0, Math.min(1, this.revealUntil[i] - this.t)); }

    // target x for the friend at place k in the line: a point on Pip's trail k+1 gaps back
    trailX(k) {
      const want = C.GAP * (k + 1);
      let d = Math.abs(this.bat.x - this.trail[this.trail.length - 1].x), prev = this.trail[this.trail.length - 1];
      for (let i = this.trail.length - 2; i >= 0; i--) {
        d += Math.hypot(prev.x - this.trail[i].x, prev.y - this.trail[i].y);
        prev = this.trail[i];
        if (d >= want) return prev.x;
      }
      return prev.x;
    }

    stepFriends(dt) {
      const b = this.bat, nest = this.L.nest;
      const atNest = Math.hypot(b.x - nest.x, b.y - nest.y) < C.NEST_R * 2;
      for (const f of this.friends) {
        if (f.state === "lost" && (f.found || Math.hypot(f.x - b.x, f.y - b.y) < 50) && Math.hypot(f.x - b.x, f.y - b.y) < C.JOIN) {
          if (!f.found) { f.found = true; this.events.push({ type: "found", id: f.id, x: f.x, y: f.y }); }
          f.state = "line";
          f.joined = this.t;
          this.events.push({ type: "join", id: f.id, x: f.x, y: f.y });
        }
      }
      this.line().forEach((f, k) => {
        const tx = atNest ? nest.x : this.trailX(k);
        this.walk(f, tx, dt);
        if (Math.abs(f.x - nest.x) < T * 1.2 && Math.abs(f.y + C.F_HH - nest.y) < T * 1.5) {
          f.state = "home";
          this.events.push({ type: "home", id: f.id, x: f.x, y: f.y });
        }
      });
      if (!this.done && this.friends.every((f) => f.state === "home")) {
        this.done = true;
        this.stars = 1 + (this.pingsUsed <= this.def.target ? 1 + (this.bumps === 0 ? 1 : 0) : 0);
        this.events.push({ type: "clear", stars: this.stars });
      }
    }

    // walker on the cave floor: walks toward tx, hops a 1-tile step, waits at taller walls
    walk(f, tx, dt) {
      const dx = tx - f.x;
      f.vx = Math.abs(dx) > 8 ? Math.sign(dx) * C.WALK * Math.min(1, Math.abs(dx) / 60) : 0;
      f.vy = Math.min(f.vy + C.GRAV * dt, C.MAXFALL);
      const hit = this.move(f, dt, C.F_HW, C.F_HH);
      f.stuck = false;
      if (hit.y) {
        f.grounded = f.vy > 0;
        f.vy = 0;
      } else f.grounded = false;
      if (hit.x && f.grounded) {
        const dir = Math.sign(f.vx), c = Math.floor((f.x + dir * (C.F_HW + 2)) / T), feet = Math.floor((f.y + C.F_HH - 1) / T);
        if (!this.solidAt(c, feet - 1) && !this.solidAt(c, feet - 2) && !this.solidAt(Math.floor(f.x / T), feet - 2)) f.vy = -C.HOP;
        else f.stuck = true;
      }
    }

    // light sources for the darkness layer: {x, y, r, a}
    lights() {
      const out = [];
      for (const p of this.pings) {
        const age = this.t - p.t0;
        out.push({ x: p.x, y: p.y, r: this.pingRadius(p), a: age < C.PING_GROW ? 1 : Math.max(0, 1 - (age - C.PING_GROW) / C.PING_FADE) });
      }
      out.push({ x: this.L.nest.x, y: this.L.nest.y - T * 0.4, r: 150, a: 0.85 });
      for (const m of this.mushrooms) if (m.lit) out.push({ x: m.x, y: m.y - T * 0.4, r: 140, a: 0.8 });
      for (const f of this.friends) if (f.found && f.state !== "home") out.push({ x: f.x, y: f.y, r: 55, a: 0.45 });
      out.push({ x: this.bat.x, y: this.bat.y, r: 90, a: 0.55 });
      return out;
    }
  }

  SB.parseLevel = parse;
  SB.World = World;
})(typeof window !== "undefined" ? window : globalThis);
