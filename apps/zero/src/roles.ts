import { existsSync, readFileSync } from "node:fs";

import type { RoleName } from "./agents.ts";
import { headCommit } from "./git.ts";
import { asJsonObject, asString, parseJson } from "./json.ts";
import { readDirective } from "./state.ts";
import type { AgentState, Blackboard, Phase } from "./state.ts";
import { libraryDir } from "./steam-library.ts";

export { ROLES } from "./agents.ts";

export type { RoleName } from "./agents.ts";

const FALLBACK_ASSIGNMENT: NextAssignment = {
  role: "engineer",
  task: "next.json was missing or invalid — pick the highest-priority unfinished item from .vgzero/backlog.json and implement it.",
};

const readNext: (bb: Blackboard) => NextAssignment = (bb) => {
  try {
    const parsed = asJsonObject(parseJson(readFileSync(bb.next, "utf-8")));

    if (parsed) {
      const { role } = parsed;

      if (
        role === "creative" ||
        role === "visual" ||
        role === "designer" ||
        role === "engineer" ||
        role === "artist" ||
        role === "qa"
      ) {
        return { role, task: asString(parsed.task) ?? "", type: asString(parsed.type) };
      }
    }
  } catch {
    return FALLBACK_ASSIGNMENT;
  }

  return FALLBACK_ASSIGNMENT;
};

/** Which subagent runs a given phase. `work` is routed dynamically. */
export const roleForPhase: (phase: Phase, bb: Blackboard) => RoleName = (phase, bb) => {
  switch (phase) {
    case "concept": {
      return "creative";
    }

    case "visual": {
      return "visual";
    }

    case "spec": {
      return "designer";
    }

    case "scaffold":
    case "build": {
      return "engineer";
    }

    case "assets": {
      return "artist";
    }

    case "playtest": {
      return "qa";
    }

    case "ship": {
      return "shipper";
    }

    case "plan": {
      return "director";
    }

    case "work": {
      return readNext(bb).role;
    }

    default: {
      throw new Error(`unhandled phase: ${String(phase)}`);
    }
  }
};

interface NextAssignment {
  role: RoleName;
  type?: string;
  task: string;
}

const brief = (bb: Blackboard) =>
  existsSync(bb.context)
    ? "First read ./.vgzero/context.md for the operator's brief / reference, and honor it. "
    : "";

/** Points a task at the game that inspires this one, if there is one. */
export const inspiration = (state: AgentState) =>
  state.inspiration === null
    ? ""
    : `INSPIRATION: "${state.inspiration.name}", picked from the operator's Steam wishlist. Its pitch, tags, screenshots and full trailers are in ${libraryDir(state.inspiration.appid)}. Start at game.md there. Follow the Inspiration section of the charter.\n\n`;

const seedOf = (state: AgentState) => {
  if (state.idea !== "") {
    return state.idea;
  }

  return state.inspiration === null
    ? "none given, so find the idea in the material provided"
    : `a new game inspired by "${state.inspiration.name}"`;
};

const designSeed = (state: AgentState) =>
  state.idea === ""
    ? "the direction chosen in ./.vgzero/concept.md"
    : `this seed idea: "${state.idea}"`;

const naming = (state: AgentState) =>
  state.named
    ? ` Its slug is "${state.slug}".`
    : " The game has no name yet. Name it, and write that name to ./.vgzero/slug per your role instructions.";

const phaseTask: (phase: Phase, state: AgentState, bb: Blackboard) => string = (
  phase,
  state,
  bb,
) => {
  const { slug } = state;

  const ctx = brief(bb);

  switch (phase) {
    case "concept": {
      return `${ctx}Develop the creative direction and reference board for this game. Seed: ${seedOf(state)}. Inspect and preserve any existing project.${naming(state)}`;
    }

    case "visual": {
      return `${ctx}Direct the visual production of "${slug}" from the gameplay spec and creative board. Write .vgzero/visual.md.`;
    }

    case "spec": {
      if (state.existingProject) {
        return `${ctx}The game directory ALREADY contains a project — build UPON it, don't start over. Read the existing source (package.json, src/, index.html, any README) to understand what it is and which engine/stack it uses. Then write ./.vgzero/spec.md describing the current game honestly and a concrete plan to finish/evolve it, and record the detected engine as a line exactly like \`engine: phaser\`, \`engine: threejs\`, or \`engine: other\`. Slug is "${slug}". Append a one-line summary to journal.md.`;
      }

      return `${ctx}Design the game from ${designSeed(state)}.\nThe game slug is "${slug}". Produce ./.vgzero/spec.md per your role instructions, then append a one-line summary to journal.md.`;
    }

    case "scaffold": {
      if (state.existingProject) {
        return `${ctx}A project already exists in the current directory — do NOT run \`vg new\` (it would overwrite the existing code). Instead make it deployable: \`npm install\`, ensure \`npm run build\` and \`npm run typecheck\` succeed (add a typecheck script if missing), make sure a \`vibedgames.json\` with {"slug":"${slug}"} exists (\`vg deploy\` needs it), and ensure \`.vgzero/\` is git-ignored (skip if the governing repo's .gitignore already covers it — don't add a redundant per-game one). Fix any build breakage. Append what you did to journal.md.`;
      }

      return `${ctx}Read ./.vgzero/spec.md for the engine choice. The current directory IS the game project root (it already contains the ./.vgzero folder). Scaffold the engine here by running \`vg new ${slug} --engine <phaser|threejs from spec> --here --force\`, then \`npm install\`. Confirm \`npm run build\` works on the fresh template. Append what you did to journal.md.`;
    }

    case "assets": {
      const note = state.existingProject
        ? "The project may already ship art — only generate what's MISSING or what the spec calls for; never delete existing assets."
        : "Produce the priority assets in visual.md for the first playable.";

      return `${ctx}Read ./.vgzero/spec.md and produce the art for "${slug}" per your role instructions. ${note} Record frame sizes and file paths in journal.md.`;
    }

    case "build": {
      const note = state.existingProject
        ? "Build upon the EXISTING code (don't rewrite it from scratch); wire in the generated assets and bring the core loop up to the spec."
        : "Implement movement, the central mechanic, win/lose, and the mandatory craft pass. This is the first playable — make the first 10 seconds feel good.";

      return `${ctx}Read ./.vgzero/spec.md. Get the core gameplay loop for "${slug}" working using the assets the artist generated (check journal.md for paths and frame sizes). ${note} Verify with typecheck + build.`;
    }

    case "playtest": {
      const head = headCommit(bb.root);
      const unchanged = head !== null && head === state.lastPlaytestHead;

      const suiteNote = unchanged
        ? " The build is UNCHANGED since your last completed QA pass (same commit) — do NOT re-run the full committed regression suite; spend the turn on fresh exploratory testing (untested surfaces, edge cases, balance, feel) and only run the specific specs your exploration implicates."
        : "";

      return `Playtest the current build of "${slug}" per your role instructions and record findings in ./.vgzero/playtest.md and backlog.json, and your release verdict in ./.vgzero/verdict.json.${suiteNote}`;
    }

    case "ship": {
      return `Ship "${slug}". Build and \`vg deploy ./dist\`, then record the live URL in journal.md.`;
    }

    case "plan": {
      const release = state.shipped
        ? `The game is live at ${state.deployUrl}.`
        : "The game has NOT been deployed yet (no live release) — favor getting it to a shippable first release.";

      return `Direct iteration ${state.iteration + 1} for "${slug}" like a studio. ${release} Read playtest.md and inspect the current game to gauge what it most needs now, triage ./.vgzero/backlog.json (ship-stoppers/bugs first, then the highest-impact feature / gameplay / balance / content / polish work for the game's current maturity — don't default to polish), and write ./.vgzero/next.json with the single most valuable next assignment.`;
    }

    case "work": {
      const next = readNext(bb);
      const kind = next.type !== undefined && next.type !== "" ? ` [${next.type}]` : "";

      const close = {
        artist: `Generate/update the assets, place them where the game loads them, and record file paths + exact frame sizes. When done, set the item's status to "done" in backlog.json and append a note to journal.md naming the files.`,
        creative:
          "Refresh concept.md and board.json with supporting captures, then mark the assignment done.",
        designer: `Append the design to the "Features & iterations" section of spec.md with crisp acceptance criteria. When done, set the item's status to "done" in backlog.json and append a note to journal.md.`,
        director: "",
        engineer: `If it's a bug, reproduce it and fix the root cause; verify with typecheck + build. When done, set the item's status to "done" in backlog.json and append a 2–3 line note to journal.md.`,
        qa: `Playtest as described, record findings in ./.vgzero/playtest.md, file/triage concrete items in backlog.json, and write your release verdict to ./.vgzero/verdict.json. Do NOT change game code — your output is findings; leave status updates to the director.`,
        shipper: "",
        visual: "Update visual.md and mark the assignment done.",
      } satisfies Record<RoleName, string>;

      return `Current assignment from the director (./.vgzero/next.json)${kind}:\n\n${next.task}\n\nDo exactly this for "${slug}". ${close[next.role]}`;
    }

    default: {
      throw new Error(`unhandled phase: ${String(phase)}`);
    }
  }
};

/** The task ("user" turn) for a phase, grounded in current state. */
export const buildTask = (phase: Phase, state: AgentState, bb: Blackboard) => {
  const directive = readDirective(bb);

  const steer =
    directive !== null && directive !== ""
      ? `OPERATOR DIRECTIVE — the human steering this game said: "${directive}". Honor it above other priorities until it changes.\n\n`
      : "";

  return `${steer}${phase === "ship" ? "" : inspiration(state)}${phaseTask(phase, state, bb)}`;
};
