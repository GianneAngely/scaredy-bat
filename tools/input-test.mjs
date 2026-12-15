// Real input check for the three control schemes: sends CDP key/mouse events to headless Chrome and reads the sim.
// node tools/input-test.mjs
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const url = `file://${resolve(import.meta.dirname, "../index.html")}?go&mute`;
const port = 9300 + Math.floor(Math.random() * 500);
const PROFILE = mkdtempSync(join(tmpdir(), "sb-")); // throwaway Chrome profile, removed at the end
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--mute-audio", "--allow-file-access-from-files", `--remote-debugging-port=${port}`,
  `--user-data-dir=${PROFILE}`, "--window-size=1280,720", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
try {
  let page;
  for (let i = 0; i < 50 && !page; i++) {
    try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); }
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") { fails++; console.log("EXCEPTION", m.params.exceptionDetails.exception?.description); }
  };
  const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result.result.value;
  const KEYS = { ArrowRight: 39, ArrowUp: 38, " ": 32, Escape: 27 };
  const key = async (k, type) => send("Input.dispatchKeyEvent", { type, key: k, code: k === " " ? "Space" : k, windowsVirtualKeyCode: KEYS[k], nativeVirtualKeyCode: KEYS[k] });
  const tapKey = async (k) => { await key(k, "keyDown"); await sleep(40); await key(k, "keyUp"); };
  const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const state = () => ev("JSON.stringify({x:SB.play.w.bat.x|0,y:SB.play.w.bat.y|0,p:SB.play.w.pingsUsed})").then(JSON.parse);
  const batScreen = () => ev("(()=>{const s=SB.play,c=s.cameras.main,b=s.w.bat;return JSON.stringify([(b.x-c.worldView.x)*c.zoom/SB.D,(b.y-c.worldView.y)*c.zoom/SB.D])})()").then(JSON.parse);
  const check = (name, ok, info) => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(info)); };
  const scheme = async (s) => { await ev(`SB.saveScheme('${s}'); SB.play.restart()`); await sleep(1500); };

  await send("Runtime.enable");
  // headless pages can report themselves hidden, which pauses the game loop: keep this one focused and visible
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Page.bringToFront");
  await send("Page.navigate", { url });
  await sleep(2500);

  await scheme("keys");
  let a = await state();
  await key("ArrowRight", "keyDown"); await key("ArrowUp", "keyDown");
  await sleep(600);
  await key("ArrowRight", "keyUp"); await key("ArrowUp", "keyUp");
  await tapKey(" ");
  await sleep(500);
  let b = await state();
  await sleep(1200);
  let b2 = await state();
  check("keys: arrows fly right and up, Pip then hovers by himself, Space pings", b.x > a.x + 100 && b.y < a.y - 40 && b.p === 1 && Math.abs(b2.y - b.y) < 3, { a, b, b2 });

  await scheme("tap");
  a = await state();
  const [tx, ty] = await batScreen();
  await mouse("mousePressed", tx + 200, ty - 80); await sleep(40); await mouse("mouseReleased", tx + 200, ty - 80);
  await sleep(1500);
  b = await state();
  const [lx, ly] = await batScreen();
  await mouse("mousePressed", lx - 150, ly); await sleep(40); await mouse("mouseReleased", lx - 150, ly); await sleep(400);
  const face = await ev("SB.play.w.bat.face");
  await mouse("mousePressed", lx, ly + 100); await sleep(450); await mouse("mouseReleased", lx, ly + 100);
  await sleep(100);
  const c = await state();
  check("tap: Pip flies to the tapped point (up-right), turns to face a tap on his left, hold 0.3 s pings", b.x > a.x + 60 && b.y < a.y - 30 && b.p === 0 && face === -1 && c.p === 1, { a, b, face, c });

  await scheme("drag");
  a = await state();
  const [sx, sy] = await batScreen();
  await mouse("mousePressed", sx, sy);
  for (let i = 1; i <= 10; i++) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: sx + i * 25, y: sy - i * 15, button: "left", buttons: 1 }); await sleep(30); }
  await sleep(700);
  await mouse("mouseReleased", sx + 250, sy - 150);
  b = await state();
  await mouse("mousePressed", 600, 400); await sleep(60); await mouse("mouseReleased", 600, 400);
  await sleep(100);
  const d = await state();
  check("drag: drag steers up-right, quick tap pings", b.x > a.x + 80 && b.y < a.y - 40 && b.p === 0 && d.p === 1, { a, b, d });

  // menus with real clicks: story panels advance and finish, settings buttons change scheme and sound
  const base = url.replace("?go&mute", "?mute");
  const click = async (x, y) => { await mouse("mousePressed", x, y); await sleep(50); await mouse("mouseReleased", x, y); };
  await send("Page.navigate", { url: base + "&story=intro" });
  await sleep(2500);
  for (let i = 0; i < 5; i++) { await click(640, 300); await sleep(600); }
  const st = await ev("JSON.stringify({scene:SB.game.scene.getScenes(true).map(s=>s.scene.key),seen:SB.save.seen('intro')})").then(JSON.parse);
  check("story: five taps go through the intro (four panels + the how-to page) and mark it seen", st.seen && st.scene.includes("Title"), st);
  await send("Page.navigate", { url: base + "&scene=Settings" });
  await sleep(2500);
  const pos = async (expr) => ev(`(()=>{const s=SB.game.scene.getScene('Settings'),b=${expr}.getBounds();return JSON.stringify([b.centerX,b.centerY,b.left,b.width])})()`).then(JSON.parse);
  let [x, y] = await pos("s.rowsDef[2].ctl[2]");
  await click(x, y); await sleep(200);
  const m = await pos("s.rowsDef[0].ctl[0].list[0]");
  await click(m[2] + 1, m[1]); await sleep(200);
  [x, y] = await pos("s.rowsDef[3].ctl[1]");
  await click(x, y); await sleep(200);
  const set = await ev("JSON.stringify({scheme:localStorage.getItem('scaredybat.scheme'),prefs:JSON.parse(localStorage.getItem('scaredybat.prefs'))})").then(JSON.parse);
  check("settings: Drag, music slider to 0 and reduced motion are saved", set.scheme === "drag" && set.prefs.music === 0 && set.prefs.motion === "reduced", set);

  // pause: Esc pauses, Leave asks first, Stay goes back, Resume plays on
  await send("Page.navigate", { url: base + "&go&level=0" });
  await sleep(2500);
  await key("Escape", "keyDown"); await key("Escape", "keyUp"); await sleep(400);
  const scenes = () => ev("JSON.stringify(SB.game.scene.getScenes(true).map(s=>s.scene.key))").then(JSON.parse);
  const p1 = await scenes();
  const bpos = async (scene, expr) => ev(`(()=>{const s=SB.game.scene.getScene('${scene}'),b=${expr};return JSON.stringify([b.x,b.y-s.cameras.main.scrollY])})()`).then(JSON.parse);
  [x, y] = await bpos("Pause", "s.btns[3]"); await click(x, y); await sleep(400);
  const p2 = await scenes();
  [x, y] = await bpos("Confirm", "s.no"); await click(x, y); await sleep(400);
  const p3 = await scenes();
  [x, y] = await bpos("Pause", "s.btns[0]"); await click(x, y); await sleep(400);
  const p4 = await ev("JSON.stringify({paused:SB.game.scene.isPaused('Play'),active:SB.game.scene.isActive('Play')})").then(JSON.parse);
  check("pause: Esc pauses, Leave asks, Stay returns, Resume plays", p1.includes("Pause") && p2.includes("Confirm") && !p3.includes("Confirm") && p3.includes("Pause") && p4.active && !p4.paused, { p1, p2, p3, p4 });
  ws.close();
} finally {
  if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true });
}
process.exit(fails ? 1 : 0);
