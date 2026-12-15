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
const step = () => t.ev(`${P}.tut?${P}.tut.k:-1`);
const text = () => t.ev(`${P}.tut?${P}.tut.text.text:''`);
if (shots) mkdirSync(shots, { recursive: true });
const shot = async (name) => shots && t.shot(`${shots}/tutorial-${scheme}-${name}.jpg`);
const batScreen = () => t.ev(`(()=>{const s=${P},c=s.cameras.main,b=s.w.bat,k=c.zoom/SB.D;return [(b.x-c.worldView.x)*k,(b.y-c.worldView.y)*k]})()`);
try {
  await t.go(""); await t.clear(); await t.ev(`SB.saveScheme('${scheme}'); SB.save.setSeen('intro')`);
  await t.go("level=0"); await sleep(800);
  if (touch) await t.click(195, 420); else await t.key("Enter");
  await sleep(900);
  check("the tutorial starts on cave 1", await step() === 0, await step());
  await shot("1-fly");
  await sleep(2500);
  check("step 1 (fly) waits while the player does nothing", await step() === 0);
  // fly
  if (scheme === "keys") { await t.keyDown("ArrowRight"); await sleep(900); await t.keyUp("ArrowRight"); }
  else if (scheme === "drag") { const [x, y] = await batScreen(); await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1 }] }); for (let i = 1; i < 12; i++) { await t.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + 12 * i, y, id: 1 }] }); await sleep(70); } await t.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); }
  else { const [x, y] = await batScreen(); await t.click(x + 150, y, 40); await sleep(1200); }
  await sleep(500);
  check("flying moves on to step 2 (ping)", await step() === 1, { k: await step(), text: await text() });
  await shot("2-ping");
  await sleep(2000);
  check("step 2 waits until a ping", await step() === 1);
  if (scheme === "keys") await t.key(" ");
  else if (scheme === "drag") { const [x, y] = await batScreen(); await t.click(x + 40, y + 120, 40); }
  else { const [x, y] = await batScreen(); await t.click(x, y + 120, 420); }
  await sleep(600);
  check("a ping moves on (to finding Moley, or past it if the ping found him)", await step() >= 2, { k: await step(), text: await text() });
  await shot("3-after-ping");
  // the in-page pilot plays the middle steps (find, follow, gem); each prompt must still show in turn
  const seen = new Set([await step()]);
  await t.ev(`${P}.pilot = SB.autoPilot(${P}.w)`);
  for (let i = 0; i < 300 && (await step()) < 5 && (await step()) >= 0; i++) { await sleep(100); seen.add(await step()); if ((await step()) === 4 && !seen.has("shot4")) { seen.add("shot4"); await shot("5-gem"); } }
  check("find, follow and gem steps each pass while playing", await step() === 5, { k: await step(), seen: [...seen] });
  await t.ev(`${P}.pilot = null`);
  await shot("6-pause");
  await sleep(1500);
  check("the pause step waits", await step() === 5);
  await t.press(`${P}.pauseBtn`);
  check("pausing alone does not finish the step", await step() === 5);
  await t.press("SB.game.scene.getScene('Pause').btns[0]");
  await sleep(300);
  check("Resume moves on to the last step (home)", await step() === 6, await step());
  await shot("7-home");
  await t.ev(`${P}.pilot = SB.autoPilot(${P}.w)`);
  for (let i = 0; i < 400 && !(await t.ev(`${P}.w.done`)); i++) await sleep(100);
  await sleep(600);
  check("leading Moley home finishes the tutorial and the cave", await t.ev(`${P}.w.done`) && !(await t.ev(`!!${P}.tut`)) && await t.ev("SB.save.seen('tutorial')"));
  await sleep(1500);
  await shot("8-clear");
  await t.go("level=0"); await sleep(800);
  if (touch) await t.click(195, 420); else await t.key("Enter");
  await sleep(800);
  check("finished once: cave 1 plays without the tutorial next time", !(await t.ev(`!!${P}.tut`)));
  check("no page errors", t.errors.length === 0, t.errors);
} catch (e) { fails++; console.log("FAIL (crashed)", e.message); }
finally { await t.close(); }
process.exit(fails ? 1 : 0);
