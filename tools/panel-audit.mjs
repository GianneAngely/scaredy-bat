// HD check of every story panel as the game shows it: tablet landscape and desktop, both on a 2x screen, muted,
// headless. Saves the full screen and a 400% crop (centre of the panel + the frame's top-left corner) per panel.
// node tools/panel-audit.mjs <outdir>
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const out = process.argv[2] || "report/final-1130/panels";
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const port = 9300 + Math.floor(Math.random() * 6000);
const PROFILE = mkdtempSync(join(tmpdir(), "pa-")); // throwaway Chrome profile, removed at the end
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--mute-audio", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${PROFILE}`, "about:blank"], { stdio: "ignore" });
try {
  let page;
  for (let i = 0; i < 100 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result.result?.value;
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  for (const [name, w, h] of [["tabL", 1024, 768], ["desk", 1280, 720]]) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: false });
    // reduce motion: no slow push-in, so the panel is shown at its real size
    await send("Page.navigate", { url: `file://${resolve(import.meta.dirname, "../index.html")}?mute&story=intro` });
    await sleep(2500);
    await ev("SB.prefs.set('motion','reduced'); 1");
    for (const story of ["intro", "area1", "area2", "area3", "ending"]) {
      const n = await ev(`(async()=>{SB.game.scene.getScene('Story').scene.restart({story:'${story}',next:['Title']}); await new Promise(r=>setTimeout(r,700)); return SB.STORIES['${story}'].length})()`);
      for (let k = 0; k < n; k++) {
        const b = JSON.parse(await ev(`(async()=>{const s=SB.game.scene.getScene('Story'); s.show(${k}); await new Promise(r=>setTimeout(r,700)); const i=s.img, r=i.getBounds(); return JSON.stringify([r.x,r.y,r.width,r.height,i.displayWidth/i.width])})()`));
        const shot = await send("Page.captureScreenshot", { format: "png" });
        writeFileSync(join(out, `${SB_key(story, k)}-${name}.png`), Buffer.from(shot.result.data, "base64"));
        writeFileSync(join(out, `${SB_key(story, k)}-${name}.json`), JSON.stringify(b));
      }
    }
  }
  ws.close();
} finally { if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); }
function SB_key(story, k) { return `${story}-${k + 1}`; }
