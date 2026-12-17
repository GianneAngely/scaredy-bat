// UI audit in headless Chrome (muted): every screen at desktop, phone and tablet sizes (touch on phone/tablet).
// For each screen it saves a screenshot and checks: no page errors, every tappable thing at least 44x44 CSS px,
// no UI text smaller than 18 CSS px, no two HUD/menu items overlapping, and balanced spacing: every scene lists its
// panels and edge groups in scene.spacing(); a panel's content must sit in the panel's inner box (panel minus its
// padding) with |top - bottom| <= 4 px and |left - right| <= 4 px (unless the check says header: true), an area's
// content likewise inside its area, and items pinned to screen edges must have the same margin on every side named.
// node tools/ui-audit.mjs <outdir>
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const out = process.argv[2] || "report/final-1130/ui";
const onlyScr = process.argv[3] ? process.argv[3].split(",") : null, onlySz = process.argv[4] ? process.argv[4].split(",") : null;
mkdirSync(out, { recursive: true });
const SIZES = { desk: [1280, 720, false], itch: [960, 600, false], big: [1440, 900, false], short: [1280, 620, false], phone: [390, 844, true], small: [360, 640, true], phoneL: [844, 390, true], bar: [873, 312, true], tabP: [768, 1024, true], tabL: [1024, 768, true] };
const STARS = `localStorage.setItem('scaredybat.v1','{"stars":{"0":3,"1":2,"2":3,"3":1},"gems":{"0":3,"1":2,"2":3,"3":1},"seen":{"intro":1}}');`;
const SCREENS = {
  title: ["", ""],
  select: ["scene=Select", `${STARS} SB.game.scene.getScene('Select').scene.restart(); await sleep(500);`],
  settings: ["scene=Settings", ""],
  story: ["story=intro", ""],
  start: ["level=2", ""],
  hud: ["go&level=19", "await sleep(1500);"],
  pause: ["go&level=19", "await sleep(800); SB.play.pauseGame(); await sleep(500);"],
  confirm: ["go&level=19", "await sleep(800); SB.play.pauseGame(); await sleep(400); SB.game.scene.getScene('Pause').leave(); await sleep(500);"],
  touch: ["go&level=4", "localStorage.setItem('scaredybat.scheme','keys'); SB.play.restart(); await sleep(1500);"],
  tutorial: ["level=0&tutorial", "await sleep(700); SB.play.input.keyboard.emit('keydown', { key: 'x' }); await sleep(900);"],
  clear: ["go&level=0", "const w=SB.play.w; w.gems.forEach(g=>{g.seen=g.got=true}); w.friends.forEach(f=>{f.found=true;f.state='home'}); w.step(1/60,{}); await sleep(2600);"],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MEASURE = `(() => {
  const res = { small: [], tiny: [], overlap: [], spacing: [], gaps: [], buttons: [] }, boxes = [];
  // a card with a main action: exactly one primary (teal) button, on the win card in the middle; a button row is
  // aligned (one centre line) with equal gaps
  for (const sc of SB.game.scene.getScenes(true)) {
    const bs = sc.overlay?.btns || (sc.scene.key === 'Pause' ? sc.btns : null);
    if (!bs || !bs.length) continue;
    const name = sc.scene.key + (sc.overlay ? ' card' : ''), prim = bs.filter((b) => b.bg.texture.key === 'btn_primary');
    if (prim.length !== 1) res.buttons.push(name + ': ' + prim.length + ' primary buttons');
    // (a row, a column or a grid: buttons in rows by their centre line; every row's gaps equal, columns line up)
    const rows = [];
    for (const b of bs) { const r = rows.find((q) => Math.abs(q[0].y - b.y) < 2); if (r) r.push(b); else rows.push([b]); }
    if (sc.overlay && bs.length === 3 && prim[0] !== bs[1]) res.buttons.push(name + ': the primary is not in the middle');
    const gaps = rows.flatMap((r) => r.slice(1).map((b, i) => SB.box(b).x - SB.box(r[i]).right));
    if (gaps.length && Math.max(...gaps) - Math.min(...gaps) > 2) res.buttons.push(name + ': uneven gaps ' + gaps.map(Math.round).join('/'));
    rows.forEach((r) => r.forEach((b, i) => { if (rows[0].length === r.length && Math.abs(b.x - rows[0][i].x) > 1) res.buttons.push(name + ': columns do not line up'); }));
  }
  for (const sc of SB.game.scene.getScenes(true)) for (const c of sc.spacing?.() || []) {
    const W = SB.vw(), H = SB.vh(), r = (v) => Math.round(v);
    if (c.kind === 'edges') {
      const m = c.parts.map(([o, side]) => { const b = SB.box(o); return side === 'l' ? b.x : side === 'r' ? W - b.right : side === 't' ? b.y : H - b.bottom; });
      res.gaps.push(sc.scene.key + ':' + c.name + ' edges ' + m.map(r).join('/'));
      if (Math.max(...m) - Math.min(...m) > 4) res.spacing.push(sc.scene.key + ':' + c.name + ' edge margins ' + m.map(r).join('/'));
      continue;
    }
    // rows of controls that must start and end on the same two lines
    if (c.kind === 'lines') {
      const bs = c.rows.map((q) => SB.bbox(q)), dl = Math.max(...bs.map((b) => b.x)) - Math.min(...bs.map((b) => b.x)), dr = Math.max(...bs.map((b) => b.right)) - Math.min(...bs.map((b) => b.right));
      if (dl > 1 || dr > 1) res.spacing.push(sc.scene.key + ':' + c.name + ' do not line up, left ' + r(dl) + ' right ' + r(dr));
      continue;
    }
    if (c.kind === 'panel' && sc.head && !(sc.close && Math.abs(sc.close.y - sc.head.y) < 4) && Math.abs(sc.head.x - c.card.x) > 2) res.spacing.push(sc.scene.key + ': the heading is ' + r(sc.head.x - c.card.x) + ' px off the middle of its card');
    let box = c.box;
    if (c.kind === 'panel') { const cb = c.card.getBounds(); box = new Phaser.Geom.Rectangle(cb.x + c.pad, cb.y + c.pad, cb.width - 2 * c.pad, cb.height - 2 * c.pad); }
    const b = SB.bbox(c.items), l = b.x - box.x, rr = box.right - b.right, t = b.y - box.y, bo = box.bottom - b.bottom;
    res.gaps.push(sc.scene.key + ':' + c.name + ' l/r/t/b ' + [l, rr, t, bo].map(r).join('/'));
    if (Math.abs(l - rr) > 4 || (!c.header && Math.abs(t - bo) > 4) || Math.min(l, rr, t, bo) < -1) res.spacing.push(sc.scene.key + ':' + c.name + ' l/r/t/b ' + [l, rr, t, bo].map(r).join('/'));
  }
  for (const sc of SB.game.scene.getScenes(true)) {
    const play = sc.scene.key === 'Play', walk = (list, parentVisible = true) => {
      for (const o of list) {
        if (!o.visible || o.alpha === 0 || !parentVisible) continue;
        if (play && sc.ui && !sc.hudObjs.includes(o) && !o.parentContainer) continue;
        let b = o.getBounds?.();
        // containers: measure the tap area itself (their bounds only cover what is drawn)
        if (o.input?.hitArea && o.type === 'Container') { const m = o.getWorldTransformMatrix(), hw = o.input.hitArea.width * Math.abs(m.scaleX), hh = o.input.hitArea.height * Math.abs(m.scaleY); b = new Phaser.Geom.Rectangle(m.tx - hw / 2, m.ty - hh / 2, hw, hh); }
        if (o.input?.enabled && b && b.width > 0) {
          if (Math.min(b.width, b.height) < 44) res.small.push(sc.scene.key + ':' + (o.label?.text ?? o.type) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
          if (b.width < SB.vw() * 0.9) boxes.push([sc.scene.key + ':' + (o.label?.text ?? o.type), b]);
        }
        if (o.type === 'Text' && o.text.trim()) {
          const m = o.getWorldTransformMatrix(), px = parseFloat(o.style.fontSize) * Math.abs(m.scaleY);
          if (px < 17.5) res.tiny.push(sc.scene.key + ': "' + o.text.slice(0, 24) + '" ' + px.toFixed(1) + 'px');
        }
        if (o.list) walk(o.list, true);
      }
    };
    walk(sc.children.list);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i][1], b = boxes[j][1];
    if (Phaser.Geom.Rectangle.Intersection(a, b).width > 2 && Phaser.Geom.Rectangle.Intersection(a, b).height > 2) res.overlap.push(boxes[i][0] + ' x ' + boxes[j][0]);
  }
  return JSON.stringify(res);
})()`;

let bad = 0;
const gapLog = [];
const port = 9300 + Math.floor(Math.random() * 500);
const PROFILE = mkdtempSync(join(tmpdir(), "ua-")); // throwaway Chrome profile, removed at the end
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--mute-audio", "--hide-scrollbars", "--allow-file-access-from-files", `--remote-debugging-port=${port}`, `--user-data-dir=${PROFILE}`, "about:blank"], { stdio: "ignore" });
try {
  let page;
  for (let i = 0; i < 50 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === "page"); } catch { await sleep(200); } }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let seq = 0, errors = [];
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { pending.get(m.id)?.(m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((r) => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  // a busy machine can drop an evaluate during navigation: try again once
  const ev = async (expr) => {
    for (let k = 0; k < 2; k++) { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.result) return r.result.result.value; await sleep(1500); }
    return undefined;
  };
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }); // headless: never "hidden" (that pauses the game)
  await send("Runtime.enable");
  for (const [sname, [w, h, touch]] of Object.entries(SIZES)) {
    if (onlySz && !onlySz.includes(sname)) continue;
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: touch });
    await send("Emulation.setTouchEmulationEnabled", { enabled: touch, maxTouchPoints: touch ? 5 : 0 });
    await send("Emulation.setEmitTouchEventsForMouse", { enabled: touch });
    for (const [scr, [q, js]] of Object.entries(SCREENS)) {
      if (onlyScr && !onlyScr.includes(scr)) continue;
      errors = [];
      await send("Page.navigate", { url: `file://${resolve(import.meta.dirname, "../index.html")}?mute${q ? "&" + q : ""}` });
      await sleep(2600);
      if (js) await ev(`(async()=>{const sleep=(ms)=>new Promise(r=>setTimeout(r,ms)); ${js} return 1})()`);
      const raw = await ev(MEASURE);
      if (raw === undefined) { bad++; console.log("FAIL", `${scr}-${sname}`, "page did not answer"); continue; }
      const r = JSON.parse(raw);
      const shot = await send("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(out, `${scr}-${sname}.png`), Buffer.from(shot.result.data, "base64"));
      const issues = [...errors.map((e) => "ERROR " + e), ...r.small.map((s) => "SMALL " + s), ...r.tiny.map((s) => "TINY " + s), ...r.overlap.map((s) => "OVERLAP " + s), ...r.spacing.map((s) => "SPACING " + s), ...r.buttons.map((s) => "BUTTONS " + s)];
      gapLog.push(`${scr}-${sname}: ${r.gaps.join(" | ")}`);
      if (issues.length) bad++;
      console.log(issues.length ? "FAIL" : "ok  ", `${scr}-${sname}`, issues.join(" | "));
    }
  }
  ws.close();
  writeFileSync(join(out, "spacing-measurements.txt"), gapLog.join("\n") + "\n");
} finally { if (chrome.exitCode === null && chrome.signalCode === null) { chrome.kill(); await new Promise((r) => chrome.once("exit", r)); } rmSync(PROFILE, { recursive: true, force: true }); }
process.exit(bad ? 1 : 0);
