#!/usr/bin/env python3
"""Draw the five bosses, each its own body: a wyrm, a furnace, a stag, a toad and a moon.

They keep the Luneblade rules: flat greys, white horns and eyes, one accent each, hard
pixels, no outline, and blows drawn as solid shapes that break into chips. Every frame
is a posed figure, so a clip is a list of poses.

Run: `uv run --with pillow tools/boss-sheets.py [name ...]`.
"""

import math
import sys

from sheet import BODY, EMBER, GREY, ICE, INK, ROSE, SLATE, VENOM, VIOLET, WHITE, Cel, curved, moved, pack, shatter, silhouette, turned


HIDE = {INK: (0x2C, 0x33, 0x3D), BODY: (0x4A, 0x51, 0x5C), SLATE: (0x66, 0x6E, 0x7C)}


def paler(image):
    """The greys a step up from the heroes', so whoever stands in front of a boss still shows."""
    out = image.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            tone = HIDE.get(px[x, y][:3])
            if tone and px[x, y][3]:
                px[x, y] = (*tone, 255)
    return out


def drawn(figure, pose, over=None, under=None):
    c = Cel()
    if under:
        under(c)
    figure(c, **pose)
    c.dx = c.dy = 0
    if over:
        over(c)
    return c.image


def struck(figure, back):
    first = drawn(figure, back)
    return [(silhouette(first), 60), (first, 70), (drawn(figure, {}), 70)]


def plume(ramp):
    """What a falling body leaves above it."""

    def under(c):
        for x, high, tone in ((-15, 84, 0), (17, 90, 0), (-6, 104, 1), (9, 98, 1), (2, 112, 2)):
            c.poly([(x - 5, -36), (x + 5, -36), (x - 3, -high)], ramp[tone])

    return under


FLAMES = (
    [(0, 0), (0, -5), (2, -11), (4, -6), (6, -8), (7, 0)],
    [(0, 0), (-1, -6), (1, -8), (3, -5), (5, -12), (7, -4), (7, 0)],
    [(0, 0), (0, -4), (3, -9), (4, -13), (6, -5), (7, 0)],
    [(0, 0), (1, -9), (3, -5), (5, -7), (8, -5), (7, 0)],
)

SKULL = [
    "W..W................",
    "WW.WW...............",
    ".WWWWW..............",
    "..WWWWWWWW..........",
    "..WWWWWWWWWWW.......",
    ".WWWWWIIIWWWWWWWW...",
    ".WWWWWI2IWWWWWWWWWW.",
    ".GWWWWWIWWWWWWWWIWWW",
    ".GGWWWWWWWWWWWWWWWWW",
    "..GGWWWWWWWWWWWWWWW.",
    "....GWWW.W..W..W.W..",
]
CHOPS = [
    "...G..G..G..G..",
    "GGGGGGGGGGGGGG.",
    ".GGGGGGGGGGGG..",
    "..IIIIIIII.....",
]


def tongues(c, spots, ramp, beat, size=1.0):
    """Fire standing on a back: one leaning tongue at each (x, y, high)."""
    for tone, scale in ((0, 1.25), (1, 0.95), (2, 0.5)):
        for k, (x, y, high) in enumerate(spots):
            h = high * scale * size * (1, 0.8, 1.15, 0.9)[(k + beat) % 4]
            drift = 3 + (k + beat) % 3
            c.poly([(x - 4.5 * scale, y + 3), (x - drift - 1, y - h), (x + 1, y - h * 0.45), (x + 4.5 * scale, y + 3)], ramp[tone])


def pyrewyrm(c, bob=0, lean=0, head=(27, -47), neck=(2, -52), tail=(-47, -42), curl=(-50, 0), jaw=0, beat=0, burn=1.0, legs=(0, 0), claw=0, hips=0, shut=False):
    """A long low body between a neck and a tail that both stand up; `claw` lifts the forelegs, `hips` drops the back."""
    dark, hot, pale = ROSE
    c.dx, c.dy = lean, bob
    foot = -bob
    root = (-15, -15 + hips)
    c.spine(root, curl, tail, 12, 4, INK)
    tongues(c, [(tail[0] + 1, tail[1], 15), (tail[0] - 3, tail[1] + 4, 9), (tail[0] + 5, tail[1] + 4, 9)], ROSE, beat, burn)
    if burn:
        for tone, wide in ((0, 7), (1, 6), (2, 3)):
            c.oval(tail[0], tail[1] + 4, wide * min(1, burn), 4 - tone, ROSE[tone])
    for x, step in ((-9, legs[1]), (17, legs[0])):
        c.poly([(x - 4, -14), (x + 5, -14), (x + 6 + step, foot - claw * (x > 0)), (x - 3 + step, foot - claw * (x > 0))], INK)
        c.rect(round(x + 4 + step), round(foot - 2 - claw * (x > 0)), 4, 2, GREY)
    shoulder = (12, -21 - claw * 0.4)
    ridge = [(*curved(shoulder, neck, head, t), 9) for t in (0.15, 0.4, 0.65, 0.85)]
    tongues(c, [(-17, -23 + hips, 7), (-8, -27 + hips * 0.6, 9), (2, -28 - claw * 0.2, 10), *((x - 5, y + 1, h + 3) for x, y, h in ridge)], ROSE, beat, burn)
    c.oval(-11, -16 + hips, 13, 10, BODY)
    c.poly([(-13, -26 + hips), (12, -31 - claw * 0.4), (20, -20 - claw * 0.4), (14, -9), (-12, -6 + hips)], BODY)
    c.oval(-13, -19 + hips, 9, 6, SLATE)
    c.spine(shoulder, neck, head, 18, 9, BODY)
    c.spine((shoulder[0] + 4, shoulder[1] + 3), (neck[0] + 7, neck[1] + 5), (head[0] + 1, head[1] + 3), 7, 3, GREY)
    for x, step in ((-20, legs[0]), (9, legs[1])):
        lift = claw if x > 0 else 0
        c.poly([(x - 5, -17 + (hips if x < 0 else -lift * 0.5)), (x + 7, -17 + (hips if x < 0 else -lift * 0.5)), (x + 9 + step, foot - lift), (x - 1 + step, foot - lift)], SLATE)
        for k in range(3):
            c.rect(round(x + 1 + step + k * 4), round(foot - 3 - lift), 2, 3, WHITE)
    hx, hy = round(head[0] - 7), round(head[1] - 7)
    if jaw:
        c.poly([(hx + 4, hy + 8), (hx + 18, hy + 8), (hx + 15, hy + 9 + jaw), (hx + 5, hy + 9 + jaw)], dark)
        c.poly([(hx + 6, hy + 9), (hx + 15, hy + 9), (hx + 11, hy + 8 + jaw)], hot)
    c.stamp(CHOPS, hx + 3, hy + 8 + jaw, ROSE)
    c.stamp(SKULL, hx, hy, ROSE)
    if shut:
        c.rect(hx + 6, hy + 5, 3, 3, WHITE)
        c.rect(hx + 6, hy + 6, 3, 1, INK)


def wyrm_clips():
    dark, hot, pale = ROSE
    f = pyrewyrm

    def sparks(at, size, age, seed=3, lift=10, count=20):
        return lambda c: c.shards(seed, at, (size, size * 0.7), 6, count, ROSE, age, lift)

    def blaze(k, reach=50):
        """Fire running out along the ground on both sides."""

        def over(c):
            far, high = reach * (0.65, 0.9, 1.05)[k], (26, 18, 7)[k]
            for side in (-1, 1):
                c.poly([(side * 8, 0), (side * 14, -high * 0.7), (side * far * 0.55, -high * 0.5), (side * far * 0.72, -high), (side * far * 0.85, -high * 0.4), (side * far, 0)], (pale, hot, dark)[k])
                if k < 2:
                    c.poly([(side * 12, 0), (side * far * 0.5, -high * 0.3), (side * far * 0.7, -high * 0.6), (side * far * 0.85, 0)], (WHITE, pale)[k])
            c.shards(5, (0, -8), (reach, 32), 6, 24, ROSE, 0.12 + 0.26 * k, 8)

        return over

    idle = [
        dict(bob=b, beat=k, head=(27 - b, -47 + h), tail=(-47 + t, -42 + abs(t)))
        for k, (b, h, t) in enumerate(((0, 0, 0), (0, 0, 1), (1, 0, 2), (1, 1, 3), (1, 1, 3), (1, 0, 2), (0, 0, 1), (0, -1, 0)))
    ]
    run = [
        dict(bob=b, lean=2, beat=k, head=(33, -38 + b), neck=(12, -46), tail=(-52, -28 + t), curl=(-42, -20), legs=(n, -n))
        for k, (n, b, t) in enumerate(((8, 0, 0), (5, -1, 2), (0, -2, 4), (-5, -1, 5), (-8, 0, 4), (-5, -1, 2), (0, -2, 0), (5, -1, -1)))
    ]
    coil = [
        dict(lean=-2, head=(21, -50), neck=(-4, -46), beat=0, jaw=2),
        dict(bob=1, lean=-4, head=(12, -51), neck=(-14, -42), beat=1, jaw=5, burn=1.2),
        dict(bob=2, lean=-6, head=(4, -49), neck=(-22, -34), beat=2, jaw=8, burn=1.5, tail=(-49, -48)),
        dict(bob=2, lean=-7, head=(2, -49), neck=(-24, -34), beat=3, jaw=9, burn=1.6, tail=(-49, -50)),
    ]
    snap = dict(bob=3, lean=5, head=(34, -20), neck=(24, -40), tail=(-52, -24), curl=(-40, -20), burn=1.3, legs=(4, -4))

    def bite(c):
        c.poly([(6, -56), (34, -52), (58, -30), (62, -14), (48, -20), (30, -32), (12, -36)], hot)
        c.poly([(18, -51), (36, -46), (54, -28), (57, -18), (46, -25), (30, -36)], pale)
        c.poly([(20, 0), (42, -8), (60, -10), (54, -2), (42, 0)], hot)

    punch = [
        *((drawn(f, p), 90) for p in coil),
        (drawn(f, snap, under=bite), 60),
        (drawn(f, {**snap, "lean": 6, "beat": 1}, sparks((50, -14), 26, 0.2)), 60),
        (drawn(f, {**snap, "lean": 5, "beat": 2}, sparks((50, -14), 32, 0.45)), 70),
        (drawn(f, dict(bob=1, lean=3, head=(33, -34), neck=(14, -46), beat=3), sparks((50, -12), 36, 0.7)), 80),
        (drawn(f, dict(lean=1, head=(30, -42), neck=(6, -50), beat=0)), 80),
    ]
    rear = [
        dict(bob=1, lean=-1, head=(24, -50), beat=0, hips=1),
        dict(lean=-4, head=(18, -60), neck=(0, -52), claw=8, hips=3, beat=1, burn=1.2, jaw=3),
        dict(lean=-7, head=(14, -70), neck=(0, -56), claw=16, hips=4, beat=2, burn=1.5, jaw=7),
        dict(lean=-8, head=(13, -72), neck=(-1, -58), claw=18, hips=4, beat=3, burn=1.7, jaw=8),
    ]
    stomp = dict(bob=4, lean=4, head=(32, -28), neck=(20, -46), tail=(-46, -52), burn=1.4, legs=(3, 0), jaw=4)
    wave = [
        *((drawn(f, p), 90) for p in rear),
        *((drawn(f, {**stomp, "beat": k, "bob": 4 - k // 2}, blaze(k)), 60) for k in range(3)),
        (drawn(f, dict(bob=2, lean=2, head=(30, -38), neck=(12, -48), beat=3)), 80),
        (drawn(f, dict(bob=1, head=(28, -45), beat=0)), 80),
    ]
    crouch = [
        dict(bob=3, head=(27, -38), neck=(10, -44), tail=(-48, -30), beat=0),
        dict(bob=6, lean=-2, head=(26, -30), neck=(12, -38), tail=(-48, -20), beat=1, burn=1.2, legs=(-3, 3)),
        dict(bob=8, lean=-3, head=(25, -26), neck=(12, -34), tail=(-47, -14), curl=(-44, -4), beat=2, burn=1.5, legs=(-4, 4)),
    ]
    vault = dict(bob=-3, lean=2, head=(30, -58), neck=(20, -44), tail=(-44, -10), curl=(-34, -30), claw=8, legs=(5, -6), jaw=5, burn=1.5)
    dive = dict(bob=-1, lean=3, head=(33, -22), neck=(26, -40), tail=(-34, -68), curl=(-36, -26), legs=(5, -5), jaw=6, burn=1.7)
    leap = [
        *((drawn(f, p), 90) for p in crouch),
        (drawn(f, {**vault, "beat": 0}), 70),
        (drawn(f, {**vault, "beat": 1}), 70),
        (drawn(f, {**dive, "beat": 2}, under=plume(ROSE)), 70),
        *((drawn(f, {**stomp, "bob": 7 - k * 2, "beat": k}, blaze(k, 46)), 70) for k in range(3)),
        (drawn(f, dict(bob=3, head=(29, -40), neck=(10, -48), beat=3)), 80),
    ]

    def breath(k):
        def over(c):
            wide, high = ((8, 24), (13, 38), (16, 42), (14, 40), (8, 26))[k]
            for colour, scale in ((dark, 1.25), (hot, 1), (pale, 0.55)):
                c.poly([(27, -73), (27 - wide * scale, -73 - high * 0.55 * scale), (25 + (k % 2) * 6, -73 - high * scale), (29 + wide * scale, -73 - high * 0.5 * scale)], colour)
            c.shards(8 + k, (28, -90), (34, 26), 5, 16, ROSE, 0.15 + 0.14 * k, 6)

        return over

    roar = [
        *((drawn(f, dict(bob=2 + k, head=(22 - k * 3, -40 + k * 3), neck=(0, -44), beat=k, burn=1 + k * 0.15, shut=True)), 80) for k in range(3)),
        *((drawn(f, dict(bob=0, head=(22 + k % 2, -66), neck=(6, -58), tail=(-49, -52), beat=k, burn=1.8, jaw=8 + k % 2 * 2), breath(k)), 80) for k in range(5)),
        (drawn(f, dict(bob=1, head=(26, -52), beat=1)), 80),
    ]

    def rise(k):
        solid = silhouette(drawn(f, dict(beat=k, burn=1.4)), (dark, hot, pale, WHITE)[k])
        top = 130 - round((0.3, 0.6, 0.85, 1)[k] * 78)
        c = Cel()
        c.image.paste(solid.crop((0, top, 240, 130)), (0, top))
        c.px = c.image.load()
        tongues(c, [(x, 0, h * (0.7, 1, 1.1, 0.8)[k]) for x, h in ((-34, 16), (-22, 24), (-9, 30), (4, 34), (17, 28), (29, 18))], ROSE, k)
        c.shards(30 + k, (0, -16), (48, 40), 6, 18, ROSE, 0.15 + 0.2 * k, 16)
        return c.image

    spawn = [
        *((rise(k), 90) for k in range(4)),
        *((drawn(f, dict(bob=4 - k, beat=k, head=(26, -36 - k * 4), neck=(4, -44), burn=1.4 - k * 0.1)), 90) for k in range(3)),
        *((image, 100) for image, _ in roar[2:]),
    ]
    slump = [
        dict(lean=-5, head=(16, -58), neck=(-6, -52), jaw=8, beat=0, burn=0.9),
        dict(bob=1, lean=-4, head=(20, -52), neck=(-2, -54), jaw=6, beat=1, burn=0.7, tail=(-48, -34)),
        dict(bob=4, lean=-2, head=(26, -40), neck=(6, -48), jaw=4, beat=2, burn=0.5, tail=(-50, -22), curl=(-44, -4)),
        dict(bob=7, head=(31, -26), neck=(16, -36), jaw=2, beat=3, burn=0.35, tail=(-52, -13), curl=(-40, -8), legs=(4, -4)),
        dict(bob=9, lean=1, head=(34, -18), neck=(22, -28), beat=0, burn=0.2, tail=(-52, -11), curl=(-38, -10), legs=(6, -6), shut=True),
        dict(bob=10, lean=1, head=(35, -15), neck=(24, -24), beat=1, burn=0, tail=(-52, -11), curl=(-38, -10), legs=(7, -7), shut=True),
    ]
    whole = [drawn(f, p) for p in slump]
    death = [*((image, 90) for image in whole), *((image, 80) for image in shatter(whole[-1], ROSE, 4))]
    return {
        "Idle": [(drawn(f, p), 110) for p in idle],
        "Run": [(drawn(f, p), 80) for p in run],
        "Punch": punch,
        "Wave": wave,
        "Leap": leap,
        "Roar": roar,
        "Hit": struck(f, dict(bob=1, lean=-5, head=(16, -54), neck=(-6, -48), jaw=6)),
        "Spawn": spawn,
        "Death": death,
    }


CINDER_FACE = [
    "WW..............WW",
    "WWW............WWW",
    "WWWW..........WWWW",
    ".WWWWIIIIIIIIWWWW.",
    "...WWIIIIIIIIWW...",
    "...IIIIIIIIIIII...",
    "...IIWIIIIIWIII...",
    "...IIWWIIIWWIII...",
    "...IIIIIIIIIIII...",
    "...IIIIIIIIIIII...",
    "....I2I2I2I2II....",
    ".....IIIIIIII.....",
]


def fist(c, x, y, near, shut=False):
    """An anvil of a hand, its middle top at (x, y)."""
    colour, top = (SLATE, GREY) if near else (BODY, SLATE)
    c.poly([(x - 8, y + 4), (x - 5, y), (x + 6, y), (x + 9, y + 4), (x + 9, y + 17), (x - 8, y + 17)], colour)
    c.rect(x - 5, y + 2, 11, 2, top)
    for k in range(3):
        c.rect(x - 6 + k * 5, y + (9 if shut else 13), 3, 8 if shut else 4, INK)


def cinderking(c, blown=0, bob=0, lean=0, near=(-25, -18), far=(25, -17), flame=0, heat=1, tall=1.0, feet=(0, 0), nod=0, shut=False, front=False):
    dark, hot, bright = EMBER
    c.dx = 0
    for x, step in ((-15, feet[0]), (5, feet[1])):
        c.poly([(x + step, -11), (x + 12 + step, -11), (x + 12 + step, 0), (x - 1 + step, 0)], INK)
    c.dx, c.dy = lean, bob
    for k, (x, y, w) in enumerate(((-20, -51, 7), (-9, -50, 7))):
        if heat:
            fire = [(x + px + blown * py, y + py * tall) for px, py in FLAMES[(flame + k * 2) % 4]]
            c.poly(fire, hot)
            c.poly([(x + 3.5 + (px - 3.5) * 0.5 + blown * py * 0.5, y + py * tall * 0.5) for px, py in FLAMES[(flame + k * 2) % 4]], bright)
        c.rect(x, y, w, 18, INK)
        c.rect(x - 1, y, w + 2, 3, SLATE)
    if not front:
        c.limb((15, -33), (far[0] - lean, far[1] - bob + 3), 10, 8, INK)
        fist(c, far[0] - lean, far[1] - bob, False, shut)
    c.poly([(-24, -32), (-21, -40), (-12, -44), (4, -41), (15, -43), (23, -38), (25, -30), (20, -24), (19, -14), (14, -7), (-13, -7), (-19, -14), (-20, -24)], BODY)
    c.poly([(-24, -32), (-21, -40), (-12, -44), (-2, -42), (-9, -36), (-13, -27), (-20, -24)], SLATE)
    c.poly([(15, -43), (23, -38), (25, -30), (21, -33), (17, -37), (10, -42)], SLATE)
    c.poly([(-7, -8), (-7, -20), (-3, -25), (11, -25), (15, -20), (15, -8)], INK)
    if heat:
        c.poly([(-5, -9), (-5, -19), (-2, -23), (10, -23), (13, -19), (13, -9)], hot if heat > 1 else dark)
        licks = ((-15, -12, -19, -13, -17), (-12, -17, -13, -19, -14), (-17, -13, -16, -12, -19), (-13, -19, -14, -17, -12))[flame % 4]
        c.poly([(-5, -9), (-4, licks[0]), (-1, -11), (2, licks[1]), (4, licks[2]), (7, -12), (9, licks[3]), (12, licks[4]), (13, -9)], bright if heat > 1 else hot)
        c.poly([(-2, -9), (1, -12), (4, -14), (7, -11), (10, -9)], WHITE if heat > 1 else bright)
    for x in (-2, 3, 8):
        c.rect(x, -24, 1, 16, INK)
    c.stamp(CINDER_FACE, -3, -52 + nod, EMBER)
    if front:
        c.limb((15, -33), (far[0] - lean, far[1] - bob + 3), 10, 8, INK)
        fist(c, far[0] - lean, far[1] - bob, False, shut)
    c.limb((-18, -32), (near[0] - lean, near[1] - bob + 3), 11, 9, SLATE)
    fist(c, near[0] - lean, near[1] - bob, True, shut)


def cinder_clips():
    dark, hot, bright = EMBER
    f = cinderking

    def burst(at, size, age, seed=3, lift=10):
        return lambda c: c.shards(seed, at, (size, size * 0.7), 6, 22, EMBER, age, lift)

    def pillars(k):
        def over(c):
            for x in (-16, -5):
                w = (9, 7, 3)[k]
                c.poly([(x - w / 2, -46), (x - w, -82 - k * 12), (x, -102 - k * 11), (x + w, -78 - k * 12), (x + w / 2, -46)], hot if k else bright)
                if k < 2:
                    c.poly([(x - w / 4, -46), (x - w / 2, -72 - k * 12), (x, -88), (x + w / 2, -70), (x + w / 4, -46)], bright if k else WHITE)
            c.shards(11, (-10, -96), (34, 24), 6, 14, EMBER, 0.1 + k * 0.28, -20)

        return over

    def quake(k):
        def over(c):
            reach = (34, 46, 54)[k]
            high = (20, 13, 5)[k]
            for at in (0, reach * 0.55):
                c.poly([(at + 18, 0), (at + 22, -high), (at + 18 + reach * 0.4, -high * 0.45), (at + 18 + reach * 0.5, -high * 0.9), (at + 18 + reach * 0.75, 0)], (bright, hot, dark)[k])
            c.shards(5, (32, -8), (44, 34), 7, 26, EMBER, 0.12 + 0.26 * k, 8)

        return over

    idle = [dict(bob=b, flame=k, near=(-25, -18 + (b > 0)), far=(25, -17 + (b > 0))) for k, b in enumerate((0, 0, 1, 1, 2, 2, 1, 1))]
    run = [
        dict(bob=b, lean=2, flame=k, near=(-25 + n, -18 - u), far=(25 - n, -17 - v), feet=(-n / 3, n / 3))
        for k, (n, u, v, b) in enumerate(((10, 0, 3, 0), (6, 0, 6, -1), (-2, 2, 4, -2), (-8, 5, 0, 0), (-10, 3, 0, 1), (-6, 6, 0, -1), (2, 4, 2, -2), (8, 0, 5, 0)))
    ]
    pull = [dict(bob=1, lean=-2, near=(-30, -22)), dict(bob=2, lean=-4, near=(-35, -30), flame=1), dict(bob=2, lean=-6, near=(-38, -38), flame=2, heat=2, shut=True), dict(bob=2, lean=-6, near=(-39, -39), flame=3, heat=2, shut=True)]
    thrown = dict(bob=2, lean=9, near=(40, -26), far=(14, -17), heat=2, shut=True, feet=(-3, 4))

    def swing(c):
        c.sweep((8, -20), 47, 26, -140, 24, hot, 0.8)
        c.sweep((8, -20), 44, 15, -118, 20, bright, 0.8)

    punch = [
        *((drawn(f, p), 90) for p in pull),
        (drawn(f, thrown, under=swing), 60),
        (drawn(f, {**thrown, "lean": 7, "near": (38, -24)}, burst((36, -18), 30, 0.2)), 60),
        (drawn(f, {**thrown, "lean": 6, "near": (34, -20)}, burst((38, -18), 34, 0.45)), 70),
        (drawn(f, dict(bob=2, lean=3, near=(12, -17), flame=1), burst((40, -18), 38, 0.7)), 80),
        (drawn(f, dict(bob=1, lean=1, near=(-10, -18), flame=2)), 80),
    ]
    raised = [dict(bob=2, near=(-24, -24), far=(24, -24)), dict(bob=3, near=(-27, -38), far=(27, -38), flame=1, heat=2, tall=0.6), dict(bob=0, near=(-29, -54), far=(29, -54), flame=2, heat=2, tall=1.3, nod=-1), dict(bob=-1, near=(-29, -58), far=(29, -58), flame=3, heat=2, tall=1.8, nod=-1), dict(bob=-1, near=(-29, -59), far=(29, -59), flame=0, heat=2, tall=2.2, nod=-2)]
    down = dict(bob=4, near=(-27, -17), far=(27, -17), heat=2, tall=0.3, nod=3, shut=True)
    cast = [
        *((drawn(f, p), 100) for p in raised),
        (drawn(f, down, pillars(0)), 60),
        (drawn(f, down, pillars(1)), 60),
        (drawn(f, {**down, "flame": 1}, pillars(2)), 70),
        (drawn(f, {**down, "bob": 3, "nod": 2, "flame": 2}), 80),
        (drawn(f, dict(bob=2, flame=3)), 80),
    ]
    wave = [
        *((drawn(f, dict(bob=b, lean=l, near=n, far=r, heat=h, flame=k, shut=True, tall=1 + k * 0.2, front=k > 1)), 90) for k, (b, l, n, r, h) in enumerate(((2, -1, (-22, -26), (22, -26), 1), (1, -3, (-20, -44), (18, -44), 1), (-1, -5, (-16, -64), (6, -66), 2), (-2, -6, (-16, -68), (6, -70), 2)))),
        (drawn(f, dict(bob=5, lean=8, near=(22, -17), far=(36, -17), heat=2, shut=True, nod=3, front=True), quake(0)), 60),
        (drawn(f, dict(bob=5, lean=8, near=(22, -17), far=(36, -17), heat=2, shut=True, nod=3, front=True), quake(1)), 60),
        (drawn(f, dict(bob=4, lean=7, near=(22, -17), far=(36, -17), shut=True, nod=2, front=True, flame=1), quake(2)), 70),
        (drawn(f, dict(bob=2, lean=3, near=(-4, -20), far=(30, -18), flame=2)), 80),
        (drawn(f, dict(bob=1, flame=3)), 80),
    ]

    def wake(k):
        def under(c):
            for j, y in enumerate((-38, -24, -10)):
                far = 44 + ((k + j) % 3) * 9
                c.poly([(-12, y - 6), (-12, y + 5), (-far, y + 1 - (k + j) % 2 * 3)], (hot, bright, dark)[(j + k) % 3])
            c.shards(20 + k, (-40, -20), (24, 22), 4, 9, EMBER, 0.3)

        return under

    dash = dict(blown=1.4, bob=5, lean=12, far=(30, -20), near=(20, -24), heat=2, nod=4, shut=True, front=True)
    charge = [
        *(
            (drawn(f, dict(near=(-14, -17), far=(38, -17), shut=True, front=True, **p)), 90)
            for p in (dict(bob=4, lean=2, nod=3), dict(bob=8, lean=4, nod=6, heat=2, flame=1, blown=0.8), dict(bob=11, lean=5, nod=9, heat=2, flame=2, tall=1.2, blown=1.6), dict(bob=12, lean=3, nod=10, heat=2, flame=3, tall=1.3, blown=2.2))
        ),
        *((drawn(f, {**dash, "bob": 5 - k % 2 * 2, "flame": k, "feet": ((6, -6), (0, 0), (-6, 6), (0, 0))[k]}, under=wake(k)), 60) for k in range(4)),
    ]
    tuck = dict(bob=-3, near=(-20, -56), far=(20, -56), heat=2, tall=0.5, shut=True)
    dive = dict(bob=-2, lean=3, near=(-8, -18), far=(16, -18), heat=2, tall=2.4, nod=5, shut=True, front=True)
    leap = [
        *((drawn(f, p), 90) for p in (dict(bob=4, nod=2), dict(bob=7, near=(-28, -17), far=(28, -17), nod=3, flame=1), dict(bob=8, near=(-29, -17), far=(29, -17), nod=4, flame=2, heat=2))),
        (drawn(f, tuck), 70),
        (drawn(f, {**tuck, "flame": 2, "tall": 1.2}), 70),
        (drawn(f, {**dive, "flame": 1}, under=plume(EMBER)), 70),
        *((drawn(f, dict(bob=7 - k, near=(-26, -17), far=(28, -17), heat=2, nod=4 - k, shut=True, flame=k), quake(k)), 70) for k in range(3)),
        (drawn(f, dict(bob=3, flame=3)), 80),
    ]
    roar = [
        *((drawn(f, dict(bob=b, near=(-27 - k, -18 - k * 2), far=(27 + k, -17 - k * 2), flame=k, heat=1 + (k > 1), nod=2 - k)), 80) for k, b in enumerate((3, 4, 3))),
        *((drawn(f, dict(bob=-1 - k % 2, near=(-34, -34 - k % 2 * 2), far=(34, -33 - k % 2 * 2), flame=k, heat=2, tall=2 + k % 2 * 0.5, nod=-4, shut=True), burst((-10, -80), 30, 0.2 + 0.12 * k, 8 + k, 18)), 80) for k in range(5)),
        (drawn(f, dict(bob=1, flame=2)), 80),
    ]

    def rise(k):
        lit = drawn(f, dict(bob=0, heat=2, flame=k, tall=1 + k * 0.1))
        solid = silhouette(lit, (dark, hot, bright, WHITE)[k])
        c = Cel()
        top = 130 - round((0.35, 0.65, 0.9, 1)[k] * 70)
        c.image.paste(solid.crop((0, top - 20, 240, 130)), (0, top - 20 + (20, 12, 4, 0)[k]))
        c.image.paste((0, 0, 0, 0), (0, 130, 240, 160))
        c.px = c.image.load()
        c.shards(30 + k, (0, -14), (46, 40), 7, 20, EMBER, 0.15 + 0.2 * k, 16)
        return c.image

    spawn = [*((rise(k), 90) for k in range(4)), *(((drawn(f, dict(bob=4 - k, heat=k > 0, flame=k, nod=4 - k))), 90) for k in range(3)), *((image, 100) for image, _ in roar[3:])]
    slump = [dict(bob=0, lean=-4, near=(-30, -24), nod=-2), dict(bob=2, lean=-5, near=(-31, -20), nod=1, flame=1), dict(bob=3, lean=-2, tall=0.5, flame=2, nod=3), dict(bob=5, lean=2, tall=0.2, nod=5), dict(bob=7, lean=4, heat=0, nod=7, near=(-29, -16), far=(29, -16)), dict(bob=8, lean=5, heat=0, nod=9, near=(-30, -16), far=(30, -16))]
    whole = [drawn(f, p) for p in slump]
    death = [*((image, 90) for image in whole), *((image, 80) for image in shatter(whole[-1], EMBER, 4))]
    return {
        "Idle": [(drawn(f, p), 110) for p in idle],
        "Run": [(drawn(f, p), 80) for p in run],
        "Punch": punch,
        "Cast": cast,
        "Wave": wave,
        "Charge": charge,
        "Leap": leap,
        "Roar": roar,
        "Hit": struck(f, dict(bob=1, lean=-5, near=(-31, -22), far=(20, -19), nod=-1)),
        "Spawn": spawn,
        "Death": death,
    }


STAG = [
    "W......W..........W......W",
    "W..W...W..........W...W..W",
    "WW.W..WW..........WW..W.WW",
    ".WWWW.W............W.WWWW.",
    "...WWWW............WWWW...",
    ".....WWW..........WWW.....",
    "......WWW........WWW......",
    ".......WWWWWWWWWWWW.......",
    ".......WWWWWWWWWWWW.......",
    ".......WIIIWWWIIIWW.......",
    ".......WI2IWWWI2IWW.......",
    "........WIWWWWWIWW........",
    ".........WWWWWWWW.........",
    "..........WWWWWW..........",
    "..........WWIWIW..........",
    "..........GWWWWG..........",
    "...........GWWG...........",
]
JAW = ["..IIIII..", "..GWGWG..", "...GGG..."]

GLAIVE_HEAD = [(-2, -28), (2, -28), (11, -33), (15, -42), (13, -51), (6, -57), (8, -48), (6, -40), (-1, -36)]
GLAIVE_EDGE = [(13, -51), (6, -57), (8, -48), (7, -42), (12, -44)]


def rimewarden(c, bob=0, lean=0, sway=0, grip=(17, -27), pole=4, head=(0, 0), roar=False, flare=0, blaze=False, back=False):
    """`pole` leans the glaive clockwise from upright; `sway` drags the hem behind the body."""
    dark, cold, pale = ICE
    c.dx, c.dy = lean, bob
    hand = (grip[0] - lean, grip[1] - bob)

    def glaive():
        c.limb(turned([(hand[0], hand[1] + 26)], pole, hand)[0], turned([(hand[0], hand[1] - 32)], pole, hand)[0], 2, 2, INK)
        c.poly(turned(moved(GLAIVE_HEAD, *hand), pole, hand), pale if blaze else cold)
        c.poly(turned(moved(GLAIVE_EDGE, *hand), pole, hand), WHITE if blaze else pale)
        c.poly(turned(moved([(-3, -30), (3, -30), (3, -27), (-3, -27)], *hand), pole, hand), GREY)

    if back:
        glaive()
        c.limb((5, -33), (hand[0], hand[1]), 5, 4, INK)
        c.rect(hand[0] - 2, hand[1] - 2, 4, 4, WHITE)
    s = -sway
    foot = -bob
    c.poly(
        [
            (-7, -38), (5, -38), (11 + flare, -26), (13 + flare + s * 0.4, -8), (16 + flare + s, foot), (11 + s, foot - 2), (8 + s, foot), (4 + s, foot - 3),
            (s, foot), (-4 + s, foot - 3), (-8 + s, foot), (-11 + s, foot - 2), (-18 - flare + s * 1.5, foot), (-14 - flare + s * 0.6, -10), (-12 - flare, -26),
        ],
        BODY,
    )
    c.poly([(-7, -38), (-1, -38), (-5, -24), (-6 + s * 0.5, -4), (-8 + s, foot), (-11 + s, foot - 2), (-18 - flare + s * 1.5, foot), (-14 - flare + s * 0.6, -10), (-12 - flare, -26)], INK)
    c.poly([(-12, -36), (-8, -41), (6, -41), (11, -36), (13, -29), (9, -31), (6, -26), (2, -31), (-2, -26), (-6, -31), (-11, -26), (-14, -30)], GREY)
    c.poly([(-8, -41), (6, -41), (11, -36), (4, -37), (-4, -36), (-12, -36)], WHITE)
    if roar:
        c.stamp(JAW, -2 + head[0], -40 + head[1], ICE)
    c.stamp(STAG, -10 + head[0], -56 + head[1], ICE)
    if not back:
        glaive()
        elbow = ((7 + hand[0]) / 2 + 2, (-32 + hand[1]) / 2 + 4)
        c.limb((6, -33), elbow, 6, 5, INK)
        c.limb(elbow, hand, 5, 4, INK)
        c.rect(round(hand[0]) - 2, round(hand[1]) - 2, 4, 4, WHITE)


def rime_clips():
    dark, cold, pale = ICE
    f = rimewarden

    def chips(at, size, age, seed=3, lift=6):
        return lambda c: c.shards(seed, at, (size, size * 0.7), 5, 20, ICE, age, lift)

    def spikes(k, spots):
        def over(c):
            for j, (x, high) in enumerate(spots):
                h = high * (0.7, 1, 0.45)[k]
                tilt = 5 if x > 0 else -5
                c.poly([(x - 6, 0), (x + tilt - 2, -h * 0.7), (x + tilt, -h), (x + tilt + 2, -h * 0.6), (x + 6, 0)], (pale, cold, dark)[k])
                if k < 2:
                    c.poly([(x - 2, 0), (x + tilt, -h * 0.9), (x + 1, 0)], (WHITE, pale)[k])
            c.shards(9, (18, -8), (44, 30), 5, 18, ICE, 0.12 + 0.28 * k, 8)

        return over

    idle = [dict(bob=b, sway=s, head=(0, h), grip=(17, -27)) for b, s, h in ((0, 0, 0), (0, 0, 0), (1, 1, 0), (1, 1, 1), (1, 2, 1), (1, 1, 1), (0, 1, 0), (0, 0, 0))]
    run = [dict(bob=-b, lean=4, sway=6 + s, head=(2, 1), grip=(21, -26 - b), pole=22 + b) for b, s in ((0, 0), (1, 1), (2, 2), (2, 3), (1, 2), (0, 1), (0, 0), (0, -1))]
    wind = [dict(lean=-1, grip=(12, -32), pole=-25), dict(bob=1, lean=-3, grip=(4, -38), pole=-62, sway=-2, head=(-1, 0)), dict(bob=2, lean=-4, grip=(-3, -41), pole=-88, sway=-3, blaze=True, head=(-1, 1)), dict(bob=2, lean=-5, grip=(-5, -41), pole=-98, sway=-4, blaze=True, head=(-1, 1))]
    cut = dict(bob=2, lean=7, grip=(25, -20), pole=100, sway=5, head=(3, 2))

    def slash(c):
        c.sweep((8, -26), 62, 30, -140, 36, cold, 0.82)
        c.sweep((8, -26), 59, 16, -118, 32, pale, 0.82)

    punch = [
        *((drawn(f, p), 90) for p in wind),
        (drawn(f, cut, under=slash), 60),
        (drawn(f, {**cut, "pole": 108}, chips((54, -18), 26, 0.2)), 60),
        (drawn(f, {**cut, "lean": 6, "pole": 106}, chips((56, -16), 32, 0.45)), 70),
        (drawn(f, dict(bob=1, lean=3, grip=(22, -24), pole=66, sway=2), chips((56, -14), 36, 0.7)), 80),
        (drawn(f, dict(lean=1, grip=(18, -27), pole=24)), 80),
    ]
    lifted = [dict(grip=(14, -34), pole=0), dict(bob=-1, grip=(12, -42), pole=-4, flare=1), dict(bob=-2, grip=(12, -50), pole=0, flare=2, blaze=True, roar=True, head=(0, -2)), dict(bob=-3, grip=(12, -53), pole=2, flare=3, blaze=True, roar=True, head=(0, -3)), dict(bob=-3, grip=(12, -54), pole=0, flare=4, blaze=True, roar=True, head=(0, -3))]
    planted = dict(bob=3, lean=3, grip=(18, -25), pole=180, flare=2, head=(1, 3), blaze=True)
    ahead = ((30, 26), (43, 34), (57, 22))
    cast = [
        *((drawn(f, p), 100) for p in lifted),
        *((drawn(f, planted, spikes(k, ahead)), (60, 70, 70)[k]) for k in range(3)),
        (drawn(f, {**planted, "bob": 2, "blaze": False}, chips((44, -6), 34, 0.8)), 80),
        (drawn(f, dict(bob=1, grip=(17, -27), pole=20)), 80),
    ]
    level = [dict(lean=-2, grip=(8, -28), pole=40), dict(bob=1, lean=-4, grip=(0, -28), pole=78, sway=-2), dict(bob=2, lean=-6, grip=(-6, -28), pole=90, sway=-4, blaze=True), dict(bob=2, lean=-7, grip=(-8, -28), pole=92, sway=-5, blaze=True)]
    stab = dict(bob=2, lean=8, grip=(20, -25), pole=90, sway=8, head=(3, 1), blaze=True)

    def lance(k):
        def over(c):
            far = (92, 96, 88)[k]
            wide = (12, 7, 2)[k]
            c.poly([(46, -25 - wide), (far, -25), (46, -25 + wide), (58, -25)], (pale, cold, dark)[k])
            c.shards(6, (64, -24), (28, 26), 5, 18, ICE, 0.1 + 0.27 * k, 4)

        return over

    wave = [
        *((drawn(f, p), 90) for p in level),
        *((drawn(f, {**stab, "lean": 8 - k, "blaze": k < 2}, lance(k)), 60) for k in range(3)),
        (drawn(f, dict(bob=1, lean=4, grip=(23, -26), pole=62, sway=3)), 80),
        (drawn(f, dict(grip=(18, -27), pole=22)), 80),
    ]

    def gale(k):
        def under(c):
            for j, y in enumerate((-40, -27, -13)):
                far = 40 + ((k + j) % 3) * 11
                c.poly([(-6, y - 4), (-6, y + 4), (-far, y + (k + j) % 2 * 3)], (cold, pale, dark)[(j + k) % 3])
            c.shards(40 + k, (-38, -20), (24, 24), 4, 9, ICE, 0.3)

        return under

    lowered = [
        dict(bob=3, lean=-1, grip=(6, -28), pole=-30, head=(2, 3)),
        dict(bob=7, lean=-4, grip=(-4, -24), pole=-70, head=(6, 7), flare=2, sway=-2),
        dict(bob=11, lean=-7, grip=(-12, -21), pole=-98, head=(10, 11), flare=5, sway=-4, blaze=True),
        dict(bob=12, lean=-8, grip=(-13, -20), pole=-104, head=(11, 12), flare=6, sway=-5, blaze=True),
    ]
    rush = dict(bob=8, lean=6, grip=(-10, -23), pole=-96, sway=17, head=(9, 8), blaze=True)
    charge = [
        *((drawn(f, p, chips((-8, -2), 30, 0.25 + 0.2 * k, 12, 4) if k > 1 else None), 90) for k, p in enumerate(lowered)),
        *((drawn(f, {**rush, "bob": 8 - k % 2, "sway": 17 + (0, 2, 3, 1)[k]}, under=gale(k)), 60) for k in range(4)),
    ]
    dive = dict(bob=0, lean=4, grip=(16, -22), pole=168, sway=6, flare=4, head=(2, 3), blaze=True)
    both = ((-34, 20), (-20, 28), (24, 30), (38, 22))
    leap = [
        (drawn(f, dict(bob=3, head=(0, 1), grip=(17, -25))), 90),
        (drawn(f, dict(bob=6, flare=2, head=(0, 2), grip=(18, -23), pole=8)), 90),
        (drawn(f, dict(bob=8, flare=4, head=(0, 3), grip=(18, -21), pole=10, blaze=True)), 90),
        (drawn(f, dict(bob=-2, lean=2, grip=(10, -54), pole=-30, sway=5, blaze=True, head=(1, -1))), 70),
        (drawn(f, dict(bob=-2, lean=2, grip=(10, -54), pole=-42, sway=6, flare=2, blaze=True, head=(1, -1))), 70),
        (drawn(f, dive, under=plume(ICE)), 70),
        *((drawn(f, {**planted, "bob": 6 - k * 2}, spikes(k, both)), 70) for k in range(3)),
        (drawn(f, dict(bob=2, grip=(18, -26), pole=16)), 80),
    ]
    roar = [
        *((drawn(f, dict(bob=b, flare=k, head=(0, 1 + k), grip=(17, -26))), 80) for k, b in enumerate((1, 3, 4))),
        *((drawn(f, dict(bob=-2, flare=3 + k % 2, head=(k % 2, -4), grip=(20, -40), pole=16 + k % 2 * 3, roar=True, blaze=True, sway=k % 2 * 2), chips((0, -58), 40, 0.15 + 0.14 * k, 8, 6)), 80) for k in range(5)),
        (drawn(f, dict(flare=1)), 80),
    ]

    def rise(k):
        solid = silhouette(drawn(f, dict(flare=2)), (dark, cold, pale, WHITE)[k])
        top = 130 - round((0.3, 0.6, 0.85, 1)[k] * 84)
        c = Cel()
        c.image.paste(solid.crop((0, top, 240, 130)), (0, top))
        c.px = c.image.load()
        spikes(min(k, 1), ((-26, 14 + k * 6), (-12, 24 + k * 6), (12, 26 + k * 5), (27, 16 + k * 5)))(c)
        return c.image

    spawn = [*((rise(k), 90) for k in range(4)), *((drawn(f, dict(bob=3 - k, flare=2 - k, head=(0, 4 - k)), spikes(2, ((-26, 20), (-12, 30), (12, 30), (27, 20))) if k == 0 else None), 90) for k in range(3)), *((image, 100) for image, _ in roar[3:])]
    slump = [dict(lean=-4, head=(-2, -2), sway=-3, grip=(14, -32), pole=-8), dict(bob=1, lean=-4, head=(-1, 1), grip=(16, -28), pole=8), dict(bob=4, lean=-1, head=(0, 2), grip=(18, -25), pole=20), dict(bob=9, lean=1, flare=2, head=(1, 3), grip=(21, -20), pole=42), dict(bob=13, lean=2, flare=4, head=(2, 5), grip=(24, -13), pole=64), dict(bob=15, lean=3, flare=5, head=(3, 7), grip=(25, -8), pole=82)]
    whole = [drawn(f, p) for p in slump]
    death = [*((image, 90) for image in whole), *((image, 80) for image in shatter(whole[-1], ICE, 4))]
    return {
        "Idle": [(drawn(f, p), 120) for p in idle],
        "Run": [(drawn(f, p), 80) for p in run],
        "Punch": punch,
        "Cast": cast,
        "Wave": wave,
        "Charge": charge,
        "Leap": leap,
        "Roar": roar,
        "Hit": struck(f, dict(bob=1, lean=-5, head=(-2, -1), sway=-3, grip=(13, -29), pole=-8)),
        "Spawn": spawn,
        "Death": death,
    }


def cap(c, x, y, r, stalk, sway=0, lit=False):
    """One toadstool, its brim centred at (x, y)."""
    dark, green, pale = VENOM
    c.rect(x - 2, y - 1, 4, stalk, GREY)
    c.poly(moved([(-r, 0), (-r + 2, -r * 0.6), (-r * 0.4, -r), (r * 0.4, -r), (r - 2, -r * 0.6), (r, 0)], x + sway, y), pale if lit else green)
    c.rect(x + sway - r + 2, y - 1, 2 * r - 4, 1, dark)
    c.rect(x + sway - 2, y - r + 2, 3, 2, WHITE if lit else pale)
    c.rect(x + sway + r // 2 - 1, y - r // 2, 2, 2, WHITE if lit else pale)


def blightmaw(c, bob=0, lean=0, gape=0, wide=0, wobble=0, legs=(0, 0), tongue=0, wink=False, brow=0, swell=0):
    """`gape` lifts the whole upper jaw, eyes and horns with it; `wide` flattens the body out; `swell` lights and grows the toadstools."""
    dark, green, pale = VENOM
    c.dx, c.dy = lean, bob
    foot = -bob
    k = wide
    for x, y, r, stalk, late in ((-21 - k, -25, 7, 9, 1), (-9 - k // 2, -30, 11, 10, 0), (5, -31 - gape // 3, 6, 7, 1)):
        cap(c, x, y - (wobble if late else -wobble) - swell, r + swell, stalk + swell, wobble, swell > 2)
    c.poly([(-31 - k, -10), (-27 - k, -21), (-16, -28), (4, -31 - gape // 3), (20, -28), (29 + k, -18), (30 + k, -9), (26 + k, -2), (-26 - k, -2)], BODY)
    c.poly([(-31 - k, -10), (-27 - k, -21), (-16, -28), (4, -31 - gape // 3), (-8, -24), (-18, -14), (-22, -4), (-26 - k, -2)], SLATE)
    for x, step in ((-29 - k, legs[0]), (11 + k // 2, legs[1])):
        c.poly([(x + step, foot), (x - 1 + step, -8), (x + 6 + step, -13), (x + 14 + step, -9), (x + 15 + step, foot)], INK)
    g = gape
    c.poly([(-4, -17), (6, -20 - g), (20, -20 - g), (32 + k, -15 - g), (33 + k, -9), (27 + k, -2), (10, -2), (0, -6)], INK)
    if g > 7:
        c.poly([(2, -14), (8, -16 - g * 0.7), (20, -16 - g * 0.8), (29 + k, -12 - g * 0.7), (28 + k, -8), (6, -8)], dark)
    c.poly([(4, -8), (16, -10), (28 + k, -8), (25 + k, -3), (10, -3)], dark)
    c.poly([(9, -7), (17, -9 - min(g, 3)), (25 + k, -6), (22 + k, -4), (11, -4)], green)
    if tongue:
        c.poly([(12, -9), (26, -13), (26 + tongue, -12), (30 + tongue, -8), (26 + tongue, -5), (24, -5)], green)
        c.poly([(16, -8), (26, -11), (24 + tongue, -10), (24, -7)], pale)
    for x, long in ((0, 5), (6, 7), (13, 5), (19, 7), (25 + k, 6)):
        top = -18 - g * min(1, (x + 6) / 12) + (2 if x > 22 else 0)
        c.poly([(x, top), (x + 5, top), (x + 2.5, top + long)], WHITE)
    for x, long in ((3, 5), (10, 6), (17, 5), (23 + k, 6)):
        c.poly([(x, -2), (x + 5, -2), (x + 2.5, -2 - long)], WHITE)
    c.poly([(2, -26 - g), (12, -31 - g), (24, -28 - g), (30 + k, -21 - g), (32 + k, -16 - g), (22, -19 - g), (4, -19 - g)], BODY)
    c.poly([(2, -26 - g), (12, -31 - g), (20, -29 - g), (8, -26 - g), (4, -21 - g)], SLATE)
    if wink:
        c.rect(12, -23 - g, 3, 1, WHITE)
        c.rect(21, -23 - g, 3, 1, WHITE)
    else:
        c.rect(12, -25 - g + brow, 2, 3 - brow, WHITE)
        c.rect(21, -25 - g + brow, 2, 3 - brow, WHITE)
    c.stamp(["W...", "WW..", "WWW.", ".WWW", "..WW"], 5, -34 - g, VENOM)
    c.stamp(["...W", "..WW", ".WWW", "WWW.", "WW.."], 24, -32 - g, VENOM)


def geyser_maw(c, high=40, gape=10, wobble=0):
    """The toad straight up out of the ground, all mouth."""
    dark, green, pale = VENOM
    top = -high
    for side, y, r in ((-1, -high * 0.42, 7), (1, -high * 0.3, 6), (-1, -high * 0.16, 9)):
        x = side * 20
        c.poly(turned(moved([(-r, 0), (-r * 0.4, -r), (r * 0.4, -r), (r, 0)], x, y), side * 70, (x, y)), green)
    c.poly([(-24, 0), (-21, top * 0.6), (-17, top), (17, top), (21, top * 0.6), (24, 0)], BODY)
    c.poly([(-24, 0), (-21, top * 0.6), (-17, top), (-10, top), (-12, top * 0.5), (-15, 0)], SLATE)
    g = gape
    c.poly([(-17, top + 12), (-19 - g * 0.4, top - 10), (-9 - g, top - 20), (0, top - 6), (9 + g, top - 20), (19 + g * 0.4, top - 10), (17, top + 12), (0, top + 20)], INK)
    c.poly([(-11, top + 8), (-7, top - 4), (0, top), (7, top - 4), (11, top + 8), (0, top + 15)], dark)
    c.poly([(-4, top + 10), (-3 + wobble, top - 10), (3 + wobble, top - 14), (5, top + 10)], green)
    c.poly([(-1, top + 8), (1 + wobble, top - 9), (3, top + 8)], pale)
    for side in (-1, 1):
        for k in range(4):
            x, y = side * (19 + g * 0.5 - k * 1.2), top + 6 - k * 7
            c.poly([(x, y - 3), (x, y + 3), (x - side * 8, y - 2)], WHITE)
        c.poly([(side * (9 + g), top - 20), (side * (15 + g), top - 28), (side * (16 + g), top - 14)], WHITE)
        c.rect(round(side * 12) - 1, top + 22, 2, 4, WHITE)


def blight_clips():
    dark, green, pale = VENOM
    f = blightmaw

    def spit(at, size, age, seed=3, lift=8):
        return lambda c: c.shards(seed, at, (size, size * 0.7), 5, 20, VENOM, age, lift)

    def dirt(age, seed=2):
        return lambda c: c.shards(seed, (0, -4), (40, 26), 6, 20, (INK, SLATE, green), age, 12)

    idle = [dict(bob=b, wobble=w, wink=k == 5) for k, (b, w) in enumerate(((0, 0), (0, 0), (1, 0), (1, 1), (1, 1), (1, 0), (0, 0), (0, -1)))]
    run = [
        dict(bob=b, lean=l, wide=w, wobble=o, legs=g, gape=j)
        for b, l, w, o, g, j in ((2, 0, 2, 0, (2, -2), 0), (0, 2, 1, -1, (-1, 2), 1), (-4, 3, 0, -1, (-4, 5), 2), (-6, 4, 0, 0, (-4, 5), 3), (-4, 4, 0, 1, (-2, 4), 2), (0, 3, 1, 1, (0, 2), 1), (3, 1, 3, 1, (2, 0), 0), (3, 0, 2, 0, (3, -1), 0))
    ]
    gulp = [dict(bob=1, lean=-2, gape=3), dict(bob=2, lean=-5, gape=8, wide=1), dict(bob=2, lean=-8, gape=15, wide=1, brow=1), dict(bob=2, lean=-9, gape=18, wide=2, brow=1), dict(bob=2, lean=-10, gape=19, wide=2, brow=1)]
    snap = dict(bob=2, lean=13, gape=0, wide=3, brow=1)

    def bite(c):
        c.poly([(4, -46), (34, -52), (60, -36), (66, -18), (50, -22), (30, -30), (8, -30)], green)
        c.poly([(18, -44), (36, -47), (56, -34), (61, -23), (48, -28), (30, -36)], pale)
        c.poly([(16, 0), (40, -9), (62, -13), (56, -4), (40, 0)], green)

    punch = [
        *((drawn(f, p), 80) for p in gulp),
        (drawn(f, snap, under=bite), 60),
        (drawn(f, {**snap, "lean": 12, "wide": 2}, spit((46, -16), 26, 0.2)), 60),
        (drawn(f, {**snap, "lean": 9, "wide": 1}, spit((48, -16), 30, 0.45)), 70),
        (drawn(f, dict(bob=1, lean=4, gape=2, wobble=1), spit((50, -14), 32, 0.7)), 80),
        (drawn(f, dict(lean=1, wobble=-1)), 80),
    ]
    def mound(k):
        def over(c):
            h = (7, 9, 8, 6)[k]
            c.poly([(-36, 0), (-27, -h * 0.6), (-14, -h), (2, -h * 0.7), (18, -h - 1), (30, -h * 0.5), (38, 0)], INK)
            c.rect(-22 + k, -h + 2, 6, 1, SLATE)
            c.rect(12 - k, -h + 2, 7, 1, SLATE)

        return over

    def buried(k, b, age):
        def over(c):
            dirt(age, 2 + k)(c)
            if b > 14:
                mound(k % 4)(c)

        return drawn(f, dict(bob=b, wide=3 - k // 2, wobble=1, brow=1), over)

    sink = [
        drawn(f, dict(bob=2, wide=3, brow=1)),
        drawn(f, dict(bob=-5, wobble=-1, gape=3, legs=(3, -3))),
        *(buried(k, b, a) for k, (b, a) in enumerate(((6, 0.1), (12, 0.25), (16, 0.4), (19, 0.55), (20, 0.75)))),
    ]
    prowl = [drawn(f, dict(bob=20 + k % 2, wobble=(-1, 0, 1, 0)[k]), mound(k)) for k in range(4)]
    m = geyser_maw

    def upheaval(k):
        def under(c):
            h = (30, 46, 24, 8)[k]
            for side in (-1, 1):
                c.poly([(side * 12, 0), (side * 24, -h), (side * 36, -h * 0.4), (side * (52 + k * 5), -h * 0.55), (side * (54 + k * 6), 0)], (pale, green, dark, dark)[k])

        return under

    risen = [
        (drawn(m, dict(high=22, gape=2), dirt(0.05), upheaval(0)), 60),
        (drawn(m, dict(high=50, gape=8), dirt(0.2), upheaval(1)), 60),
        (drawn(m, dict(high=58, gape=16, wobble=2), dirt(0.35), upheaval(2)), 70),
        (drawn(m, dict(high=60, gape=19, wobble=-2), dirt(0.5), upheaval(3)), 70),
        (drawn(m, dict(high=58, gape=6, wobble=1), dirt(0.65)), 70),
        (drawn(m, dict(high=52, gape=0), dirt(0.8)), 70),
        (drawn(f, dict(bob=-10, gape=8, wobble=-1, legs=(-2, 3))), 70),
        (drawn(f, dict(bob=4, wide=4, wobble=2, brow=1), dirt(0.6, 9)), 80),
        (drawn(f, dict(bob=2, wide=2, wobble=-1)), 80),
    ]

    def reek(k):
        def under(c):
            for j, y in enumerate((-34, -22, -10)):
                far = 46 + ((k + j) % 3) * 9
                c.poly([(-16, y - 5), (-16, y + 5), (-far, y + (k + j) % 2 * 3)], (green, dark, pale)[(j + k) % 3])
            c.shards(50 + k, (-44, -18), (22, 22), 4, 9, VENOM, 0.3)

        return under

    def kicked(k):
        return lambda c: c.shards(70 + k, (-44, -4), (26, 26), 6, 12, (INK, SLATE, green), 0.12 + 0.14 * k, 14)

    charge = [
        *(
            (drawn(f, p, kicked(k) if k else None), 80)
            for k, p in enumerate((dict(bob=2, lean=-3, wobble=1, brow=1), dict(bob=5, lean=-9, wide=4, brow=1, swell=1, legs=(4, 0)), dict(bob=7, lean=-14, wide=6, wobble=-1, brow=1, swell=3, legs=(-6, 0)), dict(bob=8, lean=-17, wide=7, gape=2, brow=1, swell=4, legs=(5, 0)), dict(bob=8, lean=-18, wide=8, gape=3, brow=1, swell=5, legs=(-7, 0))))
        ),
        *((drawn(f, dict(bob=(-3, -5, -2, 1)[k], lean=8, gape=(12, 15, 13, 9)[k], wobble=-1 + k % 2, legs=((-5, 6), (-6, 7), (-2, 3), (2, -1))[k], tongue=(6, 10, 8, 4)[k]), under=reek(k)), 60) for k in range(4)),
    ]
    roar = [
        *((drawn(f, dict(bob=2 + k, wide=1 + k, brow=1)), 80) for k in range(3)),
        *((drawn(f, dict(bob=-1, lean=k % 2, gape=20 + k % 2 * 2, tongue=8 + k % 2 * 4, wobble=(-1, 1)[k % 2]), spit((34, -36), 40, 0.15 + 0.14 * k, 8, 4)), 80) for k in range(5)),
        (drawn(f, dict(bob=1, wobble=-1)), 80),
    ]
    spawn = [*risen[:6], *risen[6:8], *((image, 90) for image, _ in roar[2:])]
    slump = [dict(bob=0, lean=-4, gape=8, wobble=1), dict(bob=1, lean=-3, gape=12, wobble=-1, tongue=5), dict(bob=4, wide=2, gape=6, tongue=8, brow=1), dict(bob=6, wide=4, gape=2, tongue=10, brow=2), dict(bob=8, wide=6, tongue=12, wink=True), dict(bob=9, wide=7, tongue=12, wink=True, wobble=1)]
    whole = [drawn(f, p) for p in slump]
    death = [*((image, 90) for image in whole), *((image, 80) for image in shatter(whole[-1], VENOM, 4))]
    return {
        "Idle": [(drawn(f, p), 120) for p in idle],
        "Run": [(drawn(f, p), 80) for p in run],
        "Punch": punch,
        "Sink": [(image, 60) for image in sink],
        "Prowl": [(image, 80) for image in prowl],
        "Rise": risen,
        "Charge": charge,
        "Roar": roar,
        "Hit": struck(f, dict(bob=1, lean=-5, wobble=2, wink=True)),
        "Spawn": spawn,
        "Death": death,
    }


def sovereign(c, bob=0, lean=0, sway=0, near=(-24, -28), far=(24, -30), open_hands=True, moon=(0, -58), tilt=0, full=0.0, orbit=0, ring=30, lit=False, robe=1.0, low=0):
    """`full` fills the crescent over its head toward a whole moon; `robe` folds the body up into it."""
    dark, violet, pale = VIOLET
    float_y = -4 - bob
    c.dx, c.dy = lean, float_y

    def shard(k):
        turn = math.radians(orbit + k * 90)
        x, y = math.cos(turn) * ring - lean, -34 + math.sin(turn) * ring * 0.42
        c.poly([(x, y - 6), (x + 3, y), (x, y + 6), (x - 3, y)], pale if lit else violet)
        c.poly([(x, y - 6), (x + 1, y), (x, y + 3), (x - 1, y)], WHITE if lit else pale)

    behind = [k for k in range(4) if math.sin(math.radians(orbit + k * 90)) < 0]
    for k in behind:
        shard(k)
    mx, my = moon
    lid = turned([(mx, my - 5 - full * 32)], tilt, moon)[0]
    for y in range(-18, 19):
        for x in range(-18, 19):
            if math.hypot(x, y) < 18.3 and math.hypot(mx + x - lid[0], my + y - lid[1]) > 15.6:
                c.dot(mx + x, my + y, WHITE)
    if full >= 1:
        c.oval(mx - 5, my - 4, 4, 3, pale)
        c.oval(mx + 6, my + 5, 3, 3, pale)
        c.oval(mx + 5, my - 9, 2, 2, pale)
    s = -sway
    r = robe
    hem = [(18 * r + s, -12), (14 * r + s, -14), (12 * r + s, -5), (8 * r + s, -11), (4 + s * 1.3, 0), (s, -10), (-5 + s * 1.3, -2), (-8 * r + s, -11), (-13 * r + s * 1.2, -4), (-14 * r + s, -13), (-19 * r + s * 1.2, -10)]
    hem = [(x, y - low) for x, y in hem]
    c.poly([(-9, -38), (9, -38), (15 * r, -24), *hem, (-14 * r, -25)], BODY)
    c.poly([(-9, -38), (-2, -38), (-6, -24), *hem[6:], (-14 * r, -25)], INK)
    c.poly([(1, -36), (6, -36), (7, -24), hem[4], (1 + s * 0.6, -9 - low), (0, -24)], pale if lit else violet)
    c.poly([(2, -34), (5, -34), (5, -24), (4 + s * 0.6, -13 - low), (2, -24)], WHITE if lit else pale)
    c.poly([(-17, -43), (-8, -37), (8, -37), (17, -43), (13, -33), (4, -30), (-4, -30), (-13, -33)], SLATE)
    c.oval(1, -44, 8, 8, INK)
    c.rect(-2, -45, 2, 4, WHITE)
    c.rect(5, -45, 2, 4, WHITE)
    c.rect(1, -49, 3, 2, pale if lit else violet)
    hand = ["..WW..", ".WWWWW", "WWWWW.", "WWW.W.", "W.W.W.", "W...W."] if open_hands else [".WWWW.", "WWWWWW", "WWWWWW", ".WWWW."]
    c.stamp(hand, round(near[0] - lean - 3), round(near[1] - float_y - 3), VIOLET, True)
    c.stamp(hand, round(far[0] - lean - 3), round(far[1] - float_y - 3), VIOLET)
    for k in range(4):
        if k not in behind:
            shard(k)


def crescent(c, spin=0, at=(0, -30), size=30):
    """All of it folded into one spinning blade of moon."""
    dark, violet, pale = VIOLET
    for back, colour, scale in ((40, dark, 1.0), (20, violet, 1.0), (0, WHITE, 1.0)):
        outer = [(at[0] + math.cos(math.radians(a)) * size * scale, at[1] + math.sin(math.radians(a)) * size * scale) for a in range(-50, 231, 10)]
        inner = [(at[0] + math.cos(math.radians(a)) * size * 0.8, at[1] - size * 0.36 + math.sin(math.radians(a)) * size * 0.8) for a in range(-20, 201, 10)]
        c.poly(turned(outer + inner[::-1], spin - back, at), colour)
    c.oval(at[0], at[1], 6, 6, INK)
    c.rect(at[0] - 3, at[1] - 2, 2, 3, WHITE)
    c.rect(at[0] + 2, at[1] - 2, 2, 3, WHITE)


def void_clips():
    dark, violet, pale = VIOLET
    f = sovereign

    def motes(at, size, age, seed=3, lift=6, count=20):
        return lambda c: c.shards(seed, at, (size, size * 0.8), 5, count, VIOLET, age, lift)

    def pool(wide, high=3):
        def under(c):
            c.oval(0, -1, wide, high, dark)
            c.oval(0, -1, wide * 0.7, high * 0.6, violet)

        return under

    idle = [dict(bob=b, sway=s, orbit=k * 11.25, near=(-24, -28 - b), far=(24, -30 - b)) for k, (b, s) in enumerate(((0, 0), (1, 0), (2, 1), (3, 1), (3, 1), (2, 0), (1, 0), (0, 0)))]
    run = [dict(bob=1 + b, lean=4, sway=6 + s, orbit=k * 11.25, near=(-25, -24 - b), far=(22, -26 - b), tilt=6) for k, (b, s) in enumerate(((0, 0), (1, 1), (2, 2), (2, 3), (2, 2), (1, 1), (0, 0), (0, -1)))]
    call = [
        dict(bob=1, near=(-26, -34), far=(26, -36), full=0.15, orbit=20),
        dict(bob=3, near=(-28, -46), far=(28, -48), full=0.35, orbit=50, ring=33),
        dict(bob=5, near=(-28, -60), far=(28, -62), full=0.6, orbit=90, ring=36, lit=True),
        dict(bob=7, near=(-27, -68), far=(27, -70), full=0.82, orbit=140, ring=39, lit=True),
        dict(bob=8, near=(-26, -72), far=(26, -74), full=1, orbit=200, ring=42, lit=True),
        dict(bob=8, near=(-26, -73), far=(26, -75), full=1, orbit=260, ring=44, lit=True),
    ]

    def fall(k):
        def over(c):
            r = (30, 40, 48)[k]
            y = -68
            for j in range(12):
                a = math.radians(j * 30 + k * 8)
                w = math.radians((9, 6, 3)[k])
                c.poly([(math.cos(a - w) * (r - 10), y + math.sin(a - w) * (r - 10)), (math.cos(a) * (r + (14 if j % 2 else 4)), y + math.sin(a) * (r + (14 if j % 2 else 4))), (math.cos(a + w) * (r - 10), y + math.sin(a + w) * (r - 10))], (WHITE, pale, violet)[k])
            c.shards(6, (0, y), (54, 44), 5, 20, VIOLET, 0.15 + 0.27 * k, -14)

        return over

    loosed = dict(bob=4, near=(-30, -20), far=(30, -20), full=1, orbit=300, ring=46, lit=True)
    cast = [
        *((drawn(f, p), 90) for p in call),
        (drawn(f, loosed, fall(0)), 60),
        (drawn(f, {**loosed, "orbit": 330, "full": 0.8}, fall(1)), 60),
        (drawn(f, {**loosed, "orbit": 355, "full": 0.5, "lit": False}, fall(2)), 70),
        (drawn(f, dict(bob=2, near=(-28, -24), far=(28, -25), full=0.25, orbit=375, ring=38)), 80),
        (drawn(f, dict(bob=1, orbit=400)), 80),
    ]
    gather = [
        dict(lean=-2, near=(-16, -30), far=(16, -32), orbit=10),
        dict(bob=1, lean=-4, near=(-20, -36), far=(-4, -34), orbit=30, sway=-2, tilt=-10),
        dict(bob=2, lean=-6, near=(-32, -42), far=(-18, -38), orbit=60, sway=-4, tilt=-20, lit=True),
        dict(bob=2, lean=-7, near=(-35, -44), far=(-22, -40), orbit=80, sway=-5, tilt=-26, lit=True),
    ]
    throw = dict(bob=1, lean=9, near=(26, -30), far=(38, -34), orbit=140, sway=8, tilt=16)

    def cut(k):
        def over(c):
            r = (38, 44, 48)[k]
            c.sweep((26, -28), r, (20, 14, 6)[k], -115, 80, (violet, violet, dark)[k])
            if k < 2:
                c.sweep((26, -28), r - 2, (13, 6)[k], -95, 66, (WHITE, pale)[k])
            c.shards(7, (56, -28), (26, 32), 5, 16, VIOLET, 0.12 + 0.27 * k, 4)

        return over

    def held(k):
        """The blade it is about to throw, growing behind it."""

        def under(c):
            r = (0, 16, 26, 30)[k]
            if k:
                c.sweep((-24, -34), r, r * 0.62, 60, 300, violet)
                c.sweep((-24, -34), r - 1, r * 0.4, 80, 280, WHITE if k > 1 else pale)

        return under

    wave = [
        *((drawn(f, p, under=held(k)), 90) for k, p in enumerate(gather)),
        *((drawn(f, {**throw, "lean": 9 - k, "orbit": 140 + k * 20}, cut(k)), 60) for k in range(3)),
        (drawn(f, dict(bob=1, lean=4, near=(-10, -28), far=(30, -30), orbit=220, sway=3)), 80),
        (drawn(f, dict(lean=1, orbit=260)), 80),
    ]
    sink = [
        drawn(f, dict(near=(-14, -34), far=(14, -36), orbit=20, ring=24), under=pool(16)),
        *(
            drawn(f, dict(bob=b, near=(-10, -34 - b), far=(10, -36 - b), orbit=40 + k * 40, ring=22 - k * 3, robe=0.9 - k * 0.12), motes((0, -6), 34, 0.15 * k + 0.1, 5, 10, 12), pool(w, 4))
            for k, (b, w) in enumerate(((-14, 26), (-28, 30), (-40, 34), (-48, 36)))
        ),
        drawn(f, dict(bob=-51, near=(-26, -6), far=(26, -5), orbit=0, ring=33), motes((0, -4), 34, 0.7, 5, 10, 12), pool(33, 5)),
    ]

    prowl = [drawn(f, dict(bob=-51 + k % 2, near=(-26, -7 - k % 2), far=(26, -6 - k % 2), orbit=k * 22, ring=34), under=pool(36 + k % 2 * 3, 6)) for k in range(4)]

    def erupt(k):
        def under(c):
            h = (60, 96, 70, 30)[k]
            w = (20, 14, 8, 3)[k]
            pool((34, 40, 38, 26)[k], 5 - k)(c)
            c.poly([(-w, 0), (-w * 0.6, -h), (0, -h - 16), (w * 0.6, -h), (w, 0)], (WHITE, pale, violet, dark)[k])
            for side in (-1, 1):
                c.poly([(side * 16, 0), (side * 30, -h * 0.42), (side * 34, 0)], (pale, violet, dark, dark)[k])
                c.poly([(side * 36, 0), (side * 50, -h * 0.26), (side * 50, 0)], (pale, violet, dark, dark)[k])

        return under

    rise = [
        (drawn(crescent, dict(spin=-60, at=(0, -14), size=22), motes((0, -10), 50, 0.1), erupt(0)), 60),
        (drawn(crescent, dict(spin=40, at=(0, -34), size=34), motes((0, -20), 54, 0.3), erupt(1)), 60),
        (drawn(crescent, dict(spin=150, at=(0, -42), size=36), motes((0, -24), 56, 0.5), erupt(2)), 60),
        (drawn(crescent, dict(spin=270, at=(0, -42), size=30), motes((0, -24), 58, 0.7), erupt(3)), 70),
        (silhouette(drawn(f, dict(bob=4, near=(-14, -38), far=(14, -40), ring=22)), pale), 60),
        (drawn(f, dict(bob=4, near=(-29, -36), far=(29, -38), ring=38, orbit=60, lit=True)), 80),
        (drawn(f, dict(bob=2, near=(-26, -30), far=(26, -32), ring=33, orbit=80)), 80),
    ]

    def tail(k):
        def under(c):
            for j, y in enumerate((-50, -32, -14)):
                far = 48 + ((k + j) % 3) * 10
                c.poly([(-10, y - 5), (-10, y + 5), (-far, y + (k + j) % 2 * 3)], (violet, pale, dark)[(j + k) % 3])
            c.shards(60 + k, (-44, -30), (24, 26), 4, 10, VIOLET, 0.3)

        return under

    charge = [
        (drawn(f, dict(lean=-3, near=(-12, -32), far=(12, -34), ring=24, orbit=30)), 80),
        (drawn(f, dict(bob=2, lean=-5, near=(-8, -34), far=(8, -36), ring=16, orbit=90, robe=0.7, lit=True)), 80),
        (silhouette(drawn(f, dict(bob=3, lean=-6, near=(-6, -34), far=(6, -36), ring=8, orbit=140, robe=0.5)), pale), 70),
        (drawn(crescent, dict(spin=-90, at=(-7, -32), size=24)), 70),
        (drawn(crescent, dict(spin=-40, at=(-9, -32), size=28)), 70),
        *((drawn(crescent, dict(spin=k * 90, at=(0, -31), size=30), under=tail(k)), 60) for k in range(4)),
    ]
    roar = [
        *((drawn(f, dict(bob=-k, near=(-16 + k, -30), far=(16 - k, -32), ring=26 - k * 4, orbit=k * 30, robe=1 - k * 0.08)), 80) for k in range(3)),
        *((drawn(f, dict(bob=6 + k % 2, near=(-34, -44 - k % 2 * 2), far=(34, -46 - k % 2 * 2), ring=40 + k * 2, orbit=90 + k * 30, robe=1.2, full=(0.3, 0.6, 1, 1, 0.6)[k], lit=True), motes((0, -40), 56, 0.12 + 0.15 * k, 8, 2, 24)), 80) for k in range(5)),
        (drawn(f, dict(bob=2, orbit=270)), 80),
    ]
    spawn = [*rise[:5], (drawn(f, dict(bob=3, near=(-14, -36), far=(14, -38), ring=24)), 80), *((image, 90) for image, _ in roar[1:])]
    slump = [
        dict(lean=-5, bob=2, near=(-32, -36), far=(20, -40), tilt=-12, orbit=20),
        dict(lean=-4, bob=0, near=(-30, -30), far=(22, -32), tilt=-24, orbit=40, ring=34),
        dict(lean=-2, bob=-2, near=(-27, -20), far=(26, -22), tilt=-40, moon=(-3, -57), orbit=60, ring=38, robe=1.1),
        dict(lean=0, bob=-9, near=(-26, -12), far=(27, -13), tilt=-58, moon=(-6, -54), orbit=70, ring=42, robe=1.2),
        dict(lean=2, bob=-18, near=(-27, -6), far=(28, -6), tilt=-76, moon=(-10, -48), orbit=78, ring=44, robe=1.35),
    ]
    whole = [drawn(f, p) for p in slump]
    death = [*((image, 100) for image in whole), *((image, 80) for image in shatter(whole[-1], VIOLET, 4))]
    return {
        "Idle": [(drawn(f, p), 120) for p in idle],
        "Run": [(drawn(f, p), 90) for p in run],
        "Cast": cast,
        "Wave": wave,
        "Sink": [(image, 60) for image in sink],
        "Prowl": [(image, 80) for image in prowl],
        "Rise": rise,
        "Charge": charge,
        "Roar": roar,
        "Hit": struck(f, dict(bob=1, lean=-6, near=(-30, -34), far=(18, -36), tilt=-10, sway=-3)),
        "Spawn": spawn,
        "Death": death,
    }


BOSSES = {"pyrewyrm": wyrm_clips, "cinderking": cinder_clips, "rimewarden": rime_clips, "blightmaw": blight_clips, "sovereign": void_clips}

if __name__ == "__main__":
    for boss in sys.argv[1:] or BOSSES:
        pack(boss, {tag: [(paler(image), ms) for image, ms in reel] for tag, reel in BOSSES[boss]().items()})
