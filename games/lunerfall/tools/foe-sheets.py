#!/usr/bin/env python3
"""Cut the newer foes out of the Luneblade sheets the game already ships.

No body is drawn here: a frame is a hero's or a minion's own frame with its accent
colour swapped, so the new cast matches the old one pixel for pixel. The moth alone
gets something added, a pair of wings, in the minions' four colours.

Re-run after tools/export-ase.sh: `uv run --with pillow tools/foe-sheets.py`.
"""

import json

from PIL import Image, ImageDraw

from sheet import ASE, BODY, GREY, INK, SLATE, WHITE, pack, silhouette

DRAINED = (GREY, GREY, WHITE)


class Atlas:
    def __init__(self, name):
        data = json.loads((ASE / f"{name}.json").read_text())
        self.image = Image.open(ASE / f"{name}.webp").convert("RGBA")
        self.frames = data["frames"]
        self.tags = {t["name"]: t["from"] for t in data["meta"]["frameTags"]}

    def cut(self, tag, i):
        f = self.frames[self.tags[tag] + i]
        r = f["frame"]
        box = (r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"])
        return self.image.crop(box), f["duration"]


def dye(image, ramp, body):
    """Swap the accent for `ramp` by brightness; greys and white stay, the hero's coat becomes `body`."""
    out = image.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if (r, g, b) == BODY:
                px[x, y] = (*body, a)
            elif max(r, g, b) - min(r, g, b) > 40:
                light = 0.3 * r + 0.59 * g + 0.11 * b
                pink = r > g
                lo, hi = (90, 150) if pink else (165, 215)
                px[x, y] = (*ramp[0 if light < lo else 1 if light < hi else 2], a)
    return out


def span(tag, first, last):
    return [(tag, i) for i in range(first, last + 1)]


def recut(name, source, ramp, body, reels):
    """One new sheet: `reels` names the source frames of each of its clips."""
    atlas = Atlas(source)
    tags = {}
    for tag, cuts in reels.items():
        reel = [atlas.cut(*cut) for cut in cuts]
        tags[tag] = [(dye(image, ramp, body), ms) for image, ms in reel]
    if "Spawn" not in tags:
        geyser, ms = Atlas("warrior").cut("Spawn", 0)
        idle = tags["Idle"]
        burst = Image.new("RGBA", idle[0][0].size)
        burst.paste(geyser, (32, 32), geyser)
        body_in = [(silhouette(idle[0][0]), 80), *idle[1:4]]
        tags["Spawn"] = [(burst, ms), *body_in]
    pack(name, tags)


def moth():
    """A minion off its feet: the archer's own head and body, without its bow, between two wings."""
    archer = Atlas("archer")

    def bare(tag, i):
        image, ms = archer.cut(tag, i)
        px = image.load()
        dark = [
            (x, y)
            for y in range(image.height)
            for x in range(image.width)
            if px[x, y][3] and px[x, y][:3] in (INK, SLATE)
        ]
        left, right = min(x for x, _ in dark), max(x for x, _ in dark)
        top = min(y for _, y in dark)
        for y in range(image.height):
            for x in range(image.width):
                if not px[x, y][3] or px[x, y][:3] in (INK, SLATE):
                    continue
                horn = y <= top + 2 and left - 1 <= x <= right + 2
                eye = top + 2 < y < top + 8 and left + 3 < x < right
                if not (horn or eye):
                    px[x, y] = (*INK, 255) if left + 1 < x < right - 1 and y > top + 6 else (0, 0, 0, 0)
        return image, ms, (left + right) // 2, top

    beats = {
        "up": ((13, -13), (15, -4), (5, 3)),
        "high": ((16, -7), (15, 1), (5, 4)),
        "flat": ((17, 1), (13, 6), (5, 5)),
        "low": ((13, 9), (8, 11), (4, 6)),
        "tuck": ((-6, -9), (-16, -7), (-7, 3)),
    }

    def winged(tag, i, beat, lift=0):
        image, _, cx, top = bare(tag, i)
        out = Image.new("RGBA", image.size)
        pen = ImageDraw.Draw(out)
        tip, trail, root = beats[beat]
        sy = top + 6
        for side in (-1, 1):
            if beat == "tuck":
                sx, flip = cx - 3, 1
                nudge = 0 if side < 0 else 4
            else:
                sx, flip, nudge = cx + side * 4, side, 0
            at = [(sx + flip * dx + nudge, sy + dy - nudge) for dx, dy in (tip, trail, root)]
            pen.polygon([(sx, sy), *at], fill=(*INK, 255))
            pen.line([(sx, sy), at[0]], fill=(*SLATE, 255))
            pen.point(at[1], fill=(*GREY, 255))
        out.alpha_composite(image)
        if lift:
            moved = Image.new("RGBA", out.size)
            moved.paste(out, (0, -lift))
            out = moved
        return out

    flap = ["up", "high", "flat", "low", "flat", "high"]
    tags = {
        "Idle": [(winged("Idle", 0, beat), 70) for beat in flap],
        "Run": [(winged("Run", 2, beat), 55) for beat in flap],
        "Attack": [
            *((winged("Idle", 0, beat, lift), 80) for lift, beat in enumerate(["flat", "high", "up", "up", "high"])),
            *[(winged("Run", 0, "tuck"), 60)] * 2,
            *((winged("Idle", 0, beat), 90) for beat in ("low", "flat", "low", "flat")),
        ],
        "Hit": [(silhouette(winged("Idle", 0, "low")), 60), (winged("Idle", 0, "low"), 70), (winged("Idle", 0, "flat"), 70)],
    }
    geyser = archer.cut("Spawn", 0)
    tags["Spawn"] = [geyser, (silhouette(tags["Idle"][0][0]), 80), *tags["Idle"][1:5]]
    fall = [winged("Idle", 0, "low"), winged("Idle", 0, "tuck")]
    tags["Death"] = [*((image, 70) for image in fall), *(archer.cut("Death", i) for i in range(8, 15))]
    pack("moth", tags)


if __name__ == "__main__":
    moth()
    recut("warden", "axion", DRAINED, SLATE, {
        "Idle": span("Idle", 0, 6),
        "Run": span("Run", 0, 7),
        "Attack": span("Smash", 0, 14),
        "Hit": span("Hurt", 0, 2),
        "Death": span("Death", 0, 14),
    })
    recut("stormcaller", "mooni", DRAINED, SLATE, {
        "Idle": span("Idle", 0, 7),
        "Run": span("Run", 0, 7),
        "Attack": [
            *span("Special Skill", 0, 4),
            *span("Special Skill", 3, 5),
            *span("Heal", 11, 17),
        ],
        "Hit": [("Hurt", 1), ("Hurt", 2), ("Hurt", 0)],
        "Death": span("Death", 0, 11),
    })
    recut("fallen", "reaper", DRAINED, SLATE, {
        "Idle": span("Idle", 0, 8),
        "Run": span("Run", 0, 7),
        "Attack": span("Slash", 0, 9),
        "Plunge": span("Surprise Attack", 12, 14),
        "Hit": [("Hurt", 1), ("Hurt", 2), ("Hurt", 0)],
        "Death": span("Death", 0, 13),
    })
