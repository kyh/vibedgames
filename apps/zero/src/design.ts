import { existsSync, readFileSync } from "node:fs";

import { path } from "./node-path.ts";
import type { AgentState, Blackboard } from "./state.ts";

const MILESTONE = /^#{2,4} (?<name>M\d+)\b.*$/gmu;

const FIRST_PROMPT = `Use the \`game-design-doc\` skill to write this game's design document, in \`.vgzero/spec.md\`. Open the skill and its template before anything else, and follow its steps, with the \`game-playbook\` skill for how games are built here. Then the studio builds the document's milestones in order, and whoever builds one opens the skills on its Skills line. So the document decides how good this game can get, and nothing is built until it is here.

Nobody can answer questions, so decide what the skill would ask, and put the defaults under Open questions. Don't simulate what the first milestone will show by being played.`;

const NEW_GAME = `Unless the brief asks for something else, choose a real-time 3D world: a character, creature or machine that the player controls and keeps looking at, a place with depth and light worth stopping for, and something in it that acts back. Players judge the picture first, and that leaves the most room for it.`;

const NAME = `Name the game after the idea you chose, never after an inspiration's title. Write the name to \`.vgzero/slug\` as one line: two or three short words in lowercase letters, digits and hyphens, such as \`tide-lantern\`. It becomes \`<slug>.vibedgames.com\`, so check that address first: 404 means it is free. If vibedgames.json already has a slug, write that one.`;

const EXISTING = `There is a game here already. Read its code and play it first. The document says what the game does today, and its milestones are what it needs next. Keep its identity and its engine.`;

/** The first thread of every game: the one that writes its design document. */
export const designThread = ({
  existingProject,
  named,
}: Pick<AgentState, "existingProject" | "named">) => ({
  goal: [FIRST_PROMPT, existingProject ? EXISTING : NEW_GAME, named ? "" : NAME]
    .filter((part) => part !== "")
    .join("\n\n"),
  role: "designer" as const,
  title: "Game design document",
});

/** What keeps the studio from building by the design document, or null. `skills` are the installed ones. */
export const designProblem = (bb: Blackboard, skills: readonly string[]) => {
  const file = path.join(bb.dir, "spec.md");
  const text = existsSync(file) ? readFileSync(file, "utf-8") : "";

  if (text.trim() === "") {
    return "There is no design document in .vgzero/spec.md.";
  }

  const starts = [...text.matchAll(MILESTONE)];

  if (starts.length < 2) {
    return "spec.md needs its milestones, each under a heading such as `### M1: …`, as the game-design-doc skill's template has them.";
  }

  const incomplete = starts.flatMap((start, at) => {
    const body = text.slice(start.index, starts[at + 1]?.index);
    const [, after = ""] = body.split("Skills:");
    const named = [...after.matchAll(/`(?<skill>[\w-]+)`/gu)].map((found) => found.groups?.skill);

    return body.includes("Proof:") && named.some((name) => skills.includes(name ?? ""))
      ? []
      : [start.groups?.name ?? ""];
  });

  return incomplete.length === 0
    ? null
    : `These milestones in spec.md lack a **Skills:** line with skills that are installed, or a **Proof:** line: ${incomplete.join(", ")}. Whoever builds them works by those lines.`;
};
