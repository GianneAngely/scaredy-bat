#!/bin/bash
# Runs the ?auto test pilot on every level in headless Chrome (4 at a time) and prints result + any page errors.
cd "$(dirname "$0")/.." || exit 1
H='const until=(f,extra=0)=>new Promise(r=>{const i=setInterval(()=>{if(f()){clearInterval(i);setTimeout(r,extra)}},16)});const w=()=>(SB.play&&SB.play.w)||{pings:[],line:()=>[]};'
OUT=$(mktemp -d)
for g in "0 1 2" "3 4 5" "6 7 8" "9 10 11" "12 13 14" "15 16 17" "18 19"; do
  for L in $g; do
    (node tools/check.mjs "auto&level=$L" 960x540 800 "$OUT/$L.png" "(async()=>{ $H await Promise.race([until(()=>w().done),new Promise(r=>setTimeout(r,90000))]); return 'level $((L+1)) done '+w().done+' t '+w().t.toFixed(1)+' stars '+w().stars })()" | grep -v '^saved') &
  done
  wait
done
