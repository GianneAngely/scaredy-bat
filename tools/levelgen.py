#!/usr/bin/env python3
"""Builds src/levels/area1..4.js from compact level specs. Edit the specs here, then run: python3 tools/levelgen.py

Each level: size, floor profile (row of the first rock row per column range), ceiling profile (last rock row),
extra rock / air rectangles, and single tiles (P N M 1-5 v s d f g) plus wind areas (< > ^).
secret=(rects) turns rock into o (a secret wall: looks like rock until pinged, but can be passed); mirror=True flips
the finished map left-right (wind arrows too). Every level has 3 gems (g), hidden until a ping reaches them.
Walking friends can climb at most 1 tile at a time, so floors toward the nest must step up by 1 at most.
"""
import json, pathlib

AREAS = ["Home Burrow", "Dripping Hall", "Spider Garden", "Windy Chimney"]


def build(W, H, floor=(), ceil=(), base_floor=None, base_ceil=1, rock=(), air=(), put=(), wind=(), walls=2,
          dirt=(), wet=(), web=(), gap=(), bridge=(), secret=(), mirror=False):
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
    for c0, r0, c1, r1 in secret:
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                assert g[r][c] == "#", f"secret at {c},{r} is not rock"
                g[r][c] = "o"
    for c, r, ch in put:
        assert g[r][c] not in "#o", f"{ch} at {c},{r} is inside rock"
        g[r][c] = ch
    rows = ["".join(r) for r in g]
    if mirror: rows = [r[::-1].translate(str.maketrans("<>", "><")) for r in rows]
    return rows


L = []


def level(area, name, pings, friends, tip=None, **kw):
    m = build(**kw)
    assert sum(r.count("g") for r in m) == 3, f"{name}: needs 3 gems"
    # everything must be reachable in the air from P (secret walls count as air, soft dirt as rock)
    H, W = len(m), len(m[0]); start = next((c, r) for r in range(H) for c in range(W) if m[r][c] == "P")
    seen, todo = {start}, [start]
    while todo:
        c, r = todo.pop()
        for c2, r2 in ((c + 1, r), (c - 1, r), (c, r + 1), (c, r - 1)):
            if (c2, r2) not in seen and 0 <= c2 < W and 0 <= r2 < H and m[r2][c2] not in "#x":
                seen.add((c2, r2)); todo.append((c2, r2))
    for r in range(H):
        for c in range(W):
            assert m[r][c] in "#x" or (c, r) in seen, f"{name}: {m[r][c]} at {c},{r} cannot be reached"
    L.append(dict(area=area, name=name, pings=pings, friends=friends, tip=tip, map=m))


# ---------------- Area 1: Home Burrow. Introduce: ping finds a friend. Develop: dirt, bridges. Twist: the way on
# is hidden behind a secret wall. Test: the nest sits in the middle, friends on both sides.
# (rows 0 to 2 are solid here too: the tutorial's strip lies over them, never over Pip)
level(0, "First Ping", 3, {1: "moley"}, W=34, H=15, base_floor=12, base_ceil=4,
      tip="It's dark! Ping to find Moley.",
      floor=[(13, 16, 11), (28, 31, 11)],
      ceil=[(11, 18, 6)],
      rock=[(24, 5, 31, 7)], air=[(19, 3, 22, 4), (26, 5, 29, 6)], secret=[(26, 7, 28, 7)],
      put=[(5, 9, "P"), (4, 11, "N"), (29, 10, "1"), (16, 7, "v"), (20, 3, "g"), (27, 5, "g"), (14, 10, "g")])

level(0, "Low Ceiling", 3, {1: "moley"}, W=46, H=16, base_floor=13, base_ceil=2,
      tip="Moley can dig through soft dirt. Bring her to it.",
      floor=[(10, 14, 12), (15, 21, 11), (22, 26, 12)],
      ceil=[(17, 24, 7), (34, 37, 4)],
      rock=[(36, 8, 37, 12), (10, 2, 14, 4)], dirt=[(36, 11, 37, 12)], air=[(11, 2, 13, 3)], secret=[(11, 4, 13, 4)],
      put=[(5, 9, "P"), (4, 12, "N"), (41, 12, "1"), (22, 11, "M"), (16, 3, "v"), (30, 3, "v"), (39, 3, "v"),
           (12, 2, "g"), (20, 8, "g"), (42, 5, "g")])

level(0, "Two Friends", 3, {1: "ribbit", 2: "moley"}, W=52, H=16, base_floor=13, base_ceil=2,
      tip="Ribbit hops gaps. Ping the sleepy mushroom bridge so Moley can cross.",
      floor=[(9, 10, 15), (14, 15, 12), (16, 22, 11), (23, 24, 12)], bridge=[(9, 13, 10, 13)],
      ceil=[(28, 34, 6)],
      rock=[(39, 7, 42, 8)], air=[(30, 4, 32, 5)], secret=[(30, 6, 32, 6)],
      put=[(5, 9, "P"), (4, 12, "N"), (19, 10, "1"), (48, 12, "2"), (31, 12, "M"), (10, 3, "v"), (26, 3, "v"), (37, 3, "v"), (41, 3, "v"),
           (31, 4, "g"), (40, 6, "g"), (44, 11, "g")])

level(0, "Down the Burrow", 3, {1: "moley"}, W=24, H=30, base_floor=27, base_ceil=1,
      tip="The way down is hidden. Ping the walls to find it.",
      rock=[(13, 8, 21, 9), (6, 13, 14, 14), (2, 18, 21, 19), (14, 22, 21, 23)], secret=[(3, 18, 5, 19)],
      air=[(17, 18, 19, 18)],
      put=[(5, 24, "P"), (4, 26, "N"), (19, 7, "1"), (10, 12, "M"), (16, 10, "v"), (8, 15, "v"), (17, 24, "v"),
           (18, 18, "g"), (3, 2, "g"), (20, 26, "g")])

level(0, "Burrow Crossroads", 4, {1: "ribbit", 2: "moley"}, W=60, H=17, base_floor=14, base_ceil=2,
      tip="The nest is in the middle this time: friends on both sides.",
      floor=[(8, 9, 16), (10, 19, 15), (42, 47, 15), (48, 49, 13)],
      gap=[(8, 14, 9, 15)],
      ceil=[(12, 16, 6), (24, 26, 4), (36, 40, 6)],
      rock=[(48, 8, 49, 12), (52, 3, 57, 5)], dirt=[(48, 11, 49, 13)], air=[(53, 3, 56, 4)], secret=[(53, 5, 55, 5)],
      put=[(29, 9, "P"), (30, 13, "N"), (4, 13, "1"), (54, 13, "2"), (22, 13, "M"), (38, 13, "M"),
           (12, 7, "v"), (20, 3, "v"), (34, 3, "v"), (44, 3, "v"),
           (4, 4, "g"), (54, 3, "g"), (43, 14, "g")])

# ---------------- Area 2: Dripping Hall. Introduce: puddles + drips. Develop: two routes. Twist: few bells, the
# mushrooms ring them again. Test: everything, with the nest on the right.
level(1, "Drip Drop", 3, {1: "shelly"}, W=46, H=16, base_floor=13, base_ceil=2,
      tip="Wet puddles spook most friends. Shelly slides right through.",
      floor=[(18, 24, 12)], wet=[(36, 12, 38, 12)],
      ceil=[(10, 13, 4), (30, 34, 5)], air=[(31, 3, 33, 4)], secret=[(31, 5, 33, 5)],
      put=[(5, 9, "P"), (4, 12, "N"), (41, 12, "1"), (21, 11, "M"), (11, 5, "d"), (16, 3, "d"), (26, 3, "d"), (35, 6, "d"), (40, 3, "d"),
           (32, 3, "g"), (21, 4, "g"), (43, 10, "g")])

level(1, "High Road, Low Road", 3, {1: "ribbit", 2: "shelly"}, W=54, H=20, base_floor=17, base_ceil=2,
      tip="Two ways through. The high road is dry, the low road is wet.",
      floor=[(20, 34, 18)], wet=[(21, 17, 33, 17)],
      # (the bump at the right end keeps Ribbit on the dry high road: off it he could never get back over the wet floor)
      rock=[(14, 10, 40, 11), (39, 8, 40, 9)], air=[(24, 12, 30, 12), (45, 3, 49, 4), (52, 3, 52, 5)],
      ceil=[(44, 50, 5)], secret=[(46, 5, 48, 5)],
      put=[(5, 13, "P"), (4, 16, "N"), (27, 9, "1"), (48, 16, "2"), (10, 16, "M"), (44, 16, "M"),
           (18, 3, "d"), (27, 3, "d"), (36, 3, "d"), (24, 13, "d"), (30, 13, "d"), (9, 3, "v"),
           (27, 12, "g"), (47, 3, "g"), (51, 3, "g")])

level(1, "The Well", 2, {1: "moley", 2: "shelly"}, W=26, H=32, base_floor=29, base_ceil=1,
      tip="Only two bells! A lit mushroom rings them all again.",
      rock=[(12, 7, 23, 8), (2, 13, 12, 14), (13, 19, 23, 20), (2, 24, 10, 25), (2, 5, 6, 9)], air=[(3, 6, 5, 8)], secret=[(6, 7, 6, 8)],
      put=[(5, 27, "P"), (4, 28, "N"), (20, 6, "1"), (5, 12, "2"), (9, 23, "M"), (17, 18, "M"),
           (8, 2, "d"), (16, 9, "d"), (6, 15, "d"), (20, 21, "d"), (19, 9, "v"), (16, 2, "v"),
           (4, 7, "g"), (22, 2, "g"), (22, 28, "g")])

level(1, "Lantern Hall", 2, {1: "ribbit", 2: "moley", 3: "shelly"}, W=62, H=18, base_floor=15, base_ceil=2,
      tip="A long dark hall and two bells. Light every lantern mushroom.",
      floor=[(14, 15, 14), (16, 23, 13), (24, 25, 14), (38, 39, 14), (40, 47, 13), (48, 49, 14)],
      ceil=[(18, 21, 7), (30, 34, 5), (52, 56, 6)],
      rock=[(28, 9, 30, 10)], air=[(31, 3, 33, 4)], secret=[(31, 5, 33, 5)],
      put=[(5, 10, "P"), (4, 14, "N"), (20, 12, "1"), (44, 12, "2"), (58, 14, "3"), (12, 14, "M"), (26, 14, "M"), (36, 14, "M"), (50, 14, "M"),
           (10, 3, "d"), (19, 8, "d"), (25, 3, "d"), (36, 3, "d"), (42, 3, "d"), (54, 7, "d"), (13, 3, "v"), (37, 3, "v"), (47, 3, "v"),
           (32, 3, "g"), (29, 8, "g"), (58, 4, "g")])

level(1, "Dripping Show-off", 3, {1: "shelly", 2: "ribbit", 3: "moley"}, W=72, H=20, base_floor=17, base_ceil=2, mirror=True,
      tip="The nest is on the other side this time.",
      floor=[(10, 11, 16), (12, 19, 15), (20, 21, 16), (30, 37, 18), (38, 39, 17), (48, 49, 16), (50, 58, 15), (59, 60, 16)],
      ceil=[(14, 17, 8), (24, 28, 6), (42, 46, 7), (62, 69, 5)],
      rock=[(32, 9, 35, 10), (53, 9, 56, 10)], air=[(63, 3, 66, 4)], secret=[(63, 5, 65, 5)],
      put=[(5, 12, "P"), (4, 16, "N"), (16, 14, "1"), (34, 17, "2"), (67, 16, "3"), (24, 16, "M"), (45, 16, "M"), (62, 16, "M"),
           (8, 3, "d"), (15, 9, "d"), (21, 3, "d"), (27, 7, "d"), (39, 3, "d"), (44, 8, "d"), (51, 3, "d"), (60, 3, "d"),
           (12, 3, "v"), (30, 3, "v"), (48, 3, "v"), (57, 3, "v"),
           (64, 3, "g"), (34, 8, "g"), (55, 8, "g")])

# ---------------- Area 3: Spider Garden. Introduce: spiders + Tiny's web. Develop: Dusty's light. Twist: a
# tunnel of spiders you only see in a ping. Test: a zigzag climb and a big garden.
level(2, "Spider Garden", 3, {1: "tiny"}, W=46, H=16, base_floor=13, base_ceil=2,
      tip="Tiny is stuck in a pit, but she can climb a web strand.",
      floor=[(20, 25, 12), (38, 44, 15)], web=[(38, 12, 38, 14)],
      rock=[(28, 3, 33, 5)], air=[(29, 3, 32, 4)], secret=[(29, 5, 31, 5)],
      put=[(5, 9, "P"), (4, 12, "N"), (41, 14, "1"), (23, 11, "M"), (14, 7, "s"), (26, 8, "s"), (36, 6, "s"), (10, 9, "f"), (27, 10, "f"),
           (30, 3, "g"), (43, 14, "g"), (18, 3, "g")])

level(2, "Moth in the Rafters", 3, {1: "dusty", 2: "tiny"}, W=50, H=20, base_floor=17, base_ceil=1,
      tip="Dusty glows. With her in line, Pip sees much further.",
      floor=[(16, 17, 16), (18, 24, 15), (25, 26, 16)],
      rock=[(2, 7, 26, 8), (2, 2, 8, 4)], air=[(3, 2, 6, 3)], secret=[(7, 2, 8, 3)],
      put=[(5, 13, "P"), (4, 16, "N"), (40, 4, "1"), (44, 16, "2"), (21, 14, "M"), (12, 11, "s"), (33, 13, "s"), (38, 12, "s"), (8, 12, "f"), (30, 4, "f"),
           (4, 3, "g"), (47, 2, "g"), (14, 14, "g")])

level(2, "Web Tunnel", 3, {1: "ribbit", 2: "tiny"}, W=60, H=17, base_floor=14, base_ceil=2,
      tip="Spiders hide in the tunnel. Ping before you fly in.",
      floor=[(28, 29, 13), (30, 35, 12), (36, 37, 13)],
      ceil=[(18, 40, 8)], air=[(24, 4, 34, 6)], secret=[(32, 7, 33, 8)],
      put=[(5, 10, "P"), (4, 13, "N"), (33, 11, "1"), (56, 13, "2"), (14, 13, "M"), (46, 13, "M"),
           (20, 11, "s"), (25, 10, "s"), (40, 11, "s"), (50, 8, "s"), (10, 7, "f"), (44, 6, "f"), (16, 3, "v"),
           (25, 4, "g"), (22, 12, "g"), (57, 3, "g")])

level(2, "Garden Steps", 3, {1: "tiny", 2: "dusty"}, W=28, H=32, base_floor=29, base_ceil=1,
      tip="Zigzag up the garden. Spiders guard every step.",
      rock=[(13, 7, 25, 8), (2, 13, 14, 14), (13, 19, 25, 20), (2, 24, 11, 25), (22, 9, 25, 12)], air=[(23, 10, 25, 11)], secret=[(22, 10, 22, 11)],
      put=[(5, 27, "P"), (4, 28, "N"), (19, 6, "1"), (6, 10, "2"), (8, 23, "M"), (18, 18, "M"),
           (9, 18, "s"), (19, 24, "s"), (17, 12, "s"), (6, 4, "s"), (15, 27, "f"), (20, 16, "f"),
           (24, 10, "g"), (3, 2, "g"), (25, 28, "g")])

# a staircase garden: terraces step down to the nest, a spider over every step, Tiny in a pit at the top
level(2, "Spider Show-off", 4, {1: "tiny", 2: "dusty", 3: "ribbit"}, W=56, H=26, base_floor=23, base_ceil=1,
      tip="A staircase garden. Wake the bridge so Tiny can follow.",
      floor=[(14, 23, 19), (20, 21, 21), (24, 33, 15), (34, 43, 11), (44, 53, 7), (49, 50, 9)],
      ceil=[(2, 13, 13), (14, 23, 9), (24, 33, 5)],
      bridge=[(20, 19, 21, 19)], web=[(49, 6, 49, 8)],
      air=[(17, 6, 20, 7)], secret=[(17, 8, 18, 9)],
      put=[(8, 18, "P"), (4, 22, "N"), (50, 8, "1"), (40, 4, "2"), (29, 14, "3"), (10, 22, "M"), (30, 14, "M"), (40, 10, "M"),
           (22, 15, "s"), (27, 10, "s"), (38, 6, "s"), (46, 4, "s"), (8, 16, "f"), (31, 8, "f"),
           (19, 6, "g"), (52, 2, "g"), (4, 15, "g")])

# ---------------- Area 4: Windy Chimney. Introduce: gusts. Develop: an updraft chimney. Twist: winds that work
# against each other. Test: the whole cave, every friend.
level(3, "Breezy Hall", 3, {1: "moley"}, W=52, H=16, base_floor=13, base_ceil=2,
      tip="Gusts push Pip. Wait for the wind to rest.",
      floor=[(22, 27, 12)], rock=[(43, 8, 44, 12), (46, 3, 49, 5)], dirt=[(43, 11, 44, 12)], air=[(47, 3, 48, 4)], secret=[(46, 3, 46, 4)],
      wind=[(16, 3, 33, 12, "<")],
      put=[(5, 9, "P"), (4, 12, "N"), (47, 12, "1"), (25, 11, "M"), (12, 3, "v"), (38, 3, "v"),
           (47, 3, "g"), (30, 3, "g"), (40, 12, "g")])

level(3, "The Chimney", 3, {1: "dusty"}, W=20, H=34, base_floor=31, base_ceil=1,
      tip="Ride the updraft to the top of the chimney.",
      rock=[(2, 8, 8, 9), (12, 15, 17, 18), (2, 22, 8, 23)], air=[(14, 16, 17, 17)], secret=[(12, 16, 13, 17)],
      wind=[(9, 2, 17, 28, "^")],
      put=[(5, 29, "P"), (4, 30, "N"), (14, 4, "1"), (5, 21, "M"), (15, 14, "f"), (4, 7, "s"), (15, 24, "s"),
           (16, 17, "g"), (3, 12, "g"), (6, 5, "g")])

level(3, "Crosswinds", 4, {1: "shelly", 2: "dusty"}, W=60, H=20, base_floor=17, base_ceil=1,
      tip="Two winds, two ways. Find the calm between them.",
      floor=[(14, 15, 16), (16, 23, 15), (24, 25, 16)],
      rock=[(2, 8, 25, 9), (30, 8, 57, 8), (8, 2, 12, 5)], air=[(9, 2, 11, 4)], secret=[(9, 5, 11, 5)],
      wind=[(28, 9, 44, 16, ">"), (46, 2, 56, 7, "<")],
      put=[(5, 13, "P"), (4, 16, "N"), (20, 14, "1"), (52, 4, "2"), (22, 14, "M"), (36, 3, "f"), (17, 3, "v"), (40, 11, "s"), (50, 13, "s"), (14, 11, "d"),
           (10, 3, "g"), (55, 11, "g"), (30, 3, "g")])

# two tall shafts joined by two tunnels (a ladder): an updraft on the right, a headwind along the bottom
level(3, "Gusty Garden", 4, {1: "ribbit", 2: "tiny", 3: "dusty"}, W=40, H=30, base_floor=27, base_ceil=1,
      tip="Two shafts, two tunnels. Ride the updraft, mind the headwind.",
      floor=[(18, 19, 29)], bridge=[(18, 27, 19, 27)],
      rock=[(10, 2, 29, 13), (10, 17, 29, 23), (33, 8, 37, 8)],
      air=[(20, 17, 23, 18), (14, 5, 17, 7)], web=[(20, 16, 20, 18)], secret=[(10, 5, 13, 6)],
      wind=[(30, 9, 37, 26, "^"), (10, 24, 29, 26, "<")],
      put=[(5, 22, "P"), (5, 26, "N"), (35, 7, "1"), (22, 18, "2"), (6, 4, "3"), (25, 16, "M"), (34, 26, "M"),
           (5, 12, "s"), (34, 18, "s"), (15, 14, "v"), (31, 2, "d"), (8, 8, "f"),
           (16, 6, "g"), (36, 3, "g"), (25, 25, "g")])

# the finale: a big round hall with the nest in the middle and a wing for every friend's skill
level(3, "Home at Last", 5, {1: "moley", 2: "ribbit", 3: "shelly", 4: "tiny", 5: "dusty"}, W=62, H=24, base_floor=21, base_ceil=1,
      tip="Everyone is out there. Bring them all home!",
      floor=[(2, 21, 18), (12, 13, 21), (40, 59, 17), (50, 54, 19)],
      bridge=[(12, 18, 13, 18)], web=[(50, 16, 50, 18)], wet=[(48, 7, 50, 7)],
      rock=[(2, 9, 17, 10), (8, 2, 9, 4), (44, 8, 59, 9)], dirt=[(8, 7, 9, 8)],
      air=[(42, 19, 46, 20)], secret=[(40, 19, 41, 20)],
      wind=[(24, 8, 37, 19, "^"), (44, 2, 59, 6, "<")],
      put=[(31, 13, "P"), (31, 20, "N"), (4, 8, "1"), (5, 17, "2"), (55, 7, "3"), (52, 18, "4"), (31, 3, "5"),
           (16, 8, "M"), (8, 17, "M"), (45, 16, "M"),
           (14, 11, "v"), (47, 10, "v"), (26, 6, "s"), (12, 5, "s"), (36, 10, "s"), (30, 2, "d"), (52, 10, "d"), (20, 14, "f"),
           (45, 19, "g"), (58, 2, "g"), (3, 3, "g")])

out = pathlib.Path(__file__).resolve().parent.parent / "src" / "levels"
for a, area in enumerate(AREAS):
    levels = [l for l in L if l["area"] == a]
    body = ",\n".join(
        "  {\n" + f"    name: {json.dumps(l['name'])}, area: {a}, pings: {l['pings']},\n"
        + f"    friends: {json.dumps({str(k): v for k, v in l['friends'].items()})},\n"
        + (f"    tip: {json.dumps(l['tip'])},\n" if l["tip"] else "") + "    map: [\n"
        + "".join(f"      '{row}',\n" for row in l["map"]) + "    ],\n  }"
        for l in levels)
    (out / f"area{a + 1}.js").write_text(
        f"// Area {a + 1}: {area}. Generated by tools/levelgen.py; edit the specs there.\n"
        "// Legend: # rock, . air, P Pip, N nest, 1-5 friend, M mushroom, v stalactite, s spider, d drip, f firefly, < > ^ wind,\n"
        "//   x soft dirt (Moley digs), w wet puddle (only Shelly crosses), | web strand (Tiny climbs), ~ gap (Ribbit hops), = mushroom bridge,\n"
        "//   g gem (hidden until pinged), o secret wall (looks like rock until pinged).\n"
        "(function (root) {\n  const SB = root.SB = root.SB || {};\n"
        f"  SB.AREAS = SB.AREAS || [];\n  SB.AREAS[{a}] = {json.dumps(area)};\n"
        "  SB.LEVELS = SB.LEVELS || [];\n  SB.LEVELS.push(\n" + body + "\n  );\n})(typeof window !== \"undefined\" ? window : globalThis);\n")
print(len(L), "levels")
import sys
if "--show" in sys.argv:
    for k in sys.argv[sys.argv.index("--show") + 1:]:
        l = L[int(k) - 1]; print(k, l["name"], l["pings"], l["friends"]); print("\n".join(l["map"]))
