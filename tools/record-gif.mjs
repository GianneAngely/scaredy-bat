// Records the ?auto pilot playing a level in headless Chrome (muted) and writes frames for a GIF.
// node tools/record-gif.mjs <level> <seconds> <outdir> [width x height] [startAt seconds]
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const [level = "1", secs = "8", out = "frames", size = "960x540", startAt = "0"] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
mkdirSync(out, { recursive: true });
const url = `file://${resolve(import.meta.dirname, "../index.html")}?mute&auto&level=${level}`;
const port = 9300 + Math.floor(Math.random() * 500);
const PROFILE = mkdtempSync(join(tmpdir(), "sb-")); // throwaway Chrome profile, removed at the end
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--mute-audio", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${PROFILE}`, `--window-size=${width},${height}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let page;
  for (let i = 0; i < 50 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }); // headless: never "hidden" (that pauses the game)
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url });
  await sleep(2500 + Number(startAt) * 1000);
  // fixed 15 fps of game time: pause the game loop between frames so capture speed does not matter
  await send("Runtime.evaluate", { expression: "SB.game.loop.sleep()" });
  const frames = Number(secs) * 15;
  for (let i = 0; i < frames; i++) {
    await send("Runtime.evaluate", { expression: "for(let k=0;k<4;k++) SB.game.step(performance.now()+k*16.67, 16.67)" });
    const s = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(out, `f${String(i).padStart(4, "0")}.png`), Buffer.from(s.result.data, "base64"));
  }
  ws.close();
  console.log("frames", frames);
} finally { if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); }
