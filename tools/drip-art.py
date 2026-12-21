#!/usr/bin/env python3
"""The drip art from Flow (art/flow/drip1221/, 21 Dec, /u/8, project "Des 17 - 10:52", 2K): cut with tools/cutout.py,
then the water made see-through: the pale body of each drop lets the cave show through a little, the ink rim and the white
highlights stay solid. Writes assets/art/drip_tip1.png (teal rock point), drip_tip3.png (slate), drop.png (the bead
that forms at the tip) and drop_fall.png (the falling drop).
python3 tools/drip-art.py <teal cut dir> <slate cut dir>   (cut dirs hold s00..s03 from cutout.py, items in sheet order)
"""
import sys, pathlib
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "art"
teal, slate = map(pathlib.Path, sys.argv[1:3])

def water(src, dst, clear):
    a = np.asarray(Image.open(src).convert("RGBA")).astype(float)
    rgb, al = a[..., :3], a[..., 3]
    light = rgb.min(axis=2) / 255  # body of the drop is pale blue, highlights near white, the rim dark
    k = np.clip((light - 0.62) / 0.24, 0, 1)                # 0 on the rim, 1 on the pale body
    hi = np.clip((light - 0.93) / 0.05, 0, 1)               # the white highlights
    keep = 1 - k * clear + hi * clear                       # body (1 - clear) opaque, rim and highlights solid
    a[..., 3] = al * np.clip(keep, 0, 1)
    Image.fromarray(a.astype(np.uint8)).save(dst)

Image.open(teal / "s01.png").save(OUT / "drip_tip1.png")
Image.open(slate / "s01.png").save(OUT / "drip_tip3.png")
water(teal / "s02.png", OUT / "drop.png", 0.32)
water(teal / "s03.png", OUT / "drop_fall.png", 0)  # (solid: the pink glow behind it must not show through)
print("ok")
