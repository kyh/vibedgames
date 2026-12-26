"""The pixel canvas, palette and atlas writer the sheet tools share."""

import json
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

"""Each accent from its darkest to its light."""
ROSE = ((0xB1, 0x1F, 0xA5), (0xFF, 0x3E, 0x9F), (0xFF, 0x7E, 0xA2), (0xFF, 0xC4, 0xD6))
EMBER = ((0xC8, 0x33, 0x1F), (0xFF, 0x7A, 0x2B), (0xFF, 0xA5, 0x3A), (0xFF, 0xD9, 0x66))
ICE = ((0x2F, 0x6F, 0xC0), (0x57, 0xBF, 0xFF), (0x8F, 0xDC, 0xFF), (0xD2, 0xF3, 0xFF))
VENOM = ((0x2F, 0x8F, 0x4A), (0x5F, 0xC9, 0x3A), (0x7E, 0xE1, 0x3A), (0xD9, 0xFF, 0x9C))
VIOLET = ((0x5A, 0x2F, 0xB0), (0xA2, 0x59, 0xFF), (0xC7, 0x9B, 0xFF), (0xEA, 0xD6, 0xFF))

W, H = 320, 200
FEET = (160, 170)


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
    reel = [silhouette(image, ramp[3]), silhouette(image, ramp[1])]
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
