#!/usr/bin/env python3
"""Builds src/levels/area1..4.js from compact level specs. Edit the specs here, then run: python3 tools/levelgen.py

Each level: size, floor profile (row of the first rock row per column range), ceiling profile (last rock row),
extra rock / air rectangles, and single tiles (P N M 1-5 v s d f) plus wind areas (< > ^).
Walking friends can climb at most 1 tile at a time, so floors toward the nest must step up by 1 at most.
"""
import json, pathlib

AREAS = ["Home Burrow", "Dripping Hall", "Spider Garden", "Windy Chimney"]


def build(W, H, floor=(), ceil=(), base_floor=None, base_ceil=1, rock=(), air=(), put=(), wind=(), walls=2,
          dirt=(), wet=(), web=(), gap=(), bridge=()):
    base_floor = H - 3 if base_floor is None else base_floor
    fl = [base_floor] * W
    ce = [base_ceil] * W
    for c0, c1, v in floor:
        for c in range(c0, c1 + 1): fl[c] = v
    for c0, c1, v in ceil:
        for c in range(c0, c1 + 1): ce[c] = v
    g = [["." for _ in range(W)] for _ in range(H)]
    for c in range(W):
        for r in range(H):
            if r <= ce[c] or r >= fl[c] or c < walls or c >= W - walls: g[r][c] = "#"
    for c0, r0, c1, r1 in rock:
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1): g[r][c] = "#"
    for c0, r0, c1, r1 in air:
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1): g[r][c] = "."
    for c0, r0, c1, r1, ch in wind:
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                if g[r][c] == ".": g[r][c] = ch
    for c0, r0, c1, r1 in dirt:  # soft dirt replaces rock; only Moley digs through it
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1): g[r][c] = "x"
    for rects, ch in ((wet, "w"), (web, "|"), (gap, "~"), (bridge, "=")):  # marks on air tiles
        for c0, r0, c1, r1 in rects:
            for r in range(r0, r1 + 1):
                for c in range(c0, c1 + 1):
                    assert g[r][c] == ".", f"{ch} at {c},{r} is not air"
                    g[r][c] = ch
    for c, r, ch in put:
        assert g[r][c] != "#", f"{ch} at {c},{r} is inside rock"
        g[r][c] = ch
    return ["".join(r) for r in g]


L = []


def level(area, name, pings, target, friends, tip=None, **kw):
    L.append(dict(area=area, name=name, pings=pings, target=target, friends=friends, tip=tip, map=build(**kw)))


# ---------------- Area 1: Home Burrow (flying, ping, leading a friend home)
level(0, "First Flight", 6, 3, {1: "moley"}, W=60, H=18, base_floor=15, base_ceil=2,
      floor=[(14, 19, 14), (30, 36, 14), (32, 34, 13), (48, 57, 14)],
      ceil=[(0, 5, 3), (12, 14, 3), (20, 22, 4), (40, 46, 8), (52, 59, 4)],
      rock=[(24, 8, 28, 9)],
      put=[(5, 10, "P"), (4, 14, "N"), (55, 13, "1"), (24, 14, "M"), (9, 4, "v"), (27, 3, "v"), (38, 3, "v")])

level(0, "Low Ceiling", 6, 3, {1: "moley"}, W=46, H=16, base_floor=13, base_ceil=2,
      tip="Moley can dig through soft dirt. Bring her to it.",
      floor=[(10, 14, 12), (15, 21, 11), (22, 26, 12)],
      ceil=[(17, 24, 7), (34, 37, 4)],
      rock=[(36, 8, 37, 12)], dirt=[(36, 11, 37, 12)],
      put=[(5, 9, "P"), (4, 12, "N"), (41, 12, "1"), (22, 11, "M"), (12, 3, "v"), (30, 3, "v"), (39, 3, "v")])

level(0, "Two Friends", 6, 4, {1: "ribbit", 2: "moley"}, W=52, H=16, base_floor=13, base_ceil=2,
      tip="Ribbit hops over gaps. Fly near the sleepy mushroom bridge so Moley can cross too.",
      floor=[(9, 10, 15), (14, 15, 12), (16, 22, 11), (23, 24, 12)], bridge=[(9, 13, 10, 13)],
      ceil=[(28, 34, 6)],
      rock=[(39, 7, 42, 8)],
      put=[(5, 9, "P"), (4, 12, "N"), (19, 10, "1"), (48, 12, "2"), (31, 12, "M"), (10, 3, "v"), (26, 3, "v"), (37, 3, "v"), (41, 3, "v")])

level(0, "Down the Burrow", 6, 3, {1: "moley"}, W=24, H=30, base_floor=27, base_ceil=1,
      rock=[(13, 8, 21, 9), (6, 15, 14, 16), (14, 21, 21, 22)],
      put=[(5, 24, "P"), (4, 26, "N"), (19, 7, "1"), (10, 14, "M"), (16, 10, "v"), (8, 17, "v"), (17, 23, "v")])

level(0, "Burrow Show-off", 7, 4, {1: "ribbit", 2: "moley"}, W=66, H=18, base_floor=15, base_ceil=2,
      floor=[(18, 19, 14), (20, 27, 13), (28, 29, 14), (36, 40, 16), (41, 46, 15), (52, 53, 14), (54, 63, 13)],
      ceil=[(8, 12, 5), (22, 25, 6), (44, 49, 7), (58, 63, 4)],
      rock=[(32, 7, 36, 9)],
      put=[(5, 11, "P"), (4, 14, "N"), (38, 15, "1"), (61, 12, "2"), (24, 12, "M"), (50, 14, "M"),
           (10, 6, "v"), (15, 3, "v"), (23, 7, "v"), (30, 3, "v"), (40, 3, "v"), (47, 8, "v"), (56, 3, "v")])

# ---------------- Area 2: Dripping Hall (drips put the light out, mushrooms save pings)
level(1, "Drip Drop", 6, 3, {1: "shelly"}, W=46, H=16, base_floor=13, base_ceil=2,
      tip="Wet puddles spook most friends. Shelly slides right through.",
      floor=[(18, 24, 12)], wet=[(36, 12, 38, 12)],
      ceil=[(10, 13, 4), (30, 34, 5)],
      put=[(5, 9, "P"), (4, 12, "N"), (41, 12, "1"), (21, 11, "M"), (11, 5, "d"), (16, 3, "d"), (26, 3, "d"), (32, 6, "d"), (37, 3, "d")])

level(1, "Puddle Path", 7, 4, {1: "ribbit", 2: "shelly"}, W=54, H=17, base_floor=14, base_ceil=2,
      floor=[(12, 16, 15), (17, 18, 14), (26, 27, 13), (28, 34, 12), (35, 36, 13), (44, 50, 15)], wet=[(44, 13, 45, 14)],
      ceil=[(20, 24, 6), (38, 42, 5)],
      put=[(5, 10, "P"), (4, 13, "N"), (31, 11, "1"), (47, 14, "2"), (22, 13, "M"), (40, 13, "M"),
           (14, 3, "d"), (22, 7, "d"), (29, 3, "d"), (40, 6, "d"), (46, 3, "d"), (9, 3, "v"), (34, 3, "v")])

level(1, "The Well", 7, 4, {1: "moley", 2: "shelly"}, W=26, H=32, base_floor=29, base_ceil=1,
      rock=[(12, 7, 23, 8), (2, 13, 12, 14), (13, 19, 23, 20), (2, 24, 10, 25)],
      put=[(5, 27, "P"), (4, 28, "N"), (20, 6, "1"), (5, 12, "2"), (9, 23, "M"), (17, 18, "M"),
           (8, 2, "d"), (16, 9, "d"), (6, 15, "d"), (20, 21, "d"), (19, 9, "v"), (16, 2, "v")])

level(1, "Three Lanterns", 8, 5, {1: "ribbit", 2: "moley", 3: "shelly"}, W=62, H=18, base_floor=15, base_ceil=2,
      floor=[(14, 15, 14), (16, 23, 13), (24, 25, 14), (38, 39, 14), (40, 47, 13), (48, 49, 14)],
      ceil=[(18, 21, 7), (30, 34, 5), (52, 56, 6)],
      rock=[(28, 9, 30, 10)],
      put=[(5, 10, "P"), (4, 14, "N"), (20, 12, "1"), (44, 12, "2"), (58, 14, "3"), (26, 14, "M"), (50, 14, "M"),
           (10, 3, "d"), (19, 8, "d"), (25, 3, "d"), (36, 3, "d"), (42, 3, "d"), (54, 7, "d"), (13, 3, "v"), (37, 3, "v"), (47, 3, "v")])

level(1, "Dripping Show-off", 9, 5, {1: "shelly", 2: "ribbit", 3: "moley"}, W=72, H=20, base_floor=17, base_ceil=2,
      floor=[(10, 11, 16), (12, 19, 15), (20, 21, 16), (30, 37, 18), (38, 39, 17), (48, 49, 16), (50, 58, 15), (59, 60, 16)],
      ceil=[(14, 17, 8), (24, 28, 6), (42, 46, 7), (62, 69, 5)],
      rock=[(32, 9, 35, 10), (53, 9, 56, 10)],
      put=[(5, 12, "P"), (4, 16, "N"), (16, 14, "1"), (34, 17, "2"), (67, 16, "3"), (24, 16, "M"), (45, 16, "M"), (62, 16, "M"),
           (8, 3, "d"), (15, 9, "d"), (21, 3, "d"), (27, 7, "d"), (39, 3, "d"), (44, 8, "d"), (51, 3, "d"), (60, 3, "d"), (66, 6, "d"),
           (12, 3, "v"), (30, 3, "v"), (48, 3, "v"), (57, 3, "v")])

# ---------------- Area 3: Spider Garden (spiders on threads, fireflies light the way)
level(2, "Spider Garden", 6, 3, {1: "tiny"}, W=46, H=16, base_floor=13, base_ceil=2,
      tip="Tiny is stuck in a pit, but she can climb a web strand.",
      floor=[(20, 25, 12), (38, 44, 15)], web=[(38, 12, 38, 14)],
      put=[(5, 9, "P"), (4, 12, "N"), (41, 14, "1"), (23, 11, "M"), (14, 7, "s"), (30, 8, "s"), (36, 6, "s"), (10, 9, "f"), (27, 10, "f")])

level(2, "Moth in the Rafters", 7, 4, {1: "dusty", 2: "tiny"}, W=50, H=20, base_floor=17, base_ceil=1,
      tip="Dusty glows. With her in line, Pip sees much further.",
      floor=[(16, 17, 16), (18, 24, 15), (25, 26, 16)],
      rock=[(2, 7, 26, 8)],
      put=[(5, 13, "P"), (4, 16, "N"), (40, 4, "1"), (44, 16, "2"), (21, 14, "M"), (12, 11, "s"), (33, 13, "s"), (38, 12, "s"), (8, 12, "f"), (30, 4, "f")])

level(2, "Web Tunnel", 7, 4, {1: "ribbit", 2: "tiny"}, W=60, H=17, base_floor=14, base_ceil=2,
      floor=[(28, 29, 13), (30, 35, 12), (36, 37, 13)],
      ceil=[(18, 40, 8)],
      put=[(5, 10, "P"), (4, 13, "N"), (33, 11, "1"), (56, 13, "2"), (14, 13, "M"), (46, 13, "M"),
           (22, 10, "s"), (27, 10, "s"), (39, 10, "s"), (50, 8, "s"), (10, 7, "f"), (44, 6, "f"), (16, 3, "v")])

level(2, "Garden Steps", 7, 4, {1: "tiny", 2: "dusty"}, W=28, H=32, base_floor=29, base_ceil=1,
      rock=[(13, 7, 25, 8), (2, 13, 14, 14), (13, 19, 25, 20), (2, 24, 11, 25)],
      put=[(5, 27, "P"), (4, 28, "N"), (22, 6, "1"), (6, 10, "2"), (8, 23, "M"), (18, 18, "M"),
           (9, 18, "s"), (19, 24, "s"), (18, 12, "s"), (6, 4, "s"), (15, 27, "f"), (20, 16, "f")])

level(2, "Spider Show-off", 9, 5, {1: "tiny", 2: "dusty", 3: "ribbit"}, W=72, H=20, base_floor=17, base_ceil=2,
      floor=[(12, 13, 16), (14, 21, 15), (22, 23, 16), (40, 41, 16), (42, 49, 15), (50, 51, 16), (62, 63, 19)], gap=[(62, 17, 63, 17)],
      ceil=[(26, 34, 8), (54, 60, 6)],
      put=[(5, 12, "P"), (4, 16, "N"), (18, 14, "1"), (42, 4, "2"), (66, 16, "3"), (25, 16, "M"), (52, 16, "M"),
           (10, 9, "s"), (20, 10, "s"), (28, 14, "s"), (33, 13, "s"), (38, 9, "s"), (46, 11, "s"), (57, 12, "s"), (63, 10, "s"),
           (8, 13, "f"), (36, 15, "f"), (60, 15, "f")])

# ---------------- Area 4: Windy Chimney (gusts push Pip; everything together)
level(3, "Breezy Hall", 6, 3, {1: "moley"}, W=52, H=16, base_floor=13, base_ceil=2,
      floor=[(22, 27, 12)], rock=[(43, 8, 44, 12)], dirt=[(43, 11, 44, 12)],
      wind=[(16, 3, 33, 12, "<")],
      put=[(5, 9, "P"), (4, 12, "N"), (47, 12, "1"), (25, 11, "M"), (12, 3, "v"), (38, 3, "v")])

level(3, "The Chimney", 6, 3, {1: "dusty"}, W=20, H=34, base_floor=31, base_ceil=1,
      rock=[(2, 8, 8, 9), (12, 15, 17, 16), (2, 22, 8, 23)],
      wind=[(9, 2, 17, 28, "^")],
      put=[(5, 29, "P"), (4, 30, "N"), (14, 4, "1"), (5, 21, "M"), (15, 14, "f"), (4, 7, "s"), (15, 24, "s")])

level(3, "Crosswinds", 8, 5, {1: "shelly", 2: "dusty"}, W=60, H=20, base_floor=17, base_ceil=1,
      floor=[(14, 15, 16), (16, 23, 15), (24, 25, 16)],
      rock=[(2, 8, 25, 9), (30, 8, 57, 8)],
      wind=[(28, 9, 44, 16, ">"), (46, 2, 56, 7, "<")],
      put=[(5, 13, "P"), (4, 16, "N"), (20, 14, "1"), (52, 4, "2"), (22, 14, "M"), (36, 3, "f"), (13, 3, "v"), (40, 16, "s"), (50, 13, "s"), (10, 11, "d")])

level(3, "Gusty Garden", 8, 5, {1: "ribbit", 2: "tiny", 3: "dusty"}, W=66, H=19, base_floor=16, base_ceil=2,
      floor=[(14, 15, 15), (16, 23, 14), (24, 25, 15), (44, 45, 15), (46, 53, 14), (54, 55, 15)],
      ceil=[(28, 36, 7)],
      wind=[(26, 8, 40, 15, "<"), (56, 3, 63, 15, "^")],
      put=[(5, 11, "P"), (4, 15, "N"), (20, 13, "1"), (50, 13, "2"), (60, 4, "3"), (24, 14, "M"), (42, 15, "M"),
           (11, 9, "s"), (32, 13, "s"), (47, 9, "s"), (18, 3, "d"), (38, 3, "d"), (9, 3, "v"), (30, 8, "v"), (36, 13, "f")])

level(3, "Home at Last", 11, 6, {1: "moley", 2: "ribbit", 3: "shelly", 4: "tiny", 5: "dusty"}, W=82, H=22, base_floor=19, base_ceil=2,
      floor=[(12, 13, 18), (14, 21, 17), (22, 23, 18), (32, 39, 20), (40, 41, 19), (50, 51, 18), (52, 59, 17), (60, 61, 18), (66, 67, 21), (70, 79, 19)],
      bridge=[(66, 19, 67, 19)],
      ceil=[(16, 20, 9), (26, 30, 7), (44, 48, 8), (64, 69, 6)],
      rock=[(34, 10, 37, 11), (55, 10, 58, 11)],
      wind=[(24, 10, 31, 18, ">"), (42, 3, 49, 18, "<"), (62, 7, 69, 18, "^")],
      put=[(5, 14, "P"), (4, 18, "N"), (18, 16, "1"), (36, 19, "2"), (56, 16, "3"), (76, 18, "4"), (77, 7, "5"),
           (25, 18, "M"), (46, 18, "M"), (63, 17, "M"),
           (9, 3, "v"), (28, 8, "v"), (52, 3, "v"), (74, 3, "v"), (17, 10, "d"), (38, 3, "d"), (60, 3, "d"),
           (21, 12, "s"), (33, 15, "s"), (54, 12, "s"), (72, 12, "s"), (11, 15, "f"), (45, 14, "f")])

out = pathlib.Path(__file__).resolve().parent.parent / "src" / "levels"
for a, area in enumerate(AREAS):
    levels = [l for l in L if l["area"] == a]
    body = ",\n".join(
        "  {\n" + f"    name: {json.dumps(l['name'])}, area: {a}, pings: {l['pings']}, target: {l['target']},\n"
        + f"    friends: {json.dumps({str(k): v for k, v in l['friends'].items()})},\n"
        + (f"    tip: {json.dumps(l['tip'])},\n" if l["tip"] else "") + "    map: [\n"
        + "".join(f"      '{row}',\n" for row in l["map"]) + "    ],\n  }"
        for l in levels)
    (out / f"area{a + 1}.js").write_text(
        f"// Area {a + 1}: {area}. Generated by tools/levelgen.py; edit the specs there.\n"
        "// Legend: # rock, . air, P Pip, N nest, 1-5 friend, M mushroom, v stalactite, s spider, d drip, f firefly, < > ^ wind,\n"
        "//   x soft dirt (Moley digs), w wet puddle (only Shelly crosses), | web strand (Tiny climbs), ~ gap (Ribbit hops), = mushroom bridge.\n"
        "(function (root) {\n  const SB = root.SB = root.SB || {};\n"
        f"  SB.AREAS = SB.AREAS || [];\n  SB.AREAS[{a}] = {json.dumps(area)};\n"
        "  SB.LEVELS = SB.LEVELS || [];\n  SB.LEVELS.push(\n" + body + "\n  );\n})(typeof window !== \"undefined\" ? window : globalThis);\n")
print(len(L), "levels")
