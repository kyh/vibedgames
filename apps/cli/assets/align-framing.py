#!/usr/bin/env python3
"""Framing alignment and crop-zoom for the review gates.

Tier-1 (`diagnose-render`) compares frame-aligned silhouette masks, but the
shared camera (`vg asset render-threejs`) leaves a fixed margin while references
usually fill their frame — so a correct model false-fails on framing alone.
This tool measures the subject bbox of BOTH images (plain-background product
shots), then crops the render so the subject fills its frame the way the
reference fills its own. The camera is untouched: this is evidence alignment,
not a re-render. Crop math is recorded in a JSON sidecar so the next agent can
audit it.

    vg asset align-framing align --reference ref/door.jpg \
        --render runs/structural/front.png --out runs/structural/front-aligned.png

Also the crop-zoom tool the authoring step needs (recessed heads, part
adjacency — detail the full frame hides):

    vg asset align-framing crop --image ref/barrel.jpg \
        --box 0.25,0.02,0.75,0.30 --zoom 3 --out ref-zones/top-head.png

    vg asset align-framing --selftest

Standard library only: PNG and baseline JPEG are read by the vendored
rebuild-object pipeline's own decoders, and its foreground masker measures the
subject, so alignment agrees with the tier-1 gate by construction.
"""

from __future__ import annotations

import argparse
import json
import struct
import sys
import tempfile
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "rebuild-object" / "forge" / "stage1_intake"))
from extract_pbr_evidence import build_foreground_mask, load_image  # noqa: E402

Pixels = list[tuple[int, int, int, int]]


def png_path(value: str) -> Path:
    """An --out path: the writer encodes PNG only, so another extension is refused up front."""
    if Path(value).suffix.lower() != ".png":
        raise argparse.ArgumentTypeError(f"{value}: --out must end in .png")
    return Path(value)


class Image:
    """An RGBA raster: just enough of an image type for crop, resize and save."""

    def __init__(self, width: int, height: int, pixels: Pixels, has_alpha: bool) -> None:
        self.width = width
        self.height = height
        self.pixels = pixels
        self.has_alpha = has_alpha

    @property
    def size(self) -> tuple[int, int]:
        return self.width, self.height

    @classmethod
    def open(cls, path: Path) -> Image:
        try:
            width, height, pixels, _warnings = load_image(Path(path))
        except ValueError as error:
            raise SystemExit(
                f"{path}: {error}. Re-save it as an 8-bit RGBA PNG (not indexed, 16-bit or interlaced)."
            ) from error
        return cls(width, height, pixels, any(p[3] < 255 for p in pixels))

    @classmethod
    def new(cls, size: tuple[int, int], rgb: tuple[int, int, int]) -> Image:
        return cls(size[0], size[1], [(*rgb, 255)] * (size[0] * size[1]), False)

    def fill_rect(self, box: tuple[int, int, int, int], rgb: tuple[int, int, int]) -> None:
        x0, y0, x1, y1 = box
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.pixels[y * self.width + x] = (*rgb, 255)

    def crop(self, box: tuple[int, int, int, int]) -> Image:
        left, top, right, bottom = box
        width, height = max(1, right - left), max(1, bottom - top)
        transparent = (0, 0, 0, 0)
        out: Pixels = []
        for y in range(top, top + height):
            for x in range(left, left + width):
                inside = 0 <= x < self.width and 0 <= y < self.height
                out.append(self.pixels[y * self.width + x] if inside else transparent)
        return Image(width, height, out, self.has_alpha)

    def resize(self, size: tuple[int, int], nearest: bool = False) -> Image:
        width, height = size
        sx, sy = self.width / width, self.height / height
        out: Pixels = []
        for y in range(height):
            fy = (y + 0.5) * sy - 0.5
            for x in range(width):
                fx = (x + 0.5) * sx - 0.5
                out.append(self._nearest(fx, fy) if nearest else self._bilinear(fx, fy))
        return Image(width, height, out, self.has_alpha)

    def _at(self, x: int, y: int) -> tuple[int, int, int, int]:
        x = min(self.width - 1, max(0, x))
        y = min(self.height - 1, max(0, y))
        return self.pixels[y * self.width + x]

    def _nearest(self, fx: float, fy: float) -> tuple[int, int, int, int]:
        return self._at(round(fx), round(fy))

    def _bilinear(self, fx: float, fy: float) -> tuple[int, int, int, int]:
        x0, y0 = int(fx // 1), int(fy // 1)
        tx, ty = fx - x0, fy - y0
        a, b = self._at(x0, y0), self._at(x0 + 1, y0)
        c, d = self._at(x0, y0 + 1), self._at(x0 + 1, y0 + 1)
        return tuple(
            round((a[i] * (1 - tx) + b[i] * tx) * (1 - ty) + (c[i] * (1 - tx) + d[i] * tx) * ty)
            for i in range(4)
        )

    def save(self, path: Path) -> None:
        channels = 4 if self.has_alpha else 3
        stride = self.width * channels
        raw = bytearray()
        for y in range(self.height):
            raw.append(0)
            row = self.pixels[y * self.width : (y + 1) * self.width]
            for pixel in row:
                raw.extend(pixel[:channels])
        assert len(raw) == self.height * (stride + 1)

        def chunk(kind: bytes, payload: bytes) -> bytes:
            crc = zlib.crc32(payload, zlib.crc32(kind)) & 0xFFFFFFFF
            return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", crc)

        color_type = 6 if self.has_alpha else 2
        ihdr = struct.pack(">IIBBBBB", self.width, self.height, 8, color_type, 0, 0, 0)
        Path(path).write_bytes(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", ihdr)
            + chunk(b"IDAT", zlib.compress(bytes(raw), 6))
            + chunk(b"IEND", b"")
        )


def subject_bbox(img: Image, threshold: int) -> tuple[int, int, int, int]:
    """Bbox of the subject, by the tier-1 gate's own masker, else a border-median fallback."""
    w, h = img.size
    mask, _diag, _warn = build_foreground_mask(w, h, img.pixels)
    xs = [i % w for i, v in enumerate(mask) if v]
    ys = [i // w for i, v in enumerate(mask) if v]
    if xs:
        return min(xs), min(ys), max(xs), max(ys)

    border = []
    for x in range(0, w, max(1, w // 64)):
        border.append(img.pixels[x][:3])
        border.append(img.pixels[(h - 1) * w + x][:3])
    for y in range(0, h, max(1, h // 64)):
        border.append(img.pixels[y * w][:3])
        border.append(img.pixels[y * w + w - 1][:3])
    border.sort()
    bg = border[len(border) // 2]

    x0, y0, x1, y1 = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b, _a = img.pixels[y * w + x]
            if abs(r - bg[0]) + abs(g - bg[1]) + abs(b - bg[2]) > threshold:
                x0, x1 = min(x0, x), max(x1, x)
                y0, y1 = min(y0, y), max(y1, y)
    if x1 < 0:
        raise SystemExit("no foreground found — is the background non-uniform?")
    return x0, y0, x1, y1


def parse_bbox(spec: str, size: tuple[int, int]) -> tuple[int, int, int, int]:
    v = [float(x) for x in spec.split(",")]
    if all(0 <= x <= 1 for x in v):
        v = [v[0] * size[0], v[1] * size[1], v[2] * size[0], v[3] * size[1]]
    return round(v[0]), round(v[1]), round(v[2]), round(v[3])


def sane(bbox: tuple[int, int, int, int], size: tuple[int, int]) -> bool:
    # A subject bbox spanning ~the whole frame means the mask ate the
    # background (soft JPEG gradients defeat both maskers).
    w, h = size
    return (bbox[2] - bbox[0]) < 0.98 * w or (bbox[3] - bbox[1]) < 0.98 * h


def cmd_align(args: argparse.Namespace) -> int:
    ref = Image.open(args.reference)
    ren = Image.open(args.render)

    if args.ref_bbox:
        rx0, ry0, rx1, ry1 = parse_bbox(args.ref_bbox, ref.size)
    else:
        rx0, ry0, rx1, ry1 = subject_bbox(ref, args.bg_threshold)
        if not sane((rx0, ry0, rx1, ry1), ref.size):
            raise SystemExit(
                "reference mask spans the whole frame — the background gradient defeated "
                "both maskers. Eyeball the subject bounds (crop-zoom helps) and pass "
                "--ref-bbox x0,y0,x1,y1 (px or 0-1 fractions); it is recorded in the sidecar."
            )
    if args.render_bbox:
        nx0, ny0, nx1, ny1 = parse_bbox(args.render_bbox, ren.size)
    else:
        nx0, ny0, nx1, ny1 = subject_bbox(ren, args.bg_threshold)

    ref_w, ref_h = ref.size
    # How the reference's subject sits in its own frame.
    fill = (ry1 - ry0 + 1) / ref_h
    cx_frac = ((rx0 + rx1) / 2) / ref_w
    cy_frac = ((ry0 + ry1) / 2) / ref_h

    # Cut a square-ish window around the render's subject reproducing that fill
    # and centring, clamped to the canvas.
    subj_h = ny1 - ny0 + 1
    side = subj_h / fill
    cx = (nx0 + nx1) / 2
    cy = (ny0 + ny1) / 2
    left = max(0, round(cx - cx_frac * side))
    top = max(0, round(cy - cy_frac * side))
    right = min(ren.size[0], round(left + side))
    bottom = min(ren.size[1], round(top + side))

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    ren.crop((left, top, right, bottom)).resize(ref.size).save(out)

    sidecar = {
        "reference": str(args.reference),
        "refBboxSource": "override" if args.ref_bbox else "measured",
        "render": str(args.render),
        "referenceSubjectBbox": [rx0, ry0, rx1, ry1],
        "renderSubjectBbox": [nx0, ny0, nx1, ny1],
        "referenceHeightFill": round(fill, 4),
        "cropBox": [left, top, right, bottom],
        "resizedTo": list(ref.size),
    }
    Path(str(out) + ".json").write_text(json.dumps(sidecar, indent=2) + "\n")
    print(f"aligned -> {out} (fill {fill:.3f}, crop {left},{top}..{right},{bottom}); math in {out}.json")
    return 0


def cmd_crop(args: argparse.Namespace) -> int:
    img = Image.open(args.image)
    w, h = img.size
    fx0, fy0, fx1, fy1 = (float(v) for v in args.box.split(","))
    box = (round(fx0 * w), round(fy0 * h), round(fx1 * w), round(fy1 * h))
    crop = img.crop(box)
    if args.zoom > 1:
        crop = crop.resize((crop.width * args.zoom, crop.height * args.zoom), nearest=True)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    crop.save(out)
    print(f"crop {box} zoom x{args.zoom} -> {out}")
    return 0


def selftest() -> int:
    ref = Image.new((200, 200), (230, 230, 230))
    ref.fill_rect((40, 20, 160, 180), (120, 80, 40))  # fill 0.805
    ren = Image.new((200, 200), (184, 184, 184))
    ren.fill_rect((70, 60, 130, 140), (120, 80, 40))  # small, margined

    with tempfile.TemporaryDirectory() as td:
        rp, np_, op = Path(td, "ref.png"), Path(td, "ren.png"), Path(td, "out.png")
        ref.save(rp)
        ren.save(np_)
        ns = argparse.Namespace(
            reference=rp, render=np_, out=op, bg_threshold=30, ref_bbox=None, render_bbox=None,
        )
        cmd_align(ns)
        sidecar = json.loads(Path(str(op) + ".json").read_text())
        assert sidecar["referenceHeightFill"] > 0.79, sidecar
        aligned = Image.open(op)
        assert aligned.size == ref.size, aligned.size
        bx0, by0, bx1, by1 = subject_bbox(aligned, 30)
        new_fill = (by1 - by0 + 1) / aligned.size[1]
        assert abs(new_fill - sidecar["referenceHeightFill"]) < 0.06, (new_fill, sidecar)

        cp = Path(td, "crop.png")
        cmd_crop(argparse.Namespace(image=rp, box="0.2,0.1,0.8,0.9", zoom=2, out=cp))
        assert Image.open(cp).size == (240, 320)
    print("selftest ok")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--selftest", action="store_true")
    sub = ap.add_subparsers(dest="cmd")

    al = sub.add_parser("align", help="crop a render to the reference's framing")
    al.add_argument("--reference", required=True, type=Path)
    al.add_argument("--render", required=True, type=Path)
    al.add_argument("--out", required=True, type=png_path)
    al.add_argument("--bg-threshold", type=int, default=30)
    al.add_argument("--ref-bbox", help="override reference subject bbox: x0,y0,x1,y1 (px or 0-1 fractions)")
    al.add_argument("--render-bbox", help="override render subject bbox (same format)")

    cr = sub.add_parser("crop", help="crop-zoom a region (fractions of width/height)")
    cr.add_argument("--image", required=True, type=Path)
    cr.add_argument("--box", required=True, help="x0,y0,x1,y1 as 0-1 fractions")
    cr.add_argument("--zoom", type=int, default=2)
    cr.add_argument("--out", required=True, type=png_path)

    args = ap.parse_args()
    if args.selftest:
        return selftest()
    if args.cmd == "align":
        return cmd_align(args)
    if args.cmd == "crop":
        return cmd_crop(args)
    ap.error("pass a subcommand or --selftest")
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
