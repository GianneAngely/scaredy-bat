#!/bin/sh
# M1 screenshots: runs the ?auto test pilot headless and grabs key moments into report/m1/.
cd "$(dirname "$0")/.." || exit 1
H='const until=(f,extra=0)=>new Promise(r=>{const i=setInterval(()=>{if(f()){clearInterval(i);setTimeout(r,extra)}},16)});const w=()=>SB.play.w;'
a() { echo "(async()=>{ $H $1 })()"; }
O=report/m1
node tools/check.mjs "" 1280x720 2000 $O/01-start.png &
node tools/check.mjs "auto" 1280x720 800 $O/02-first-ping.png "$(a "await until(()=>w().pings.length&&w().t-w().pings[0].t0>0.4); return 'ok'")" &
node tools/check.mjs "auto" 1280x720 800 $O/03-found-moley.png "$(a "await until(()=>w().friends[0].found,250); return w().t.toFixed(1)")" &
node tools/check.mjs "auto" 1280x720 800 $O/04-leading-home.png "$(a "await until(()=>w().friends[0].state==='line'&&w().bat.x<30*48); return JSON.stringify([w().t.toFixed(1)].concat([w().friends[0].x|0]).concat([w().bat.x|0]))")" &
node tools/check.mjs "auto" 1280x720 800 $O/05-clear.png "$(a "await until(()=>w().done,2200); return 't '+w().t.toFixed(1)+' stars '+w().stars+' pings '+w().pingsUsed+' bumps '+w().bumps")" &
node tools/check.mjs "auto" 390x844 800 $O/06-phone-ping.png "$(a "await until(()=>w().pings.length&&w().t-w().pings[0].t0>0.4); return 'ok'")" &
node tools/check.mjs "go" 1280x720 1500 $O/07-bump.png "$(a "const h=w().L.hazards[0]; w().bat.x=h.x; w().bat.y=h.y+20; w().bat.vx=0; w().bat.vy=0; await new Promise(r=>setTimeout(r,250)); return 'bumps '+w().bumps+' bat '+(w().bat.x|0)+' '+(w().bat.y|0)")" &
node tools/check.mjs "auto&light" 1280x720 800 $O/08-cave-lit.png "$(a "await until(()=>w().t>14); return 'ok'")" &
wait
