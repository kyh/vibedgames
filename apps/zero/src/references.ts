import { existsSync, readdirSync, statSync } from "node:fs";

import { path } from "./node-path.ts";
import type { Blackboard } from "./state.ts";

const FEWEST = 6;

/**
 * What is missing from the screenshots of shipped games the critics compare this one with, or
 * null.
 */
export const referencesProblem = (bb: Blackboard) => {
  const dir = path.join(bb.dir, "refs");

  const pictures = (existsSync(dir) ? readdirSync(dir) : []).filter(
    (name) => /\.(?:png|jpe?g|webp)$/iu.test(name) && statSync(path.join(dir, name)).size > 0,
  );

  if (pictures.length < FEWEST) {
    return `.vgzero/refs/ has ${pictures.length} screenshots of shipped games, and the critics need at least ${FEWEST}, from three games or more. Save them in that folder, whatever your goal called it.`;
  }

  return existsSync(path.join(dir, "SOURCES.md"))
    ? null
    : ".vgzero/refs/SOURCES.md is missing: list each screenshot's game, URL and what it is the bar for.";
};
