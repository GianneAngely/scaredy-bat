#!/usr/bin/env python3
"""Gives every story panel the same Flow-drawn ink frame.

The frame (white margin + thick brush-pen line) is cut from one Flow panel that has it
(Mole_cheering_up_bat). Each chosen panel is cropped 7% inward (drops any frame or margin it came with),
scaled to the frame size, and the frame is laid on top. Writes assets/art/st_*.jpg.
"""
import pathlib
import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / "art/flow/raw/panels"
RAW2K = ROOT / "art/flow/raw/panels2k"  # the same Flow panels downloaded at 2K (Flow's download menu); used when present
FIXED = ROOT / "art/flow/raw/ux1217"  # 17 Dec Flow edits of three panels: one Dusty, one Shelly, no floating mushroom
def raw(name):
    return next(p for p in (FIXED / name, RAW2K / name, RAW / name) if p.exists())
PANELS = {
    "st_intro_1": "Edit_picture_mushroom_location_7c410431.jpg",
    "st_intro_2": "Edit_cave_rock_picture_22c1d6f5.jpg",
    "st_intro_3": "Bat_sitting_alone_in_cave_01992407.jpg",
    "st_intro_4": "Bat_calling_into_cave_tunnel_5d55a403.jpg",
    "st_a1_1": "Bat_leads_friends_to_nest_5e633c2b.jpg",
    "st_a1_2": "Pip_peeks_into_cave_e52fb20f.jpg",
    "st_a1_3": "Mole_cheering_up_bat_dbbe3dd9.jpg",
    "st_a2_1": "Bat_and_snail_in_cave_4d712855.jpg",
    "st_a2_2": "Bat_hovering_near_cave_entrance_3848d5d1.jpg",
    "st_a2_3": "Bat_and_spider_waving_hello_c950d571.jpg",
    "st_a3_1": "Glowing_moth_lighting_cave_path_a90b1d78.jpg",
    "st_a3_2": "Bat_looking_up_cave_chimney_57521f51.jpg",
    "st_a3_3": "Bat_riding_upward_wind_51cab584.jpg",
    "st_end_1": "Edit_cave_picture_objects_e5cdb509.jpg",
    "st_end_2": "Characters_dancing_at_cosy_party_5e5f7e0a.jpg",
    "st_end_3": "Bat_calling_with_friends_in_86cf4dd2.jpg",
    "st_end_4": "Bat_sleeping_peacefully_with_fri____81183282.jpg",
}

src = Image.open(raw("Mole_cheering_up_bat_dbbe3dd9.jpg")).convert("RGB")
a = np.asarray(src.convert("L"), dtype=float)
H, W = a.shape
def scan(line):
    """index just past the frame line, scanning from the edge: white margin, then the dark ink line"""
    i = 0
    while i < len(line) and line[i] > 110: i += 1
    while i < len(line) and line[i] <= 60: i += 1
    return i
mid = slice(H // 4, 3 * H // 4)
d = [int(np.median([scan(a[y]) for y in range(H)[mid]])), int(np.median([scan(a[y, ::-1]) for y in range(H)[mid]])),
     int(np.median([scan(a[:, x]) for x in range(W)[mid]])), int(np.median([scan(a[::-1, x]) for x in range(W)[mid]]))]
print("frame inner edge (l r t b):", d)
yy, xx = np.mgrid[0:H, 0:W]
outside = (xx < d[0] + 2) | (xx >= W - d[1] - 2) | (yy < d[2] + 2) | (yy >= H - d[3] - 2)
# keep only ink and paper from the source panel, never its picture colours
rgb = np.asarray(src, dtype=float)
sat = rgb.max(-1) - rgb.min(-1)
outside &= ((a <= 70) & (sat < 45)) | ((a > 215) & (sat < 25))
mask = Image.fromarray((outside * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
edge = 40  # every panel's content reaches under the ink line (which ends 42 to 49 px in), so no white shows inside it

for key, name in PANELS.items():
    im = Image.open(raw(name)).convert("RGB")
    w, h = im.size
    c = int(min(w, h) * 0.07)
    im = im.crop((c, c, w - c, h - c)).resize((W - 2 * edge, H - 2 * edge), Image.LANCZOS)
    canvas = Image.new("RGB", (W, H), (255, 255, 255))
    canvas.paste(im, (edge, edge))
    canvas.paste(src, (0, 0), mask)
    canvas.save(ROOT / "assets/art" / f"{key}.jpg", quality=92)
    print(key)
