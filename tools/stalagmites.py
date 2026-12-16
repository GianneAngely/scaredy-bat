#!/usr/bin/env python3
"""Stalagmite clusters cut from each area's own rock painting, so they are the same stone as the floor they grow from.

Long Flow-painted stones are cut out whole (tools/rock-tile.py), stood upright and narrowed toward the top: every row of
the stone is squeezed to the spike's width, so its light, shade, hatching and ink lines stay the painter's. Two to four
of them overlap into a cluster. Their round feet are meant to sit in the rock: SB.drawCave sinks them 24 world px deep.

  python3 tools/stalagmites.py   -> assets/art/d_stal<area>_<1-4>.png (3 px per world px)
then python3 tools/pack-art.py
"""
import importlib.util, pathlib
import cv2
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("rock_tile", HERE / "rock-tile.py")
rt = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rt)
K = 3  # px per world px
# spikes of each cluster, back to front: stone (index into STONES), x of the foot, height, width (world px), lean of
# the tip, mirrored
CLUSTERS = [
    [(0, 46, 92, 50, 4, 0), (3, 20, 62, 42, -6, 0), (2, 72, 52, 40, 7, 1)],
    [(3, 28, 84, 48, -5, 1), (1, 54, 54, 42, 8, 1)],
    [(3, 62, 88, 48, 6, 0), (0, 36, 70, 44, -3, 1), (1, 84, 50, 36, 8, 0), (2, 14, 46, 34, -7, 1)],
    [(1, 30, 70, 48, -4, 0), (3, 54, 46, 38, 7, 1)],
]
STONES = [("l", "w", "k", "b"), ("k", "t", "b", "h"), ("l", "w", "k", "A"), ("l", "k", "b", "y")]  # per area
UP = {"l": 22, "w": -42, "k": -32, "t": 0, "b": -35, "h": 0, "A": 0, "y": 0}  # degrees that stand each stone upright (w of area 2 leans the other way)


def upright(stone, deg):
    img, a, _ = stone
    h, w = a.shape
    r = int(np.hypot(h, w)) + 4
    M = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1)
    M[:, 2] += r / 2 - w / 2, r / 2 - h / 2
    img = cv2.warpAffine(img, M, (r, r), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    a = cv2.warpAffine(a, M, (r, r))
    ys = np.where((a > 0.5).sum(1) > 6)[0]
    return img[ys[0]:ys[-1] + 1], a[ys[0]:ys[-1] + 1]


def spike(stone, h, w, lean, flip, seed):
    """-> bgr, alpha of one spike, h x (w + room) world px; its foot is centred at the bottom"""
    img, a = stone
    if flip:
        img, a = img[:, ::-1], a[:, ::-1]
    S = 4  # (supersampling)
    H, W = h * K * S // 2, (w + 2 * abs(lean) + 10) * K * S // 2
    t = np.linspace(0, 1, H)
    rng = np.random.default_rng(seed)
    # (broken edges: straight runs between a few corners, different on the two sides)
    edge = lambda: np.interp(t, np.linspace(0, 1, 8) + np.r_[0, rng.uniform(-0.05, 0.05, 6), 0], np.r_[0, rng.uniform(-1, 1, 7)])
    n1, n2 = edge(), edge()
    half = 0.05 + 0.95 * np.clip(t / 0.84, 0, 1) ** 1.2  # a narrow tip on a wide foot
    half *= np.where(t > 0.76, np.sqrt(np.clip(1 - ((t - 0.76) / 0.243) ** 2, 0, 1)), 1) * (1 + 0.14 * n1)
    half = half * w / 2 * K * S / 2
    mid = W / 2 + (lean * (1 - t) ** 1.5 + 1.6 * n2 * (1 - t)) * K * S / 2
    sh = a.shape[0]
    rows = np.clip((0.04 + 0.8 * t) * (sh - 1), 0, sh - 1)
    ext = np.array([(np.where(r > 0.5)[0][[0, -1]] if (r > 0.5).any() else (0, 0)) for r in a], np.float32)
    ext = cv2.GaussianBlur(ext, (1, 9), 2)
    l, r = (np.interp(rows, np.arange(sh), ext[:, i]) for i in (0, 1))
    x = np.arange(W)[None]
    u = (x - (mid - half)[:, None]) / np.maximum(1, 2 * half)[:, None]
    mx = (l[:, None] + np.clip(u, 0, 1) * (r - l)[:, None]).astype(np.float32)
    my = np.repeat(rows[:, None], W, 1).astype(np.float32)
    out = cv2.remap(img, mx, my, cv2.INTER_CUBIC)
    al = np.clip(half[:, None] - np.abs(x - mid[:, None]) + 0.5, 0, 1).astype(np.float32)
    size = (W * 2 // S, H * 2 // S)
    return cv2.resize(out, size, interpolation=cv2.INTER_AREA).astype(np.float32), cv2.resize(al, size, interpolation=cv2.INTER_AREA)


if __name__ == "__main__":
    for area in range(4):
        raw, stones, cracks, ink_t, *_ = rt.TILES[f"rock_{area}"]
        cutouts, crack = rt.cut(cv2.imread(str(rt.RAW / raw)), stones, cracks, ink_t)
        up = [upright(cutouts[n], 38 if (area, n) == (2, "w") else UP[n]) for n in STONES[area]]
        for i, spikes in enumerate(CLUSTERS):
            H, W = (max(s[2] for s in spikes) + 12) * K, 110 * K
            img, alpha = np.zeros((H, W, 3), np.float32), np.zeros((H, W), np.float32)
            for j, (n, x, h, w, lean, flip) in enumerate(spikes):
                b, a = spike(up[n], h, w, lean, flip, area * 100 + i * 10 + j)
                # the stone's own ink line thins out where it is squeezed: keep 1.3 world px of it all round
                d = cv2.distanceTransform((np.pad(a, 1) > 0.5).astype(np.uint8), cv2.DIST_L2, 5)[1:-1, 1:-1]
                ink = np.clip(1.3 * K - d + 0.5, 0, 1)[..., None]
                b = b * (1 - ink) + crack * ink
                y0, x0 = H - h * K - ((j * 5) % 9) * K // 2, round((x + 5) * K - a.shape[1] / 2)  # (feet at uneven depths)
                xs = slice(max(0, x0), min(W, x0 + a.shape[1]))
                b, a = b[:, xs.start - x0:xs.stop - x0], a[:, xs.start - x0:xs.stop - x0]
                at = (slice(y0, y0 + a.shape[0]), xs)
                img[at] = img[at] * (1 - a[..., None]) + b * a[..., None]
                alpha[at] = alpha[at] + a * (1 - alpha[at])
            ys, xs = np.where(alpha > 0.02)
            c = (slice(ys.min(), ys.max() + 1), slice(xs.min(), xs.max() + 1))
            rgb = np.clip(img[c] / np.maximum(alpha[c], 1e-3)[..., None], 0, 255)
            cv2.imwrite(str(rt.ROOT / "assets" / "art" / f"d_stal{area}_{i + 1}.png"), np.dstack([rgb, alpha[c] * 255]).astype(np.uint8))
            print(area, i + 1, [round(v / K) for v in alpha[c].shape[::-1]])
