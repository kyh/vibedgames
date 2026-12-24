import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { path } from "./node-path.ts";

import { defaultWorkspace, normalizeSlug, slugify } from "./config.ts";
import { asJsonObject, asString, parseJson } from "./json.ts";
import { appendJournal, blackboard, saveState } from "./state.ts";
import type { AgentState, Blackboard } from "./state.ts";

const MAX_SLUG = 40;
const TIMEOUT_MS = 10_000;

/** What a game goes by until the creative director names it. */
export const provisionalSlug = (dir: string | undefined) => {
  const folder = dir === undefined || dir === "" ? null : slugify(path.basename(path.resolve(dir)));

  return folder ?? `untitled-${randomUUID().slice(0, 6)}`;
};

const readOr = (file: string, fallback: string) =>
  existsSync(file) ? readFileSync(file, "utf-8") : fallback;

const proposedSlug = (bb: Blackboard) => normalizeSlug(readOr(bb.slug, ""));

const deployedSlug = (bb: Blackboard) => {
  try {
    const config = asJsonObject(parseJson(readOr(path.join(bb.root, "vibedgames.json"), "{}")));

    return asString(config?.slug) ?? null;
  } catch {
    return null;
  }
};

const inDefaultHome = (bb: Blackboard, state: AgentState) =>
  bb.root === defaultWorkspace(state.slug);

const isLive = async (url: string) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });

    return response.status !== 404;
  } catch {
    return false;
  }
};

/**
 * Why the creative director's name can't be this game's, or null. A name that is taken would
 * replace another game when it ships, so a live address or an existing workspace refuses it.
 */
export const nameProblem = async (
  bb: Blackboard,
  state: AgentState,
  addressOf = (slug: string) => `https://${slug}.vibedgames.com/`,
) => {
  const slug = proposedSlug(bb);

  if (slug === null || slug.length > MAX_SLUG) {
    return `Expected .vgfactory/slug with the game's name: at most ${MAX_SLUG} lowercase letters, digits and hyphens.`;
  }

  if (slug === deployedSlug(bb)) {
    return null;
  }

  if (inDefaultHome(bb, state) && slug !== state.slug && existsSync(defaultWorkspace(slug))) {
    return `Another game on this computer is named "${slug}". Write a different name to .vgfactory/slug.`;
  }

  return (await isLive(addressOf(slug)))
    ? `${slug}.vibedgames.com is taken. Write a different name to .vgfactory/slug.`
    : null;
};

/** Gives the game its proposed name. A game in the default place moves to a folder of that name. */
export const nameGame = (bb: Blackboard, state: AgentState) => {
  const slug = proposedSlug(bb) ?? state.slug;

  if (inDefaultHome(bb, state) && slug !== state.slug) {
    const root = defaultWorkspace(slug);

    renameSync(bb.root, root);
    Object.assign(bb, blackboard(root));
  }

  state.slug = slug;
  state.named = true;
  saveState(bb, state);
  appendJournal(bb, `named: ${slug}`);
};
