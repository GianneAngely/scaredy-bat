#!/bin/sh
# Cut the stalagmite clusters of each area out of their Flow sheets (art/flow/stal1216/a<area>, two sheets of four
# clusters each) into assets/art/d_stal<area>_<1-6>.png: all four of the first sheet, the second and fourth of the other.
# sh tools/stalagmites.sh && python3 tools/pack-art.py
set -eu
cd "$(dirname "$0")/.."
T="$(mktemp -d)"
for a in 0 1 2 3; do
  n=0
  for f in art/flow/stal1216/a$a/*.jpg; do
    python3 tools/cutout.py "$f" "$T/$a$n" --min 20000 --rows 1 --pad 2 --names 1,2,3,4 > /dev/null; n=$((n+1))
  done
  for i in 1 2 3 4; do cp "$T/${a}0/$i.png" assets/art/d_stal${a}_$i.png; done
  cp "$T/${a}1/2.png" assets/art/d_stal${a}_5.png; cp "$T/${a}1/4.png" assets/art/d_stal${a}_6.png
done
rm -rf "$T"
