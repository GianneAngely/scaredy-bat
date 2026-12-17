// Edge cases in headless, muted Chrome: rotate / resize in the middle of a level, the tab hiding and coming back,
// stars + gems + unlocks saved after a win and shown in Level Select, settings kept after a reload, a bump sends
// the last friend home, story panels survive a rotation, HD canvas, and no page errors anywhere.
// node tools/edge-test.mjs [shotDir]
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const shots = process.argv[2] || "";
if (shots) mkdirSync(shots, { recursive: true });
const base = `file://${resolve(import.meta.dirname, "../index.html")}?mute`;
const port = 9300 + Math.floor(Math.random() * 6000);
const PROFILE = mkdtempSync(join(tmpdir(), "sbe-")); // throwaway Chrome profile, removed at the end
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", [
  "--headless=new", "--mute-audio", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`,
  `--user-data-dir=${PROFILE}`, "--window-size=1280,720", "about:blank",
], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const errors = [];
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
  const ev = async (expr) => (await send("Runtime.evaluate", { expression: `(async()=>{const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); ${expr}})()`, returnByValue: true, awaitPromise: true })).result.result?.value;
  const size = (w, h, touch = false) => Promise.all([
    send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: touch }),
    send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 0 }),
  ]);
  // navigate and wait until the art is decoded and a scene runs (a busy machine can take longer than the 2.6 s)
  const go = async (q, ms = 2600) => {
    await send("Page.navigate", { url: `${base}${q ? "&" + q : ""}` }); await sleep(ms);
    for (let i = 0; i < 40; i++) { if (await ev("return !!(window.SB&&SB.game&&!document.getElementById('loading')&&SB.game.scene.getScenes(true).length&&(!/level|go|auto/.test(location.search)||SB.play))")) break; await sleep(250); }
    await sleep(300);
  };
  const shot = async (name) => { if (!shots) return; const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(join(shots, name + ".png"), Buffer.from(s.result.data, "base64")); };
  const check = (name, ok, info) => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", name, JSON.stringify(info)); };
  await send("Runtime.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });

  // HD: the canvas has two device pixels per CSS pixel on a 2x screen
  await size(390, 844, true);
  await go("go&level=4");
  const hd = await ev("const c=SB.game.canvas;return {w:c.width,css:c.getBoundingClientRect().width,D:SB.D}");
  check("HD canvas on a 2x phone", hd.w === 1688 && Math.round(hd.css) === 390, hd);

  // rotate a tablet in the middle of a level (a phone always has the wide picture: tools/upright-test.mjs): HUD, buttons, darkness and camera follow the new size; Pip keeps flying
  await ev("localStorage.setItem('scaredybat.scheme','keys'); SB.play.restart(); await sleep(900); for(let i=0;i<40;i++) SB.play.w.step(1/60,{mx:1,flap:i%12==0}); return 1");
  const before = await ev("return {x:SB.play.w.bat.x|0}");
  await size(960, 600, true); await sleep(700);
  await shot("rotate-landscape");
  const rot = await ev(`const s=SB.play,c=s.cameras.main,b=s.w.bat;const sx=(b.x-c.worldView.x)*c.zoom/SB.D,sy=(b.y-c.worldView.y)*c.zoom/SB.D;
    const hb=s.pauseBtn.getBounds(), up=s.input2.btnPos.up;
    return {vw:SB.vw(),vh:SB.vh(),sx:sx|0,sy:sy|0,dark:[s.dark.width,s.dark.height],need:[Math.ceil(SB.vw()/s.baseZoom),Math.ceil(SB.vh()/s.baseZoom)],pause:[hb.x|0,hb.y|0],up:up.map(Math.round),bx:b.x|0}`);
  check("rotate mid-level: layout follows (Pip on screen, darkness covers, buttons inside)", rot.vw === 960 && rot.sx > 0 && rot.sx < 960 && rot.sy > 0 && rot.sy < 600 && rot.dark[0] >= rot.need[0] && rot.dark[1] >= rot.need[1] && rot.up[0] < 960 && rot.up[1] < 600 && rot.pause[0] === 16, { before, rot });
  await size(600, 960, true); await sleep(700);
  await shot("rotate-back-portrait");
  const rot2 = await ev("const s=SB.play;return {vw:SB.vw(),up:s.input2.btnPos.up.map(Math.round),dark:[s.dark.width,s.dark.height]}");
  check("rotate back to portrait", rot2.vw === 600 && rot2.up[0] < 600 && rot2.up[1] < 960, rot2);

  // the tab hides mid-level: the game pauses itself; coming back keeps the Pause card up and the world still
  await size(1280, 720); await go("go&level=2");
  await ev("for(let i=0;i<30;i++) SB.play.w.step(1/60,{mx:1}); return 1");
  await ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'}); document.dispatchEvent(new Event('visibilitychange')); await sleep(300); return 1");
  const t1 = await ev("return SB.play.w.t");
  await ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'visible'}); document.dispatchEvent(new Event('visibilitychange')); await sleep(800); return 1");
  const hid = await ev("return {paused:SB.game.scene.isPaused('Play'),pause:SB.game.scene.isActive('Pause'),t:SB.play.w.t}");
  check("tab hidden: game pauses and stays paused when it comes back", hid.paused && hid.pause && hid.t === t1, { t1, hid });
  await shot("tab-back-paused");

  // a bump: the last friend in line runs back to where it was found, Pip goes to the checkpoint
  await go("go&level=0");
  const bump = await ev(`const w=SB.play.w,f=w.friends[0];f.found=true;f.state='line';f.joined=w.t;f.x=w.bat.x+40;f.y=w.bat.y;w.bump('test');
    for(let i=0;i<5;i++) w.step(1/60,{});return {state:f.state,atHome:Math.abs(f.x-f.ox)<1&&Math.abs(f.y-f.oy)<1,bat:[w.bat.x,w.bat.y],cp:[w.checkpoint.x,w.checkpoint.y],bumps:w.bumps}`);
  check("bump: last friend runs back, Pip to checkpoint", bump.state === "lost" && bump.atHome && bump.bumps === 1, bump);

  // win level 1 for real (pilot), then stars / gems / unlock are saved and Level Select shows them after a reload
  await go("auto&level=0", 2000);
  await ev("for(let i=0;i<300&&!SB.play.overlay;i++) await sleep(200); return 1");
  await shot("win-card");
  const win = await ev("return {save:JSON.parse(localStorage.getItem('scaredybat.v1')),card:!!SB.play.overlay}");
  check("win: stars and gems saved", win.card && win.save.stars[0] === 3 && win.save.gems[0] === 3, win);
  await go("scene=Select");
  const sel = await ev("const s=SB.game.scene.getScene('Select');return {gems:s.gems.list[1].text,open2:SB.save.unlocked(1),open3:SB.save.unlocked(2),next:s.firstOpen()}");
  check("level select after a reload: gems 3/60, cave 2 open, cave 3 locked, next = cave 2", sel.gems === "3/60" && sel.open2 && !sel.open3 && sel.next === 1, sel);
  await shot("select-after-win");

  // settings kept after a reload (sound settings only: every test stays muted)
  await ev("SB.prefs.set('sfx',0.25); SB.prefs.set('text','large'); SB.saveScheme('tap'); return 1");
  await go("scene=Settings");
  const set = await ev("const s=SB.game.scene.getScene('Settings');return {sfx:s.rowsDef[1].ctl[0].value,text:SB.prefs.get('text'),scheme:SB.defaultScheme()}");
  check("settings kept after reload", set.sfx === 0.25 && set.text === "large" && set.scheme === "tap", set);
  await shot("settings-large-text");
  await ev("SB.prefs.reset(); return 1");

  // story panels: rotate during the story, the panel stays inside the screen
  await size(600, 960, true); await go("story=area2");
  await size(960, 600, true); await sleep(600);
  const st = await ev("const s=SB.game.scene.getScene('Story'),b=s.img.getBounds();return {x0:b.x|0,y0:b.y|0,x1:b.right|0,y1:b.bottom|0,vw:SB.vw(),vh:SB.vh()}");
  check("story panel fits after rotation", st.x0 >= 0 && st.y0 >= 0 && st.x1 <= st.vw && st.y1 <= st.vh, st);
  await shot("story-rotated");

  // audio goes quiet when the tab hides (this one page runs without ?mute, but Chrome itself is --mute-audio)
  await size(1280, 720);
  await send("Page.navigate", { url: base.replace("?mute", "?go&level=0") }); await sleep(2600);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowUp", code: "ArrowUp", windowsVirtualKeyCode: 38 });
  await ev("SB.audio.init(); await sleep(300); return 1");
  const a0 = await ev("return SB.audio.state()");
  await ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true}); document.dispatchEvent(new Event('visibilitychange')); await sleep(300); return 1");
  const a1 = await ev("return SB.audio.state()");
  await ev("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false}); document.dispatchEvent(new Event('visibilitychange')); await sleep(300); return 1");
  const a2 = await ev("return SB.audio.state()");
  check("audio suspends while the tab is hidden and resumes after", a1 === "suspended" && a2 === "running", { a0, a1, a2 });

  check("no page errors", errors.length === 0, errors);
  ws.close();
} finally { if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); }
process.exit(fails ? 1 : 0);
