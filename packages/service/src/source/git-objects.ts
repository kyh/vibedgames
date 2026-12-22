import { createHash } from "node:crypto";

const encoder = new TextEncoder();

export type GitObjectType = "blob" | "commit" | "tree";

const TYPE_CODE: Record<GitObjectType, number> = { blob: 3, commit: 1, tree: 2 };

/** A file's mode in a tree: Git keeps only these two for files. */
export type FileMode = "100644" | "100755";

const TREE_MODE = "40000";

export interface GitObject {
  body: Uint8Array<ArrayBuffer>;
  hash: string;
  type: GitObjectType;
}

export const concatBytes = (parts: readonly Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((acc, part) => acc + part.byteLength, 0));
  let offset = 0;

  for (const part of parts) {
    out.set(part, offset);
    offset += part.byteLength;
  }

  return out;
};

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

const fromHex = (hex: string) =>
  Uint8Array.from({ length: hex.length / 2 }, (_, i) =>
    Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16),
  );

const sha1 = async (bytes: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest("SHA-1", bytes));

/** The object Git stores for `body`, with the id `git hash-object` gives it. */
export const gitObject = async (type: GitObjectType, body: Uint8Array<ArrayBuffer>) => {
  const header = encoder.encode(`${type} ${body.byteLength}\0`);

  return { body, hash: toHex(await sha1(concatBytes([header, body]))), type };
};

export interface TreeFile {
  hash: string;
  mode: FileMode;
  path: string;
}

interface Dir {
  dirs: Map<string, Dir>;
  files: Map<string, { hash: string; mode: FileMode }>;
}

const compareBytes = (a: Uint8Array, b: Uint8Array) => {
  const length = Math.min(a.byteLength, b.byteLength);

  for (let i = 0; i < length; i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);

    if (diff !== 0) {
      return diff;
    }
  }

  return a.byteLength - b.byteLength;
};

const writeDir = async (dir: Dir, out: GitObject[]) => {
  const entries: { hash: string; mode: string; name: string; sortKey: Uint8Array }[] = [];

  for (const [name, file] of dir.files) {
    entries.push({ ...file, name, sortKey: encoder.encode(name) });
  }

  for (const [name, sub] of dir.dirs) {
    // oxlint-disable-next-line no-await-in-loop -- `out` must list each subtree before the tree holding it
    const hash = await writeDir(sub, out);
    entries.push({ hash, mode: TREE_MODE, name, sortKey: encoder.encode(`${name}/`) });
  }

  entries.sort((a, b) => compareBytes(a.sortKey, b.sortKey));

  const body = concatBytes(
    entries.flatMap((entry) => [
      encoder.encode(`${entry.mode} ${entry.name}\0`),
      fromHex(entry.hash),
    ]),
  );

  const tree = await gitObject("tree", body);

  out.push(tree);

  return tree.hash;
};

/**
 * The trees that hold `files`, deepest first, and the root tree's id. A path
 * is split on `/`; the same path twice is refused.
 */
export const buildTrees = async (files: readonly TreeFile[]) => {
  const root: Dir = { dirs: new Map(), files: new Map() };

  for (const file of files) {
    const parts = file.path.split("/");
    const name = parts.pop() ?? "";
    let dir = root;

    for (const part of parts) {
      let next = dir.dirs.get(part);

      if (!next) {
        next = { dirs: new Map(), files: new Map() };
        dir.dirs.set(part, next);
      }

      dir = next;
    }

    if (name === "" || dir.files.has(name) || dir.dirs.has(name)) {
      throw new Error(`"${file.path}" collides with another path.`);
    }

    dir.files.set(name, { hash: file.hash, mode: file.mode });
  }

  for (const file of files) {
    const parts = file.path.split("/");
    let dir = root;

    for (const part of parts.slice(0, -1)) {
      if (dir.files.has(part)) {
        throw new Error(`"${file.path}" collides with another path.`);
      }

      dir = dir.dirs.get(part) ?? dir;
    }
  }

  const trees: GitObject[] = [];
  const rootHash = await writeDir(root, trees);

  return { root: rootHash, trees };
};

export interface Signature {
  email: string;
  name: string;
  /** Seconds since the epoch. */
  time: number;
}

const signature = ({ email, name, time }: Signature) => `${name} <${email}> ${time} +0000`;

/** A commit of `tree` on top of `parent` (none for a first commit). */
export const commitObject = async ({
  author,
  message,
  parent,
  tree,
}: {
  author: Signature;
  message: string;
  parent: string | null;
  tree: string;
}) => {
  const lines = [`tree ${tree}`];

  if (parent !== null) {
    lines.push(`parent ${parent}`);
  }

  lines.push(`author ${signature(author)}`, `committer ${signature(author)}`, "", message);
  const text = lines.join("\n");

  return await gitObject("commit", encoder.encode(text.endsWith("\n") ? text : `${text}\n`));
};

const deflate = async (body: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(
    await new Response(
      new Blob([body]).stream().pipeThrough(new CompressionStream("deflate")),
    ).arrayBuffer(),
  );

const packHeader = (type: GitObjectType, size: number) => {
  const bytes: number[] = [];
  let rest = Math.floor(size / 16);
  let byte = TYPE_CODE[type] * 16 + (size % 16);

  while (rest > 0) {
    bytes.push(byte + 128);
    byte = rest % 128;
    rest = Math.floor(rest / 128);
  }

  bytes.push(byte);

  return new Uint8Array(bytes);
};

/** One object as a pack carries it: header, then its deflated body. */
export const packEntry = async (object: GitObject) =>
  concatBytes([packHeader(object.type, object.body.byteLength), await deflate(object.body)]);

const uint32 = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);

  return bytes;
};

/**
 * Collects pack entries from {@link packEntry} and hands back a version 2
 * packfile as chunks to stream: header, the entries, then the SHA-1 trailer.
 * Nothing is concatenated, so the pack is never held twice.
 */
export const packBuilder = () => {
  let entries: Uint8Array[] = [];
  let entryBytes = 0;

  return {
    add: (entry: Uint8Array) => {
      entries.push(entry);
      entryBytes += entry.byteLength;
    },
    get entryBytes() {
      return entryBytes;
    },
    finish: () => {
      const header = concatBytes([encoder.encode("PACK"), uint32(2), uint32(entries.length)]);
      const hash = createHash("sha1").update(header);

      for (const entry of entries) {
        hash.update(entry);
      }

      const chunks = [header, ...entries, new Uint8Array(hash.digest())];

      entries = [];
      entryBytes = 0;

      return chunks;
    },
  };
};
