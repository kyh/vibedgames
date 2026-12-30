// @ts-check
import {
  canPaintLegs,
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
  renderRepairPrompt,
  resolvePoseBoardPreset,
  totalCells,
  withStyle,
} from "@repo/asset-tools";

const STYLE_CHOICES = ["lobit-v1", "high-fidelity-v1", "preserve-reference-v1"];

export const run = (argv: readonly string[]) => {
  main(() => {
    const args = parseArgs([...argv], {
      booleans: ["guide-image", "paint-legs"],
      values: [
        "action",
        "anchor-context",
        "chroma",
        "direction",
        "frame",
        "frame-prompt-style",
        "frames",
        "game-view",
        "pose-board",
        "role",
        "style",
        "wrong",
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

    const readBoard = () => {
      const action = (getString(args, "action") ?? "").trim().toLowerCase();

      if (action === "") {
        failUsage("--action is required (e.g. attack, idle, walk)");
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

      return { action, board, chroma: getString(args, "chroma") ?? "#00FF00", frames };
    };

    const readDirection = () => {
      const direction = getString(args, "direction") ?? "";

      if (direction === "") {
        failUsage("--direction is required (n,s,e,w,ne,nw,se,sw)");
      }

      return getDirection(direction);
    };

    const readPaintLegs = (action: string, direction: ReturnType<typeof getDirection>) => {
      const paintLegs = getFlag(args, "paint-legs");

      if (paintLegs && !canPaintLegs(action, direction)) {
        fail("--paint-legs is for a walk or run seen from the side, not facing n or s");
      }

      return paintLegs;
    };

    const poseBoard = () => {
      const { action, board, chroma, frames } = readBoard();
      const direction = readDirection();
      const framePromptStyle = getString(args, "frame-prompt-style") ?? "specific";

      if (framePromptStyle !== "specific" && framePromptStyle !== "loose") {
        failUsage(
          `argument --frame-prompt-style: invalid choice: '${framePromptStyle}' (choose from 'specific', 'loose')`,
        );
      }

      const prompt = renderPoseBoardPrompt(action, direction, frames, {
        chroma,
        framePromptStyle,
        guideImage: getFlag(args, "guide-image"),
        paintLegs: readPaintLegs(action, direction),
        poseBoard: board,
      });

      console.log(withStyle(prompt, styleOf()));
    };

    const repair = () => {
      const { action, board, chroma, frames } = readBoard();
      const direction = readDirection();
      const frame = getInt(args, "frame", 0);
      const wrong = (getString(args, "wrong") ?? "").trim();

      if (frame < 1 || frame > frames) {
        fail(`--frame must be the bad frame's number, 1 to ${frames}`);
      }

      if (wrong === "") {
        failUsage("--wrong is required: say what is wrong in that frame, in a sentence");
      }

      console.log(
        renderRepairPrompt(
          action,
          direction,
          frames,
          { frame, wrong },
          {
            chroma,
            paintLegs: readPaintLegs(action, direction),
            poseBoard: board,
          },
        ),
      );
    };

    const mode = new Map([
      ["anchor", anchor],
      ["pose-board", poseBoard],
      ["repair", repair],
    ]).get(args.positionals[0] ?? "");

    if (mode === undefined) {
      failUsage("Usage: vg asset sprite-prompt <anchor|pose-board|repair> ...");
    }

    mode?.();
  });
};
