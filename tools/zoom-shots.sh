#!/bin/sh
# 400% zoom audit of in-game details: world pixels drawn 4x (camera zoom 2 on a 2x screen), lit with ?light.
# tools/zoom-shots.sh <outdir> [names...]   (names: only those shots)
cd "$(dirname "$0")/.." || exit 1
O=${1:-report/final-1130/zoom}; mkdir -p "$O"; shift; ONLY=" $* "
H='const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));const P=SB.play,w=P.w,T=48;'
z() { # name level "setup js" worldX worldY [light]
  [ "$ONLY" = "  " ] || case "$ONLY" in *" $1 "*) ;; *) return ;; esac
  node tools/check.mjs "go&level=$2${6:+&light}" 640x360 2200 "$O/z400-$1.png" "(async()=>{ $H $3; P.started=false; const c=P.cameras.main; c.stopFollow(); c.setZoom(2); c.removeBounds(); await sleep(60); c.centerOn($4,$5); await sleep(400); return 1 })()" > /dev/null
}
z pip-wall 0 "Object.assign(w.bat,{x:3*T,y:7*T,vy:0});for(let i=0;i<20;i++)w.step(1/60,{mx:-1,flap:i%8==0})" "w.bat.x+30" "w.bat.y" 1 &
z pip-floor 0 "Object.assign(w.bat,{x:8*T,y:9*T});for(let i=0;i<120;i++)w.step(1/60,{})" "8*T" "9.5*T" 1 &
z dirt 1 "" "37*T" "11.5*T" 1 &
z puddle 5 "" "37.5*T" "12.6*T" 1 &
wait
z web 10 "" "38.5*T" "13.2*T" 1 &
z stal-vs-decor 1 "" "16.5*T" "3.9*T" 1 &
z secret-hidden 0 "" "27.5*T" "4.5*T" 1 &
z secret-found 0 "Object.assign(w.bat,{x:27.5*T,y:7*T,invuln:9});w.step(1/60,{ping:true});for(let i=0;i<40;i++)w.step(1/60,{})" "27.5*T" "4.5*T" 1 &
wait
z gem 0 "Object.assign(w.bat,{x:14*T,y:6*T,invuln:9});w.step(1/60,{ping:true});for(let i=0;i<30;i++)w.step(1/60,{})" "14.5*T" "8*T" &
z spider 10 "for(let i=0;i<60;i++)w.step(1/60,{})" "w.spiders[0].x" "w.spiders[0].y" 1 &
z bridge 2 "Object.assign(w.bat,{x:10*T,y:10*T,invuln:9});w.step(1/60,{ping:true});for(let i=0;i<40;i++)w.step(1/60,{})" "10*T" "13*T" 1 &
z nest-home 19 "w.friends.forEach(f=>{f.found=true;f.state='home'});P.friendS.forEach(s=>s.setVisible(true))" "4.5*T" "18*T" 1 &
wait
z moss 0 "" "20*T" "9.6*T" 1 &
z drip 5 "" "16.5*T" "4*T" 1 &
z friends-line 19 "w.friends.forEach((f,k)=>{f.found=true;f.state='line';f.joined=k;Object.assign(f,{x:(10+k*1.2)*T});});P.friendS.forEach(s=>s.setVisible(true));Object.assign(w.bat,{x:16*T,y:15*T,invuln:9});for(let i=0;i<120;i++){w.step(1/60,{})}" "13*T" "16.5*T" 1 &
wait
echo done
