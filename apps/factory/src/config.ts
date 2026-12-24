import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { path } from "./node-path.ts";

import { migrateLegacyLayout } from "./state.ts";

const isVibedgamesRepo = (dir: string) =>
  existsSync(path.resolve(dir, "pnpm-workspace.yaml")) &&
  existsSync(path.resolve(dir, "apps/factory"));

/**
 * Find the Vibedgames monorepo root, or null when running installed (from
 * npm) / outside a checkout.
 */
export const findRepoRoot = (start: string = process.cwd()) => {
  let dir = start;

  for (let i = 0; i < 25; i += 1) {
    if (isVibedgamesRepo(dir)) {
      return dir;
    }

    const parent = path.dirname(dir);

    if (parent === dir) {
      break;
    }

    dir = parent;
  }

  const fromSource = path.resolve(import.meta.dirname, "../../..");

  return isVibedgamesRepo(fromSource) ? fromSource : null;
};

/** Where a game named `slug` lives when the operator chose no folder. */
export const defaultWorkspace = (slug: string) => {
  const repoRoot = findRepoRoot();

  return repoRoot !== null && repoRoot !== ""
    ? path.resolve(repoRoot, "apps/factory/.workspaces", slug)
    : path.resolve(homedir(), "vibedgames", slug);
};

const shellQuote = (text: string) =>
  process.platform === "win32" ? `"${text}"` : `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** The command that runs `verb` on a game, with the folder when its name alone doesn't find it. */
export const commandFor = (verb: string, slug: string, workspace: string) =>
  workspace === defaultWorkspace(slug)
    ? `vgf ${verb} ${slug}`
    : `vgf ${verb} ${slug} --dir ${shellQuote(workspace)}`;

/** Human label for where a new game would land ("~/vibedgames/<slug>"). */
export const defaultWorkspaceLabel = () => {
  const repoRoot = findRepoRoot();

  return repoRoot !== null && repoRoot !== ""
    ? "apps/factory/.workspaces/<slug>"
    : "~/vibedgames/<slug>";
};

const SLUG_RE = /^[a-z0-9][a-z0-9-]*[a-z0-9]$/u;

/**
 * Validate + normalize a slug before it's ever used to build a filesystem
 * path. Rejecting anything outside [a-z0-9-] keeps `..`/path segments from
 * resolving `.vgfactory` outside the workspaces dir. Returns null when invalid.
 */
export const normalizeSlug = (raw: string) => {
  const slug = raw.trim().toLowerCase();

  return SLUG_RE.test(slug) ? slug : null;
};

/** The slug closest to `raw`, or null when nothing in it can be one. */
export const slugify = (raw: string) => {
  let s = raw
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "");

  if (s.length > 28) {
    s = s.slice(0, 28);
    const cut = s.lastIndexOf("-");

    if (cut > 8) {
      s = s.slice(0, cut);
    }

    s = s.replace(/-+$/u, "");
  }

  return normalizeSlug(s);
};

/**
 * Resolve a game's project directory from its slug and an optional --dir /
 * folder override, migrating any pre-rename `.studio/` layout before anything
 * inspects the blackboard.
 *
 * Without an override, games live in gitignored .workspaces inside the repo
 * during development and in a visible ~/vibedgames/<slug> for installed users —
 * stable regardless of cwd, so start/stop/status/approve always agree.
 */
export const resolveWorkspace = (slug: string, override?: string) => {
  const workspace =
    override !== undefined && override !== ""
      ? path.resolve(process.cwd(), override)
      : defaultWorkspace(slug);

  migrateLegacyLayout(workspace);

  return workspace;
};

/** Default per-role agentic turn ceiling. Keeps any single step bounded. */
export const DEFAULT_MAX_TURNS = 40;

/**
 * Default idle watchdog: kill a specialist that emits no output for this long.
 * Generous on purpose — a single `vg generate` poll can stay silent for ~30
 * min — so it only ever catches a genuinely wedged session.
 */
export const DEFAULT_IDLE_MINUTES = 45;

/**
 * Default absolute ceiling on a single specialist session. A backstop for a
 * session that streams forever without finishing; generous enough not to cut
 * off legitimate long art/build work.
 */
export const DEFAULT_SESSION_MINUTES = 120;
