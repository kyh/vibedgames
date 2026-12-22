import type { FileMode, GitObject, Signature, TreeFile } from "./git-objects.ts";
import { buildTrees, commitObject, gitObject, packBuilder, packEntry } from "./git-objects.ts";
import type { GitRemote } from "./git-push.ts";
import { pushPack, remoteRef } from "./git-push.ts";

const MAX_PACK_BYTES = 63 * 1024 * 1024;

const BRANCH = "refs/heads/main";

const STAGING = "refs/heads/vibedgames-staging";

export interface SourceFile {
  bytes: Uint8Array<ArrayBuffer>;
  mode?: FileMode;
  path: string;
}

export interface CommitSourceOptions {
  author: Signature;
  /** The ids of every object the commit `head` reaches, so the push sends only new ones. */
  existingObjects: (head: string) => Promise<ReadonlySet<string>>;
  /** Calls `add` once per file of the new tree, in any order. */
  files: (add: (file: SourceFile) => Promise<void>) => Promise<void>;
  maxPackBytes?: number;
  message: string;
  remote: GitRemote;
}

/**
 * Commits exactly `files` on top of the remote's `main` and pushes it, sending
 * only the objects the remote lacks. A source too big for one push goes up in
 * parts through a staging branch, deleted once `main` moves, so `main` only
 * ever gains the one complete commit. Returns the new commit's id.
 */
export const commitSource = async ({
  author,
  existingObjects,
  files,
  maxPackBytes = MAX_PACK_BYTES,
  message,
  remote,
}: CommitSourceOptions) => {
  const parent = await remoteRef(remote, BRANCH);
  const existing = parent === null ? new Set<string>() : await existingObjects(parent);
  const sent = new Set<string>();
  const pack = packBuilder();
  const tree: TreeFile[] = [];
  let staged: string | null | undefined;

  const add = async (object: GitObject) => {
    if (existing.has(object.hash) || sent.has(object.hash)) {
      return;
    }

    sent.add(object.hash);
    pack.add(await packEntry(object));
  };

  const stage = async () => {
    staged ??= await remoteRef(remote, STAGING);
    const { root, trees } = await buildTrees(tree);

    for (const object of trees) {
      // oxlint-disable-next-line no-await-in-loop -- objects join the pack in order
      await add(object);
    }

    const commit = await commitObject({
      author,
      message: `${message} (part)`,
      parent: staged,
      tree: root,
    });

    await add(commit);
    await pushPack(remote, { from: staged, pack: pack.finish(), ref: STAGING, to: commit.hash });
    staged = commit.hash;
  };

  await files(async (file) => {
    const blob = await gitObject("blob", file.bytes);
    tree.push({ hash: blob.hash, mode: file.mode ?? "100644", path: file.path });

    if (existing.has(blob.hash) || sent.has(blob.hash)) {
      return;
    }

    const entry = await packEntry(blob);

    if (pack.entryBytes > 0 && pack.entryBytes + entry.byteLength > maxPackBytes) {
      tree.pop();
      await stage();
      tree.push({ hash: blob.hash, mode: file.mode ?? "100644", path: file.path });
    }

    sent.add(blob.hash);
    pack.add(entry);
  });

  const { root, trees } = await buildTrees(tree);

  for (const object of trees) {
    // oxlint-disable-next-line no-await-in-loop -- objects join the pack in order
    await add(object);
  }

  const commit = await commitObject({ author, message, parent, tree: root });
  await add(commit);
  await pushPack(remote, {
    from: parent,
    pack: pack.finish(),
    ref: BRANCH,
    to: commit.hash,
  });

  if (staged !== undefined && staged !== null) {
    await pushPack(remote, { from: staged, pack: [], ref: STAGING, to: null }).catch(() => null);
  }

  return { commit: commit.hash, parent, tree: root };
};
