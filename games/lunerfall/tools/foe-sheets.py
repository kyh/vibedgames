#!/usr/bin/env python3
"""Cut the newer foes and bosses out of the Luneblade sheets the game already ships.

No body is drawn here: a frame is a hero's or a minion's own frame with its accent
colour swapped, so the new cast matches the old one pixel for pixel. The moth alone
gets something added, a pair of wings, in the minions' four colours.

Re-run after tools/export-ase.sh: `uv run --with pillow tools/foe-sheets.py`.
"""

import json
from pathlib import Path

from PIL import Image, ImageDraw

ASE = Path(__file__).resolve().parent.parent / "public/sprites/ase"
SHEET_W = 1024

INK = (0x23, 0x29, 0x31)
SLATE = (0x51, 0x58, 0x64)
GREY = (0xA7, 0xAF, 0xB7)
WHITE = (0xFF, 0xFF, 0xFF)
HERO_BODY = (0x39, 0x3E, 0x46)

# Accent ramps, dark to light.
DRAINED = (GREY, GREY, WHITE)
EMBER = ((0xB4, 0x2A, 0x22), (0xFF, 0x7A, 0x2C), (0xFF, 0xD1, 0x5C))
ICE = ((0x2E, 0x7C, 0xD6), (0x5C, 0xC4, 0xFF), (0xD2, 0xF4, 0xFF))
VENOM = ((0x2F, 0x8F, 0x4A), (0x7E, 0xE0, 0x3A), (0xDC, 0xFF, 0xA0))
VIOLET = ((0x5A, 0x32, 0xB8), (0xA8, 0x5C, 0xFF), (0xEA, 0xD2, 0xFF))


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
            if (r, g, b) == HERO_BODY:
                px[x, y] = (*body, a)
            elif max(r, g, b) - min(r, g, b) > 40:
                light = 0.3 * r + 0.59 * g + 0.11 * b
                pink = r > g
                lo, hi = (90, 150) if pink else (165, 215)
                px[x, y] = (*ramp[0 if light < lo else 1 if light < hi else 2], a)
    return out


def pack(name, tags):
    """`tags`: name -> [(image, ms)], every image on the same full canvas."""
    w, h = tags["Idle"][0][0].size
    sheet_h, x, y, shelf = 0, 0, 0, 0
    cells, frames, marks = [], [], []
    for tag, reel in tags.items():
        marks.append({"name": tag, "from": len(frames), "to": len(frames) + len(reel) - 1})
        for image, ms in reel:
            box = image.getbbox() or (0, 0, 1, 1)
            part = image.crop(box)
            if x + part.width > SHEET_W:
                x, y, shelf = 0, y + shelf + 1, 0
            cells.append((part, x, y))
            size = {"w": part.width, "h": part.height}
            frames.append(
                {
                    "filename": f"{name} {len(frames)}",
                    "frame": {"x": x, "y": y, **size},
                    "rotated": False,
                    "trimmed": True,
                    "spriteSourceSize": {"x": box[0], "y": box[1], **size},
                    "sourceSize": {"w": w, "h": h},
                    "duration": ms,
                }
            )
            x += part.width + 1
            shelf = max(shelf, part.height)
            sheet_h = y + shelf
    sheet = Image.new("RGBA", (SHEET_W, sheet_h))
    for part, cx, cy in cells:
        sheet.paste(part, (cx, cy))
    sheet.save(ASE / f"{name}.webp", lossless=True, quality=100, method=6, exact=True)
    meta = {
        "image": f"{name}.webp",
        "size": {"w": SHEET_W, "h": sheet_h},
        "scale": "1",
        "frameTags": [{**m, "direction": "forward"} for m in marks],
    }
    (ASE / f"{name}.json").write_text(json.dumps({"frames": frames, "meta": meta}) + "\n")
    print(f"  {name}: {len(frames)} frames, {SHEET_W}x{sheet_h}")


def span(tag, first, last):
    return [(tag, i) for i in range(first, last + 1)]


def centred(image, canvas, lift):
    out = Image.new("RGBA", (canvas, canvas))
    out.paste(image, ((canvas - image.width) // 2, canvas - image.height - lift))
    return out


def silhouette(image):
    out = Image.new("RGBA", image.size, (*WHITE, 255))
    out.putalpha(image.getchannel("A").point(lambda a: 255 if a else 0))
    return out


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
        # The minions' feet stand 33 px above their frame's edge, the heroes' 64.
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

    # Wing tips about the shoulder, for a beat of the wings: (dx, dy) of tip and trailing edge.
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
    recut("cinderking", "axion", EMBER, HERO_BODY, {
        "Idle": span("Idle", 0, 6),
        "Run": span("Run", 0, 7),
        "Punch": span("Attack 1", 0, 9),
        "Cast": span("Smash", 0, 14),
        "Wave": [*span("Attack 2", 0, 2), *span("Attack 2", 7, 14)],
        "Charge": [*span("Attack 1", 0, 2), *span("Dash", 0, 5)],
        "Hit": span("Hurt", 0, 2),
        "Death": span("Death", 0, 14),
    })
    recut("rimewarden", "reaper", ICE, HERO_BODY, {
        "Idle": span("Idle", 0, 8),
        "Run": span("Run", 0, 7),
        "Punch": span("Slash", 0, 9),
        "Cast": span("Special Skill", 2, 25),
        "Wave": span("Double Slash", 0, 8),
        "Charge": [*span("Slash", 0, 4), *span("Dash", 0, 5)],
        "Hit": [("Hurt", 1), ("Hurt", 2), ("Hurt", 0)],
        "Death": span("Death", 0, 13),
    })
    recut("blightmaw", "riven", VENOM, HERO_BODY, {
        "Idle": span("Idle", 0, 6),
        "Run": span("Run", 0, 7),
        "Punch": span("Single Slash", 0, 10),
        "Sink": span("Smoke Bomb Out", 0, 10),
        "Rise": [("Smoke Bomb In", 0), *span("Double Slash", 4, 15)],
        "Charge": [*span("Single Slash", 0, 4), *span("Dash", 0, 4)],
        "Hit": [("Hurt", 0), ("Hurt", 1), ("Hurt", 1)],
        "Death": span("Death", 0, 14),
    })
    recut("sovereign", "mooni", VIOLET, HERO_BODY, {
        "Idle": span("Idle", 0, 7),
        "Run": span("Run", 0, 7),
        "Cast": span("Smash", 0, 16),
        "Wave": span("Thrust", 0, 13),
        "Sink": span("Special Skill", 0, 5),
        "Rise": [("Special Skill", 5), *span("Spin", 6, 12)],
        "Charge": [*span("Spin", 0, 5), *span("Spin", 6, 8)],
        "Hit": [("Hurt", 1), ("Hurt", 2), ("Hurt", 0)],
        "Death": span("Death", 0, 11),
    })
