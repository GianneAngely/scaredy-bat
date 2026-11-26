#!/usr/bin/env python3
"""Contact sheet of sprites on light and dark backgrounds (for the cutout audit).
python3 tools/sheet.py OUT.jpg [--cell 260] [--zoom 0] [--crop x,y,w,h] PNG...
--zoom N: instead of fitting, scale each sprite by N (e.g. 3 for a 300% audit) and crop to --cell.
"""
import argparse
from PIL import Image, ImageDraw, ImageFont
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("files", nargs="+")
ap.add_argument("--cell", type=int, default=260); ap.add_argument("--zoom", type=float, default=0)
ap.add_argument("--cols", type=int, default=0)
a = ap.parse_args()
bgs = [(246, 241, 230), (28, 31, 58), (120, 200, 120)]
n = len(a.files); cols = a.cols or min(n, 6); rows = (n + cols - 1) // cols
C = a.cell
sheet = Image.new("RGB", (cols * C, rows * C * len(bgs) + rows * 22), (255, 255, 255))
d = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial.ttf", 14)
except Exception: font = None
for k, f in enumerate(a.files):
    im = Image.open(f).convert("RGBA")
    if a.zoom:
        im = im.resize((int(im.width * a.zoom), int(im.height * a.zoom)), Image.NEAREST)
        cx, cy = im.width // 2, im.height // 2
        im = im.crop((cx - C // 2, cy - C // 2, cx + C // 2, cy + C // 2))
    else:
        s = min((C - 16) / im.width, (C - 16) / im.height)
        im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    r, c = divmod(k, cols)
    for b, col in enumerate(bgs):
        y0 = r * (C * len(bgs) + 22) + b * C
        tile = Image.new("RGB", (C, C), col)
        tile.paste(im, ((C - im.width) // 2, (C - im.height) // 2), im)
        sheet.paste(tile, (c * C, y0))
    d.text((c * C + 4, r * (C * len(bgs) + 22) + C * len(bgs) + 3), f.split("/")[-1], fill=(0, 0, 0), font=font)
sheet.save(a.out, quality=90)
print(a.out, sheet.size)
