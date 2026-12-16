#!/usr/bin/env python3
"""Lay seamless, repeating rock tiles out of whole Flow-painted stones.

The Flow rock paintings do not tile. Blending their edges smears them, and one has a hard seam of its own. So each stone
is cut out along its own ink line (a watershed on the ink, from the hand-placed marks below) and the stones are laid
on a tile that wraps around, front to back: every new stone goes behind the ones already there, where it touches
them best. Every edge in the result is a stone's own ink line; nothing is blended or drawn. What is left open is
filled with the colour of the painting's own cracks. Stones may be mirrored, tilted up to 14 degrees and sized 0.85 to
1.12; the same stone never lies close to itself. Stones cut by the painting's border are only used where that cut side
is hidden behind another stone.

  python3 tools/rock-tile.py [keys...]   (default: all) -> assets/art/rock_0..3.jpg, wall_0..3.jpg (2048 px)
then python3 tools/pack-art.py. SB.drawCave (src/render/cave.js) repeats them every 1024 (rock) / 1440 (wall) world px.
"""
import pathlib, sys
import cv2
import numpy as np
from scipy import ndimage as ndi
from skimage.segmentation import watershed

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "art" / "flow" / "raw"
N, Q = 4096, 16  # work size (twice the tile), px per cell of the placing grid

# Marks in painting px. Stones: name: (stroke inside it, stroke half-width); a leading "-" = only there to bound its
# neighbours (a sliver at the border, or smeared in the painting). Cracks: points or short strokes in the gaps.
# The same letter (see KIND) means the same stone shape.
A0 = {
    "b": ([(250, 170), (320, 140)], 40), "f": ([(770, 170), (840, 140)], 40), "i": ([(95, 220), (110, 260)], 18),
    "j": ([(180, 280), (200, 350)], 20), "k": ([(280, 370), (360, 270)], 25), "l": ([(440, 180), (500, 340)], 28),
    "-m": ([(595, 220), (610, 260)], 16), "n": ([(690, 290), (705, 350)], 18), "o": ([(790, 375), (880, 280)], 22),
    "-r": ([(370, 420), (470, 420)], 18), "s": ([(610, 425), (640, 400)], 14), "t": ([(665, 475), (720, 475)], 12),
    "w": ([(120, 660), (270, 550)], 32), "x": ([(540, 520), (550, 610)], 32), "y": ([(670, 600), (730, 640)], 28),
    "A": ([(290, 700), (430, 680)], 55), "B": ([(115, 780), (140, 820)], 20), "C": ([(230, 860), (260, 930)], 22),
    "E": ([(600, 750), (690, 900)], 40), "F": ([(820, 760), (900, 780)], 45), "a": ([(100, 130), (200, 30)], 28),
    "c": ([(400, 20), (405, 90)], 22), "-e": ([(600, 130), (690, 30)], 22), "g": ([(905, 20), (920, 90)], 22),
    "p": ([(980, 200), (1005, 350)], 18), "q": ([(60, 310), (140, 430)], 25), "-u": ([(870, 440), (980, 440)], 18),
    "-v": ([(20, 500), (60, 540)], 25), "z": ([(820, 540), (940, 640)], 35), "D": ([(370, 960), (490, 840)], 25),
    "G": ([(60, 880), (130, 990)], 25), "H": ([(500, 990), (600, 990)], 12), "I": ([(900, 960), (1000, 930)], 18),
    "-J": ([(10, 680), (20, 760)], 9), "-K": ([(490, 60), (500, 120)], 14), "-L": ([(15, 20), (30, 30)], 12),
    "-M": ([(1010, 50), (1015, 100)], 6), "-N": ([(8, 150), (12, 220)], 8), "-O": ([(300, 10), (300, 20)], 5),
    "-P": ([(1012, 830), (1015, 850)], 4), "-Q": ([(12, 612), (18, 612)], 4), "-R": ([(815, 8), (815, 18)], 4),
    "-S": ([(560, 15), (570, 20)], 8),
}
A0_CRACKS = [(393, 150), (130, 192), (50, 195), (265, 290), (400, 355), (284, 445), (44, 250), (30, 258), (120,
    308), (780, 292), (600, 360), (635, 480), (920, 365), (900, 230), (915, 155), (640, 195), (525, 700), (505, 785),
    (172, 745), (65, 755), (350, 880), (545, 935), (815, 680), (970, 725), (985, 865), (820, 950), (50, 820), (605,
    665), (375, 228), (165, 880), (590, 320), (510, 15), (780, 1005), (1005, 15), (135, 520), (540, 200), (548, 185),
    (190, 418, 212, 445), (700, 420, 730, 440), (780, 468, 805, 462), (258, 1008, 288, 1014), (578, 395, 582, 420),
    (590, 325, 600, 345), (530, 690, 545, 700), (815, 960, 840, 945)]
A1 = {
    "a": ([(130, 140), (240, 20)], 28), "b": ([(280, 190), (350, 150)], 40), "-O": ([(345, 10), (345, 20)], 6),
    "d": ([(455, 20), (470, 60)], 18), "e": ([(560, 140), (670, 30)], 22), "f": ([(690, 210), (760, 120)], 30),
    "h": ([(850, 250), (900, 270)], 45), "z": ([(880, 50), (950, 130)], 25), "i": ([(115, 230), (130, 290)], 18),
    "j": ([(200, 310), (220, 380)], 20), "k": ([(330, 390), (420, 310)], 22), "m": ([(510, 240), (570, 250)], 22),
    "n": ([(635, 315), (640, 325)], 12), "s": ([(530, 380), (560, 370)], 20), "t": ([(700, 440), (750, 360)], 30),
    "-r": ([(410, 440), (380, 530)], 14), "w": ([(120, 650), (250, 540)], 32), "x": ([(540, 530), (560, 600)], 35),
    "y": ([(690, 600), (750, 640)], 28), "A": ([(300, 710), (420, 680)], 55), "B": ([(110, 780), (140, 820)], 20),
    "C": ([(220, 860), (255, 930)], 22), "E": ([(620, 730), (700, 910)], 40), "F": ([(840, 740), (910, 790)], 45),
    "D": ([(350, 960), (480, 840)], 25), "G": ([(60, 880), (130, 990)], 25), "H": ([(510, 995), (600, 995)], 10),
    "-q": ([(60, 340), (130, 440)], 22), "-v": ([(20, 540), (60, 540)], 25),
    "Z": ([(870, 560), (950, 640), (960, 500), (1000, 410)], 22), "-J": ([(10, 690), (20, 760)], 8),
    "-L": ([(15, 30), (40, 40)], 18), "-N": ([(8, 190), (12, 240)], 8), "K": ([(900, 990), (1000, 930)], 14),
    "-M": ([(1014, 740), (1014, 840)], 3), "-R": ([(795, 10), (795, 25)], 3), "-Q": ([(12, 618), (20, 618)], 4),
}
A1_CRACKS = [(462, 145, 465, 195), (60, 215), (155, 215), (445, 255), (45, 285), (145, 350), (315, 330), (490, 335),
    (590, 315), (632, 383), (465, 425), (610, 450), (845, 400, 855, 435), (985, 200), (995, 350), (130, 492, 165, 490),
    (335, 490), (530, 690, 550, 692), (505, 785), (165, 735), (65, 740), (345, 870), (550, 935), (835, 675), (985, 715),
    (995, 870), (825, 950, 845, 940), (245, 1008, 285, 1014), (45, 820), (320, 55), (612, 215), (160, 890)]
A2 = {
    "a": ([(120, 170), (240, 30)], 35), "b": ([(300, 240), (430, 160)], 55), "c": ([(540, 20), (560, 110)], 28),
    "-O": ([(410, 10), (410, 25)], 6), "y": ([(690, 100), (740, 150)], 28), "z": ([(870, 60), (940, 130)], 35),
    "i": ([(125, 270), (145, 320)], 20), "j": ([(220, 350), (270, 430)], 20), "k": ([(360, 450), (490, 340)], 28),
    "l": ([(610, 230), (690, 410)], 40), "F": ([(830, 250), (910, 320)], 45), "q": ([(80, 400), (170, 540)], 35),
    "u": ([(880, 520), (1000, 440), (980, 560)], 25), "A": ([(500, 580), (660, 640), (660, 690), (605, 700)], 55),
    "w": ([(300, 640), (460, 830)], 38), "v": ([(60, 760), (180, 850)], 55), "B": ([(350, 900), (370, 970)], 25),
    "G": ([(680, 880), (800, 900)], 65), "H": ([(860, 720), (930, 760)], 28), "I": ([(520, 1005), (560, 1005)], 14),
    "J": ([(930, 1000), (970, 970)], 16), "-K": ([(170, 1010), (230, 1005)], 10), "-L": ([(20, 40), (40, 40)], 18),
    "-N": ([(8, 220), (12, 270)], 7), "-P": ([(1014, 800), (1014, 860)], 4), "-M": ([(15, 985), (25, 995)], 10),
    "-Q": ([(8, 655), (15, 665)], 5), "-p": ([(1014, 230), (1014, 330)], 4),
}
A2_CRACKS = [(645, 18, 740, 8), (535, 195, 560, 192), (522, 270), (72, 255), (175, 245), (365, 365), (168, 385),
    (50, 315), (555, 430), (812, 450, 840, 445), (825, 185), (985, 215), (985, 365), (265, 525, 295, 525), (170, 660,
    195, 670), (35, 672), (310, 820, 330, 845), (455, 935, 475, 935), (558, 920), (920, 870, 935, 860), (265, 965),
    (828, 638), (575, 808)]
WALL = {
    "a": ([(160, 210), (340, 60)], 40), "b": ([(430, 310), (580, 230)], 75),
    "c": ([(650, 40), (720, 30), (750, 140)], 35), "-O": ([(550, 10), (550, 30)], 8),
    "y": ([(890, 130), (950, 200)], 38), "z": ([(1160, 90), (1240, 180)], 45), "i": ([(150, 370), (185, 440)], 25),
    "j": ([(285, 460), (340, 590), (425, 550), (380, 655)], 26), "k": ([(480, 620), (650, 470)], 38),
    "l": ([(820, 310), (930, 580)], 52), "F": ([(1080, 340), (1210, 440)], 65), "q": ([(110, 560), (230, 690)], 45),
    "H": ([(650, 745), (800, 740)], 14), "I": ([(1180, 690), (1320, 630)], 25), "-L": ([(30, 40), (60, 40)], 25),
    "-N": ([(12, 300), (18, 370)], 10), "-P": ([(1366, 350), (1366, 480)], 4), "-Q": ([(15, 170), (25, 170)], 5),
}
WALL_CRACKS = [(735, 262), (674, 402, 706, 396), (92, 340), (240, 335), (485, 530), (225, 550), (60, 440), (745, 635), (1100,
    640, 1120, 650), (1105, 250), (1325, 300), (1335, 535), (350, 755, 390, 755), (895, 10, 1010, 14)]
KIND = {"f": "b", "A": "b", "E": "l", "p": "l", "o": "k", "D": "k", "n": "j", "C": "j", "B": "i", "m": "i", "a": "w",
        "e": "w", "g": "c", "x": "c", "Z": "z", "G": "q", "h": "F", "u": "I", "K": "I"}
# key: painting, stones, cracks, lightness below which a px is ink, world px the painting's width covers, tile's
# world size, seed
TILES = {
    "rock_0": ("seam/Cave_stones_doodle_texture_54a04acc.jpg", A0, A0_CRACKS, 58, 336, 1024, 1),
    "rock_1": ("seam/Cave_stones_tileable_texture_ad09742a.jpg", A1, A1_CRACKS, 50, 336, 1024, 1),
    "rock_2": ("seam/Lilac_cave_stones_texture_8926f4e1.jpg", A2, A2_CRACKS, 80, 336, 1024, 1),
    "rock_3": ("t3/Cave_rock_wallpaper_texture_design_d1300764.jpg", WALL, WALL_CRACKS, 22, 336, 1024, 1),
    "wall_0": ("t0/Cave_wall_doodle_texture_75097cec.jpg", WALL, WALL_CRACKS, 50, 960, 1440, 1),
    "wall_1": ("t1/Blue-green_cave_rock_wallpaper_t__4e312f42.jpg", WALL, WALL_CRACKS, 35, 960, 1440, 1),
    "wall_2": ("t2/Recoloring_cave_rock_wallpaper_t__e636e655.jpg", WALL, WALL_CRACKS, 80, 960, 1440, 1),
    "wall_3": ("t3/Cave_rock_wallpaper_texture_reco__cbf7dd6b.jpg", WALL, WALL_CRACKS, 18, 960, 1440, 1),
}
CROSS = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
disc = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def cut(im, stones, cracks, ink_t):
    """-> {name: (bgr, alpha, border strip or None)}, crack colour"""
    L = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)[..., 0]
    lines = cv2.morphologyEx(cv2.GaussianBlur(L, (0, 0), 0.8), cv2.MORPH_BLACKHAT, disc(15))
    marks = np.zeros(L.shape, np.int32)
    for i, (pts, r) in enumerate(stones.values()):
        cv2.polylines(marks, [np.array(pts, np.int32)], False, i + 1, thickness=2 * r)
    for j, g in enumerate(cracks):
        cv2.line(marks, tuple(g[:2]), tuple(g[-2:]), 1000 + j, 5)
    lab = watershed(lines.astype(np.int32) + 1, marks)
    ink, (H, W), out = (L < ink_t).astype(np.uint8), L.shape, {}
    for i, n in enumerate(stones):
        if n[0] == "-":
            continue
        ys, xs = np.where(lab == i + 1)
        y0, y1, x0, x1 = max(0, ys.min() - 12), min(H, ys.max() + 13), max(0, xs.min() - 12), min(W, xs.max() + 13)
        c, ik = (lab[y0:y1, x0:x1] == i + 1).astype(np.uint8), ink[y0:y1, x0:x1]
        c = cv2.copyMakeBorder(c, 8, 8, 8, 8, cv2.BORDER_REPLICATE)
        c = cv2.morphologyEx(c, cv2.MORPH_OPEN, disc(13))[8:-8, 8:-8]
        for _ in range(5):  # out to the far side of the ink line
            c = c | (cv2.dilate(c, CROSS) & ik)
        grown = c
        for _ in range(4):  # drop what is left of the neighbour outside the line
            c = c & ~((1 - cv2.erode(c, CROSS)) & c & (1 - ik)) & 1
        c = cv2.morphologyEx(c, cv2.MORPH_CLOSE, disc(21)) & grown  # (no bites where the line is thin)
        c = cv2.morphologyEx(c, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        l, k = ndi.label(c)
        if k > 1:
            c = l == 1 + np.argmax(ndi.sum(c, l, range(1, k + 1)))
        a = cv2.GaussianBlur(ndi.binary_fill_holes(c).astype(np.float32), (0, 0), 2)
        a = np.clip((a - 0.5) * 3 + 0.5, 0, 1)
        yy, xx = np.mgrid[y0:y1, x0:x1]
        e = np.minimum(np.minimum(yy, xx), np.minimum(H - 1 - yy, W - 1 - xx))
        e = ((e < 14) & (a > 0.5)).astype(np.float32)
        out[n] = (im[y0:y1, x0:x1], a, e if e.sum() > 60 else None)
    gap, dark = im[lab >= 1000], L[lab >= 1000]
    return out, np.median(gap[dark < np.percentile(dark, 45)], 0)


def warp(layers, scale, angle, flip):
    """layers[0] is the alpha; all are scaled, turned and cropped to it"""
    if flip:
        layers = [v[:, ::-1] for v in layers]
    h, w = layers[0].shape
    M = cv2.getRotationMatrix2D((w / 2, h / 2), angle, scale)
    c, s = abs(M[0, 0]), abs(M[0, 1])
    W, H = int(h * s + w * c) + 3, int(h * c + w * s) + 3
    M[:, 2] += W / 2 - w / 2, H / 2 - h / 2
    out = [cv2.warpAffine(v, M, (W, H), flags=cv2.INTER_CUBIC if i != 1 or v.ndim == 3 else cv2.INTER_LINEAR,
                          borderMode=cv2.BORDER_REPLICATE if v.ndim == 3 else cv2.BORDER_CONSTANT) for i, v in enumerate(layers)]
    ys, xs = np.where(out[0] > 0.02)
    return [v[ys.min():ys.max() + 1, xs.min():xs.max() + 1] for v in out]


def lay(sp, crack, scale, seed, far):
    rng, n = np.random.default_rng(seed), N // Q
    F, IF = np.fft.rfft2, lambda z: np.fft.irfft2(z, s=(n, n))
    img, open_ = np.zeros((N, N, 3), np.float32), np.ones((N, N), np.float32)  # open_: what still shows through
    occ, placed, names = np.zeros((n, n), np.float32), [], list(sp)
    yy, xx = np.mgrid[:n, :n]
    small = lambda v: cv2.resize(v, None, fx=1 / 8, fy=1 / 8, interpolation=cv2.INTER_AREA)
    lo = {k: [small(v) for v in sp[k][1:] if v is not None] for k in names}
    grid = lambda v: np.pad((v > 0.5).astype(np.float32), ((0, n - v.shape[0]), (0, n - v.shape[1])))
    kind = lambda k: KIND.get(k, k)
    # how much of a new stone may hide behind the others, what that costs, the score it needs
    steps = [(0.07, 3, 0.2), (0.2, 2, 0.2), (0.35, 1.5, -0.1), (0.5, 1.5, -0.6), (0.65, 1.5, -0.9), (0.8, 1.5, -1.25), (0.9, 1.5, -1.4)]
    fails = 0
    while steps and (occ < 0.5).mean() > 0.012:
        limit, cost, need = steps[0]
        FO, best, used = F(occ), None, {k: sum(p[0] == k for p in placed) for k in names}
        p = np.array([1 / (1 + used[k] - min(used.values())) ** 2 for k in names])
        for _ in range(8):
            k = rng.choice(names, p=p / p.sum())
            flip, angle, z = bool(rng.integers(2)), rng.uniform(-14, 14), scale * rng.uniform(0.85, 1.12)
            v = warp(lo[k], z * 8 / Q, angle, flip)
            m, (h, w) = grid(v[0]), v[0].shape
            ring = np.roll(cv2.dilate(np.roll(m, (3, 3), (0, 1)), np.ones((5, 5), np.uint8)), (-3, -3), (0, 1)) - m
            hid = IF(FO * np.conj(F(m))) / m.sum()
            score = IF(FO * np.conj(F(ring))) / ring.sum() - cost * hid - (hid > limit) * 9
            if len(v) > 1:  # a side cut by the painting's border: only where it is hidden
                e = grid(v[1] + 0.38)
                score -= (IF(FO * np.conj(F(e))) / max(1, e.sum()) < 0.985) * 9
            for k2, cx, cy in placed:
                if limit < 0.5 and kind(k2) == kind(k):  # (a stone far behind shows too little to be recognised)
                    dx, dy = np.abs(xx + w / 2 - cx), np.abs(yy + h / 2 - cy)
                    score -= 0.8 * np.clip(1 - np.hypot(np.minimum(dx, n - dx), np.minimum(dy, n - dy)) * Q / far, 0, 1)
            j = int(np.argmax(score))
            s = score.flat[j] + 15 * m.mean()  # (bigger stones first)
            if best is None or s > best[0]:
                best = (s, score.flat[j], k, (z, angle, flip), m, j, h, w)
        _, raw, k, how, m, j, h, w = best
        if placed and raw < need:
            fails += 1
            if fails > 7:
                steps.pop(0)
                fails = 0
            continue
        fails, (y, x) = 0, divmod(j, n)
        a, b = warp([sp[k][1], sp[k][0]], *how)
        a = np.clip(a, 0, 1)
        at = np.ix_((np.arange(a.shape[0]) + y * Q) % N, (np.arange(a.shape[1]) + x * Q) % N)
        v = a * open_[at]
        img[at] += b * v[..., None]
        open_[at] -= v
        occ = np.maximum(occ, np.roll(m, (y, x), (0, 1)))
        placed.append((k, (x + w / 2) % n, (y + h / 2) % n))
    img += open_[..., None] * crack
    return np.clip(cv2.resize(img, (N // 2, N // 2), interpolation=cv2.INTER_AREA), 0, 255).astype(np.uint8), len(placed), open_.mean()


if __name__ == "__main__":
    for key in sys.argv[1:] or TILES:
        raw, stones, cracks, ink_t, span, size, seed = TILES[key]
        im = cv2.imread(str(RAW / raw))
        sp, crack = cut(im, stones, cracks, ink_t)
        out, count, left = lay(sp, crack, span / im.shape[1] * N / size, seed, 1100 if key[0] == "r" else 1500)
        cv2.imwrite(str(ROOT / "assets" / "art" / f"{key}.jpg"), out, [cv2.IMWRITE_JPEG_QUALITY, 93])
        print(key, len(sp), "stone shapes,", count, "laid, cracks", f"{left:.1%}", flush=True)
