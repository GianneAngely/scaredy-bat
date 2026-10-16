#!/bin/sh
# M2 screenshots: menus, each area lit, hazards mid-ping, phone buttons, finale clear. Output in report/m2/.
cd "$(dirname "$0")/.." || exit 1
H='const until=(f,extra=0)=>new Promise(r=>{const i=setInterval(()=>{if(f()){clearInterval(i);setTimeout(r,extra)}},16)});const w=()=>SB.play.w;'
a() { echo "(async()=>{ $H $1 })()"; }
O=${1:-report/m2}; mkdir -p "$O"
SEL="SB.game.scene.start('Select'); SB.game.scene.stop('Title'); await new Promise(r=>setTimeout(r,500)); return 1"
STARS="localStorage.setItem('scaredybat.v1','{\"stars\":{\"0\":3,\"1\":2,\"2\":1,\"3\":3,\"4\":2,\"5\":1}}');"
node tools/check.mjs "" 1280x720 2000 $O/01-title.png &
node tools/check.mjs "" 1280x720 1500 $O/02-select.png "$(a "$STARS $SEL")" &
node tools/check.mjs "" 390x844 1500 $O/03-select-phone.png "$(a "$STARS $SEL")" &
wait
for L in 0 5 10 15; do
  node tools/check.mjs "auto&light&level=$L" 1280x720 800 $O/1$L-area-lit.png "$(a "await until(()=>w().t>6); return 'ok'")" &
done
wait
node tools/check.mjs "level=7" 1280x720 1500 $O/20-start-overlay.png &
node tools/check.mjs "auto&level=7" 1280x720 800 $O/21-well-drips.png "$(a "await until(()=>w().t>9.5); return 'drops '+w().drops.length")" &
node tools/check.mjs "auto&level=12" 1280x720 800 $O/22-web-tunnel-ping.png "$(a "await until(()=>w().spiders.some(s=>s.seen)&&w().pings.length,150); return 'ok'")" &
node tools/check.mjs "auto&level=16" 1280x720 800 $O/23-chimney-wind.png "$(a "await until(()=>w().t>4&&w().gustOn()); return 'ok'")" &
wait
node tools/check.mjs "auto&level=19" 1280x720 800 $O/24-finale-line.png "$(a "await until(()=>w().line().length>=3,300); return 'line '+w().line().length")" &
node tools/check.mjs "auto&level=19" 1280x720 800 $O/25-finale-clear.png "$(a "await until(()=>w().done,2200); return 't '+w().t.toFixed(1)+' stars '+w().stars")" &
node tools/check.mjs "go&buttons&level=2" 390x844 1500 $O/26-phone-buttons.png "$(a "SB.play.input2.scheme='keys'; SB.play.layout(); w().ping(); await new Promise(r=>setTimeout(r,350)); return 'ok'")" &
wait
# Pip pose sheet over a lit cave
node tools/check.mjs "go&light&level=0" 1280x720 2500 $O/30-pip-poses.png "$(a "const s=SB.play; s.started=false; const v=s.cameras.main.worldView; ['bat0','bat1','bat2','batPing','batScared'].forEach((k,i)=>s.worldObj(s.add.image(v.x+v.width*(0.12+i*0.19),v.y+v.height*0.35,k).setScale(SB.PIP_SCALE*3).setDepth(50))); await new Promise(r=>setTimeout(r,300)); return 1")"
for L in 4 9 14 19; do node tools/check.mjs "auto&light&level=$L" 1280x720 800 $O/4$((L/5))-area$((L/5+1))-lit.png "$(a "await until(()=>w().t>7); return 1")" & done
node tools/check.mjs "auto&level=2" 1280x720 800 $O/45-rainbow-ping.png "$(a "await until(()=>w().pingsUsed>=2&&w().pings.length&&w().t-w().pings[w().pings.length-1].t0>0.35); return 1")" &
wait
