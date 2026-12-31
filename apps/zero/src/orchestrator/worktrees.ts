import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";

import { bestEffort } from "../best-effort.ts";
import { xdgCacheHome } from "../env.ts";
import { runGate, runPackageManager } from "../gate.ts";
import { commitPhase, git, headCommit, insideForeignRepo } from "../git.ts";
import { path } from "../node-path.ts";

const SHARED = ".vgzero";
const LAND_TRIES = 3;

// WARNING: `.vgzero` needs no slash here: .gitignore's `.vgzero/` misses the link in a worktree.
const UNTRACKED = [`/${SHARED}`, "node_modules/", "/dist/"];

/**
 * Where a game's worktrees are. They are outside the game folder, so nothing that watches or
 * builds the game sees them. `key` is the game's own and outlives a rename.
 */
export const worktreesDir = (key: string) =>
  path.join(xdgCacheHome() ?? path.join(homedir(), ".cache"), "vg", "zero", "worktrees", key);

/**
 * Makes the game folder a repository with a first commit, so threads can have worktrees. Answers
 * false when the game is part of a larger repository, where Zero creates no branches.
 */
export const prepareRepo = (root: string) => {
  if (insideForeignRepo(root)) {
    return false;
  }

  commitPhase(root, "zero: the game before this run");

  if (
    headCommit(root) === null &&
    !git(root, ["commit", "-q", "--no-verify", "--allow-empty", "-m", "zero: start"]).ok
  ) {
    return false;
  }

  const common = git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"]);

  if (!common.ok) {
    return false;
  }

  const exclude = path.join(common.out.trim(), "info", "exclude");
  const body = existsSync(exclude) ? readFileSync(exclude, "utf-8") : "";
  const missing = UNTRACKED.filter((pattern) => !body.split("\n").includes(pattern));

  if (missing.length > 0) {
    mkdirSync(path.dirname(exclude), { recursive: true });
    appendFileSync(
      exclude,
      `${body === "" || body.endsWith("\n") ? "" : "\n"}${missing.join("\n")}\n`,
    );
  }

  return true;
};

const linkShared = (root: string, folder: string) => {
  const link = path.join(folder, SHARED);

  bestEffort(() => {
    rmSync(link);
  });
  symlinkSync(path.join(root, SHARED), link, "junction");
};

const LOCKFILES = [
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
  ["bun.lock", "bun"],
] as const;

const readOr = (file: string) => (existsSync(file) ? readFileSync(file, "utf-8") : "");

/** Installs a folder's packages when its manifest or lockfile changed since the last time. */
export const installPackages = async (folder: string) => {
  const manifest = readOr(path.join(folder, "package.json"));

  if (manifest === "") {
    return null;
  }

  const [lockfile, bin] = LOCKFILES.find(([name]) => existsSync(path.join(folder, name))) ?? [
    "package-lock.json",
    "npm",
  ];

  const wanted = () => `${manifest}\n${readOr(path.join(folder, lockfile))}`;
  const stamp = path.join(folder, "node_modules", ".zero-installed");

  if (readOr(stamp) === wanted()) {
    return null;
  }

  const result = await runPackageManager(
    folder,
    bin,
    bin === "npm" ? ["install", "--prefer-offline", "--no-audit", "--no-fund"] : ["install"],
  );

  if (!result.ok) {
    return `${bin} install failed: ${result.tail.trim()}`;
  }

  bestEffort(() => {
    writeFileSync(stamp, wanted());
  });

  return null;
};

const unresolved = (folder: string) =>
  git(folder, ["diff", "--name-only", "--diff-filter=U"])
    .out.split("\n")
    .filter((file) => file !== "");

const isLockfile = (file: string) =>
  file === "package-lock.json" || LOCKFILES.some(([name]) => name === file);

const takeLockfiles = (folder: string, files: readonly string[]) =>
  files.length > 0 &&
  files.every(isLockfile) &&
  git(folder, ["checkout", "--theirs", "--", ...files]).ok &&
  git(folder, ["add", "--", ...files]).ok &&
  git(folder, ["commit", "-q", "--no-verify", "--no-edit"]).ok;

const merge = (folder: string, commit: string) => {
  if (git(folder, ["merge", "-q", "--no-verify", "--no-edit", commit]).ok) {
    return null;
  }

  const conflicts = unresolved(folder);

  if (takeLockfiles(folder, conflicts)) {
    return null;
  }

  git(folder, ["merge", "--abort"]);

  return conflicts.length === 0 ? "unknown files" : conflicts.join(", ");
};

/**
 * Gets a thread's worktree ready for a turn: makes it at `build` the first time, and after that
 * brings in what landed since. Work that conflicts stays as it is until the thread lands.
 */
export const openWorktree = ({
  branch,
  build,
  folder,
  root,
}: {
  branch: string;
  build: string;
  folder: string;
  root: string;
}) => {
  if (existsSync(path.join(folder, ".git"))) {
    if (unresolved(folder).length === 0) {
      commitPhase(folder, `zero: ${branch} work in progress`);
      merge(folder, build);
    }

    linkShared(root, folder);

    return null;
  }

  mkdirSync(path.dirname(folder), { recursive: true });
  git(root, ["worktree", "prune"]);

  const kept = git(root, ["rev-parse", "-q", "--verify", `refs/heads/${branch}`]).ok;

  const made = git(
    root,
    kept
      ? ["worktree", "add", "-q", folder, branch]
      : ["worktree", "add", "-q", "-b", branch, folder, build],
  );

  if (!made.ok) {
    return `could not make a worktree: ${made.out.trim()}`;
  }

  if (kept) {
    merge(folder, build);
  }

  linkShared(root, folder);

  return null;
};

/** Throws away what a thread changed in its copy, as a playtester's is not part of the game. */
export const resetWorktree = (folder: string, build: string) => {
  git(folder, ["reset", "-q", "--hard", build]);
  git(folder, ["clean", "-q", "-fd"]);
};

/** Removes a thread's copy of the game. Its branch stays while it has work that never landed. */
export const removeWorktree = (root: string, folder: string, branch: string) => {
  bestEffort(() => {
    rmSync(path.join(folder, SHARED));
  });
  commitPhase(folder, `zero: ${branch} never landed`);
  git(root, ["worktree", "remove", "--force", folder]);
  git(root, ["branch", "-q", "-d", branch]);
};

/** Points worktrees back at a game folder that moved. */
export const repairWorktrees = (root: string, folders: readonly string[]) => {
  const present = folders.filter((folder) => existsSync(folder));

  if (present.length > 0) {
    git(root, ["worktree", "repair", ...present]);

    for (const folder of present) {
      linkShared(root, folder);
    }
  }
};

type Landing =
  | { kind: "nothing" }
  | { kind: "landed"; commit: string; detail: string }
  | { kind: "conflict"; files: string }
  | { kind: "broken"; detail: string };

/**
 * Brings a thread's work into the game folder. The gate runs on the two merged together, in the
 * worktree, so the game folder only ever gets a build that passed. Only one may land at a time.
 */
export const land: (
  work: { branch: string; folder: string; root: string; title: string },
  tries?: number,
) => Promise<Landing> = async (work, tries = LAND_TRIES) => {
  const { branch, folder, root, title } = work;
  const unfinished = unresolved(folder);

  if (unfinished.length > 0) {
    return { files: unfinished.join(", "), kind: "conflict" };
  }

  commitPhase(folder, `zero: ${title} (${path.basename(folder)})`);

  if (git(folder, ["status", "--porcelain"]).out.trim() !== "") {
    return { detail: "Git could not commit the work in this folder.", kind: "broken" };
  }

  commitPhase(root, "zero: changes made in the game folder");

  const head = headCommit(root) ?? "HEAD";
  const ahead = git(folder, ["rev-list", "--count", `${head}..HEAD`]).out.trim();
  const changed = !git(folder, ["diff", "--quiet", `${head}...HEAD`]).ok;

  if (ahead === "0" || !changed) {
    return { kind: "nothing" };
  }

  const files = merge(folder, head);

  if (files !== null) {
    return { files, kind: "conflict" };
  }

  const installProblem = await installPackages(folder);

  if (installProblem !== null) {
    return { detail: installProblem, kind: "broken" };
  }

  commitPhase(folder, `zero: ${title} (${path.basename(folder)})`);

  const gate = await runGate(folder);

  if (!gate.ok) {
    return { detail: gate.detail, kind: "broken" };
  }

  commitPhase(root, "zero: changes made in the game folder");

  if (!git(root, ["merge", "-q", "--ff-only", branch]).ok) {
    return tries > 1
      ? await land(work, tries - 1)
      : { detail: "The game folder kept changing while this landed.", kind: "broken" };
  }

  return { commit: headCommit(root) ?? "", detail: gate.detail, kind: "landed" };
};
