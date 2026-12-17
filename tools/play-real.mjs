// Plays levels with REAL input events (CDP key / mouse / touch) in headless, muted Chrome.
// A pilot in the page only decides where to go; every move reaches the game as a key press, a mouse drag or a
// finger on the on-screen buttons, exactly like a player. Reports clear, stars, gems, bumps and time per level.
// node tools/play-real.mjs <scheme keys|tap|drag> <WxH> <touch 0|1> <levels "1-20" or "3,7" or "all"> [timeoutSec] [shotDir]
// "all" is one sitting like a first-time player: a fresh save, Play, the intro, every cave through the win card's Next,
// the story between the areas and the ending, and the page is never reloaded (a reload per cave hid a crash in cave 2
// and a story that could not end). With "all" the device's own default controls are used when scheme is "default".
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

let [scheme = "keys", size = "1280x720", touchArg = "0", lv = "1-20", tmo = "150", shotDir = ""] = process.argv.slice(2);
let [W, H] = size.split("x").map(Number); const touch = touchArg === "1";
const through = lv === "all";
const levels = through ? Array.from({ length: 20 }, (_, i) => i + 1) : lv.includes("-") ? (([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))(lv.split("-").map(Number)) : lv.split(",").map(Number);
const port = 9300 + Math.floor(Math.random() * 6000);
const PROFILE = mkdtempSync(join(tmpdir(), "sbr-")); // throwaway Chrome profile, removed at the end
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--mute-audio", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`,
  `--user-data-dir=${PROFILE}`, `--window-size=${W},${H}`, "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errors = [];
let fails = 0;
try {
  let page;
  for (let i = 0; i < 100 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0; const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.result?.value;
  await send("Runtime.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: Number(process.env.DPR || 2), mobile: touch });
  if (touch) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

  const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, " ": 32, Enter: 13 };
  const key = (k, type) => send("Input.dispatchKeyEvent", { type, key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: CODES[k], nativeVirtualKeyCode: CODES[k] });
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const upright = touch && H > W && W < 600; // the game lies on its side there (src/main.js): W, H and every place below are the game's
  if (upright) [W, H] = [H, W];
  const touches = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x: upright ? H - y : x, y: upright ? x : y, id, radiusX: 8, radiusY: 8, force: 1 })) });
  let cur = [], lastA = [0, 0];
  const setT = async (pts) => { if (!pts.length) { if (cur.length) await touches("touchEnd", []); } else await touches(cur.length ? "touchMove" : "touchStart", pts); cur = pts; };
  const tap = async (x, y) => { if (touch) { await touches("touchStart", [[x, y, 9]]); await sleep(50); await touches("touchEnd", []); } else { await mouse("mousePressed", x, y); await sleep(50); await mouse("mouseReleased", x, y); } };

  const results = [];
  const ROOT = process.env.SB_ROOT || resolve(import.meta.dirname, "..");
  const active = () => ev("SB.game.scene.scenes.filter(s=>s.sys.isActive()).map(s=>s.scene.key).join()");
  const snap = async (name) => { if (!shotDir) return; mkdirSync(shotDir, { recursive: true }); const s = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); writeFileSync(join(shotDir, name + ".jpg"), Buffer.from(s.result.data, "base64")); };
  // a button of the running scene, pressed at its place on screen
  const press = async (expr) => { const p = await ev(`(()=>{const o=${expr};if(!o)return null;const b=SB.box(o);return [b.centerX,b.centerY]})()`); if (p) await tap(p[0], p[1]); return !!p; };
  const next = async () => { if (touch || scheme !== "keys") await tap(W / 2, H * 0.4); else { await key("Enter", "keyDown"); await key("Enter", "keyUp"); } };
  // through the story panels by tapping / a key; false when a story does not end
  const story = async (name) => {
    for (let i = 0; i < 20 && (await active()) !== "Story"; i++) await sleep(100);
    for (let i = 0; i < 14; i++) { await sleep(900); if ((await active()) !== "Story") return true; await snap(`story-${name}-${i + 1}`); await next(); }
    return (await active()) !== "Story";
  };
  if (through) {
    await send("Page.navigate", { url: `file://${ROOT}/index.html?mute` }); await sleep(1500);
    await ev("localStorage.clear()"); if (scheme !== "default") await ev(`localStorage.setItem('scaredybat.scheme','${scheme}')`);
    await send("Page.navigate", { url: `file://${ROOT}/index.html?mute` });
    for (let i = 0; i < 80 && !(await ev("!!(window.SB&&SB.game&&SB.game.scene.isActive('Title'))")); i++) await sleep(100);
    if (scheme === "default") scheme = await ev("SB.defaultScheme()");
    await sleep(1500); await snap("title");
    await press("SB.game.scene.getScene('Title').play");
    if (!(await story("intro"))) { console.log("STUCK in the intro"); fails++; }
  }
  for (const level of levels) {
    if (through) {
      for (let i = 0; i < 60 && !(await ev(`!!(SB.play&&SB.play.levelIdx===${level - 1}&&SB.play.overlay&&!SB.play.w.done)`)); i++) await sleep(100);
      if (!(await ev(`SB.play?.levelIdx===${level - 1}&&!SB.play.w.done`))) { console.log(`L${level}: never opened (on screen: ${await active()})${errors.length ? " ERRORS " + errors.splice(0).join(" | ").slice(0, 300) : ""}`); fails++; break; }
      await sleep(500); await snap(`L${String(level).padStart(2, "0")}-0start`);
    }
    const url = `file://${ROOT}/index.html?mute&level=${level - 1}`;
    if (!through) {
      await ev(`localStorage.setItem('scaredybat.scheme','${scheme}')`).catch(() => {});
      await send("Page.navigate", { url });
      await sleep(400);
      await ev(`localStorage.setItem('scaredybat.scheme','${scheme}'); SB.save.setSeen('tutorial')`);
      await send("Page.navigate", { url });
      for (let i = 0; i < 60; i++) { await sleep(100); if (await ev("!!(window.SB&&SB.play&&SB.play.overlay)")) break; }
    }
    // the start card: closed by a real tap / key, like a player
    for (let i = 0; i < 10 && await ev("!!SB.play.overlay"); i++) {
      await sleep(400);
      if (touch || scheme !== "keys") await tap(W / 2, H / 2); else { await key("Enter", "keyDown"); await key("Enter", "keyUp"); }
    }
    await sleep(300);
    await ev(`SB.__pilot = SB.autoPilot(SB.play.w); SB.__why = []; { const w = SB.play.w, o = w.bump.bind(w); w.bump = (why) => { if (!(w.bat.invuln > 0)) SB.__why.push(why + '@' + Math.round(w.bat.x) + ',' + Math.round(w.bat.y)); return o(why); }; }`);
    const t0 = Date.now();
    let dbgT = -1, held = { left: false, right: false, up: false, down: false }, dragDown = false, lastTap = -9, state = null, flips = 0, pings = 0, seenT = -1, seenAt = Date.now(), frozen = false, shotT = 3;
    const KEY = { left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" };
    const release = async () => {
      if (!touch && scheme === "keys") { for (const d in KEY) if (held[d]) await key(KEY[d], "keyUp"); }
      if (dragDown) { if (touch) await touches("touchEnd", []); else await mouse("mouseReleased", 0, 0); }
      if (touch && scheme === "keys") await setT([]);
      held = { left: false, right: false, up: false, down: false }; dragDown = false;
    };
    while (Date.now() - t0 < Number(tmo) * 1000) {
      state = await ev(`(()=>{const s=SB.play,w=s.w,c=s.cameras.main,b=w.bat;if(!s.started||s.overlay||w.done) return {done:w.done,overlay:!!s.overlay,t:w.t};
        const it=SB.__pilot();const k=c.zoom/SB.D,sx=(b.x-c.worldView.x)*k,sy=(b.y-c.worldView.y)*k;
        return {t:w.t,mx:it.mx,my:it.my,ping:it.ping,ax:(b.x+it.steer.x-c.worldView.x)*k,ay:(it.wantY-c.worldView.y)*k,sx,sy,face:b.face,vy:b.vy,vx:b.vx,btn:s.input2.btnPos,r:s.input2.btnR}})()`);
      if (!state || state.done) break;
      if (state.overlay) { await sleep(50); continue; }
      // a game that stopped: its clock stands still while nothing covers it
      if (state.t !== seenT) { seenT = state.t; seenAt = Date.now(); } else if (Date.now() - seenAt > 5000) { console.log(`L${level}: FROZEN at ${state.t.toFixed(1)} s`); frozen = true; break; }
      if (through && state.t > shotT) { await snap(`L${String(level).padStart(2, "0")}-${shotT}s`); shotT += 6; }
      if (scheme === "keys" && !touch) {
        // arrow keys held while the pilot wants that way (Pip flies on his own, the keys only steer)
        for (const [d, want] of [["left", state.mx < 0], ["right", state.mx > 0], ["up", state.my < 0], ["down", state.my > 0]]) {
          if (want !== held[d]) { await key(KEY[d], want ? "keyDown" : "keyUp"); held[d] = want; }
        }
        if (state.ping) { await key(" ", "keyDown"); await key(" ", "keyUp"); pings++; }
      } else if (scheme === "keys" && touch) {
        // a thumb on each arrow the pilot wants (left/right and up/down, like two thumbs); the bell is tapped after
        // lifting them (CDP cannot lift one of two fingers reliably, so any change re-presses the whole set)
        const ds = [state.mx < 0 ? "left" : state.mx > 0 ? "right" : null, state.my < 0 ? "up" : state.my > 0 ? "down" : null].filter(Boolean);
        const pts = ds.map((d, i) => [...state.btn[d], 1 + i]);
        if (state.ping) { pings++; await setT([]); await setT([[...state.btn.ping, 3]]); await sleep(30); await setT([]); }
        if (JSON.stringify(pts) !== JSON.stringify(cur)) { if (cur.length && pts.length) await setT([]); await setT(pts); }
      } else if (scheme === "tap") {
        // tap a point about two tiles ahead on the route (a player taps where Pip should go, ~2 taps a second);
        // press and hold to ping
        if (state.ping) { await release(); const x = state.sx, y = Math.min(H - 20, state.sy + 120); if (touch) { await touches("touchStart", [[x, y, 3]]); await sleep(380); await touches("touchEnd", []); } else { await mouse("mousePressed", x, y); await sleep(380); await mouse("mouseReleased", x, y); } pings++; }
        // (sooner when the route turns, e.g. dodging a shaking stalactite: a player reacts too)
        else if (state.t - lastTap > 0.5 || (state.t - lastTap > 0.15 && Math.hypot(state.ax - lastA[0], state.ay - lastA[1]) > 60)) {
          lastTap = state.t; lastA = [state.ax, state.ay];
          const x = Math.max(10, Math.min(W - 10, state.ax)), y = Math.max(80, Math.min(H - 10, state.ay));
          if (touch) { await touches("touchStart", [[x, y, 4]]); await sleep(30); await touches("touchEnd", []); } else { await mouse("mousePressed", x, y); await sleep(30); await mouse("mouseReleased", x, y); }
        }
      } else {
        // drag: hold a finger / the mouse out from Pip toward the aim point; a quick tap pings
        if (state.ping) { await release(); await tap(Math.min(W - 30, state.sx + 40), Math.min(H - 30, state.sy + 40)); pings++; }
        else {
          const dx = state.ax - state.sx, dy = state.ay - state.sy;
          const len = Math.hypot(dx, dy) || 1, k = Math.max(100, len) / len;
          const x = Math.max(2, Math.min(W - 2, state.sx + dx * k)), y = Math.max(2, Math.min(H - 2, state.sy + dy * k));
          if (touch) await touches(dragDown ? "touchMove" : "touchStart", [[x, y, 5]]);
          else await mouse(dragDown ? "mouseMoved" : "mousePressed", x, y);
          dragDown = true;
        }
      }
      if (process.env.DEBUG && Math.floor(state.t) % 3 === 0 && Math.floor(state.t) !== dbgT) { dbgT = Math.floor(state.t); console.log("dbg", JSON.stringify({ t: state.t.toFixed(1), mx: state.mx, my: state.my, sx: state.sx | 0, sy: state.sy | 0, ax: state.ax | 0, ay: state.ay | 0, face: state.face, extra: await ev("JSON.stringify({line:SB.play.w.friends.map(f=>f.state+':'+(f.wait||'')+':'+(f.x|0)),bat:[SB.play.w.bat.x|0,SB.play.w.bat.y|0,SB.play.w.bat.vx|0]})") })); }
      await sleep(25);
    }
    await release();
    await sleep(1400);
    const r = await ev(`(()=>{const w=SB.play.w;return {why:SB.__why||[],done:w.done,stars:w.stars,gems:w.gems.filter(g=>g.got).length,bumps:w.bumps,t:+w.t.toFixed(1),pings:w.pingsUsed,home:w.friends.filter(f=>f.state==='home').length+'/'+w.friends.length,card:!!SB.play.overlay}})()`);
    r.level = level; r.flips = flips;
    if (shotDir) { mkdirSync(shotDir, { recursive: true }); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(shotDir, `L${level}-${scheme}-${size}${touch ? "-t" : ""}.png`), Buffer.from(s.result.data, "base64")); }
    if (!r.done) fails++;
    results.push(r);
    console.log(`${scheme} ${size}${touch ? " touch" : ""} L${level}: ${r.done ? "CLEAR" : "NOT CLEARED"} stars ${r.stars} gems ${r.gems}/3 bumps ${r.bumps} home ${r.home} game-time ${r.t}s pings ${r.pings}${r.why.length ? " bumped: " + r.why.join(",") : ""}${errors.length ? " ERRORS " + errors.splice(0).join(" | ") : ""}`);
    if (through) {
      await snap(`L${String(level).padStart(2, "0")}-9win`);
      if (frozen || !r.done) break; // a real player cannot go on either
      await sleep(900);
      await press("SB.play.overlay?.btns[1]"); // Next (The end)
      const part = { 5: "area1", 10: "area2", 15: "area3", 20: "ending" }[level];
      if (part && !(await story(part))) { console.log(`STUCK in the story after cave ${level}`); fails++; await snap(`STUCK-${part}`); break; }
      if (level === 20) { await sleep(800); await snap("after-ending"); console.log(`after the ending: ${await active()}, total gems ${await ev("SB.save.totalGems()")}/60`); }
    }
  }
  ws.close();
} finally { if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); }
process.exit(fails ? 1 : 0);
