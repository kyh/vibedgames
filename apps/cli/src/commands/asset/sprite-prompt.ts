// @ts-check
import {
  fail,
  failUsage,
  getDirection,
  getFlag,
  getInt,
  getString,
  main,
  parseArgs,
  renderAnchorPrompt,
  renderPoseBoardPrompt,
  resolvePoseBoardPreset,
  totalCells,
  withStyle,
} from "@repo/asset-tools";

const STYLE_CHOICES = ["lobit-v1", "high-fidelity-v1", "preserve-reference-v1"];

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["guide-image"],
      values: [
        "action",
        "anchor-context",
        "chroma",
        "direction",
        "frame-prompt-style",
        "frames",
        "game-view",
        "pose-board",
        "role",
        "style",
      ],
    });

    const styleOf = () => {
      const style = getString(args, "style");

      if (style !== undefined && !STYLE_CHOICES.includes(style)) {
        failUsage(
          `argument --style: invalid choice: '${style}' (choose from ${STYLE_CHOICES.map((c) => `'${c}'`).join(", ")})`,
        );
      }

      return style ?? null;
    };

    const anchor = () => {
      const direction = getString(args, "direction") ?? "";

      if (direction === "") {
        failUsage("--direction is required (n,s,e,w,ne,nw,se,sw)");
      }

      const prompt = renderAnchorPrompt(getDirection(direction), {
        anchorContext: getString(args, "anchor-context") ?? null,
        anchorRole: getString(args, "role") ?? "character",
        chroma: getString(args, "chroma") ?? "#00FF00",
        gameView: getString(args, "game-view") ?? "platformer",
        guideImage: getFlag(args, "guide-image"),
      });

      console.log(withStyle(prompt, styleOf()));
    };

    const poseBoard = () => {
      const action = getString(args, "action") ?? "";
      const direction = getString(args, "direction") ?? "";

      if (action === "") {
        failUsage("--action is required (e.g. attack, idle, walk)");
      }

      if (direction === "") {
        failUsage("--direction is required (n,s,e,w,ne,nw,se,sw)");
      }

      const framePromptStyle = getString(args, "frame-prompt-style") ?? "specific";

      if (framePromptStyle !== "specific" && framePromptStyle !== "loose") {
        failUsage(
          `argument --frame-prompt-style: invalid choice: '${framePromptStyle}' (choose from 'specific', 'loose')`,
        );
      }

      const board = resolvePoseBoardPreset(getString(args, "pose-board") ?? "standard");
      const frames = getInt(args, "frames", 0);

      if (frames <= 0) {
        fail("--frames must be a positive integer");
      }

      if (frames > totalCells(board)) {
        fail(
          `--frames ${frames} exceeds the ${board.id} board's ${totalCells(board)} cells; ` +
            "use fewer frames or a larger --pose-board",
        );
      }

      const prompt = renderPoseBoardPrompt(
        action.trim().toLowerCase(),
        getDirection(direction),
        frames,
        {
          chroma: getString(args, "chroma") ?? "#00FF00",
          framePromptStyle,
          guideImage: getFlag(args, "guide-image"),
          poseBoard: board,
        },
      );

      console.log(withStyle(prompt, styleOf()));
    };

    const mode = new Map([
      ["anchor", anchor],
      ["pose-board", poseBoard],
    ]).get(args.positionals[0] ?? "");

    if (mode === undefined) {
      failUsage("Usage: vg asset sprite-prompt <anchor|pose-board> ...");
    }

    mode?.();
  });
};
