// Close-ups of everything that stands on (or hangs from) the rock, at dpr 2, lit and as dark as in play with Pip beside
// it (headless, muted, one browser). SB_ROOT=<dir> shoots another copy of the game.
// node tools/blend-shots.mjs <outdir> [levels "1-20"] [most per kind and cave, default 2]
//   AT="x,y x,y": these world spots instead, as LNN-spot<i> (to compare two copies of the game)
//   LNN-<kind><i>-lit.jpg / -dark.jpg: 400 x 240 world px around the prop
import { open, sleep } from "./cdp.mjs";
import { mkdirSync, writeFileSync } from "node:fs";

const out = process.argv[2] || "report/blend", [a, b = a] = (process.argv[3] || "1-20").split("-").map(Number), most = Number(process.argv[4] || 2);
mkdirSync(out, { recursive: true });
const t = await open({ width: 800, height: 480, dpr: 2 });
const P = "SB.game.scene.getScene('Play')";
const step = (n) => t.ev(`for(let k=0;k<${n};k++){ window.__T=(window.__T||performance.now())+16.67; SB.game.step(window.__T, 16.67); }`);
try {
  await t.go(""); await t.clear(); await t.ev("SB.save.setSeen('intro'); SB.save.setSeen('tutorial')");
  for (let lv = a; lv <= b; lv++) {
    await t.go(`go&level=${lv - 1}`); await sleep(900); await t.ev("SB.game.loop.sleep()");
    const spots = await t.ev(`(()=>{const s=${P},w=s.w,o={};const add=(k,x,y)=>(o[k]=o[k]||[]).push([x,y]);
      for(const d of s.cave.decor)if(d.foot)add(d.k.slice(2),d.foot[0],d.foot[1]-20);
      s.mush.forEach(m=>add('glowmush',m.x,m.y-20));w.gems.forEach((g,i)=>{g.seen=true;s.gemS[i].setVisible(true);add('gem',g.bx,g.by)});
      s.puddleS.forEach(p=>add('puddle',p.x,p.y));s.stalS.forEach(p=>add('hazard',p.x,p.y+20));add('nest',w.L.nest.x,w.L.nest.y-20);return o})()`);
    if (process.env.AT) { for (const k in spots) delete spots[k]; spots.spot = process.env.AT.split(" ").map((q) => q.split(",").map(Number)); }
    for (const [k, list] of Object.entries(spots)) for (let i = 0; i < Math.min(most, list.length); i++) {
      const [x, y] = list[Math.floor(i * list.length / Math.min(most, list.length))];
      for (const dark of [false, true]) {
        // (Pip hovers up and to the side of the prop; the world is frozen)
        await t.ev(`(()=>{const s=${P},w=s.w,c=s.cameras.main;s.noDark=${!dark};s.dark&&s.dark.setVisible(${dark});w.step=()=>[];w.bat.vx=w.bat.vy=0;w.bat.x=${x}+(${x}>w.L.w*24?-70:70);w.bat.y=${y}+(${k === "hazard" ? 60 : -60});
          s.ui.setVisible(false);c.stopFollow();c.removeBounds();c.setZoom(2*SB.D);c.centerOn(${x},${y})})()`);
        await step(3);
        await t.shot(`${out}/L${String(lv).padStart(2, "0")}-${k}${i + 1}-${dark ? "dark" : "lit"}.jpg`);
      }
    }
    console.log(lv, Object.entries(spots).map(([k, l]) => k + " " + l.length).join(", "), t.errors.length ? t.errors : "ok");
  }
} finally { await t.close(); }
