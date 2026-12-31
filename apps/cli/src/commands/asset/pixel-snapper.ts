// @ts-check
import {
  Bitmap,
  collapseWarning,
  DEFAULT_SNAP_CONFIG,
  fail,
  failUsage,
  getFlag,
  getInt,
  getString,
  main,
  parseArgs,
  snapImage,
  snapSheet,
  snapWarning,
} from "@repo/asset-tools";

const IMAGE_COLORS = 16;
const SHEET_COLORS = 256;

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["strict"],
      values: ["cols", "k-colors", "rows", "seed"],
    });

    const usage =
      "Usage: vg asset pixel-snapper input.png output.png [--cols N --rows N] [--k-colors N] [--seed N]";

    const [input = "", output = ""] = args.positionals;

    if (input === "" || output === "") {
      failUsage(usage);
    }

    const isSheet = getString(args, "cols") !== undefined || getString(args, "rows") !== undefined;

    const cols = getInt(args, "cols", 0);
    const rows = getInt(args, "rows", 0);

    if (isSheet && (cols <= 0 || rows <= 0)) {
      failUsage("--cols and --rows go together, each a positive integer");
    }

    const kColors = getInt(args, "k-colors", isSheet ? SHEET_COLORS : IMAGE_COLORS);

    if (kColors <= 0) {
      fail("--k-colors must be a positive integer");
    }

    const config = { ...DEFAULT_SNAP_CONFIG, kColors, kSeed: getInt(args, "seed", 42) };

    const snapSheetCells = () => {
      const { image, info } = snapSheet(Bitmap.fromFile(input), cols, rows, config);
      const [frameWidth, frameHeight] = info.inputFrameDims;
      const [width, height] = info.targetFrameDims;
      image.toFile(output);
      console.log(
        `Snapped ${input} -> ${output} (${image.width}x${image.height}, ${cols}x${rows} frames of ${width}x${height})`,
      );

      return collapseWarning({ height: frameHeight, width: frameWidth }, { height, width });
    };

    const snapWhole = () => {
      const snapped = snapImage(input, config);
      snapped.toFile(output);
      console.log(`Snapped ${input} -> ${output} (${snapped.width}x${snapped.height})`);

      return snapWarning(Bitmap.fromFile(input), snapped, config);
    };

    const warning = isSheet ? snapSheetCells() : snapWhole();

    if (warning !== null) {
      console.error(`[pixel_snapper] warning: ${warning}`);

      if (getFlag(args, "strict")) {
        process.exit(1);
      }
    }
  });
};
