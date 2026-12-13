import { existsSync } from "node:fs";

import {
  collectSizes,
  defaultRoot,
  fail,
  getString,
  main,
  parseArgs,
  sizesToCsv,
  writeJsonFile,
  writeTextFile,
} from "@repo/asset-tools";

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      values: ["csv", "json", "root"],
    });

    const root = defaultRoot(getString(args, "root"));

    if (!existsSync(root)) {
      fail(`Root not found: ${root}`);
    }

    const rows = collectSizes(root);

    for (const row of rows) {
      console.log(`${row.width}x${row.height}\t${row.path}`);
    }

    const csv = getString(args, "csv") ?? "";

    if (csv !== "") {
      writeTextFile(csv, sizesToCsv(rows));
    }

    const json = getString(args, "json") ?? "";

    if (json !== "") {
      writeJsonFile(json, rows);
    }
  });
};
