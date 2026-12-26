"""The pixel canvas, palette and atlas writer the sheet tools share."""

import json
import math
import random
from pathlib import Path

from PIL import Image

ASE = Path(__file__).resolve().parent.parent / "public/sprites/ase"
SHEET_W = 1024

INK = (0x23, 0x29, 0x31)
BODY = (0x39, 0x3E, 0x46)
SLATE = (0x51, 0x58, 0x64)
GREY = (0xA7, 0xAF, 0xB7)
WHITE = (0xFF, 0xFF, 0xFF)

EMBER = ((0xB4, 0x2A, 0x22), (0xFF, 0x7A, 0x2C), (0xFF, 0xD1, 0x5C))
ICE = ((0x2E, 0x7C, 0xD6), (0x5C, 0xC4, 0xFF), (0xD2, 0xF4, 0xFF))
VENOM = ((0x2F, 0x8F, 0x4A), (0x7E, 0xE0, 0x3A), (0xDC, 0xFF, 0xA0))
ROSE = ((0xB1, 0x1F, 0xA5), (0xFF, 0x3E, 0x9F), (0xFF, 0x7E, 0xA2))
VIOLET = ((0x5A, 0x32, 0xB8), (0xA8, 0x5C, 0xFF), (0xEA, 0xD2, 0xFF))

W, H = 240, 160
FEET = (120, 130)


class Cel:
    """One frame, drawn in whole pixels about the feet: x to the right, y up is negative, nothing below the ground."""

    def __init__(self):
        self.image = Image.new("RGBA", (W, H))
        self.px = self.image.load()
        self.dx = self.dy = 0

    def dot(self, x, y, colour):
        x, y = round(x + self.dx), round(y + self.dy)
        x, y = x + FEET[0], y + FEET[1]
        if 0 <= x < W and 0 <= y < FEET[1]:
            self.px[x, y] = (*colour, 255) if colour else (0, 0, 0, 0)

    def poly(self, points, colour):
        ys = [y for _, y in points]
        for y in range(math.floor(min(ys)), math.ceil(max(ys)) + 1):
            cuts = []
            for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
                if (y0 <= y + 0.5) != (y1 <= y + 0.5):
                    cuts.append(x0 + (y + 0.5 - y0) * (x1 - x0) / (y1 - y0))
            cuts.sort()
            for left, right in zip(cuts[::2], cuts[1::2]):
                for x in range(math.ceil(left - 0.5), math.ceil(right - 0.5)):
                    self.dot(x, y, colour)

    def rect(self, x, y, w, h, colour):
        for j in range(h):
            for i in range(w):
                self.dot(x + i, y + j, colour)

    def oval(self, x, y, rx, ry, colour):
        self.poly([(x + rx * math.cos(k * math.tau / 28), y + ry * math.sin(k * math.tau / 28)) for k in range(28)], colour)

    def limb(self, a, b, wide, narrow, colour):
        turn = math.atan2(b[1] - a[1], b[0] - a[0])
        nx, ny = -math.sin(turn) / 2, math.cos(turn) / 2
        self.poly(
            [
                (a[0] + nx * wide, a[1] + ny * wide),
                (b[0] + nx * narrow, b[1] + ny * narrow),
                (b[0] - nx * narrow, b[1] - ny * narrow),
                (a[0] - nx * wide, a[1] - ny * wide),
            ],
            colour,
        )

    def spine(self, a, bend, b, wide, narrow, colour):
        """A neck or a tail: a curve from `a` past `bend` to `b`, thinning as it goes."""
        for k in range(29):
            x, y = curved(a, bend, b, k / 28)
            r = (wide + (narrow - wide) * k / 28) / 2
            self.oval(x, y, r, r, colour)

    def stamp(self, rows, x, y, ramp, flip=False):
        ink = {"I": INK, "B": BODY, "S": SLATE, "G": GREY, "W": WHITE, "1": ramp[0], "2": ramp[1], "3": ramp[2]}
        for j, row in enumerate(rows):
            for i, mark in enumerate(row):
                if mark in ink:
                    self.dot(x + (len(row) - 1 - i if flip else i), y + j, ink[mark])

    def sweep(self, at, radius, thick, start, end, colour, squash=1.0):
        """A blade's path: a crescent that thickens from `start` to `end`, in degrees, 0 ahead and -90 up."""
        steps = 18
        arc = [start + (end - start) * k / steps for k in range(steps + 1)]
        outer = [(at[0] + radius * math.cos(math.radians(a)), at[1] + radius * squash * math.sin(math.radians(a))) for a in arc]
        inner = []
        for k, a in enumerate(arc):
            r = radius - thick * math.sin(math.pi * min(1, 0.08 + 0.72 * k / steps))
            inner.append((at[0] + r * math.cos(math.radians(a)), at[1] + r * squash * math.sin(math.radians(a))))
        self.poly(outer + inner[::-1], colour)

    def shards(self, seed, at, spread, size, count, ramp, age, lift=0.0):
        """Chips thrown from `at`; `age` runs 0 to 1, over which they fly out, fall and shrink."""
        dice = random.Random(seed)
        for _ in range(count):
            turn = dice.uniform(0, math.tau)
            far = dice.uniform(0.35, 1) * (0.35 + 0.65 * age)
            x = at[0] + math.cos(turn) * spread[0] * far
            y = at[1] + math.sin(turn) * spread[1] * far - lift * age + 14 * age * age
            r = size * dice.uniform(0.5, 1) * (1 - age)
            colour = ramp[dice.choice((0, 1, 1, 2))]
            spin = dice.uniform(0, math.tau)
            if r < 0.8:
                self.dot(x, min(y, -1), colour)
                continue
            n = dice.choice((3, 4, 5))
            self.poly([(x + r * math.cos(spin + k * math.tau / n), min(0, y + r * math.sin(spin + k * math.tau / n))) for k in range(n)], colour)


def curved(a, bend, b, t):
    return tuple((1 - t) ** 2 * p + 2 * t * (1 - t) * q + t * t * r for p, q, r in zip(a, bend, b))


def turned(points, degrees, pivot=(0, 0)):
    c, s = math.cos(math.radians(degrees)), math.sin(math.radians(degrees))
    return [
        (pivot[0] + (x - pivot[0]) * c - (y - pivot[1]) * s, pivot[1] + (x - pivot[0]) * s + (y - pivot[1]) * c)
        for x, y in points
    ]


def moved(points, dx, dy):
    return [(x + dx, y + dy) for x, y in points]


def silhouette(image, colour=WHITE):
    out = Image.new("RGBA", image.size, (*colour, 255))
    out.putalpha(image.getchannel("A").point(lambda a: 255 if a else 0))
    return out


def shatter(image, ramp, seed, frames=8):
    """A body coming apart: solid colour first, then its own pieces thrown out, thinning as they fall."""
    dice = random.Random(seed)
    box = image.getbbox()
    solid = [(x, y) for y in range(box[1], box[3]) for x in range(box[0], box[2]) if image.getpixel((x, y))[3]]
    seats = dice.sample(solid, 26)
    pieces = {seat: [] for seat in seats}
    for x, y in solid:
        pieces[min(seats, key=lambda s: (s[0] - x) ** 2 + (s[1] - y) ** 2)].append((x, y))
    middle = ((box[0] + box[2]) / 2, box[3] - (box[3] - box[1]) * 0.35)
    flights = {
        seat: (
            (seat[0] - middle[0]) * dice.uniform(0.7, 1.7) + dice.uniform(-8, 8),
            (seat[1] - middle[1]) * dice.uniform(0.7, 1.5) - dice.uniform(6, 26),
            dice.choice((0, 1, 1, 2)),
        )
        for seat in seats
    }
    reel = [silhouette(image, ramp[2]), silhouette(image, ramp[1])]
    for k in range(1, frames + 1):
        t = k / frames
        out = Image.new("RGBA", image.size)
        for seat, (vx, vy, tone) in flights.items():
            held = max(0.0, 1 - 1.05 * t) * 7
            for x, y in pieces[seat]:
                if abs(x - seat[0]) + abs(y - seat[1]) > held:
                    continue
                nx, ny = round(x + vx * t**0.7), round(y + vy * t**0.7 + 44 * t * t)
                if 0 <= nx < W and 0 <= ny < FEET[1]:
                    out.putpixel((nx, ny), (*ramp[tone], 255))
        reel.append(out)
    return reel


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
