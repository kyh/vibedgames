import {
  failUsage,
  getFlag,
  getString,
  main,
  parseArgs,
  parseFrame,
  probeSheet,
  resolveTargets,
  writeJsonFile,
} from "@repo/asset-tools";

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["list", "show-empty"],
      values: ["frame", "json"],
    });

    const [target = ""] = args.positionals;

    if (target === "") {
      failUsage("A PNG file or folder path is required.");
    }

    const frameSpec = getString(args, "frame") ?? "";

    if (frameSpec === "") {
      failUsage("--frame is required, e.g. --frame 32x32");
    }

    const frame = parseFrame(frameSpec);
    const showEmpty = getFlag(args, "show-empty");

    const results = resolveTargets(target).map((sheet) => probeSheet(sheet, frame, showEmpty));

    for (const result of results) {
      console.log(
        `${result.path}  grid=${result.grid.columns}x${result.grid.rows}` +
          `  non_empty=${result.non_empty.length}  empty=${result.empty_count}`,
      );

      if (getFlag(args, "list")) {
        console.log(`  non_empty=[${result.non_empty.map(([c, r]) => `(${c}, ${r})`).join(", ")}]`);
      }

      if (showEmpty) {
        console.log(`  empty=[${(result.empty ?? []).map(([c, r]) => `(${c}, ${r})`).join(", ")}]`);
      }
    }

    const json = getString(args, "json") ?? "";

    if (json !== "") {
      writeJsonFile(json, results);
    }
  });
};
