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
    STAL_SHAKE: 0.55, STAL_REACH: 7, STAL_REGROW: 7,
    SPIDER_R: 16, SPIDER_SPEED: 1.5,
    DRIP_EVERY: 2.4, DOUSE: 2.5,
    WIND: 520, GUST_ON: 2.2, GUST_OFF: 1.4,
    FIREFLY_LIGHT: 45,
  };
  const T = C.T;
  const approach = (v, to, d) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));
  const WIND_DIR = { "<": [-1, 0], ">": [1, 0], "^": [0, -1] };

  // Friend kinds. move: "walk" follows Pip along the cave floor, "fly" follows him in the air.
  // hooks: per-kind special abilities go here (onFound, onJoin, onStep, onHome); none yet, waiting on Angel.
  SB.KINDS = {
    moley: { name: "Moley", move: "walk", gait: "walk", hooks: {} },
    ribbit: { name: "Ribbit", move: "walk", gait: "hop", hooks: {} },
    tiny: { name: "Tiny", move: "walk", gait: "crawl", hooks: {} },
    shelly: { name: "Shelly", move: "walk", gait: "slide", hooks: {} },
    dusty: { name: "Dusty", move: "fly", gait: "fly", hooks: {} },
  };

  // Map legend: # rock, . air, P start, N nest, 1-5 friend (kind from def.friends), M glow mushroom,
  // v stalactite (falls when Pip passes under), s spider (lowest point of its thread), d drip, f firefly,
  // < > ^ wind (gusts push that way). Short rows are padded with rock.
  function parse(def) {
    const h = def.map.length, w = Math.max(...def.map.map((r) => r.length));
    const rows = def.map.map((r) => r.padEnd(w, "#"));
    const L = { w, h, solid: new Uint8Array(w * h), wind: new Int8Array(w * h), stal: [], spiders: [], drips: [], fireflies: [], friends: [], mushrooms: [], edges: [], start: null, nest: null };
    const solidCh = (c, r) => r < 0 || r >= h || c < 0 || c >= w || rows[r][c] === "#";
    rows.forEach((row, r) => {
      [...row].forEach((ch, c) => {
        const x = (c + 0.5) * T, y = (r + 0.5) * T;
        if (ch === "#") L.solid[r * w + c] = 1;
        else if (ch === "P") L.start = { x, y };
        else if (ch === "N") L.nest = { x, y: (r + 1) * T };
        else if (ch === "M") L.mushrooms.push({ x, y: (r + 1) * T });
        else if (ch === "v") L.stal.push({ c, r, x, y0: r * T });
        else if (ch === "s") {
          let top = r;
          while (top > 0 && !solidCh(c, top - 1)) top--;
          L.spiders.push({ c, r, x, top: top * T + 6, low: y, phase: (c * 1.7 + r) % 6.28 });
        } else if (ch === "d") L.drips.push({ c, r, x: x + 6, y0: r * T + 4, phase: (c * 0.37) % C.DRIP_EVERY });
        else if (ch === "f") L.fireflies.push({ x, y });
        else if (WIND_DIR[ch]) L.wind[r * w + c] = "<>^".indexOf(ch) + 1;
        else if (ch >= "1" && ch <= "5") {
          const kind = def.friends?.[ch] ?? "moley";
          if (!SB.KINDS[kind]) throw new Error(`level ${def.name}: unknown friend kind ${kind}`);
          const fly = SB.KINDS[kind].move === "fly";
          L.friends.push({ id: ch, kind, name: SB.KINDS[kind].name, x, y: fly ? y : (r + 1) * T - C.F_HH });
        }
      });
    });
    // rock tiles touching air: these keep a faint outline after a ping
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
      if (!L.solid[r * w + c]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => !solidCh(c + dc, r + dr) && c + dc >= 0 && c + dc < w && r + dr >= 0 && r + dr < h)) L.edges.push(r * w + c);
    }
    if (!L.start || !L.nest) throw new Error(`level ${def.name}: needs P and N`);
    if (!L.friends.length) throw new Error(`level ${def.name}: needs a friend`);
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
      this.bat = { x: this.L.start.x, y: this.L.start.y, vx: 0, vy: 0, face: 1, hoverT: 0, invuln: 0, doused: 0 };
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

    gustOn() { const p = C.GUST_ON + C.GUST_OFF; return this.t % p < C.GUST_ON; }
    windAt(x, y) {
      const c = Math.floor(x / T), r = Math.floor(y / T);
      if (c < 0 || r < 0 || c >= this.L.w || r >= this.L.h) return null;
      const k = this.L.wind[r * this.L.w + c];
      return k ? WIND_DIR["<>^"[k - 1]] : null;
    }

    step(dt, it = {}) {
      if (this.done) return;
      this.t += dt;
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
          this.events.push({ type: "mushroom", x: m.x, y: m.y });
        }
      }
    }

    stepBat(dt, it) {
      const b = this.bat;
      b.invuln = Math.max(0, b.invuln - dt);
      b.doused = Math.max(0, b.doused - dt);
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
      const wind = this.gustOn() && this.windAt(b.x, b.y);
      if (wind) { b.vx += wind[0] * C.WIND * dt; b.vy += wind[1] * C.WIND * dt; }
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
        if (this.trail.length > 600) this.trail.shift();
      }
    }

    batTouches(x0, y0, x1, y1) {
      const b = this.bat;
      return b.x + C.BAT_HW > x0 && b.x - C.BAT_HW < x1 && b.y + C.BAT_HH > y0 && b.y - C.BAT_HH < y1;
    }

    stepHazards(dt) {
      const b = this.bat;
      for (const s of this.stal) {
        if (s.state === "hang" && Math.abs(b.x - s.x) < T * 0.9 && b.y > s.y0 && b.y - s.y0 < C.STAL_REACH * T && this.clearBelow(s, b.y)) {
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
        if (s.state !== "gone" && this.batTouches(s.x - 12, s.y + 2, s.x + 12, s.y + T * 0.8)) return this.bump("stalactite");
      }
      for (const s of this.spiders) {
        s.y = s.top + (s.low - s.top) * (0.5 - 0.5 * Math.cos(this.t * C.SPIDER_SPEED + s.phase));
        if (this.batTouches(s.x - C.SPIDER_R, s.y - C.SPIDER_R, s.x + C.SPIDER_R, s.y + C.SPIDER_R)) return this.bump("spider");
      }
      this.L.drips.forEach((d, i) => {
        if (this.t >= this.dripNext[i]) { this.dripNext[i] += C.DRIP_EVERY; this.drops.push({ x: d.x, y: d.y0, vy: 0 }); }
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
    }

    clearBelow(s, y) {
      for (let r = s.r + 1; r * T < y; r++) if (this.solidAt(s.c, r)) return false;
      return true;
    }

    // a drop on Pip's head puts the light out early: active pings fade fast and his own glow dims
    douse() {
      this.bat.doused = C.DOUSE;
      const end = C.PING_GROW + C.PING_FADE;
      for (const p of this.pings) p.t0 = Math.min(p.t0, this.t - end + 0.25);
      this.events.push({ type: "douse", x: this.bat.x, y: this.bat.y });
    }

    bump(why) {
      const b = this.bat;
      if (b.invuln > 0) return;
      this.bumps++;
      const line = this.line();
      const lost = line[line.length - 1];
      if (lost) { lost.state = "lost"; lost.x = lost.ox; lost.y = lost.oy; lost.vx = lost.vy = 0; }
      this.events.push({ type: "bump", why, x: b.x, y: b.y, friend: lost?.id });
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
      const atNest = Math.hypot(b.x - nest.x, b.y - nest.y) < C.NEST_R * 2;
      for (const f of this.friends) {
        if (f.state === "lost" && (f.found || Math.hypot(f.x - b.x, f.y - b.y) < 50) && Math.hypot(f.x - b.x, f.y - b.y) < C.JOIN) {
          if (!f.found) { f.found = true; this.events.push({ type: "found", id: f.id, x: f.x, y: f.y }); this.hook(f, "onFound"); }
          f.state = "line";
          f.joined = this.t;
          this.events.push({ type: "join", id: f.id, x: f.x, y: f.y });
          this.hook(f, "onJoin");
        }
      }
      this.line().forEach((f, k) => {
        const tp = atNest ? { x: nest.x, y: nest.y - T * 0.6 } : this.trailPoint(k);
        if (SB.KINDS[f.kind].move === "fly") this.fly(f, tp, dt);
        else this.walk(f, tp.x, dt);
        this.hook(f, "onStep", dt);
        const home = SB.KINDS[f.kind].move === "fly"
          ? Math.hypot(f.x - nest.x, f.y - nest.y) < T * 1.6
          : Math.abs(f.x - nest.x) < T * 1.2 && Math.abs(f.y + C.F_HH - nest.y) < T * 1.5;
        if (home) {
          f.state = "home";
          this.events.push({ type: "home", id: f.id, x: f.x, y: f.y });
          this.hook(f, "onHome");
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

    // flyer: glides after its trail point, no gravity
    fly(f, p, dt) {
      const k = Math.min(1, dt * 4);
      f.vx = (p.x - f.x) * 4;
      f.x += (p.x - f.x) * k;
      f.y += (p.y - f.y) * k;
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
      out.push({ x: this.L.nest.x, y: this.L.nest.y - T * 0.4, r: 150, a: 0.85 });
      for (const m of this.mushrooms) if (m.lit) out.push({ x: m.x, y: m.y - T * 0.4, r: 140, a: 0.8 });
      for (const f of this.friends) if (f.found && f.state !== "home") out.push({ x: f.x, y: f.y, r: 55, a: 0.45 });
      for (const f of this.fireflies) if (!f.follow) out.push({ x: f.x, y: f.y, r: 34, a: 0.5 });
      const flies = this.fireflies.filter((f) => f.follow).length;
      out.push({ x: b.x, y: b.y, r: 90 + flies * C.FIREFLY_LIGHT, a: Math.min(0.85, 0.55 + flies * 0.1) * dim });
      return out;
    }
  }

  SB.parseLevel = parse;
  SB.World = World;
})(typeof window !== "undefined" ? window : globalThis);
