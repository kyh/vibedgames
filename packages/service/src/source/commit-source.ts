import type { FileMode, GitObject, Signature, TreeFile } from "./git-objects.ts";
import { buildTrees, commitObject, gitObject, packEntry, packfile } from "./git-objects.ts";
import type { GitRemote } from "./git-push.ts";
import { pushPack, remoteRef } from "./git-push.ts";

const MAX_PACK_BYTES = 63 * 1024 * 1024;

const BRANCH = "refs/heads/main";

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
 * only the objects the remote lacks. Returns the new commit's id.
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
  const entries: Uint8Array[] = [];
  const tree: TreeFile[] = [];
  let packBytes = 0;

  const send = async (object: GitObject) => {
    if (existing.has(object.hash) || sent.has(object.hash)) {
      return;
    }

    sent.add(object.hash);
    const entry = await packEntry(object);
    packBytes += entry.byteLength;

    if (packBytes > maxPackBytes) {
      throw new Error(
        `The source changed by more than ${Math.floor(maxPackBytes / 1024 / 1024)} MB compressed in one deploy; keep large generated files out of it.`,
      );
    }

    entries.push(entry);
  };

  await files(async (file) => {
    const blob = await gitObject("blob", file.bytes);
    tree.push({ hash: blob.hash, mode: file.mode ?? "100644", path: file.path });
    await send(blob);
  });

  const { root, trees } = await buildTrees(tree);

  for (const object of trees) {
    // oxlint-disable-next-line no-await-in-loop -- the running pack size must be checked object by object
    await send(object);
  }

  const commit = await commitObject({ author, message, parent, tree: root });
  await send(commit);
  await pushPack(remote, {
    from: parent,
    pack: await packfile(entries),
    ref: BRANCH,
    to: commit.hash,
  });

  return { commit: commit.hash, parent, tree: root };
};
