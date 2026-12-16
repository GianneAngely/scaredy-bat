// Every cave as a picture, lights on (headless Chrome, muted, one browser).
// node tools/cave-shots.mjs <outdir> [levels "1-20"]
//   cave-NN.jpg: the cave texture alone (rock, back wall, decor) at its own resolution (2 px per world px)
//   play-NN.jpg: the whole cave in the game with everything in it, 1 px per world px
import { open, sleep } from "./cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";

const out = process.argv[2] || "report/caves", [a, b = a] = (process.argv[3] || "1-20").split("-").map(Number);
mkdirSync(out, { recursive: true });
const t = await open({ width: 1280, height: 720, dpr: 2 });
const P = "SB.game.scene.getScene('Play')";
for (let n = a; n <= b; n++) {
  const id = String(n).padStart(2, "0");
  await t.go(`go&light&level=${n - 1}`);
  for (let i = 0; i < 300 && !(await t.ev(`!!(${P}.cave && ${P}.w)`).catch(() => false)); i++) await sleep(200);
  const [W, H] = await t.ev(`(()=>{const L=${P}.w.L;return [L.w*48,L.h*48]})()`);
  const url = await t.ev(`(()=>{const s=${P},v=s.cave,c=document.createElement('canvas');c.width=Math.ceil(${W}*v.res);c.height=Math.ceil(${H}*v.res);const x=c.getContext('2d');
    for(const k of v.chunks)x.drawImage(s.textures.get(k.key).getSourceImage(),Math.round(k.x*v.res),Math.round(k.y*v.res));return c.toDataURL('image/jpeg',0.92)})()`);
  writeFileSync(`${out}/cave-${id}.jpg`, Buffer.from(url.split(",")[1], "base64"));
  await t.send("Emulation.setDeviceMetricsOverride", { width: W / 2, height: H / 2, deviceScaleFactor: 2, mobile: false });
  await sleep(700);
  await t.ev(`(()=>{const s=${P},c=s.cameras.main;s.started=false;c.stopFollow();c.removeBounds();c.setZoom(1);c.centerOn(${W / 2},${H / 2});for(const o of s.cameras.cameras)if(o!==c)o.setVisible(false)})()`);
  await sleep(500);
  await t.shot(`${out}/play-${id}.jpg`);
  await t.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false });
  console.log(id, W, H, t.errors.length ? t.errors : "ok");
}
await t.close();
