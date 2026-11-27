#!/bin/sh
# Final screenshots: every screen at desktop (1280x720) and phone (390x844), every level lit, story panels.
# Output in report/final-1126/ (raw PNGs); contact sheets are made by tools/sheet.py afterwards.
cd "$(dirname "$0")/.." || exit 1
H='const until=(f,extra=0)=>new Promise(r=>{const i=setInterval(()=>{if(f()){clearInterval(i);setTimeout(r,extra)}},16)});const w=()=>(SB.play&&SB.play.w)||{pings:[],line:()=>[]};'
a() { echo "(async()=>{ $H $1 })()"; }
O=${1:-report/final-1126}; mkdir -p "$O/levels" "$O/screens" "$O/story"
STARS="localStorage.setItem('scaredybat.v1','{\"stars\":{\"0\":3,\"1\":2,\"2\":3,\"3\":1,\"4\":3,\"5\":2},\"seen\":{\"intro\":1}}'); SB.game.scene.getScenes(true).forEach(s=>s.scene.restart()); await new Promise(r=>setTimeout(r,600)); return 1"
for sz in 1280x720 390x844; do
  node tools/check.mjs "" $sz 2500 $O/screens/title-$sz.png &
  node tools/check.mjs "scene=Select" $sz 1500 $O/screens/select-$sz.png "$(a "$STARS")" &
  node tools/check.mjs "scene=Settings" $sz 1500 $O/screens/settings-$sz.png &
  node tools/check.mjs "level=0" $sz 1500 $O/screens/start-$sz.png &
  wait
  node tools/check.mjs "auto&level=2" $sz 400 $O/screens/ping-$sz.png "$(a "await until(()=>w().pings.length&&w().t-w().pings[0].t0>0.4); return 1")" &
  node tools/check.mjs "auto&level=0" $sz 400 $O/screens/clear-$sz.png "$(a "await until(()=>w().done,1600); return 1")" &
  node tools/check.mjs "auto&level=19" $sz 400 $O/screens/line-$sz.png "$(a "await until(()=>w().line().length>=3,300); return 1")" &
  node tools/check.mjs "level=0&go" $sz 400 $O/screens/scared-$sz.png "$(a "await new Promise(r=>setTimeout(r,2500)); return 1")" &
  wait
done
for L in $(seq 0 19); do node tools/check.mjs "light&go&level=$L" 1280x720 1500 $O/levels/$(printf %02d $((L+1))).png "$(a "SB.play.cameras.main.stopFollow(); const c=SB.play.cameras.main, L=w().L; c.setZoom(Math.min(1280/(L.w*48),720/(L.h*48))); c.centerOn(L.w*24,L.h*24); await new Promise(r=>setTimeout(r,400)); return 1")" > /dev/null & [ $((L % 5)) = 4 ] && wait; done; wait
for s in intro area1 area2 area3 ending; do node tools/check.mjs "story=$s" 1280x720 1500 $O/story/$s-1.png > /dev/null & done; wait
echo done
