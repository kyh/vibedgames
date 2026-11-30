// @ts-check
import {
  Bitmap,
  DEFAULT_SNAP_CONFIG,
  fail,
  failUsage,
  getInt,
  main,
  parseArgs,
  snapSheet,
} from "@repo/asset-tools";

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      values: ["cols", "k-colors", "rows", "seed"],
    });

    const [input = "", output = ""] = args.positionals;

    if (input === "" || output === "") {
      failUsage("Usage: vg asset pixel-snapper-sheet input.png output.png --cols N --rows N");
    }

    const cols = getInt(args, "cols", 0);
    const rows = getInt(args, "rows", 0);

    if (cols <= 0 || rows <= 0) {
      fail("--cols and --rows must be positive integers");
    }

    const kColors = getInt(args, "k-colors", 256);

    if (kColors <= 0) {
      fail("--k-colors must be a positive integer");
    }

    const { image, info } = snapSheet(Bitmap.fromFile(input), cols, rows, {
      ...DEFAULT_SNAP_CONFIG,
      kColors,
      kSeed: getInt(args, "seed", 42),
    });

    image.toFile(output);

    const [fw, fh] = info.targetFrameDims;
    const [ow, oh] = info.outputDims;
    console.log(`Snapped sheet ${input} -> ${output}`);
    console.log(
      `  input: ${info.inputDims[0]}x${info.inputDims[1]}` +
        ` (${cols}x${rows} of ${info.inputFrameDims[0]}x${info.inputFrameDims[1]})`,
    );
    console.log(`  target frame: ${fw}x${fh} (shared pitch across all frames)`);
    console.log(`  output: ${ow}x${oh}`);
  });
};
