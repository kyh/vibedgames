import { existsSync } from "node:fs";

import {
  fail,
  failUsage,
  getFlag,
  getInt,
  getNumber,
  getString,
  main,
  parseArgs,
  parseColor,
  sliceSpritesheet,
  toPythonJson,
} from "@repo/asset-tools";
import type { RGB } from "@repo/asset-tools";

const parsePatch = (board: string | undefined, frames: string | undefined) => {
  if (board === undefined || frames === undefined) {
    if (board !== frames) {
      failUsage("--patch board.png and --patch-frames 4,6 go together");
    }

    return null;
  }

  if (!existsSync(board)) {
    fail(`patch board not found: ${board}`);
  }

  const numbers = frames.split(",").map(Number);

  if (!numbers.every((frame) => Number.isInteger(frame) && frame > 0)) {
    fail(`--patch-frames takes frame numbers, comma-separated (got '${frames}')`);
  }

  return { board, frames: numbers };
};

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["json", "no-pixel-snap", "no-qc", "recover"],
      values: [
        "action",
        "char-fill",
        "character",
        "chroma",
        "cols",
        "frames",
        "leg-color",
        "out-dir",
        "patch",
        "patch-frames",
        "rows",
        "snap-k-colors",
      ],
    });

    const readOptions = () => {
      const [board = ""] = args.positionals;

      if (board === "") {
        failUsage("a pose board PNG is required");
      }

      if (!existsSync(board)) {
        fail(`board not found: ${board}`);
      }

      const action = getString(args, "action") ?? "";

      if (action === "") {
        failUsage("--action is required");
      }

      const outDir = getString(args, "out-dir") ?? "";

      if (outDir === "") {
        failUsage("--out-dir is required");
      }

      const rows = getInt(args, "rows", 0);
      const cols = getInt(args, "cols", 0);

      if (rows <= 0 || cols <= 0) {
        fail("--rows and --cols must be positive integers");
      }

      const charFill = getNumber(args, "char-fill", 0.5);

      if (!(charFill > 0 && charFill <= 1)) {
        fail("--char-fill must be in (0, 1]");
      }

      const snapKColors = getInt(args, "snap-k-colors", 16);

      if (snapKColors <= 0) {
        fail("--snap-k-colors must be a positive integer");
      }

      const requested = getString(args, "frames");

      if (requested !== undefined && getInt(args, "frames", 0) <= 0) {
        fail("--frames must be a positive integer");
      }

      const frames = requested === undefined ? undefined : getInt(args, "frames", 0);

      return { action, board, charFill, cols, frames, outDir, rows, snapKColors };
    };

    const [chromaR, chromaG, chromaB] = parseColor(getString(args, "chroma") ?? "#00FF00");

    const readLegColor = () => {
      const color = getString(args, "leg-color");

      if (color === undefined) {
        return null;
      }

      const [r, g, b] = parseColor(color);

      return [r, g, b] satisfies RGB;
    };

    const result = sliceSpritesheet({
      ...readOptions(),
      character: getString(args, "character"),
      chroma: [chromaR, chromaG, chromaB],
      legColor: readLegColor() ?? undefined,
      patch: parsePatch(getString(args, "patch"), getString(args, "patch-frames")) ?? undefined,
      pixelSnap: !getFlag(args, "no-pixel-snap"),
      qc: !getFlag(args, "no-qc"),
      recover: getFlag(args, "recover"),
      warn: (message) => {
        process.stderr.write(`[slice-spritesheet] warning: ${message}\n`);
      },
    });

    const { action, character, fps, frames, gif, qc, spritesheet } = result;

    if (getFlag(args, "json")) {
      const summary = {
        action,
        character,
        fps,
        frames,
        gif,
        path: "image",
        pixelSnap: result.pixelSnap,
        qc: qc ? qc.verdict : "skipped",
        runtimeFrames: result.runtimeFrames,
        slicing: result.slicing,
        spritesheet,
      };

      console.log(toPythonJson(qc ? { ...summary, qcChecks: qc.checks } : summary));

      return;
    }

    const lines = [
      `\n=== ${action} (image): ${frames} frames @ ${fps}fps ===`,
      `  sheet: ${spritesheet}`,
      `  gif: ${gif}`,
    ];

    if (character) {
      const drawn = Math.round((character.drawnSize ?? 1) * 100);

      const note = character.created
        ? "created: later actions take its size and palette"
        : `matched: this board drew the character at ${drawn}% of its size`;

      lines.push(`  character: ${character.file} (${note})`);
    }

    if (qc) {
      lines.push(`  qc: [${qc.verdict.toUpperCase()}]`);

      for (const check of qc.checks) {
        lines.push(
          `      ${check.severity === "warn" ? "!" : "?"} ${check.check}: ` +
            `frames [${check.frames.join(", ")}] — ${check.detail}`,
        );
      }
    }

    console.log(lines.join("\n"));
  });
};
