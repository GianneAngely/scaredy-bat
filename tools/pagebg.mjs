// The rest of the itch page's art, from the real game (muted, headless): banner.jpg (the title, fading into the page),
// embed.jpg (behind "Run game") and background.jpg (the cave's walls on both sides of the column, one area below the other).
// node tools/pagebg.mjs    -> docs/itch/page/
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { open, sleep } from "./cdp.mjs";

const OUT = join(import.meta.dirname, "../docs/itch/page"), PAGE = "#1b1e38", TMP = join(tmpdir(), "sb-pagebg");
mkdirSync(OUT, { recursive: true }); rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP);
const shot = async (t, f) => { const r = await t.send("Page.captureScreenshot", { format: "png" }); writeFileSync(f, Buffer.from(r.result.data, "base64")); };
const jpg = (from, to, q = 3) => execFileSync("ffmpeg", ["-v", "error", "-y", "-i", from, "-q:v", String(q), to]);
const cover = (css) => `{const d=document.createElement("div");d.style.cssText="position:fixed;inset:0;z-index:9;pointer-events:none;background:${css}";document.body.append(d);}`;
const edge = (dir, px) => `linear-gradient(to ${dir},${PAGE} 2px,transparent ${px}px)`;

// banner: the title screen without its buttons
let t = await open({ width: 960, height: 540, dpr: 2 });
await t.go(""); await sleep(2600);
await t.ev(`(()=>{const s=SB.game.scene.getScene("Title");s.play.setVisible(false);s.gear.setVisible(false);s.sub.setVisible(false);s.tweens.killAll();s.title.setScale(s.title.scale*1.75);s.title.y+=34;SB.game.loop.sleep();SB.game.step(28900,16);s.update(28900);SB.game.step=()=>{};})();${cover([edge("bottom", 60), edge("top", 90), edge("right", 90), edge("left", 90)].join(","))}`);
await sleep(900); await shot(t, join(TMP, "banner.png")); jpg(join(TMP, "banner.png"), join(OUT, "banner.jpg"), 2); await t.close();

// behind "Run game": a lit cave, dimmed
t = await open({ width: 960, height: 600 }); // (itch shows it at its own size)
await t.go("go&light&level=5"); await t.ev(`new Promise(r=>{const k=setInterval(()=>{const w=SB.play.w;if(w&&w.dripNext.length&&1-(w.dripNext[0]-w.t)/SB.C.DRIP_EVERY>0.8){clearInterval(k);SB.play.ui.setVisible(false);SB.play.children.list.forEach(o=>o.type==="Text"&&o.setVisible(false));setTimeout(r,90);}},16);})`); // (a full drop about to let go, no cave name)
await t.ev(`SB.game.loop.sleep();${cover([`linear-gradient(${PAGE}99,${PAGE}99)`, edge("bottom", 50), edge("top", 50), edge("right", 50), edge("left", 50)].join(","))}`);
await sleep(500); await shot(t, join(TMP, "embed.png")); jpg(join(TMP, "embed.png"), join(OUT, "embed.jpg")); await t.close();
if (process.argv[2] === "nobg") process.exit();

// walls: rock on both sides, a wide hollow where the column sits
const R = 24, CW = 44, half = [9, 10, 11, 10, 9, 10, 11, 10], map = [];
for (let r = 0; r < R; r++) { const h = half[r % 8] + 1, g = half[(r + 3) % 8] + 1; map.push("#".repeat(CW / 2 - h) + ".".repeat(h + g) + "#".repeat(CW / 2 - g)); }
const put = (r, c, ch) => { map[r] = map[r].slice(0, c) + ch + map[r].slice(c + 1); };
put(11, 21, "P"); put(12, 23, "1"); for (let c = 18; c < 27; c++) put(13, c, "#"); put(12, 19, "N");
// itch takes 3840x2160 at most and repeats it down the page: four areas of 540 px, each melting into the next over MIX px
const W = 2400, MIX = 150, H = 540 + MIX, Z = W / (CW * 48);
for (const area of [0, 1, 2, 3]) {
  t = await open({ width: W, height: H });
  await t.go("go&level=0");
  await t.ev(`(async()=>{SB.LEVELS[${6 + area}]={name:"page",area:${area},pings:3,friends:{"1":"moley"},map:${JSON.stringify(map)}};SB.play.scene.restart({level:${6 + area},started:true});await new Promise(r=>setTimeout(r,1200));
    const P=SB.play,cam=P.cameras.main;P.ui.setVisible(false);P.hint?.destroy();P.hint=null;P.showHint=()=>{};cam.stopFollow();cam.removeBounds();P.baseZoom=${Z};cam.setZoom(${Z});cam.centerOn(${CW * 24},${R * 24});await new Promise(r=>setTimeout(r,300));SB.game.loop.sleep();P.dark.setVisible(false);SB.game.step(performance.now(),0);P.dark.setVisible(false);SB.game.renderer.preRender();SB.game.scene.render(SB.game.renderer);SB.game.renderer.postRender();
    ${cover([`linear-gradient(to right,${PAGE}66 0,${PAGE}22 420px,${PAGE} 700px,${PAGE} ${W - 700}px,${PAGE}22 ${W - 420}px,${PAGE}66 100%)`].join(","))}})()`);
  await sleep(300); await shot(t, join(TMP, `w${area}.png`)); await t.close();
}
execFileSync("python3", ["-c", `
import numpy as np
from PIL import Image
a = [np.asarray(Image.open("${TMP}/w%d.png" % k).convert("RGB")).astype(float) for k in range(4)]
t = np.linspace(0, 1, ${MIX})[:, None, None]; t = t * t * (3 - 2 * t)
out = []
for k in range(4):
    b = a[k][:540].copy(); b[:${MIX}] = a[k - 1][540:] * (1 - t) + b[:${MIX}] * t
    out.append(b)
Image.fromarray(np.concatenate(out).round().astype("uint8")).save("${join(OUT, "background.jpg")}", quality=88)`]);

rmSync(TMP, { recursive: true, force: true });
