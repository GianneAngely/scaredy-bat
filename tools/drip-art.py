#!/usr/bin/env python3
"""The drip art from Flow (art/flow/drip1221b/Game_sprite_sheet_of_water_f2f3f736.jpg, 21 Dec, /u/8, project "Des 17 - 10:52",
2K, Nano Banana 3, the game's own art as style reference): water hanging from a flat top edge, cut with tools/cutout.py
(--min 2500 --rows 3 --keep-small 30). Writes assets/art/drip_0..3.png (the drop forming: film, bead, heavy drop, stretched
neck), drip_fall.png, and the same in cool blue-slate water for area 3 (drip3_*: hue turned toward blue, a little greyer).
python3 tools/drip-art.py <cut dir>   (s00..s03 the forming frames, s06 the falling drop)
"""
import sys, pathlib, colorsys
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "art"
cut = pathlib.Path(sys.argv[1])

def slate(im):
    a = np.asarray(im.convert("RGBA")).astype(float) / 255
    hsv = np.vectorize(colorsys.rgb_to_hsv)(a[..., 0], a[..., 1], a[..., 2])
    h, s, v = hsv
    h = np.where(s > 0.08, (h + 0.06) % 1, h)  # teal (~0.5) toward blue (~0.56); greys and ink stay
    rgb = np.stack(np.vectorize(colorsys.hsv_to_rgb)(h, s * 0.8, v * 0.94), -1)
    return Image.fromarray((np.concatenate([rgb, a[..., 3:]], -1) * 255).round().astype(np.uint8))

for k, n in [("0", "s00"), ("1", "s01"), ("2", "s02"), ("3", "s03"), ("fall", "s06")]:
    im = Image.open(cut / f"{n}.png")
    im.save(OUT / f"drip_{k}.png")
    slate(im).save(OUT / f"drip3_{k}.png")
print("ok")
