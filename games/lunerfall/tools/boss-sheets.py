#!/usr/bin/env python3
"""Cut the five bosses from Penusbmic's DARK Series, in Lunerfall's own colours.

The pack is not in the repository: its licence lets a game use and change the art, not
pass the files on. Every clip below lists the pack's own frames, so a move keeps the
timing its artist drew. Blacks become the heroes' flat greys, and each boss's accent
becomes its night's.

Run: `uv run --with pillow tools/boss-sheets.py path/to/DARK [name ...]`.
"""

import colorsys
import sys
from pathlib import Path

from PIL import Image

from sheet import BODY, EMBER, FEET, GREY, H, ICE, INK, ROSE, SLATE, VENOM, VIOLET, W, WHITE, pack, shatter, silhouette

ASH = (0x78, 0x81, 0x8C)
EYES = ((0xFC, 0x48, 0x48), (0xFF, 0x49, 0x49), (0xAB, 0x31, 0x31))
HALO = (0x43, 0x5B, 0x5C)

"""Px the floating bosses are let down from where the pack hangs them."""
LOW = 14


def toned(colour, ramp, bone):
    r, g, b = colour
    top, spread = max(colour), max(colour) - min(colour)
    hue, light, _ = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    if colour in EYES:
        return WHITE
    if top <= 8:
        return INK
    if top <= 0x13 and spread < 6:
        return BODY
    if top <= 0x30 and spread < 8:
        return SLATE
    if bone and spread and (hue < 0.14 or hue > 0.93) and top > 0x40:
        return WHITE if top > 0xC4 else GREY if top > 0x90 else ASH
    if top <= 0x3A:
        return INK if top < 0x28 else SLATE if spread < 12 else ramp[0]
    if spread < 30 and top > 0xB0:
        return WHITE
    if 0.12 < hue < 0.3 and top < 0xA8:
        return ramp[0] if top < 0x60 else ramp[1] if top < 0x90 else ramp[2]
    return ramp[0 if light < 0.32 else 1 if light < 0.5 else 2 if light < 0.75 else 3]


class Reel:
    """One strip of the pack, cut into frames that stand with `feet` on the ground."""

    def __init__(self, path, size, feet, ramp, bone=False):
        strip = Image.open(path).convert("RGBA")
        self.feet = feet
        self.cels = []
        for y in range(0, strip.height - size[1] + 1, size[1]):
            for x in range(0, strip.width - size[0] + 1, size[0]):
                self.cels.append(self.dyed(strip.crop((x, y, x + size[0], y + size[1])), ramp, bone))

    @staticmethod
    def dyed(cel, ramp, bone):
        px = cel.load()
        known = {}
        for y in range(cel.height):
            for x in range(cel.width):
                *rgb, alpha = px[x, y]
                rgb = tuple(rgb)
                if alpha < 120 or rgb == HALO:
                    px[x, y] = (0, 0, 0, 0)
                    continue
                if rgb not in known:
                    known[rgb] = toned(rgb, ramp, bone)
                px[x, y] = (*known[rgb], 255)
        return cel

    def at(self, frame, dx=0, dy=0, flip=False, onto=None):
        """Frame `frame` on the shared canvas, its feet moved by `dx`, `dy`."""
        out = onto or Image.new("RGBA", (W, H))
        cel = self.cels[frame]
        left = self.feet[0]
        if flip:
            cel = cel.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            left = cel.width - left
        layer = Image.new("RGBA", (W, H))
        layer.paste(cel, (FEET[0] - left + dx, FEET[1] - self.feet[1] + dy))
        layer.paste((0, 0, 0, 0), (0, FEET[1], W, H))
        out.alpha_composite(layer)
        return out

    def run(self, frames, ms=80, dx=0, dy=0):
        """A clip of `frames`; `dx` and `dy` are one shift for all of them, or one each."""
        shift = lambda by, n: by if isinstance(by, int) else by[n]
        return [(self.at(k, shift(dx, n), shift(dy, n)), ms) for n, k in enumerate(frames)]


def parted(image, seed):
    """The one piece of `image` that touches `seed`, and everything else."""
    px = image.load()
    piece, rest = Image.new("RGBA", image.size), image.copy()
    todo, seen = [seed], {seed}
    while todo:
        x, y = todo.pop()
        piece.putpixel((x, y), px[x, y])
        rest.putpixel((x, y), (0, 0, 0, 0))
        for near in ((x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)):
            if near not in seen and px[near][3]:
                seen.add(near)
                todo.append(near)
    return piece, rest


def struck(image, after):
    return [(silhouette(image), 60), (image, 70), (after, 70)]


def lit(cels, ramp):
    """Ash in a boss's own colour, so its end shows against the night."""
    return [(silhouette(image, ramp[1 + k % 2]), ms) for k, (image, ms) in enumerate(cels)]


def pyrelord(root):
    home = root / "DARK - Lord of the Flames/Lord of the Flames/Sprite No Glow"
    clip = lambda name: Reel(home / f"Lord of The Flames-{name}.png", (145, 47), (32, 45), ROSE)
    idle, attack, spear, chain, buff, death = map(clip, ("Idle", "Attack", "Spear", "Chain Stab", "BUff", "Death"))
    ash = lit(death.run(range(4, 13)), ROSE)
    return {
        "Idle": idle.run(range(12), 110),
        "Run": clip("Move").run(range(16), 70),
        "Punch": attack.run((0, 2, 7, 8, 9, 10, 11, 12, 13, 15, 16), dx=(0,) * 9 + (-3, -7)),
        "Wave": chain.run((0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 13)),
        "Leap": [*buff.run((0, 2, 3, 8)), *attack.run((8, 9)), *spear.run((5, 6, 7, 8, 11, 13), dx=(-50, -50, -50, -51, -54, -58))],
        "Roar": buff.run((2, 4, 6, 8, 9, 10, 11, 12, 13, 14, 16)),
        "Hit": struck(death.at(1), idle.at(0)),
        "Spawn": [*ash[6::-1], *buff.run((8, 9, 10, 11, 12, 13, 14, 16, 0))],
        "Death": [*death.run(range(4)), *ash],
    }


def colossus(root):
    home = root / "DARK Series - Colossal Boss/Sprite Sheets"
    clip = lambda name: Reel(home / f"{name}.png", (201, 94), (68, 86), EMBER)
    idle, melee, arm, blast, spin, wake, buff, death = map(
        clip, ("idle", "Melee attack", "range attack", "super attack", "Spin charge", "wake", "buff", "death")
    )
    whole = idle.cels[0]
    fist, trunk = parted(whole, (40, 55))

    def swing(x, y):
        out = Image.new("RGBA", (W, H))
        left, top = FEET[0] - 68, FEET[1] - 86 + LOW
        out.alpha_composite(trunk, (left, top))
        out.alpha_composite(fist.crop(fist.getbbox()), (left + 32 + x, top + 43 + y))
        return out

    def landed(frame):
        cel, bare = melee.cels[frame].copy(), trunk.load()
        px = cel.load()
        for y in range(cel.height):
            for x in range(cel.width):
                if x > 62 or bare[x, y][3]:
                    px[x, y] = (0, 0, 0, 0)
        out = Image.new("RGBA", (W, H))
        left, top = FEET[0] - 68, FEET[1] - 86
        out.alpha_composite(trunk, (left, top + LOW))
        out.alpha_composite(cel, (left + 70, top))
        out.paste((0, 0, 0, 0), (0, FEET[1], W, H))
        return out

    heap = shatter(death.at(16), EMBER, 10, 6)
    return {
        "Idle": idle.run(range(0, 24, 2), 110, dy=LOW),
        "Run": clip("move").run(range(0, 24, 2), 80, dy=LOW),
        "Punch": [
            *((swing(x, y), 80) for x, y in ((-3, 1), (-6, -14), (8, -34), (38, -46), (44, -48))),
            *((landed(k), 80) for k in (10, 11, 12, 14, 16, 18)),
            (swing(40, 6), 80),
        ],
        "Cast": arm.run((1, 2, 3, 5, 7, 8, 9, 13, 16, 18, 20), dy=LOW),
        "Wave": blast.run((1, 3, 5, 6, 7, 9, 10, 11, 12, 13, 15, 17), dy=(LOW, LOW, LOW, LOW, 11, 0, 0, 0, 2, 5, 10, LOW)),
        "Charge": [*buff.run((5, 7, 8, 7, 8), dx=(-5, -10, -12, -12, -12), dy=LOW), *spin.run(range(7), dy=9)],
        "Leap": [
            *wake.run((10, 9, 8, 7), dy=(LOW, 10, 3, 0)),
            *idle.run((0, 4), dy=LOW),
            *death.run((7, 8)),
            *wake.run((6, 7, 8, 9, 10), dy=(0, 0, 3, 11, LOW)),
        ],
        "Roar": buff.run((1, 3, 5, 6, 7, 8, 9, 10, 11), dy=LOW),
        "Hit": struck(blast.at(2, 0, LOW), idle.at(0, 0, LOW)),
        "Spawn": wake.run(range(12), dy=(0,) * 8 + (3, 12, LOW, LOW)),
        "Death": [*death.run(range(5), dy=(LOW, 13, 12, 8, 3)), *death.run((5, 6, 7, 8, 9, 10, 12)), *((image, 80) for image in heap)],
    }


def rimewarden(root):
    home = root / "DARK - Temple Guardians/Temple Guardian"
    clip = lambda name: Reel(home / f"{name}.png", (160, 59), (78, 58), ICE)
    walk, slash, bare, sweep, plant, calm, back, death, ice = map(
        clip,
        (
            "walk",
            "attack 1 with VFX",
            "attack 1 without VFX",
            "Attack 2 with VFX",
            "Special With VFX",
            "Special Without VFX",
            "Return to Idle from Special",
            "death",
            "VFX for Special",
        ),
    )

    def thrown(frame, spikes):
        cel = ice.cels[spikes]
        out = slash.at(frame)
        out.alpha_composite(cel.crop((88, 26, 124, 58)), (FEET[0] + 10, FEET[1] - 32))
        return out

    fade = lit(death.run(range(4, 10)), ICE)
    return {
        "Idle": walk.run(range(8), 140),
        "Run": walk.run(range(8), 90),
        "Punch": [*slash.run((0, 1, 2, 3)), (thrown(4, 7), 80), (thrown(5, 8), 80), (thrown(6, 9), 80), *slash.run((7, 9)), *back.run((1, 2))],
        "Cast": [*calm.run((0, 1, 2, 3, 4, 5, 6, 7, 8, 10)), *back.run(range(3))],
        "Wave": [*plant.run((1, 2, 3, 5, 6, 7, 8, 9, 10, 12)), *back.run(range(3))],
        "Charge": [*bare.run((0, 1, 2, 3, 4, 7)), *back.run((1, 2))],
        "Leap": [*bare.run((0, 1, 2, 3)), *bare.run((5, 6)), *sweep.run((4, 5, 6, 7, 8, 10))],
        "Roar": [*calm.run((1, 2, 3, 4, 5, 6, 7, 8, 9, 10)), *back.run((0, 2))],
        "Hit": struck(clip("hit").at(1), walk.at(0)),
        "Spawn": [*fade[::-1], *death.run((3, 2, 1, 0)), *calm.run((2, 3, 4, 6, 7, 8, 9)), *back.run(range(3))],
        "Death": [*death.run(range(4)), *fade],
    }


def rotcaller(root):
    home = root / "DARK Series - Skeleton Summoner/Summoner"
    clip = lambda name: Reel(home / f"Skeleton Summoner-{name}.png", (132, 83), (46, 82), VENOM)
    idle, attack, summon, death = map(clip, ("Idle", "Attack", "Summon", "Death"))
    ash = lit(death.run(range(4, 13)), VENOM)
    return {
        "Idle": idle.run(range(12), 110),
        "Run": clip("Walk").run(range(12), 80),
        "Punch": attack.run((0, 2, 3, 4, 5, 6, 7, 8, 10, 13, 15, 17)),
        "Cast": summon.run((0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 14)),
        "Sink": [*death.run((0, 1, 2, 3)), *ash[:4]],
        "Prowl": ash[4:8],
        "Rise": [*ash[2::-1], *death.run((3, 2, 1)), *summon.run((6, 9, 12, 14))],
        "Roar": summon.run((1, 3, 4, 5, 6, 7, 8, 9, 11, 13)),
        "Hit": struck(attack.at(1), idle.at(0)),
        "Spawn": [*ash[6::-1], *death.run((3, 2, 1)), *summon.run((3, 4, 5, 7, 9, 12, 14))],
        "Death": [*death.run(range(4)), *ash],
    }


def sovereign(root):
    home = root / "The DARK Series - The Bone Reaper Boss"
    skull = lambda name: Reel(home / f"Head/Head (Final)-{name}.png", (240, 163), (124, 163), VIOLET, bone=True)
    claw = lambda name: Reel(home / f"Hand (Flip to get both hands)/Hand (Final)-{name}.png", (133, 103), (40, 103), VIOLET, bone=True)
    rest, orbs, smoke, rage, end = map(skull, ("Idle", "Summon Orbs", "Electric Smoke", "Buff/Rage", "Death"))
    open_hand, slam, burst = map(claw, ("Idle", "Slam", "Death"))

    def pose(head, at, near, far=None, apart=54, lift=0, ms=80, low=LOW):
        """Head and hands, the head let down by `low` from where the pack floats it."""
        out = head.at(at, 0, lift + low)
        for (hand, frame), side in ((far or near, -1), (near, 1)):
            hand.at(frame, side * apart, lift, side > 0, out)
        return (out, ms)

    held = [(open_hand, k) for k in range(24)]
    up = [(slam, k) for k in (0, 1, 2, 3, 4)]
    down = [(slam, k) for k in (5, 6, 7, 9, 12, 20, 22)]
    idle = [pose(rest, k, held[k], held[(k + 6) % 24], ms=110) for k in range(0, 24, 2)]
    heads = (4, 6, 8, 24, 25, 26, 27, 28, 29, 31)
    last = [pose(end, k, (burst, k), low=24) for k in heads]
    raging = [
        pose(rage, k, up[min(4, k)] if k < 7 else up[9 - k], low=low)
        for k, low in enumerate((14, 14, 14, 14, 14, 6, 4, 2, 0, -5))
    ]
    return {
        "Idle": idle,
        "Run": [(image, 80) for image, _ in idle],
        "Punch": [
            *(pose(rest, k, up[k], held[k]) for k in range(5)),
            *(pose(rest, 5 + k, hand, held[5 + k]) for k, hand in enumerate(down)),
        ],
        "Cast": [
            pose(orbs, head, up[hand], low=low)
            for head, hand, low in zip(
                (0, 1, 2, 3, 5, 6, 8, 10, 12, 13, 22),
                (0, 1, 2, 3, 4, 4, 4, 4, 3, 2, 1),
                (14, 14, 14, 14, 5, 4, 6, 5, 4, 0, 5),
            )
        ],
        "Wave": [
            pose(smoke, head, hand, apart=apart, low=low)
            for head, hand, apart, low in zip(
                (0, 2, 4, 5, 5, 6, 10, 11, 12, 15, 18, 22),
                (*up, *down),
                (56, 60, 64, 66, 66, 62, 62, 62, 62, 62, 60, 56),
                (14, 14, 14, 6, 8, 0, 0, 0, 0, 0, -4, 5),
            )
        ],
        "Leap": [
            *(pose(rest, k, up[k], apart=50 - k * 4, lift=-k * 2) for k in range(4)),
            *(pose(rest, 4 + k, up[4], apart=34) for k in range(2)),
            *(
                pose(smoke, head, hand, apart=34 + k * 3, low=low)
                for k, (head, hand, low) in enumerate(zip((6, 8, 20, 21, 22, 23, 23), down, (0, 0, 0, 0, 11, 13, 14)))
            ),
        ],
        "Roar": raging,
        "Hit": struck(pose(rest, 2, up[1], held[4], apart=50)[0], idle[0][0]),
        "Spawn": [*last[:2:-1], *raging[2:], idle[0]],
        "Death": [
            *(pose(end, k, (burst, k), low=low) for k, low in zip((0, 3, 4, 7, 10, 13), (14, 24, 27, 27, 26, 27))),
            *last[3:],
        ],
    }


BOSSES = {"pyrelord": pyrelord, "colossus": colossus, "rimewarden": rimewarden, "rotcaller": rotcaller, "sovereign": sovereign}

if __name__ == "__main__":
    folder, *names = sys.argv[1:]
    for name in names or BOSSES:
        pack(name, BOSSES[name](Path(folder)))
