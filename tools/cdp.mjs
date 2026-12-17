// Shared headless Chrome harness for the test tools: muted, a throwaway profile that is deleted at the end.
// const t = await open({ width, height, touch, query }); ... await t.close();
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = process.env.SB_ROOT || resolve(import.meta.dirname, "..");

export async function open({ width = 1280, height = 720, touch = false, dpr = 1 } = {}) {
  const port = 9300 + Math.floor(Math.random() * 6000);
  const PROFILE = mkdtempSync(join(tmpdir(), "sbc-"));
  const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
    "--headless=new", "--mute-audio", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`,
    `--user-data-dir=${PROFILE}`, `--window-size=${width},${height}`, "about:blank",
  ], { stdio: "ignore" });
  let page;
  for (let i = 0; i < 100 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const upright = touch && height > width && width < 600; // the game lies on its side there (src/main.js): tests give places in the game
  const send = (method, params = {}) => new Promise((r) => {
    if (upright && params.touchPoints) params = { ...params, touchPoints: params.touchPoints.map((p) => ({ ...p, x: width - p.y, y: p.x })) };
    const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || "eval failed"); return r.result.result?.value; };
  await send("Runtime.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: dpr, mobile: touch });
  if (touch) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, " ": 32, Enter: 13, Escape: 27, p: 80, r: 82, a: 65, d: 68, w: 87, s: 83, c: 67 };
  const t = {
    send, ev, errors, sleep,
    async go(query = "", fresh = true) {
      if (fresh) { await send("Page.navigate", { url: "about:blank" }); await sleep(100); }
      await send("Page.navigate", { url: `file://${ROOT}/index.html?mute${query ? "&" + query : ""}` });
      for (let i = 0; i < 80; i++) { await sleep(100); if (await ev("!!(window.SB&&SB.game&&SB.game.scene.getScenes(true).some(s=>s.scene.key!=='Boot'))").catch(() => false)) break; }
      await sleep(300);
    },
    async clear() { await ev("localStorage.clear()").catch(() => {}); },
    async key(k, hold = 60) {
      const code = k === " " ? "Space" : k.length === 1 ? `Key${k.toUpperCase()}` : k;
      await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: CODES[k] ?? 0, nativeVirtualKeyCode: CODES[k] ?? 0 });
      await sleep(hold);
      await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: CODES[k] ?? 0, nativeVirtualKeyCode: CODES[k] ?? 0 });
    },
    async keyDown(k) { const code = k === " " ? "Space" : k.length === 1 ? `Key${k.toUpperCase()}` : k; await send("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: CODES[k] ?? 0, nativeVirtualKeyCode: CODES[k] ?? 0 }); },
    async keyUp(k) { const code = k === " " ? "Space" : k.length === 1 ? `Key${k.toUpperCase()}` : k; await send("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: CODES[k] ?? 0, nativeVirtualKeyCode: CODES[k] ?? 0 }); },
    async click(x, y, hold = 50) {
      if (touch) { await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }); await sleep(hold); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
      else { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); await send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 }); await sleep(hold); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 }); }
    },
    // the on-screen centre (CSS px) of a game object found by a JS expression evaluated in the page
    async where(expr) { return ev(`(()=>{const o=(${expr});if(!o||!o.active||o.visible===false)return null;const b=SB.box(o);const cam=o.scene.cameras.cameras.find(c=>!(o.cameraFilter&c.id));return [b.centerX-cam.scrollX,b.centerY-cam.scrollY]})()`); },
    async press(expr, hold) { const p = await t.where(expr); if (!p) throw new Error(`not on screen: ${expr}`); await t.click(p[0], p[1], hold); await sleep(450); return p; },
    // running and paused scenes (a paused scene under a card is still on screen), in draw order
    scenes() { return ev("SB.game.scene.scenes.filter(s=>s.sys.isActive()||s.sys.isPaused()).map(s=>s.scene.key)"); },
    async shot(path) { const s = await send("Page.captureScreenshot", { format: path.endsWith(".png") ? "png" : "jpeg", quality: 85 }); writeFileSync(path, Buffer.from(s.result.data, "base64")); },
    async close() { try { ws.close(); } catch { /* closed */ } if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); },
  };
  return t;
}
