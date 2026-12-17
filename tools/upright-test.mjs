// A phone held upright: the game lies on its side, touches land where they should, turning the phone mid-cave works.
// node tools/upright-test.mjs [shotDir]   (headless, muted; exit 1 on any failure)
import { open, sleep } from "./cdp.mjs";
import { mkdirSync } from "node:fs";

const shots = process.argv[2] || "";
if (shots) mkdirSync(shots, { recursive: true });
let fails = 0;
const check = (name, ok, info = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : JSON.stringify(info)); };
const S = (k) => `SB.game.scene.getScene('${k}')`;
const t = await open({ width: 390, height: 844, touch: true, dpr: 2 });
const box = () => t.ev("(()=>{const r=SB.game.canvas.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round)})()");
try {
  await t.go(""); await t.clear(); await t.ev("SB.save.setSeen('intro')"); await t.go("");
  check("the game is wide", await t.ev("SB.vw()===844&&SB.vh()===390"), await t.ev("[SB.vw(),SB.vh()]"));
  check("and fills the upright screen", (await box()).join() === "0,0,390,844", await box());
  if (shots) await t.shot(`${shots}/title.jpg`);
  await t.press(`${S("Title")}.gear`);
  check("a tap on Settings opens it", (await t.scenes()).includes("Settings"), await t.scenes());
  const bar = await t.ev(`(()=>{const s=${S("Settings")};const r=s.children.list.find(o=>o.type==='Text'&&o.text==='Music');const b=r.getBounds();return [b.x,b.centerY]})()`);
  const vol = () => t.ev("SB.prefs.get('music')");
  const v0 = await vol();
  await t.click(bar[0] + 130, bar[1]); await sleep(200); const v1 = await vol();
  await t.click(bar[0] + 280, bar[1]); await sleep(200); const v2 = await vol();
  check("the music slider follows the finger along its length", v1 < v2, { v0, v1, v2 });
  await t.press(`${S("Settings")}.close`);
  check("Done closes it", !(await t.scenes()).includes("Settings"));
  await t.press(`${S("Title")}.play`); await sleep(400);
  check("Play opens the caves", (await t.scenes()).includes("Select"), await t.scenes());
  await t.go("level=2"); await sleep(800); await t.click(420, 195); await sleep(700);
  const at = () => t.ev(`(()=>{const b=${S("Play")}.w.bat;return [b.x,b.y]})()`);
  const scr = () => t.ev(`(()=>{const s=${S("Play")},c=s.cameras.main,b=s.w.bat,k=c.zoom/SB.D;return [(b.x-c.worldView.x)*k,(b.y-c.worldView.y)*k]})()`);
  const hold = async (dx, dy) => { const [x, y] = await scr(); await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x + dx, y: y + dy, id: 1 }] }); for (let i = 0; i < 8; i++) { await sleep(70); await t.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + dx + i, y: y + dy, id: 1 }] }); } await t.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(150); };
  const a = await at(); await hold(110, 0); const b = await at(); await hold(0, -90); const c = await at();
  check("Pip flies to the finger: right, then up", b[0] > a[0] + 20 && Math.abs(b[1] - a[1]) < 30 && c[1] < b[1] - 15, { a, b, c });
  if (shots) await t.shot(`${shots}/cave.jpg`);
  // turn the phone while playing, and back
  const turn = async (w, h) => { await t.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await sleep(700); };
  await turn(844, 390);
  check("turned on its side: the same wide game, the cave goes on", (await box()).join() === "0,0,844,390" && await t.ev(`SB.vw()===844&&${S("Play")}.started&&!${S("Play")}.w.done`), await box());
  await turn(390, 844);
  check("and back upright", (await box()).join() === "0,0,390,844" && await t.ev("SB.vw()===844"), await box());
  // a tablet held upright keeps the upright layout
  await turn(768, 1024);
  check("a tablet is not turned", (await box()).join() === "0,0,768,1024" && await t.ev("SB.vw()===768"), await box());
  check("no page errors", !t.errors.length, t.errors);
} catch (e) { fails++; console.log("FAIL (crashed)", e.message); }
finally { await t.close(); }
process.exit(fails ? 1 : 0);
