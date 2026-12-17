// The game must open on a bad connection: serves the folder and drops, stalls or refuses the first tries of many files,
// then checks in a muted headless Chrome that the title opens, each file ran once and the page said what went on.
// node tools/bad-net-test.mjs [folder]
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, extname, resolve } from "node:path";

const ROOT = resolve(process.argv[2] || join(import.meta.dirname, "..")), tries = {}, TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css" };
const BAD = { "/assets/art3.js": ["drop", "drop"], "/assets/art6.js": ["stall"], "/src/ui.js": ["refuse"], "/src/tutorial.js": ["drop"], "/lib/phaser.min.js": ["drop", "refuse", "drop"], "/src/main.js": ["503"] };
const server = createServer((q, a) => {
  const path = new URL(q.url, "http://x").pathname.replace(/\/$/, "/index.html"), how = (BAD[path] || [])[tries[path] = (tries[path] ?? -1) + 1];
  let body; try { body = readFileSync(join(ROOT, path)); } catch { a.writeHead(404).end(); return; }
  if (how === "refuse") return q.socket.destroy();
  if (how === "503") return a.writeHead(503).end();
  a.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream", "content-length": body.length });
  if (how) { a.write(body.subarray(0, body.length >> 1)); if (how === "drop") setTimeout(() => q.socket.destroy(), 300); return; }
  let i = 0; const go = () => { if (i >= body.length) return a.end(); a.write(body.subarray(i, i += 300000)); setTimeout(go, 120); }; go(); // about 2.5 MB/s each
}).listen(0);
await new Promise((r) => server.once("listening", r));
const port = 9300 + Math.floor(Math.random() * 6000), PROFILE = mkdtempSync(join(tmpdir(), "bn-")), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${PROFILE}`, "--window-size=960,600", "about:blank"], { stdio: "ignore" });
let ok = false;
try {
  let page; for (let i = 0; i < 100 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let n = 0; const wait = new Map(), errors = [], said = new Set();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)(m.result); wait.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true })).result?.value;
  await send("Runtime.enable"); await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/?mute` });
  const t0 = Date.now();
  while (Date.now() - t0 < 60000 && !ok) {
    await sleep(150); const t = await ev("document.getElementById('loading')?.textContent || ''"); if (t) said.add(t.replace("\n", " / "));
    if (process.argv[3] && said.size > 6 && !globalThis.shot) { globalThis.shot = 1; writeFileSync(process.argv[3], Buffer.from((await send("Page.captureScreenshot", { format: "png" })).data, "base64")); }
    ok = await ev("!!(window.SB && SB.game && SB.game.scene.isActive('Title'))");
  }
  console.log(`title ${ok ? "open" : "NEVER OPENED"} after ${((Date.now() - t0) / 1000).toFixed(1)} s, page errors ${errors.length} ${errors[0] || ""}`);
  console.log("said:", [...said].filter((_, i, a) => i % Math.ceil(a.length / 12) === 0 || i === a.length - 1).join(" | "));
  console.log("asked more than once:", Object.entries(tries).filter(([, v]) => v).map(([k, v]) => k + " x" + (v + 1)).join(", "), "| canvases", await ev("document.querySelectorAll('canvas').length"));
  ok &&= !errors.length;
  ws.close();
} finally { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); rmSync(PROFILE, { recursive: true, force: true }); server.close(); server.closeAllConnections(); }
process.exit(ok ? 0 : 1);
