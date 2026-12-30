import path from "node:path";

import { Bitmap } from "../image/raster.ts";
import { roundHalfToEven } from "../pymath.ts";
import { loadFrames, median } from "./frames.ts";

/**
 * Put every frame of one action on a shared runtime canvas.
 *
 * The critical property is that all frames get the *same* crop and the *same*
 * scale. Normalising each frame against its own bounding box would centre the
 * character in every cell and cancel the motion — the sprite would appear to
 * skate in place instead of moving.
 *
 * So the crop is the union bbox across the whole clip (preserving relative
 * travel), and the scale comes from the *median* per-frame visible height,
 * which is robust to a jump or lunge inflating the union. The character is
 * aimed at a fraction of the cell rather than filling it, leaving headroom so
 * an attack arc never clips.
 *
 * `pixelArt` keeps a snapped pixel grid intact: the scale is rounded to a
 * whole multiple (or a whole divisor below 1) and resampling is nearest, since
 * any other scale or kernel smears the grid the snapper just recovered.
 */
export const normalizeCanvas = (
  inputDir: string,
  outDir: string,
  options: {
    glob?: string;
    canvas?: { width: number; height: number };
    pad?: number;
    allowUpscale?: boolean;
    targetHeight?: number | null;
    charFill?: number;
    pixelArt?: boolean;
    /** Use this scale instead of aiming the character at `charFill`; it still shrinks to fit. */
    scale?: number | null;
  } = {},
) => {
  const {
    glob = "frame-*.png",
    canvas = { height: 256, width: 256 },
    pad = 6,
    allowUpscale = true,
    targetHeight = null,
    charFill = 0.5,
    pixelArt = false,
    scale: fixedScale = null,
  } = options;

  const frames = loadFrames(inputDir, glob);
  const boxes = frames.map((f) => f.image.getBBox()).filter((b) => b !== null);

  if (boxes.length === 0) {
    throw new Error(`all frames in ${inputDir} are empty`);
  }

  const unionLeft = Math.min(...boxes.map((b) => b.left));
  const unionTop = Math.min(...boxes.map((b) => b.top));
  const unionRight = Math.max(...boxes.map((b) => b.right));
  const unionBottom = Math.max(...boxes.map((b) => b.bottom));
  const unionWidth = unionRight - unionLeft;
  const unionHeight = unionBottom - unionTop;

  const availableWidth = canvas.width - 2 * pad;
  const availableHeight = canvas.height - 2 * pad;

  const charHeight = median(boxes.map((b) => b.bottom - b.top)) || 1;
  const charTarget = targetHeight ?? canvas.height * charFill;
  const scaleChar = charTarget / charHeight;
  const scaleFit = Math.min(availableWidth / unionWidth, availableHeight / unionHeight);
  let scale = Math.min(fixedScale ?? scaleChar, scaleFit);

  if (!allowUpscale) {
    scale = Math.min(scale, 1);
  }

  if (pixelArt && scale !== fixedScale) {
    scale = scale >= 1 ? Math.floor(scale) : 1 / Math.ceil(1 / scale);
  }

  const newWidth = Math.max(1, roundHalfToEven(unionWidth * scale));
  const newHeight = Math.max(1, roundHalfToEven(unionHeight * scale));
  const pasteX = Math.floor((canvas.width - newWidth) / 2);
  const pasteY = canvas.height - pad - newHeight;

  const written: string[] = [];

  for (const frame of frames) {
    const cropped = frame.image
      .crop({ bottom: unionBottom, left: unionLeft, right: unionRight, top: unionTop })
      .resize(newWidth, newHeight, pixelArt ? "nearest" : "lanczos");

    const out = Bitmap.create(canvas.width, canvas.height);
    out.pasteMasked(cropped, pasteX, pasteY, cropped.channel(3));
    const dst = path.join(outDir, path.basename(frame.path));
    out.toFile(dst);
    written.push(dst);
  }

  return { scale, written };
};
