// The itch page pictures: caves built only for the page, played by the real game (muted, headless) and captured.
// The page is a way down into the dark: every picture is one chamber that fades into the page colour on all sides, an
// echo lights it, and it goes dark again. The words stay.
// node tools/pageart.mjs [all | names, comma separated] [still <second>]    -> docs/itch/page/<name>.gif (or .png)
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, sleep } from "./cdp.mjs";

const OUT = join(import.meta.dirname, "../docs/itch/page"), FPS = 10, PAGE = "#1b1e38", DPR = 1.5;
const W = 920, VIEW = 16, Z = W / (VIEW * 48); // css px of itch's column, and the tiles across it
const pick = process.argv[2] ?? "all", only = pick === "all" ? null : pick.split(","), still = process.argv[3] === "still" ? Number(process.argv[4] ?? 1) : null;
// every cave needs a start and a nest: out of sight on the right, behind a wall
const HID = ["#######", "#..P..#", "#.....#", "#..N..#", "#######"];
const hid = (rows) => rows.map((r, i) => r + (HID[i] ?? "#######"));
const H1 = (x, y, t, a) => [x, y, t.length > 28 ? 50 : 60, "#f6c445", t, a], P = (x, y, t, a) => [x, y, 27, "#fff3dc", t, a];

// the words are [x, y, size, colour, text, align] in css px; js runs once (A.at: at a second, A.fly: where Pip is when)
const CH = {
  "1-dark": { area: 0, secs: 4.5, friends: { 1: "moley" }, map: hid([
    "################",
    "####......######",
    "##...........###",
    "#.............##",
    "##.............#",
    "###...........1#",
    "################"]),
    words: [H1(880, 130, "It's really dark", "right"), H1(880, 190, "down here.", "right"), P(880, 246, "Pip is a little bat.", "right"), P(880, 278, "He is scared of the dark.", "right")],
    js: `A.fly([0,4.4,3.4]); P.scaredT=99; A.at(.8,()=>P.pop("sniff…?",3*48,5*48,"#c9c2dc",24)); A.at(2.4,()=>P.pop("sniff…?",7.2*48,5.3*48,"#c9c2dc",24));` },
  "2-ping": { area: 0, secs: 4, friends: { 1: "moley", 2: "ribbit" }, map: hid([
    "################",
    "#######.....####",
    "#####.........##",
    "###............#",
    "##.............#",
    "##............##",
    "##.2........1.##",
    "#####......#####",
    "################"]),
    words: [H1(40, 80, "So he pings."), P(40, 132, "His echo lights the cave"), P(40, 164, "for a moment.")],
    js: `A.fly([0,8.4,3.9]); A.at(.5,()=>A.ping());` },
  "3-dig": { area: 0, secs: 6, friends: { 1: "moley", 2: "ribbit" }, map: hid([
    "################",
    "########....####",
    "######.......###",
    "######........##",
    "#..xx.........##",
    "#21xx.........##",
    "########~~######",
    "########..######",
    "################"]),
    words: [H1(40, 84, "Moley digs."), H1(40, 144, "Ribbit hops.")],
    js: `A.join("1","2"); A.fly([0,7,4.2],[1.2,7.4,4.1],[3.4,13.7,4.2]); A.at(.4,()=>A.ping()); A.at(2.9,()=>A.ping());` },
  "4-puddle": { area: 1, secs: 5.5, friends: { 1: "ribbit", 3: "shelly" }, map: hid([
    "################",
    "####........####",
    "###....d......##",
    "##............##",
    "#..............#",
    "#1.3..wwww.....#",
    "################",
    "################"]),
    words: [H1(880, 84, "Shelly loves puddles.", "right"), P(880, 400, "Nobody else does.", "right")],
    js: `A.join("3","1"); A.fly([0,5,4],[.8,5.4,3.9],[3.6,13.2,4.2]); A.at(.35,()=>A.ping()); A.at(2.7,()=>A.ping());` },
  "5-web": { area: 2, secs: 6, friends: { 4: "tiny", 5: "dusty" }, map: hid([
    "################",
    "####........####",
    "###..........###",
    "##........s...##",
    "######|........#",
    "######|........#",
    "######|..5..4..#",
    "################",
    "################"]),
    words: [H1(460, 455, "Tiny climbs. Dusty glows.", "center"), P(880, 70, "Pink glow?", "right"), P(880, 102, "Keep away!", "right")],
    js: `A.join("5","4"); A.fly([0,8.6,4.7],[1,7.6,4.1],[3.8,3,2.9]); A.at(.4,()=>A.ping()); A.at(3,()=>A.ping());` },
  "6-line": { area: 3, secs: 7, x0: 10, friends: { 1: "moley", 2: "ribbit", 3: "shelly", 4: "tiny", 5: "dusty" }, map: hid([
    "####################################",
    "############...........#############",
    "#........................##........#",
    "#..................................#",
    "#..................................#",
    "#.4.2.1.3.5........................#",
    "####################################",
    "####################################"]),
    words: [H1(460, 392, "20 caves, no timer, no game over.", "center")],
    js: `A.join("5","3","1","2","4"); A.fly([0,10.6,4.2],[6.4,32,4.2]); A.at(1.2,()=>A.ping()); A.at(3.6,()=>A.ping());` },
  "7-home": { area: 0, secs: 4, home: true, friends: { 1: "moley", 2: "ribbit", 3: "shelly", 4: "tiny", 5: "dusty" }, map: [
    "################",
    "#####......#####",
    "###..........###",
    "##.....P......##",
    "#..............#",
    "#1.2...N..4.3.5#",
    "################",
    "################"],
    words: [H1(460, 84, "Everyone's home.", "center")],
    js: `A.home(); A.fly([0,7.5,2.9]); P.happyT=99; A.at(.5,()=>{A.ping(); P.fx(P.confetti,40,w.L.nest.x,w.L.nest.y-48);});` },
};

const boot = (c, i) => `(async()=>{
  const n=${6 + i}; SB.LEVELS[n]={name:"page",area:${c.area},pings:9,friends:${JSON.stringify(c.friends)},map:${JSON.stringify(c.map)}};
  SB.play.scene.restart({level:n,started:true}); await new Promise(r=>setTimeout(r,900));
  const P=SB.play,w=P.w,cam=P.cameras.main,T=48,rows=${c.map.length};
  SB.game.loop.sleep(); P.ui.setVisible(false); P.punch=P.shake=P.showClear=P.missionTag=P.showHint=()=>{}; P.hint?.destroy(); P.hint=null;
  cam.resetFX(); cam.stopFollow(); cam.removeBounds(); P.baseZoom=${Z}; cam.setZoom(${Z}*SB.D); cam.centerOn((${c.x0 ?? 0}+${VIEW / 2})*T,rows*T/2);
  P.dark.destroy(); P.dark=P.worldObj(P.add.renderTexture(0,0,${VIEW}*T+320,rows*T+320).setOrigin(0).setDepth(20));
  let keys=[[0,5,4]],q=false; const todo=[];
  const A=window.A={ t:0, fly:(...k)=>{keys=k}, ping:()=>{q=true}, at:(t,f)=>todo.push([t,f]),
    join:(...ids)=>ids.forEach((id,k)=>{const i=w.friends.findIndex(f=>f.id===id),f=w.friends[i];Object.assign(f,{found:true,state:"line",joined:k*.01});P.friendS[i].setVisible(true).setAlpha(1);}),
    home:()=>w.friends.forEach((f,i)=>{Object.assign(f,{found:true,state:"home"});P.friendS[i].setVisible(true).setAlpha(1);P.homeOrder.push(i);P.homeFrom[i]=[w.L.nest.x,w.L.nest.y,-9999];}),
    pos(){let a=keys[0],b=keys[keys.length-1];for(let i=0;i<keys.length-1;i++)if(this.t>=keys[i][0]&&this.t<keys[i+1][0]){a=keys[i];b=keys[i+1];}if(this.t>=b[0])return[b[1]*T,b[2]*T];const u=Math.max(0,(this.t-a[0])/(b[0]-a[0]||1)),e=${c.x0 ? "u" : "u*u*(3-2*u)"};return[(a[1]+(b[1]-a[1])*e)*T,(a[2]+(b[2]-a[2])*e)*T];},
    step(ms){this.t+=ms/1000;for(const d of todo)if(!d[2]&&this.t>=d[0]){d[2]=1;d[1]();}const[x,y]=this.pos();w.bat.vx=(x-w.bat.x)/(ms/1000);w.bat.vy=(y-w.bat.y)/(ms/1000);if(Math.abs(w.bat.vx)>8)w.bat.face=Math.sign(w.bat.vx);w.pingsLeft=w.pingsMax;w.recharge=0;w.bumps=0;w.bat.invuln=0;
      if(w.done||${!!c.home}){w.t+=ms/1000;w.stepPings();if(q){q=false;w.ping();}}
      SB.game.step(performance.now(),ms);w.bat.x=x;w.bat.y=y;} };
  // what an echo lights stays lit until the picture ends (a cave that fades all the time is too big a file)
  const lit=w.lights.bind(w), C=SB.C; held=new Map(); w.lights=()=>{for(const p of w.pings)if(w.t-p.t0>=C.PING_GROW-.05&&!held.has(p))held.set(p,{x:p.x,y:p.y,r:w.pingRadius(p),a:1}); return[...lit(),...held.values()];};
  P.pilot=()=>{const it={mode:"steer",mx:0,my:0,ping:q,steer:null};q=false;return it;};
  ${c.home ? "w.step=()=>{};" : ""}
  const[x,y]=(()=>{${c.js}; return A.pos();})(); w.bat.x=x;w.bat.y=y;w.trail=[{x,y}];
  const d=document.createElement("div");d.id="words";d.style.cssText="position:fixed;inset:0;z-index:9;pointer-events:none;font-family:Gaegu";
  const F="${PAGE}", g=(dir,px)=>"linear-gradient(to "+dir+","+F+" 2px,transparent "+px+"px)";
  d.innerHTML="<div style='position:absolute;inset:0;background:"+[g("bottom",80),g("top",80),g("right",70),g("left",70)].join(",")+"'></div><div id=fade style='position:absolute;inset:0;background:"+F+"'></div>"+${JSON.stringify(c.words)}.map(([x,y,s,c,t,a])=>"<div style='position:absolute;top:"+(y-s*.75)+"px;"+(a==="right"?"right:"+(${W}-x)+"px":a==="center"?"left:0;right:0;text-align:center":"left:"+x+"px")+";font:700 "+s+"px/1.1 Gaegu;color:"+c+";white-space:nowrap;-webkit-text-stroke:"+(s>40?9:7)+"px #1d1622;paint-order:stroke fill;letter-spacing:.01em'>"+t+"</div>").join("");
  document.body.append(d); await document.fonts.ready; return SB.D; })()`;

mkdirSync(OUT, { recursive: true });
for (const [i, [name, c]] of Object.entries(CH).entries()) {
  if (only && !only.some((o) => name.startsWith(o))) continue;
  const H = Math.round(c.map.length * 48 * Z), t = await open({ width: W, height: H, dpr: DPR });
  const tmp = join(tmpdir(), `sb-page-${name}`); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp);
  const shot = async (f) => { const r = await t.send("Page.captureScreenshot", { format: "png" }); writeFileSync(f, Buffer.from(r.result.data, "base64")); };
  try {
    await t.go("go&level=0"); await t.ev(boot(c, i));
    const n = Math.round(c.secs * FPS), ms = 1000 / FPS / 5;
    // dark at both ends, so the loop has no jump
    const fade = (s) => t.ev(`document.getElementById("fade").style.opacity=${Math.max(0, 1 - s / 0.35, 1 - (c.secs - s) / 0.3).toFixed(3)}`);
    for (let k = 0; k < n; k++) {
      const s = k / FPS;
      await fade(s + 0.06);
      if (still === null) await shot(join(tmp, String(k).padStart(3, "0") + ".png"));
      else if (s >= still) { await shot(join(OUT, name + ".png")); break; }
      await t.ev(`for(let k=0;k<5;k++)A.step(${ms})`);
    }
    if (still === null) {
      const gif = join(OUT, name + ".gif");
      execFileSync("python3", [join(import.meta.dirname, "pagegif.py"), tmp, gif, String(FPS)], { stdio: "inherit" });
      if (t.errors.length) console.log(t.errors.join("|"));
    } else console.log(name, t.errors.join("|"));
  } finally { await t.close(); if (!process.env.KEEP) rmSync(tmp, { recursive: true, force: true }); }
}
