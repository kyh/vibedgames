import {
  defaultRoot,
  fail,
  failUsage,
  getFlag,
  getString,
  inspectImage,
  main,
  parseArgs,
  parseFrame,
  resolveTargets,
  toPythonJson,
} from "@repo/asset-tools";
import type { ImageReport, SheetReport } from "@repo/asset-tools";

const spans = (columns: readonly number[]) => {
  const runs: [number, number][] = [];

  for (const column of columns) {
    const last = runs.at(-1);

    if (last !== undefined && column === last[1] + 1) {
      last[1] = column;
    } else {
      runs.push([column, column]);
    }
  }

  return runs.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(",");
};

const rowLines = (sheet: SheetReport) =>
  Array.from({ length: sheet.rows }, (_, row) => {
    const columns = sheet.occupied.flatMap(([column, r]) => (r === row ? [column] : []));

    return `  row ${row}: ${columns.length === 0 ? "empty" : `columns ${spans(columns)}`}`;
  });

const sheetLines = (sheet: SheetReport) => [
  `  grid ${sheet.columns}x${sheet.rows} of ${sheet.frameWidth}x${sheet.frameHeight}:` +
    ` ${sheet.occupied.length} cells with art, ${sheet.empty.length} empty`,
  ...rowLines(sheet),
  `  [${sheet.verdict.toUpperCase()}]`,
  ...sheet.checks.map(
    (check) =>
      `    ${check.severity === "warn" ? "!" : "?"} ${check.check}:` +
      ` frames [${check.frames.join(", ")}] — ${check.detail}`,
  ),
];

const linesOf = ({ height, path, sheet, width }: ImageReport) => [
  `${width}x${height}\t${path}`,
  ...(sheet === undefined ? [] : sheetLines(sheet)),
];

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["json", "strict"],
      values: ["frame"],
    });

    const targets = args.positionals.length === 0 ? [defaultRoot()] : args.positionals;
    const frameSpec = getString(args, "frame");
    const frame = frameSpec === undefined ? null : parseFrame(frameSpec);
    const paths = targets.flatMap((target) => resolveTargets(target));

    if (paths.length === 0) {
      fail(`No PNG files found in ${targets.join(", ")}`);
    }

    const reports = paths.map((path) => inspectImage(path, frame));
    const strict = getFlag(args, "strict");

    if (strict && reports.every(({ sheet }) => sheet === undefined)) {
      failUsage("--strict checks frames: pass --frame WxH, e.g. --frame 64x64");
    }

    console.log(
      getFlag(args, "json") ? toPythonJson(reports) : reports.flatMap(linesOf).join("\n"),
    );

    if (strict && reports.some(({ sheet }) => sheet?.verdict === "warn")) {
      process.exit(1);
    }
  });
};
