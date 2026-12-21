// Art loading. Every picture in the game is a Flow-made image, cut out and packed by tools/pack-art.py into
// assets/art1.js to art8.js (SB.ART_DATA: key -> data URI), so the game also runs from file:// without a server.
// SB.ART lists each sprite's size in the world (px; one tile is 48): h = display height, w = display width.
(function (root) {
  "use strict";
  const SB = root.SB = root.SB || {};

  SB.ART = {
    // Pip: one sheet, one scale for every pose (set from pip_mid's width)
    pip_up: {}, pip_mid: { w: 66 }, pip_down: {}, pip_ping: {}, pip_scared: {}, pip_happy: {},
    // Pip in 3/4 view facing right (flipped for left), shown while he flies sideways
    pip_side_up: {}, pip_side_mid: {}, pip_side_down: {},
    // friends, facing the viewer, feet at the bottom edge
    f_moley: { h: 46 }, f_ribbit: { h: 40 }, f_tiny: { h: 30 }, f_shelly: { h: 38 }, f_dusty: { h: 46 },
    // their walk / hop / crawl / slide / fly cycles (Flow, 15 Dec): 3 frames each moving right (side, mirrored for left),
    // toward the viewer (front) and away (back); every frame is as tall as the idle sprite, feet at the bottom edge
    f_moley_side_1: { h: 46 }, f_moley_side_2: { h: 46 }, f_moley_side_3: { h: 46 }, f_moley_front_1: { h: 46 }, f_moley_front_2: { h: 46 }, f_moley_front_3: { h: 46 }, f_moley_back_1: { h: 46 }, f_moley_back_2: { h: 46 }, f_moley_back_3: { h: 46 },
    f_ribbit_side_1: { h: 40 }, f_ribbit_side_2: { h: 40 }, f_ribbit_side_3: { h: 40 }, f_ribbit_front_1: { h: 40 }, f_ribbit_front_2: { h: 40 }, f_ribbit_front_3: { h: 40 }, f_ribbit_back_1: { h: 40 }, f_ribbit_back_2: { h: 40 }, f_ribbit_back_3: { h: 40 },
    f_tiny_side_1: { h: 30 }, f_tiny_side_2: { h: 30 }, f_tiny_side_3: { h: 30 }, f_tiny_front_1: { h: 30 }, f_tiny_front_2: { h: 30 }, f_tiny_front_3: { h: 30 }, f_tiny_back_1: { h: 30 }, f_tiny_back_2: { h: 30 }, f_tiny_back_3: { h: 30 },
    f_shelly_side_1: { h: 38 }, f_shelly_side_2: { h: 38 }, f_shelly_side_3: { h: 38 }, f_shelly_front_1: { h: 38 }, f_shelly_front_2: { h: 38 }, f_shelly_front_3: { h: 38 }, f_shelly_back_1: { h: 38 }, f_shelly_back_2: { h: 38 }, f_shelly_back_3: { h: 38 },
    f_dusty_side_1: { h: 46 }, f_dusty_side_2: { h: 46 }, f_dusty_side_3: { h: 46 }, f_dusty_front_1: { h: 46 }, f_dusty_front_2: { h: 46 }, f_dusty_front_3: { h: 46 }, f_dusty_back_1: { h: 46 }, f_dusty_back_2: { h: 46 }, f_dusty_back_3: { h: 46 },
    // props and hazards
    nest: { w: 150 }, mush_off: { h: 56 }, mush_on: { h: 56 }, stal: { h: 46 }, spider: { h: 40 },
    drip_0: { w: 40 }, drip_1: { w: 40 }, drip_2: { w: 40 }, drip_3: { w: 40 }, drip_fall: { h: 18 },
    drip3_0: { w: 40 }, drip3_1: { w: 40 }, drip3_2: { w: 40 }, drip3_3: { w: 40 }, drip3_fall: { h: 18 }, firefly: { h: 22 }, bridge_off: { w: 100 }, bridge_on: { w: 100 }, dirt: { w: 50 },
    puddle: { w: 96 }, web: { w: 30 }, crumb: { h: 14 },
    // HUD and menus
    bell_on: { h: 40 }, bell_off: { h: 40 }, star_on: { h: 40 }, star_off: { h: 40 },
    btn: {}, btn_cream: {}, btn_round: {}, panel: {}, cell: {}, cell_lock: {}, icon_gear: {}, icon_sound: {}, icon_mute: {},
    // cave pieces, per area 0-3 (bg_0: behind the cave list)
    bg_0: {}, wall_0: {}, wall_1: {}, wall_2: {}, wall_3: {}, rock_0: {}, rock_1: {}, rock_2: {}, rock_3: {},
    d_moss: { w: 56 }, d_mossdrip: { w: 52 }, d_crystal: { h: 40 }, d_shroom: { h: 40 }, d_cobweb: { w: 70 },
    // stalagmite clusters, jagged rock painted in Flow for each area (tools/stalagmites.sh); 2 and 5 are the low, wide ones
    d_stal0_1: { h: 112 }, d_stal0_2: { h: 66 }, d_stal0_3: { h: 98 }, d_stal0_4: { h: 91 }, d_stal0_5: { h: 77 }, d_stal0_6: { h: 76 }, d_stal1_1: { h: 121 }, d_stal1_2: { h: 74 }, d_stal1_3: { h: 87 }, d_stal1_4: { h: 84 }, d_stal1_5: { h: 72 }, d_stal1_6: { h: 86 }, d_stal2_1: { h: 103 }, d_stal2_2: { h: 71 }, d_stal2_3: { h: 74 }, d_stal2_4: { h: 90 }, d_stal2_5: { h: 69 }, d_stal2_6: { h: 91 }, d_stal3_1: { h: 99 }, d_stal3_2: { h: 70 }, d_stal3_3: { h: 76 }, d_stal3_4: { h: 82 }, d_stal3_5: { h: 63 }, d_stal3_6: { h: 82 },
    title: {}, title_tall: {},
  };
  // every friend sprite faces the viewer (15 Dec: Moley and Shelly redrawn front-facing in Flow)
  SB.FACES_LEFT = {};
  // story panels: 4 + 3 + 3 + 3 + 4 wordless doodle panels (shown by the Story scene in src/scenes/menu.js)
  SB.STORIES = {
    intro: ["st_intro_1", "st_intro_2", "st_intro_3", "st_intro_4"],
    area1: ["st_a1_1", "st_a1_2", "st_a1_3"],
    area2: ["st_a2_1", "st_a2_2", "st_a2_3"],
    area3: ["st_a3_1", "st_a3_2", "st_a3_3"],
    ending: ["st_end_1", "st_end_2", "st_end_3", "st_end_4"],
  };
  for (const ks of Object.values(SB.STORIES)) for (const k of ks) SB.ART[k] = {};

  // canvas helpers for composing (the cave texture and the light brush)
  function rng(seed) {
    let a = seed | 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  function canvas(scene, key, w, h) {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const tex = scene.textures.createCanvas(key, w, h);
    return { tex, ctx: tex.getContext() };
  }

  // wobbly closed outline through points, as a doodle pen would draw it
  function blob(ctx, cx, cy, r, rand, n = 9, wob = 0.18) {
    ctx.beginPath();
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, rr = r * (1 - wob / 2 + rand() * wob);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    for (let i = 0; i <= n; i++) {
      const p = pts[i % n], q = pts[(i + 1) % n], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(p[0], p[1], mx, my);
    }
    ctx.closePath();
  }

  // a picture with CSS filter functions (saturate, brightness, hue-rotate) worked into its pixels: Safari has no canvas
  // `filter`, so there the buttons kept their old colour and the decor stayed as bright as a hazard. One copy is kept
  // per picture and filter.
  const tones = new WeakMap();
  function tone(im, filter) {
    const had = tones.get(im) || {};
    if (had[filter]) return had[filter];
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
    const x = c.getContext("2d"); x.drawImage(im, 0, 0);
    const px = x.getImageData(0, 0, c.width, c.height), d = px.data;
    for (const [, fn, arg] of filter.matchAll(/([a-z-]+)\(([\d.]+)/g)) {
      const v = Number(arg), t = (v * Math.PI) / 180, q = Math.cos(t), z = Math.sin(t);
      const m = fn === "brightness" ? [v, 0, 0, 0, v, 0, 0, 0, v]
        : fn === "saturate" ? [0.213 + 0.787 * v, 0.715 - 0.715 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 + 0.285 * v, 0.072 - 0.072 * v, 0.213 - 0.213 * v, 0.715 - 0.715 * v, 0.072 + 0.928 * v]
        : [0.213 + q * 0.787 - z * 0.213, 0.715 - q * 0.715 - z * 0.715, 0.072 - q * 0.072 + z * 0.928, 0.213 - q * 0.213 + z * 0.143, 0.715 + q * 0.285 + z * 0.14, 0.072 - q * 0.072 - z * 0.283, 0.213 - q * 0.213 - z * 0.787, 0.715 - q * 0.715 + z * 0.715, 0.072 + q * 0.928 + z * 0.072];
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = m[0] * r + m[1] * g + m[2] * b; d[i + 1] = m[3] * r + m[4] * g + m[5] * b; d[i + 2] = m[6] * r + m[7] * g + m[8] * b;
      }
    }
    x.putImageData(px, 0, 0);
    had[filter] = c; tones.set(im, had);
    return c;
  }

  SB.art = { rng, canvas, blob, tone };

  // the soft light brush that erases the darkness (an effect, not art)
  SB.makeBrush = function (scene) {
    if (scene.textures.exists("brush")) return;
    const t = scene.textures.createCanvas("brush", 256, 256), ctx = t.getContext();
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.55, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    t.refresh();
    // particle shape for dust and sparkles (an effect, not art)
    const dot = scene.textures.createCanvas("dot", 16, 16), dc = dot.getContext();
    dc.fillStyle = "#fff"; dc.beginPath(); dc.arc(8, 8, 7, 0, Math.PI * 2); dc.fill(); dot.refresh();
  };

  SB.has = (scene, key) => scene.textures.exists(key) && key !== "__MISSING";

  // decode every packed image once, then call done (the Boot scene waits for this). The 2048 px cave tiles stay plain
  // images: only SB.drawCave draws with them, and as textures they would take 128 MB of GPU memory.
  SB.tiles = {};
  SB.loadArt = function (scene, done) {
    const data = SB.ART_DATA || {}, keys = Object.keys(data).filter((k) => !scene.textures.exists(k));
    let left = keys.length;
    if (!left) return done();
    for (const k of keys) {
      const img = new Image();
      img.onload = () => { if (/^(rock|wall)_/.test(k)) SB.tiles[k] = img; else scene.textures.addImage(k, img); if (--left === 0) done(); };
      img.onerror = () => { console.warn("art failed", k); if (--left === 0) done(); };
      img.src = data[k];
    }
  };

  // scale an image to its SB.ART size; Pip's poses share one scale so his body never changes size
  SB.fit = function (img, key = img.texture.key, k = 1) {
    const a = SB.ART[key] || {}, f = img.frame;
    if (key.startsWith("pip_")) {
      const ref = img.scene.textures.get("pip_mid").getSourceImage();
      return img.setScale((SB.ART.pip_mid.w / ref.width) * k);
    }
    if (a.h) return img.setScale((a.h / f.height) * k);
    if (a.w) return img.setScale((a.w / f.width) * k);
    return img.setScale(k);
  };
})(window);
