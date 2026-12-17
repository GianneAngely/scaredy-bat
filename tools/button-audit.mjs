// Presses every button and shortcut on every screen with real mouse / touch / key events (headless, muted) and
// checks that each one does what its label says, including the orders that matter (each title button first,
// cards on top of cards, back buttons). node tools/button-audit.mjs [touch]   exit 1 on any failure
import { open, sleep } from "./cdp.mjs";

const touch = process.argv[2] === "touch";
const t = await open(touch ? { width: 390, height: 844, touch: true } : { width: 1280, height: 720 });
let fails = 0, n = 0;
const check = (name, ok, info = "") => { n++; if (!ok) fails++; console.log(ok ? "PASS" : "FAIL", name, ok ? "" : JSON.stringify(info)); };
const S = (k) => `SB.game.scene.getScene('${k}')`;
const active = async () => (await t.scenes()).join(",");
const fresh = async (q = "") => { await t.go(""); await t.clear(); await t.go(q); await sleep(q ? 600 : 2600); };
const playing = () => t.ev(`(()=>{const s=${S("Play")};return !!s&&s.scene.isActive()&&!s.scene.isPaused()&&s.started&&!s.overlay})()`);
const bat = () => t.ev(`[${S("Play")}.w.bat.x|0,${S("Play")}.w.bat.y|0]`);
// a card takes taps and keys a moment after it opens, in game time (so a held key cannot skip it); a slow headless page
// gets there later than the clock
const cardReady = async () => { for (let i = 0; i < 50 && !(await t.ev(`${S("Play")}.input.keyboard.listenerCount("keydown")`)); i++) await sleep(100); };
const startCard = async () => { await cardReady(); if (touch) await t.click(420, 195); else await t.key("Enter"); await sleep(700); };

try {
  // ---- Title: every button first, on a fresh save ----
  await fresh();
  check("title has no Story button (the intro plays at the first Play)", await t.ev(`${S("Title")}.story===undefined`));
  await t.press(`${S("Title")}.gear`);
  check("title Settings opens Settings over the title", (await active()) === "Title,Settings" && await t.ev(`${S("Title")}.scene.isPaused()`), await active());
  await t.press(`${S("Settings")}.close`);
  check("Settings Done returns to a working title", (await active()) === "Title" && !(await t.ev(`${S("Title")}.scene.isPaused()`)), await active());
  await t.press(`${S("Title")}.play`); await sleep(500);
  check("title Play on a fresh save starts the intro story", (await active()) === "Story" && await t.ev(`${S("Story")}.story`) === "intro");
  // Story: tap / key advance, Skip and Esc end it
  const k0 = await t.ev(`${S("Story")}.k`);
  if (touch) await t.click(300, 195); else await t.click(640, 300);
  await sleep(500);
  check("story: a tap / click shows the next page", await t.ev(`${S("Story")}.k`) === k0 + 1);
  await t.key("ArrowRight"); await sleep(500);
  check("story: a key shows the next page", await t.ev(`${S("Story")}.k`) === k0 + 2);
  check("story: every page has words", await t.ev(`${S("Story")}.texts.length===${S("Story")}.keys.length && ${S("Story")}.cap.text.length>10`));
  await t.press(`${S("Story")}.skip`); await sleep(700);
  check("story Skip goes to cave 1 (start card)", (await active()) === "Play" && await t.ev(`${S("Play")}.levelIdx`) === 0 && await t.ev(`!!${S("Play")}.overlay`), await active());
  await startCard();
  check("start card closes on a tap / key and the tutorial starts", await playing() && await t.ev(`!!${S("Play")}.tut`));
  // tutorial: Skip tutorial
  await t.press(`${S("Play")}.tut.skip`);
  check("Skip tutorial ends the tutorial and keeps playing", !(await t.ev(`!!${S("Play")}.tut`)) && await playing() && await t.ev("SB.save.seen('tutorial')"));

  // Title again: Enter / Space start, and Play after the intro goes to the cave list
  await t.go(""); await sleep(2600);
  if (!touch) {
    await t.key("Enter"); await sleep(700);
    check("title Enter: intro seen, opens the cave list", (await active()) === "Select", await active());
    await t.go(""); await sleep(2600);
    await t.key(" "); await sleep(700);
    check("title Space: opens the cave list", (await active()) === "Select", await active());
    await t.go(""); await sleep(2600);
  }
  await t.press(`${S("Title")}.play`); await sleep(500);
  check("title Play after the intro opens the cave list", (await active()) === "Select", await active());

  // ---- Level select ----
  await t.press(`${S("Select")}.back`);
  check("cave list Back returns to the title", (await active()) === "Title");
  await t.press(`${S("Title")}.play`); await sleep(400);
  await t.press(`${S("Select")}.rows[0].cells[1]`);
  check("a locked cave stays on the list and says why", (await active()) === "Select" && (await t.ev(`${S("Select")}.msg.text`)).includes("Finish cave 1"), await t.ev(`${S("Select")}.msg.text`));
  if (!touch) { await t.key("Escape"); await sleep(500); check("cave list Esc returns to the title", (await active()) === "Title"); await t.press(`${S("Title")}.play`); await sleep(400); }
  await t.press(`${S("Select")}.rows[0].cells[0]`); await sleep(400);
  check("cave 1 cell opens cave 1", (await active()) === "Play" && await t.ev(`${S("Play")}.levelIdx`) === 0);
  await startCard();

  // ---- In a cave: HUD and shortcuts ----
  await t.press(`${S("Play")}.pauseBtn`);
  check("II opens the pause card and freezes the cave", (await active()).includes("Pause") && await t.ev(`${S("Play")}.scene.isPaused()`));
  check("Pause Resume is the primary (teal) button, the rest cream", await t.ev(`(()=>{const b=${S("Pause")}.btns;return b[0].bg.texture.key==="btn_primary"&&b.slice(1).every((x)=>x.bg.texture.key==="btn_cream")})()`));
  await t.press(`${S("Pause")}.btns[0]`);
  check("Pause Resume plays on", await playing() && !(await active()).includes("Pause"));
  if (!touch) {
    await t.key("Escape"); await sleep(400);
    await t.key("Enter"); await sleep(400);
    check("Pause Enter = Resume", await playing() && !(await active()).includes("Pause"));
    await t.key("Escape"); await sleep(400);
    check("Esc pauses", (await active()).includes("Pause"));
    await t.key("Escape"); await sleep(400);
    check("Esc on the pause card resumes", await playing());
    await t.key("p"); await sleep(400);
    check("P pauses", (await active()).includes("Pause"));
    await t.key("p"); await sleep(400);
    check("P on the pause card resumes", await playing());
    const a = await bat();
    await t.keyDown("ArrowRight"); await sleep(500); await t.keyUp("ArrowRight");
    const b = await bat();
    await t.keyDown("w"); await sleep(400); await t.keyUp("w");
    const c = await bat();
    await t.keyDown("ArrowDown"); await sleep(600); await t.keyUp("ArrowDown");
    await sleep(500);
    const d = await bat();
    await sleep(1500);
    const e = await bat();
    check("arrows / WASD fly right, up and down; with no key Pip hovers in place", b[0] > a[0] + 40 && c[1] < b[1] - 30 && d[1] > c[1] + 30 && Math.abs(e[1] - d[1]) < 3 && Math.abs(e[0] - d[0]) < 3, { a, b, c, d, e });
    const p0 = await t.ev(`${S("Play")}.w.pingsUsed`);
    await t.key(" "); await sleep(300);
    check("Space pings", await t.ev(`${S("Play")}.w.pingsUsed`) === p0 + 1);
    const sch = await t.ev("SB.defaultScheme()");
    await t.key("c"); await sleep(300);
    check("C changes the control scheme", await t.ev("SB.defaultScheme()") !== sch);
    await t.key("c"); await t.key("c"); await sleep(300);
    check("C cycles back to the first scheme", await t.ev("SB.defaultScheme()") === sch);
    await sleep(1000);
    await t.ev(`window.__old=${S("Play")}.w;0`); // (a restart makes a new world; its clock alone depends on the machine's speed)
    await t.key("r"); await sleep(900);
    check("R restarts the cave", await t.ev(`${S("Play")}.w!==window.__old`) && await playing());
  } else {
    // touch: drag to fly, quick tap to ping (the default scheme on a phone)
    check("phones default to Drag", await t.ev("SB.defaultScheme()") === "drag");
    const a = await bat();
    const sp = await t.ev(`(()=>{const s=${S("Play")},c=s.cameras.main,b=s.w.bat,k=c.zoom/SB.D;return [(b.x-c.worldView.x)*k,(b.y-c.worldView.y)*k]})()`);
    await t.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: sp[0], y: sp[1], id: 1 }] });
    for (let i = 1; i <= 6; i++) { await t.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: sp[0] + 20 * i, y: sp[1], id: 1 }] }); await sleep(60); }
    await sleep(500);
    await t.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    const b = await bat();
    check("drag flies Pip toward the finger", b[0] > a[0] + 30, { a, b });
    const p0 = await t.ev(`${S("Play")}.w.pingsUsed`);
    await t.click(sp[0] + 60, sp[1] + 120, 40); await sleep(300);
    check("a quick tap pings", await t.ev(`${S("Play")}.w.pingsUsed`) === p0 + 1);
  }

  // ---- Pause card buttons ----
  await t.press(`${S("Play")}.pauseBtn`);
  await sleep(600);
  await t.ev(`window.__old=${S("Play")}.w;0`);
  await t.press(`${S("Pause")}.btns[1]`); await sleep(800);
  check("Pause Restart restarts the cave and plays", await t.ev(`${S("Play")}.w!==window.__old`) && await playing() && !(await active()).includes("Pause"));
  await t.press(`${S("Play")}.pauseBtn`);
  await t.press(`${S("Pause")}.btns[2]`);
  check("Pause Settings opens Settings over the pause card", (await active()).endsWith("Settings") && await t.ev(`${S("Pause")}.scene.isPaused()`), await active());
  // ---- Settings: every control ----
  for (const [i, v] of [[2, "tap"], [1, "keys"], [0, "keys"]].slice(0, 1)) await t.press(`${S("Settings")}.rowsDef[2].ctl[${i}]`);
  check("Settings Controls Drag/Tap/Keys saves the scheme", await t.ev("SB.defaultScheme()") === "drag");
  await t.press(`${S("Settings")}.rowsDef[2].ctl[1]`);
  check("Settings Controls Tap", await t.ev("SB.defaultScheme()") === "tap");
  await t.press(`${S("Settings")}.rowsDef[2].ctl[0]`);
  check("Settings Controls Keys", await t.ev("SB.defaultScheme()") === "keys");
  await t.press(`${S("Settings")}.rowsDef[3].ctl[1]`);
  check("Settings Motion Reduced", await t.ev("SB.prefs.get('motion')") === "reduced" && await t.ev("SB.calm()"));
  if (!touch) { await t.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 5, y: 5 }); await sleep(200); }
  check("the chosen option stays yellow after the tap / when the mouse leaves", await t.ev(`${S("Settings")}.rowsDef[3].ctl.map((b)=>b.bg.tint).join()`) === `${0xffffff},${0xffd35c}`, await t.ev(`${S("Settings")}.rowsDef[3].ctl.map((b)=>b.bg.tint).join()`));
  await t.press(`${S("Settings")}.rowsDef[3].ctl[0]`);
  check("Settings Motion Full", await t.ev("SB.prefs.get('motion')") === "full");
  await t.press(`${S("Settings")}.rowsDef[4].ctl[1]`);
  check("Settings Text Large", await t.ev("SB.prefs.get('text')") === "large");
  await t.press(`${S("Settings")}.rowsDef[4].ctl[0]`);
  check("Settings Text Normal (the card rebuilds and still works)", await t.ev("SB.prefs.get('text')") === "normal");
  for (const [row, key] of [[0, "music"], [1, "sfx"]]) {
    const r = await t.ev(`(()=>{const c=${S("Settings")}.rowsDef[${row}].ctl[0],b=SB.box(c),cam=c.scene.cameras.main;return [b.x-cam.scrollX,b.centerY-cam.scrollY,b.width]})()`);
    await t.click(r[0] + 20 + (r[2] - 40) * 0.25, r[1]); await sleep(300);
    const v = await t.ev(`SB.prefs.get('${key}')`);
    check(`Settings ${key === "sfx" ? "Sound" : "Music"} slider sets the volume where it is tapped`, Math.abs(v - 0.25) < 0.08, v);
  }
  // Reset stars: Keep, then Reset
  await t.ev("SB.save.setStars(0,3)");
  const resetBtn = `${S("Settings")}.extra.find(b=>b.label.text==='Reset stars')`;
  await t.press(resetBtn);
  check("Reset stars asks first", (await active()).endsWith("Confirm"));
  await t.press(`${S("Confirm")}.no`);
  check("Confirm Keep keeps the stars and returns to Settings", await t.ev("SB.save.stars(0)") === 3 && (await active()).endsWith("Settings") && !(await t.ev(`${S("Settings")}.scene.isPaused()`)));
  await t.press(resetBtn);
  await t.press(`${S("Confirm")}.yes`);
  check("Confirm Reset clears the stars and returns to Settings", await t.ev("SB.save.stars(0)") === 0 && (await active()).endsWith("Settings") && !(await t.ev(`${S("Settings")}.scene.isPaused()`)), await active());
  if (!touch) { await t.key("Escape"); await sleep(500); } else await t.press(`${S("Settings")}.close`);
  check("Settings Done / Esc returns to the pause card", (await active()).endsWith("Pause") && !(await t.ev(`${S("Pause")}.scene.isPaused()`)), await active());
  // Leave level: Stay, then Leave
  await t.press(`${S("Pause")}.btns[3]`);
  check("Leave level asks first", (await active()).endsWith("Confirm"));
  await t.press(`${S("Confirm")}.no`);
  check("Confirm Stay returns to the pause card", (await active()).endsWith("Pause") && !(await t.ev(`${S("Pause")}.scene.isPaused()`)));
  await t.press(`${S("Pause")}.btns[3]`);
  await t.press(`${S("Confirm")}.yes`); await sleep(400);
  check("Confirm Leave goes to the cave list", (await active()) === "Select", await active());

  // ---- Win card ----
  const win = async (lv) => { await t.go(`level=${lv}&go`); await sleep(900); await t.ev(`SB.save.setSeen('tutorial'); ${S("Play")}.w.done=true; ${S("Play")}.showClear(3)`); await sleep(900); };
  await win(0);
  // order Again | Next | Levels: Next in the middle is the main action (teal), the other two cream
  check("win card order is Again | Next | Levels", (await t.ev(`${S("Play")}.overlay.btns.map((b)=>b.label.text).join("|")`)) === "Again|Next|Levels");
  check("win card Next is the primary (teal) button, Again and Levels cream", await t.ev(`(()=>{const b=${S("Play")}.overlay.btns;return b[1].bg.texture.key==="btn_primary"&&b[0].bg.texture.key==="btn_cream"&&b[2].bg.texture.key==="btn_cream"&&(Math.abs(b[0].y-b[1].y)<2?b[0].x<b[1].x&&b[1].x<b[2].x:b[0].y<b[1].y&&b[1].y<b[2].y)})()`)); // (a row, or a column on phones: Next in the middle)
  await t.press(`${S("Play")}.overlay.btns[1]`); await sleep(700);
  check("win card Next opens the next cave", await t.ev(`${S("Play")}.levelIdx`) === 1 && (await active()) === "Play", await active());
  await win(1); await t.ev(`window.__old=${S("Play")}.w;0`);
  await t.press(`${S("Play")}.overlay.btns[0]`); await sleep(700);
  check("win card Again replays the same cave", await t.ev(`${S("Play")}.levelIdx`) === 1 && await t.ev(`${S("Play")}.w!==window.__old`) && !(await t.ev(`${S("Play")}.w.done`)));
  await win(1);
  await t.press(`${S("Play")}.overlay.btns[2]`); await sleep(700);
  check("win card Levels opens the cave list", (await active()) === "Select");
  await win(4);
  await t.press(`${S("Play")}.overlay.btns[1]`); await sleep(700);
  check("win card Next after the last cave of an area plays its story first", (await active()) === "Story" && await t.ev(`${S("Story")}.story`) === "area1");
  await t.press(`${S("Story")}.skip`); await sleep(900);
  check("that story's Skip goes on to the next cave", (await active()) === "Play" && await t.ev(`${S("Play")}.levelIdx`) === 5);
  if (!touch) {
    await win(2);
    await cardReady(); await t.key("Enter"); await sleep(800);
    check("win card Enter = Next", await t.ev(`${S("Play")}.levelIdx`) === 3);
  }
  await win(19);
  check("last cave's card: Again | The end | Levels, The end the primary in the middle", (await t.ev(`${S("Play")}.overlay.btns.map((b)=>b.label.text).join("|")`)) === "Again|The end|Levels" && await t.ev(`${S("Play")}.overlay.btns[1].bg.texture.key`) === "btn_primary");
  await t.press(`${S("Play")}.overlay.btns[1]`); await sleep(700);
  check("The end plays the ending story", (await active()) === "Story" && await t.ev(`${S("Story")}.story`) === "ending");
  for (let i = 0; i < 8 && (await active()) === "Story"; i++) { if (touch) await t.click(300, 195); else await t.key("Enter"); await sleep(600); }
  check("after the ending story: the cave list", (await active()) === "Select", await active());

  check("no page errors", t.errors.length === 0, t.errors);
} catch (e) { fails++; console.log("FAIL (crashed)", e.message, await t.scenes().catch(() => "")); }
finally { await t.close(); }
console.log(`${n - fails}/${n} passed${touch ? " (touch, 390x844 upright, the game on its side)" : " (mouse + keys, 1280x720)"}`);
process.exit(fails ? 1 : 0);
