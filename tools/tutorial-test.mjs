// The guided first cave with real input: every prompt must stay until the player does it, then move on.
// node tools/tutorial-test.mjs [keys|drag|tap] [shotDir]   (headless, muted; exit 1 on any failure)
import { open, sleep } from "./cdp.mjs";
import { mkdirSync } from "node:fs";

const scheme = process.argv[2] || "keys", shots = process.argv[3] || "";
const touch = scheme !== "keys";
const t = await open(touch ? { width: 390, height: 844, touch: true, dpr: 2 } : { width: 1280, height: 720, dpr: 2 });
let fails = 0;
const check = (name, ok, info = "") => { if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", `[${scheme}]`, name, ok ? "" : JSON.stringify(info)); };
const P = "SB.game.scene.getScene('Play')";
const step = () => t.ev(`${P}.tut?${P}.tut.step.id:''`);
const text = () => t.ev(`${P}.tut?${P}.tut.text.text:''`);
if (shots) mkdirSync(shots, { recursive: true });
const shot = async (name) => shots && t.shot(`${shots}/tutorial-${scheme}-${name}.jpg`);
const batScreen = () => t.ev(`(()=>{const s=${P},c=s.cameras.main,b=s.w.bat,k=c.zoom/SB.D;return [(b.x-c.worldView.x)*k,(b.y-c.worldView.y)*k]})()`);
try {
  await t.go(""); await t.clear(); await t.ev(`SB.saveScheme('${scheme}'); SB.save.setSeen('intro')`);
  await t.go("level=0"); await sleep(800);
  if (touch) await t.click(420, 195); else await t.key("Enter");
  await sleep(900);
  check("the tutorial starts on cave 1", await step() === "fly", await step());
  await shot("1-fly");
  await sleep(2500);
  check("the fly step waits while the player does nothing", await step() === "fly");
  // fly
  const fly = async (ms) => {
    if (scheme === "keys") { await t.keyDown("ArrowRight"); await sleep(ms); await t.keyUp("ArrowRight"); }
    else if (scheme === "drag") { const [x, y] = await batScreen(); await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x + 60, y, id: 1 }] }); for (let i = 1; i < ms / 70; i++) { await t.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: Math.min(820, x + 60 + 10 * i), y, id: 1 }] }); await sleep(70); } await t.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
    else { const [x, y] = await batScreen(); await t.click(x + 150, y, 40); await sleep(ms); }
  };
  await fly(900);
  await sleep(500);
  check("flying moves on to the ping step", await step() === "ping", { step: await step(), text: await text() });
  await shot("2-ping");
  await t.press(`${P}.pauseBtn`);
  await t.press("SB.game.scene.getScene('Pause').btns.find((b)=>b.list.some((o)=>o.text==='Restart'))");
  await sleep(1200);
  check("a restart of cave 1 keeps the tutorial", await step() === "fly", await step());
  await fly(900); await sleep(500);
  await sleep(2000);
  check("the ping step waits until a ping", await step() === "ping", await step());
  if (scheme === "keys") await t.key(" ");
  else if (scheme === "drag") { const [x, y] = await batScreen(); await t.click(x + 40, y + 120, 40); }
  else { const [x, y] = await batScreen(); await t.click(x, y + 120, 420); }
  await sleep(600);
  check("a ping moves on", !["fly", "ping", ""].includes(await step()), { step: await step(), text: await text() });
  await shot("3-after-ping");
  // the in-page pilot plays the rest; each prompt must still show in turn, always in the HUD row and never over Pip
  const seen = new Set(), over = new Set();
  await t.ev(`${P}.pilot = SB.autoPilot(${P}.w)`);
  for (let i = 0; i < 400 && (await step()) !== "home" && (await step()) !== ""; i++) {
    const id = await step();
    if (!seen.has(id)) { seen.add(id); await sleep(350); await shot(`4-${id}`); }
    if (await t.ev(`(()=>{const s=${P};if(!s.tut)return false;const b=SB.box(s.tut.card),c=s.cameras.main,k=c.zoom/SB.D,p=s.w.bat;return (p.y-18-c.worldView.y)*k<b.bottom})()`)) over.add(id);
    await sleep(100);
  }
  // (the gem step is skipped when he grabs one while the pink one shows)
  check("the pink, gem or find, and join steps show while playing", seen.has("join") && (seen.has("gem") || seen.has("find")) && await step() === "home", { step: await step(), seen: [...seen] });
  check("the strip never covers Pip", !over.size, [...over]);
  await shot("7-home");
  await t.ev(`${P}.pilot = SB.autoPilot(${P}.w)`);
  for (let i = 0; i < 400 && !(await t.ev(`${P}.w.done`)); i++) await sleep(100);
  await sleep(600);
  check("leading Moley home finishes the tutorial and the cave", await t.ev(`${P}.w.done`) && !(await t.ev(`!!${P}.tut`)) && await t.ev("SB.save.seen('tutorial')"));
  await sleep(1500);
  await shot("8-clear");
  await t.go("level=0"); await sleep(800);
  if (touch) await t.click(420, 195); else await t.key("Enter");
  await sleep(800);
  check("finished once: cave 1 plays without the tutorial next time", !(await t.ev(`!!${P}.tut`)));
  check("no page errors", t.errors.length === 0, t.errors);
} catch (e) { fails++; console.log("FAIL (crashed)", e.message); }
finally { await t.close(); }
process.exit(fails ? 1 : 0);
