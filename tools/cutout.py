#!/usr/bin/env python3
"""Cut sprites out of a Flow image drawn on plain paper.

python3 tools/cutout.py IN.jpg OUTDIR [--min 4000] [--tol 38] [--names a,b,c] [--keep-small 0] [--pad 6]

The paper colour is sampled from the border; everything connected to the border and close to that colour
becomes transparent (flood fill, so white eye highlights inside an ink outline stay). Then each connected
blob bigger than --min pixels becomes one sprite, ordered top-to-bottom then left-to-right (rows of ~1/6
image height), trimmed and saved as OUTDIR/<name>.png. Small bits (sparkles, motion lines, stray stars)
are dropped unless --keep-small attaches blobs within that many px to the nearest big blob.
Edges: alpha is feathered over 1 px and paper-coloured fringe pixels are pulled toward the ink colour.
"""
import sys, argparse, pathlib
import numpy as np
from PIL import Image
import cv2

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--min", type=int, default=4000)
ap.add_argument("--tol", type=float, default=38)
ap.add_argument("--names", default="")
ap.add_argument("--keep-small", type=int, default=0)
ap.add_argument("--pad", type=int, default=6)
ap.add_argument("--rows", type=float, default=6)
ap.add_argument("--fill-holes", type=int, default=0, help="also clear enclosed paper areas bigger than N px")
ap.add_argument("--no-defringe", action="store_true", help="keep pale edges (for pale line art such as webs)")
a = ap.parse_args()

img = np.array(Image.open(a.src).convert("RGB")).astype(np.int16)
H, W, _ = img.shape
border = np.concatenate([img[0], img[-1], img[:, 0], img[:, -1]])
paper = np.median(border, axis=0)
dist = np.sqrt(((img - paper) ** 2).sum(-1))
near = (dist < a.tol).astype(np.uint8)
# flood from the border through paper-like pixels
n, lab = cv2.connectedComponents(near, connectivity=4)
edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
bg = np.isin(lab, list(edge_labels)) & (near == 1)
if a.fill_holes:
    for l in range(1, n):
        if l in edge_labels: continue
        m = lab == l
        if m.sum() > a.fill_holes: bg |= m
fg = (~bg).astype(np.uint8)
fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
n2, lab2, stats, cent = cv2.connectedComponentsWithStats(fg, connectivity=8)
big = [i for i in range(1, n2) if stats[i, cv2.CC_STAT_AREA] >= a.min]
if a.keep_small:
    bigmask = np.isin(lab2, big).astype(np.uint8)
    grown = cv2.dilate(bigmask, np.ones((a.keep_small * 2 + 1,) * 2, np.uint8))
    for i in range(1, n2):
        if i in big: continue
        if grown[lab2 == i].any():
            # attach to nearest big blob
            cy, cx = cent[i][1], cent[i][0]
            j = min(big, key=lambda b: (cent[b][0] - cx) ** 2 + (cent[b][1] - cy) ** 2)
            lab2[lab2 == i] = j
rowh = H / a.rows
big.sort(key=lambda i: (int(stats[i, cv2.CC_STAT_TOP] / rowh), stats[i, cv2.CC_STAT_LEFT]))
names = a.names.split(",") if a.names else [f"s{k:02d}" for k in range(len(big))]
out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
rgb = img.astype(np.uint8)
for k, i in enumerate(big):
    if k >= len(names) or names[k] in ("", "-"): continue
    m = (lab2 == i).astype(np.uint8)
    # soft edge: feather 1 px, and darken fringe pixels that still carry paper colour
    alpha = cv2.GaussianBlur(m.astype(np.float32), (3, 3), 0.7)
    alpha = np.clip(alpha * 1.15, 0, 1) * m.astype(np.float32) + alpha * (1 - m) * 0.0
    px = rgb.astype(np.float32).copy()
    if not a.no_defringe:
        # the outer 2 px: paper-tinted antialias pixels fade out and take the ink colour, so no light halo
        band = (m == 1) & (cv2.erode(m, np.ones((5, 5), np.uint8)) == 0)
        # every sprite has a dark ink outline, so anything lighter than ink in the outer band is paper fringe
        lum = px @ np.array([0.299, 0.587, 0.114], np.float32)
        plum = float(np.dot(paper, [0.299, 0.587, 0.114]))
        pale = np.clip((lum - 70) / (plum - 70), 0, 1) * band
        alpha = alpha * (1 - pale)
        ink = np.array([21, 18, 24], np.float32)
        px = px * (1 - pale[..., None]) + ink * pale[..., None]
    ys, xs = np.nonzero(m)
    x, y, w, h = xs.min(), ys.min(), xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
    p = a.pad
    x0, y0, x1, y1 = max(0, x - p), max(0, y - p), min(W, x + w + p), min(H, y + h + p)
    rgba = np.dstack([px[y0:y1, x0:x1], (alpha[y0:y1, x0:x1] * 255)]).clip(0, 255).astype(np.uint8)
    Image.fromarray(rgba, "RGBA").save(out / f"{names[k]}.png")
    print(names[k], w, h)
