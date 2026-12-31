import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync } from "node:fs";
import { path } from "./node-path.ts";

import { defaultWorkspace, normalizeSlug, slugify } from "./config.ts";
import { asJsonObject, asString, parseJson } from "./json.ts";
import { appendJournal, blackboard, saveState } from "./state.ts";
import type { AgentState, Blackboard } from "./state.ts";

const MAX_SLUG = 40;
const TIMEOUT_MS = 10_000;
const RETRY_WAITS_MS = [2000, 5000, 10_000, 20_000];
const PROVISIONAL = /^untitled-[0-9a-f]{6}$/u;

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

const inUnnamedFolder = (bb: Blackboard, state: AgentState) =>
  PROVISIONAL.test(state.slug) && bb.root === defaultWorkspace(state.slug);

const addressStatus = async (url: string) => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });

    return response.status;
  } catch {
    return null;
  }
};

type Pause = (ms: number) => Promise<boolean>;

const settledStatus = async (url: string, pause: Pause, waits = RETRY_WAITS_MS) => {
  const status = await addressStatus(url);
  const [wait, ...later] = waits;

  if ((status !== null && status < 500) || wait === undefined || !(await pause(wait))) {
    return status;
  }

  return await settledStatus(url, pause, later);
};

/**
 * Why the creative director's name can't be this game's, or null. A name that is taken would
 * replace another game when it ships, so a live address or an existing workspace refuses it, and
 * so does an address that still can't be checked after a few tries. `pause` waits between them,
 * and answers false when there is to be no other try.
 */
export const nameProblem = async (
  bb: Blackboard,
  state: AgentState,
  pause: Pause,
  addressOf = (slug: string) => `https://${slug}.vibedgames.com/`,
) => {
  const slug = proposedSlug(bb);

  if (slug === null || slug.length > MAX_SLUG) {
    return `Expected .vgzero/slug with the game's name: at most ${MAX_SLUG} lowercase letters, digits and hyphens.`;
  }

  if (slug === deployedSlug(bb)) {
    return null;
  }

  if (defaultWorkspace(slug) !== bb.root && existsSync(defaultWorkspace(slug))) {
    return `Another game on this computer is named "${slug}". Write a different name to .vgzero/slug.`;
  }

  const status = await settledStatus(addressOf(slug), pause);

  if (status === 404) {
    return null;
  }

  return status === null || status >= 500
    ? `Could not check that ${slug}.vibedgames.com is free. Keep the name in .vgzero/slug if it is still right.`
    : `${slug}.vibedgames.com is taken. Write a different name to .vgzero/slug.`;
};

/** Gives the game its proposed name. An `untitled-…` folder is renamed to match; one the operator chose stays. */
export const nameGame = (bb: Blackboard, state: AgentState) => {
  const slug = proposedSlug(bb) ?? state.slug;

  if (inUnnamedFolder(bb, state)) {
    const root = defaultWorkspace(slug);

    renameSync(bb.root, root);
    Object.assign(bb, blackboard(root));
  }

  state.slug = slug;
  state.named = true;
  saveState(bb, state);

  if (state.mode === "loop") {
    appendJournal(bb, `named: ${slug}`);
  }
};
