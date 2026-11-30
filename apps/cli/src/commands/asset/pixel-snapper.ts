// @ts-check
import {
  Bitmap,
  DEFAULT_SNAP_CONFIG,
  fail,
  failUsage,
  getFlag,
  getInt,
  main,
  parseArgs,
  snapImage,
  snapWarning,
} from "@repo/asset-tools";

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["strict"],
      values: ["k-colors", "seed"],
    });

    const usage = "Usage: vg asset pixel-snapper input.png output.png [--k-colors N] [--seed N]";
    const [input = "", output = ""] = args.positionals;

    if (input === "" || output === "") {
      failUsage(usage);
    }

    const kColors = getInt(args, "k-colors", 16);

    if (kColors <= 0) {
      fail("--k-colors must be a positive integer");
    }

    const config = { ...DEFAULT_SNAP_CONFIG, kColors, kSeed: getInt(args, "seed", 42) };
    const snapped = snapImage(input, config);
    snapped.toFile(output);
    console.log(`Snapped ${input} -> ${output} (${snapped.width}x${snapped.height})`);

    const warning = snapWarning(Bitmap.fromFile(input), snapped, config);

    if (warning !== null && warning !== "") {
      console.error(`[pixel_snapper] warning: ${warning}`);

      if (getFlag(args, "strict")) {
        process.exit(1);
      }
    }
  });
};
