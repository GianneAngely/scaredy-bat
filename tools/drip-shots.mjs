// Close-ups of every hanging drip (and one falling drop per cave) in every cave that has drips, lit, muted, headless.
// node tools/drip-shots.mjs <outdir>   -> <outdir>/drips.png (contact sheet) + <outdir>/L<level>_<i>.png
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { open, sleep } from "./cdp.mjs";
const out = process.argv[2] || "drips"; mkdirSync(out, { recursive: true });
const t = await open({ width: 360, height: 300, dpr: 2 });
const shots = [];
const levels = await (async () => { await t.go("go&light&level=0"); await sleep(2000); return t.ev("SB.LEVELS.map((l,i)=>l.map.join('').includes('d')?i:-1).filter(i=>i>=0)"); })();
for (const lv of levels) {
  await t.go(`go&light&level=${lv}`); await sleep(1800);
  const n = await t.ev("(()=>{const P=SB.play;P.ui.setVisible(false);P.hint?.destroy();P.hint=null;P.showHint=()=>{};P.tut?.destroy?.();return P.w.L.drips.length})()");
  for (let i = 0; i < n; i++) {
    // the drop that hangs, a moment before it lets go, and the same drip's drop on its way down
    for (const [tag, dy, wait] of [["hang", 30, 0], ["fall", 110, 1]]) {
      await t.ev(`(async()=>{const P=SB.play,w=P.w,d=w.L.drips[${i}],cam=P.cameras.main;cam.stopFollow();cam.setZoom(2*SB.D);cam.centerOn(d.x,d.y0+${dy});
        w.bat.x=d.x+400;w.bat.y=d.y0+200;
        if(${wait}){ w.dripNext[${i}]=w.t+0.05; let k=0; while(k++<120){await new Promise(r=>setTimeout(r,16)); const o=w.drops.find(o=>Math.abs(o.x-d.x)<2&&o.y>d.y0+70); if(o) break;} }
        else { w.dripNext[${i}]=w.t+0.6; await new Promise(r=>setTimeout(r,380)); } })()`);
      const f = join(out, `L${lv + 1}_${i}_${tag}.png`);
      const r = await t.send("Page.captureScreenshot", { format: "png" }); writeFileSync(f, Buffer.from(r.result.data, "base64")); shots.push(f);
    }
  }
}
console.log(shots.length, "shots", t.errors.join("|") || "no errors");
await t.close();
execFileSync("python3", ["-c", `
import sys, math
from PIL import Image, ImageDraw
fs=sys.argv[1:]; W,H=240,200; cols=8; rows=math.ceil(len(fs)/cols)
o=Image.new('RGB',(cols*W,rows*(H+16)),(20,20,30)); d=ImageDraw.Draw(o)
for k,f in enumerate(fs):
  a=Image.open(f).resize((W,H)); x,y=(k%cols)*W,(k//cols)*(H+16); o.paste(a,(x,y+16)); d.text((x+4,y+2),f.split('/')[-1][:-4],fill=(255,255,255))
o.save('${join(out, "drips.png")}')`, ...shots]);
