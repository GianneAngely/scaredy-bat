// Close-up shots of every prop spot in every cave, lit, for before/after checks (headless, muted):
//   gems (shown), mushroom bridges (woken, Pip set down on top), the nest with every friend home, the win card.
// node tools/prop-shots.mjs <outdir> [levels "1-20"]
import { open, sleep } from "./cdp.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const out = process.argv[2] || "report/props", [a, b] = (process.argv[3] || "1-20").split("-").map(Number);
mkdirSync(out, { recursive: true });
const t = await open({ width: 1280, height: 720, dpr: 1 });
const P = "SB.game.scene.getScene('Play')";
const step = (n) => t.ev(`for(let k=0;k<${n};k++){ window.__T=(window.__T||performance.now())+16.67; SB.game.step(window.__T, 16.67); }`);
// centre the camera on a world point (zoom 1.6 for close-ups) and save a 320x240 clip of the middle
const snap = async (name, x, y, frames = 2, zoom = 1.6) => {
  await t.ev(`(()=>{const c=${P}.cameras.main;c.stopFollow();window.__Z=window.__Z||c.zoom;c.setZoom(window.__Z*${zoom});c.centerOn(${x},${y});})()`);
  await step(frames);
  // (the camera stops at the cave's edges, so find where the point really is on screen)
  const [sx, sy] = await t.ev(`(()=>{const c=${P}.cameras.main,k=c.zoom/SB.D;return [(${x}-c.worldView.x)*k,(${y}-c.worldView.y)*k]})()`);
  const cx = Math.max(0, Math.min(1280 - 320, sx - 160)), cy = Math.max(0, Math.min(720 - 240, sy - 120));
  const s = await t.send("Page.captureScreenshot", { format: "jpeg", quality: 88, clip: { x: cx, y: cy, width: 320, height: 240, scale: 1 } });
  writeFileSync(`${out}/${name}.jpg`, Buffer.from(s.result.data, "base64"));
};
try {
  await t.go(""); await t.clear(); await t.ev("SB.save.setSeen('intro'); SB.save.setSeen('tutorial')");
  for (let lv = a; lv <= b; lv++) {
    await t.go(`go&light&level=${lv - 1}`); await sleep(900); await t.ev('window.__Z=0');
    await t.ev("SB.game.loop.sleep()");
    const L = await t.ev(`(()=>{const w=${P}.w;return {gems:w.gems.map(g=>[g.x,g.y]),br:w.bridges.map(b=>[b.x,b.y]),nest:[w.L.nest.x,w.L.nest.y],nf:w.friends.length}})()`);
    // gems: all shown, Pip parked far away
    await t.ev(`(()=>{const s=${P},w=s.w;w.bat.x=w.L.start.x;w.bat.y=w.L.start.y;w.gems.forEach((g,i)=>{g.seen=true;s.gemS[i].setVisible(true)})})()`);
    for (let i = 0; i < L.gems.length; i++) await snap(`L${lv}-gem${i + 1}`, L.gems[i][0], L.gems[i][1]);
    // bridges: woken, Pip steered straight down onto the cap
    for (let i = 0; i < L.br.length; i++) {
      await t.ev(`(()=>{const s=${P},w=s.w,b=w.bridges[${i}];w.wake(b);w.bat.x=b.x;w.bat.y=b.y-70;w.bat.vx=w.bat.vy=0;s.pilot=()=>({mode:'steer',steer:{x:0,y:100},mx:0,my:1,ping:false});})()`);
      await step(70);
      await t.ev(`${P}.children.list.filter((o)=>o.type==="Text"&&o.depth===40).forEach((o)=>o.destroy())`); // (pops fade on real time)
      await snap(`L${lv}-bridge${i + 1}`, L.br[i][0], L.br[i][1] - 20);
      await t.ev(`${P}.pilot=null`);
    }
    // the nest: Pip steered down into it first (the level ends once everyone is home), then every friend home
    await t.ev(`(()=>{const s=${P},w=s.w,n=w.L.nest;w.bat.x=n.x;w.bat.y=n.y-110;w.bat.vx=w.bat.vy=0;s.pilot=()=>({mode:'steer',steer:{x:0,y:100},mx:0,my:1,ping:false});})()`);
    await step(60);
    await t.ev(`(()=>{const s=${P},w=s.w;w.friends.forEach((f,i)=>{f.found=true;f.state='home';s.friendS[i].setVisible(true).setAlpha(1);if(s.homeOrder)s.homeOrder.push(i)});})()`);
    await step(40);
    const nk = await t.ev(`${P}.w.L.nest.k||1`);
    await snap(`L${lv}-nest`, L.nest[0], L.nest[1] - 30 * nk, 2, 1.6 / Math.max(1, nk * 0.85)); // (big nests: zoomed out to fit)
    console.log(`L${lv}: ${L.gems.length} gems, ${L.br.length} bridges, nest with ${L.nf} friends`);
  }
  console.log("errors", t.errors);
} finally { await t.close(); }
