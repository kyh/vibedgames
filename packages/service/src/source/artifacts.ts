import { z } from "zod";

import type { GitRemote } from "./git-push.ts";

/**
 * The Cloudflare Artifacts namespace that holds one Git repo per game, and the
 * API token that manages it (Artifacts > Edit). `apiBaseUrl` and `gitBaseUrl`
 * exist for a local stand-in, never for another provider.
 */
export interface ArtifactsConfig {
  accountId: string;
  apiBaseUrl?: string;
  apiToken: string;
  gitBaseUrl?: string;
  namespace: string;
}

class ArtifactsError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ArtifactsError";
    this.status = status;
  }
}

const envelope = z.object({
  errors: z.array(z.object({ code: z.number().optional(), message: z.string() })).default([]),
  result: z.unknown(),
  result_info: z.object({ cursor: z.string().nullish() }).nullish(),
  success: z.boolean(),
});

const tokenResult = z.object({ expires_at: z.string(), plaintext: z.string() });

const treeResult = z.object({
  entries: z.array(
    z.object({ hash: z.string(), path: z.string(), size: z.number().optional(), type: z.string() }),
  ),
  tree_hash: z.string(),
  truncated: z.boolean(),
});

const namespaceUrl = (config: ArtifactsConfig) =>
  `${config.apiBaseUrl ?? "https://api.cloudflare.com/client/v4"}/accounts/${config.accountId}/artifacts/namespaces/${config.namespace}`;

const call = async (
  config: ArtifactsConfig,
  route: string,
  init: { body?: unknown; method?: string; query?: Record<string, string | null> } = {},
) => {
  const url = new URL(`${namespaceUrl(config)}${route}`);

  for (const [key, value] of Object.entries(init.query ?? {})) {
    if (value !== null) {
      url.searchParams.set(key, value);
    }
  }

  const headers = new Headers({ Authorization: `Bearer ${config.apiToken}` });

  if (init.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(url, {
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    headers,
    method: init.method ?? "GET",
  });

  const parsed = envelope.safeParse(await res.json().catch(() => null));

  if (!res.ok || !parsed.success || !parsed.data.success) {
    const message = parsed.success
      ? parsed.data.errors.map((error) => error.message).join("; ")
      : res.statusText;

    throw new ArtifactsError(
      `Artifacts ${init.method ?? "GET"} ${route}: ${res.status} ${message}`,
      res.status,
    );
  }

  return parsed.data;
};

/** A game's repo name: its id, which never changes and is never reused. */
export const repoName = (gameId: string) => `game-${gameId}`;

/** The repo's Git remote with a token for it, `write` to push or `read` to fetch. */
export const repoRemote = async (
  config: ArtifactsConfig,
  name: string,
  scope: "read" | "write",
  ttlSeconds = 600,
) => {
  const { result } = await call(config, "/tokens", {
    body: { repo: name, scope, ttl: ttlSeconds },
    method: "POST",
  });

  const token = tokenResult.parse(result);
  const gitBase = config.gitBaseUrl ?? `https://${config.accountId}.artifacts.cloudflare.net/git`;

  return {
    token: token.plaintext,
    url: `${gitBase}/${config.namespace}/${name}.git`,
  } satisfies GitRemote;
};

/** Creates an empty repo; one that already exists is left as it is. */
export const ensureRepo = async (config: ArtifactsConfig, name: string, description: string) => {
  try {
    await call(config, "/repos", {
      body: { default_branch: "main", description, name },
      method: "POST",
    });
  } catch (error) {
    if (!(error instanceof ArtifactsError && error.status === 409)) {
      throw error;
    }
  }
};

/** Deletes a repo; one already gone is fine. */
export const deleteRepo = async (config: ArtifactsConfig, name: string) => {
  try {
    await call(config, `/repos/${name}`, { method: "DELETE" });
  } catch (error) {
    if (!(error instanceof ArtifactsError && error.status === 404)) {
      throw error;
    }
  }
};

/**
 * Copies the files of `commit` in `source` into the empty repo `target` as
 * one new commit with no history, inside Artifacts. Safe to retry.
 */
export const shallowFork = async (
  config: ArtifactsConfig,
  {
    commit,
    message,
    source,
    target,
  }: { commit: string; message: string; source: string; target: string },
) => {
  const { result } = await call(config, `/repos/${target}/shallow-fork`, {
    body: { commit, message, source: { name: source, namespace: config.namespace } },
    method: "POST",
  });

  return z.object({ head: z.string() }).parse(result).head;
};

interface SourceEntry {
  hash: string;
  path: string;
  size: number;
  type: string;
}

/** Every entry under the tree of `ref`, directories included, in Git's order. */
export const listTree = async (config: ArtifactsConfig, name: string, ref: string) => {
  const entries: SourceEntry[] = [];
  let cursor: string | null = null;
  let rootHash = "";

  do {
    // oxlint-disable-next-line no-await-in-loop -- each page names the cursor for the next
    const page = await call(config, `/repos/${name}/tree`, {
      query: { cursor, limit: "1000", recursive: "true", ref },
    });

    const tree = treeResult.parse(page.result);
    rootHash = tree.tree_hash;
    entries.push(...tree.entries.map((entry) => ({ ...entry, size: entry.size ?? 0 })));
    cursor = tree.truncated ? (page.result_info?.cursor ?? null) : null;
  } while (cursor !== null);

  return { entries, tree: rootHash };
};

/** The ids of every object the commit `head` reaches through its tree, and the commit itself. */
export const objectsAt = async (config: ArtifactsConfig, name: string, head: string) => {
  const { entries, tree } = await listTree(config, name, head);

  return new Set([head, tree, ...entries.map((entry) => entry.hash)]);
};

/** One file's bytes at `ref`, as a response to stream on; null when there is no such file. */
export const readFile = async (
  config: ArtifactsConfig,
  name: string,
  ref: string,
  path: string,
) => {
  const url = new URL(`${namespaceUrl(config)}/repos/${name}/file`);
  url.searchParams.set("ref", ref);
  url.searchParams.set("path", path);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${config.apiToken}` } });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    throw new ArtifactsError(`Artifacts GET file: ${res.status}`, res.status);
  }

  return res;
};
