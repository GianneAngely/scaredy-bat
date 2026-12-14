// Plays levels with REAL input events (CDP key / mouse / touch) in headless, muted Chrome.
// A pilot in the page only decides where to go; every move reaches the game as a key press, a mouse drag or a
// finger on the on-screen buttons, exactly like a player. Reports clear, stars, gems, bumps and time per level.
// node tools/play-real.mjs <scheme keys|tap|drag> <WxH> <touch 0|1> <levels "1-20" or "3,7"> [timeoutSec] [shotDir]
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [scheme = "keys", size = "1280x720", touchArg = "0", lv = "1-20", tmo = "150", shotDir = ""] = process.argv.slice(2);
const [W, H] = size.split("x").map(Number), touch = touchArg === "1";
const levels = lv.includes("-") ? (([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))(lv.split("-").map(Number)) : lv.split(",").map(Number);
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

  const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, " ": 32, Enter: 13 };
  const key = (k, type) => send("Input.dispatchKeyEvent", { type, key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: CODES[k], nativeVirtualKeyCode: CODES[k] });
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const touches = (type, pts) => send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 })) });
  let cur = [];
  const setT = async (pts) => { if (!pts.length) { if (cur.length) await touches("touchEnd", []); } else await touches(cur.length ? "touchMove" : "touchStart", pts); cur = pts; };
  const tap = async (x, y) => { if (touch) { await touches("touchStart", [[x, y, 9]]); await sleep(50); await touches("touchEnd", []); } else { await mouse("mousePressed", x, y); await sleep(50); await mouse("mouseReleased", x, y); } };

  const results = [];
  for (const level of levels) {
    const url = `file://${resolve(import.meta.dirname, "../index.html")}?mute&level=${level - 1}`;
    await ev(`localStorage.setItem('scaredybat.scheme','${scheme}')`).catch(() => {});
    await send("Page.navigate", { url });
    await sleep(400);
    await ev(`localStorage.setItem('scaredybat.scheme','${scheme}')`);
    await send("Page.navigate", { url });
    for (let i = 0; i < 60; i++) { await sleep(100); if (await ev("!!(window.SB&&SB.play&&SB.play.overlay)")) break; }
    // the start card: closed by a real tap / key, like a player
    for (let i = 0; i < 10 && await ev("!!SB.play.overlay"); i++) {
      await sleep(400);
      if (touch || scheme !== "keys") await tap(W / 2, H / 2); else { await key("Enter", "keyDown"); await key("Enter", "keyUp"); }
    }
    await sleep(300);
    await ev(`SB.__pilot = SB.autoPilot(SB.play.w)`);
    const t0 = Date.now();
    let dbgT = -1, held = { left: false, right: false }, dragDown = false, lastFlap = 0, state = null, flips = 0, pings = 0;
    const hold = { };   // touch ids per on-screen button
    const release = async () => {
      if (!touch && scheme === "keys") { for (const d of ["left", "right"]) if (held[d]) await key(d === "left" ? "ArrowLeft" : "ArrowRight", "keyUp"); }
      if (dragDown) { if (touch) await touches("touchEnd", []); else await mouse("mouseReleased", 0, 0); }
      if (touch && scheme === "keys") await setT([]);
      held = { left: false, right: false }; dragDown = false;
    };
    while (Date.now() - t0 < Number(tmo) * 1000) {
      state = await ev(`(()=>{const s=SB.play,w=s.w,c=s.cameras.main,b=w.bat;if(!s.started||s.overlay||w.done) return {done:w.done,overlay:!!s.overlay,t:w.t};
        const it=SB.__pilot();const sx=(b.x-c.worldView.x)*c.zoom/SB.D,sy=(b.y-c.worldView.y)*c.zoom/SB.D;
        return {t:w.t,mx:it.mx,flap:it.flap,ping:it.ping,ax:(it.aim.x-c.worldView.x)*c.zoom/SB.D,ay:(it.aim.y-c.worldView.y)*c.zoom/SB.D,sx,sy,face:b.face,vy:b.vy,vx:b.vx,wdx:it.aim.x-b.x,wdy:it.aim.y-b.y,btn:s.input2.btnPos,r:s.input2.btnR,paused:SB.game.scene.isPaused('Play')}})()`);
      if (!state || state.done) break;
      if (state.overlay) { await sleep(50); continue; }
      if (scheme === "keys" && !touch) {
        for (const [d, k, want] of [["left", "ArrowLeft", state.mx < 0], ["right", "ArrowRight", state.mx > 0]]) {
          if (want !== held[d]) { await key(k, want ? "keyDown" : "keyUp"); held[d] = want; }
        }
        if (state.flap) { await key("ArrowUp", "keyDown"); await key("ArrowUp", "keyUp"); }
        if (state.ping) { await key(" ", "keyDown"); await key(" ", "keyUp"); pings++; }
      } else if (scheme === "keys" && touch) {
        // fingers on the on-screen buttons: one finger holds left/right, the other taps flap or the bell
        const pts = [];
        if (state.mx) pts.push([...state.btn[state.mx < 0 ? "left" : "right"], 1]);
        const tapB = state.ping ? "ping" : state.flap ? "up" : null;
        // (CDP cannot lift one of two fingers reliably, so the hold finger lifts for the 30 ms tap)
        if (tapB) { pings += state.ping ? 1 : 0; await setT([]); await setT([[...state.btn[tapB], 2]]); await sleep(30); await setT([]); }
        if (JSON.stringify(pts) !== JSON.stringify(cur)) { if (cur.length && pts.length) await setT([]); await setT(pts); }
      } else if (scheme === "tap") {
        // tap on the side of Pip you want to go; hold to ping
        if (state.ping) { await release(); const x = state.sx, y = Math.min(H - 20, state.sy + 120); if (touch) { await touches("touchStart", [[x, y, 3]]); await sleep(380); await touches("touchEnd", []); } else { await mouse("mousePressed", x, y); await sleep(380); await mouse("mouseReleased", x, y); } pings++; }
        else {
          // like a tap player: steering taps about once a second (faster against a headwind), none while heading
          // down unless standing; a tap within 40 px of Pip flaps straight up
          const slow = Math.sign(state.vx) !== state.mx || Math.abs(state.vx) < 60, standing = Math.abs(state.vy) < 1 && Math.abs(state.vx) < 20;
          const flap = state.flap || (state.mx && state.t - lastFlap > (slow ? 0.45 : 0.9) && (state.wdy < 24 || standing));
          if (flap) {
            const dir = Math.abs(state.wdx) > 6 ? Math.sign(state.wdx) : 0, // tap on the side of the aim even when it is close (a 20 px dead zone left Pip bumping under the L15 shaft)
            x = Math.max(10, Math.min(W - 10, state.sx + dir * 160)), y = state.sy;
            lastFlap = state.t;
            if (touch) { await touches("touchStart", [[x, y, 4]]); await sleep(30); await touches("touchEnd", []); } else { await mouse("mousePressed", x, y); await sleep(30); await mouse("mouseReleased", x, y); }
          }
        }
      } else {
        // drag: hold a finger / the mouse out from Pip toward the aim point; a quick tap pings
        if (state.ping) { await release(); await tap(Math.min(W - 30, state.sx + 40), Math.min(H - 30, state.sy + 40)); pings++; }
        else {
          let dx = state.ax - state.sx, dy = state.ay - state.sy;
          if (state.flap) dy = Math.min(dy, -90);
          const len = Math.hypot(dx, dy) || 1, k = Math.max(100, len) / len;
          const x = Math.max(2, Math.min(W - 2, state.sx + dx * k)), y = Math.max(2, Math.min(H - 2, state.sy + dy * k));
          if (touch) await touches(dragDown ? "touchMove" : "touchStart", [[x, y, 5]]);
          else await mouse(dragDown ? "mouseMoved" : "mousePressed", x, y);
          dragDown = true;
        }
      }
      if (process.env.DEBUG && Math.floor(state.t) % 3 === 0 && Math.floor(state.t) !== dbgT) { dbgT = Math.floor(state.t); console.log("dbg", JSON.stringify({ t: state.t.toFixed(1), mx: state.mx, flap: state.flap, sx: state.sx | 0, sy: state.sy | 0, ax: state.ax | 0, ay: state.ay | 0, face: state.face, extra: await ev("JSON.stringify({line:SB.play.w.friends.map(f=>f.state+':'+(f.wait||'')+':'+(f.x|0)),bat:[SB.play.w.bat.x|0,SB.play.w.bat.y|0,SB.play.w.bat.vx|0]})") })); }
      await sleep(25);
    }
    await release();
    await sleep(1400);
    const r = await ev(`(()=>{const w=SB.play.w;return {done:w.done,stars:w.stars,gems:w.gems.filter(g=>g.got).length,bumps:w.bumps,t:+w.t.toFixed(1),pings:w.pingsUsed,home:w.friends.filter(f=>f.state==='home').length+'/'+w.friends.length,card:!!SB.play.overlay}})()`);
    r.level = level; r.flips = flips;
    if (shotDir) { mkdirSync(shotDir, { recursive: true }); const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(shotDir, `L${level}-${scheme}-${size}${touch ? "-t" : ""}.png`), Buffer.from(s.result.data, "base64")); }
    if (!r.done) fails++;
    results.push(r);
    console.log(`${scheme} ${size}${touch ? " touch" : ""} L${level}: ${r.done ? "CLEAR" : "NOT CLEARED"} stars ${r.stars} gems ${r.gems}/3 bumps ${r.bumps} home ${r.home} game-time ${r.t}s pings ${r.pings}${errors.length ? " ERRORS " + errors.splice(0).join(" | ") : ""}`);
  }
  ws.close();
} finally { if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); }
process.exit(fails ? 1 : 0);
