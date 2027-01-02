import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { z } from "zod";

import type { SourceFile } from "./commit-source.ts";
import { commitSource } from "./commit-source.ts";

const encoder = new TextEncoder();

const file = (filePath: string, text: string) =>
  ({
    bytes: new Uint8Array(encoder.encode(text)),
    path: filePath,
  }) satisfies SourceFile;

const author = { email: "deploy@vibedgames.com", name: "Vibedgames", time: 1_700_000_000 };

const git = (dir: string, ...args: string[]) =>
  execFileSync("git", ["-C", dir, ...args], { encoding: "utf-8" }).trim();

const root = mkdtempSync(path.join(tmpdir(), "vg-git-"));
const bare = path.join(root, "game.git");
let url = "";

const server = createServer((req, res) => {
  const requestUrl = new URL(req.url ?? "/", "http://localhost");

  if (req.headers.authorization !== "Bearer secret") {
    res.writeHead(401).end();

    return;
  }

  const cgi = spawn("env", [
    `CONTENT_TYPE=${req.headers["content-type"] ?? ""}`,
    "GIT_HTTP_EXPORT_ALL=1",
    `GIT_PROJECT_ROOT=${root}`,
    `PATH_INFO=${requestUrl.pathname}`,
    `QUERY_STRING=${requestUrl.search.slice(1)}`,
    "REMOTE_USER=vibedgames",
    `REQUEST_METHOD=${req.method ?? "GET"}`,
    "git",
    "http-backend",
  ]);

  req.pipe(cgi.stdin);

  const chunks: Buffer[] = [];

  cgi.stdout.on("data", (chunk: Buffer) => {
    chunks.push(chunk);
  });
  cgi.on("close", () => {
    const output = Buffer.concat(chunks);
    const split = output.indexOf("\r\n\r\n");
    const head = output.subarray(0, split).toString("utf-8");

    const headers = Object.fromEntries(
      head.split("\r\n").map((line) => {
        const at = line.indexOf(":");

        return [line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()];
      }),
    );

    const status = Math.trunc(Number(headers.status ?? "200"));

    delete headers.status;
    res.writeHead(status, headers).end(output.subarray(split + 4));
  });
});

const existingObjects = async (head: string) =>
  await Promise.resolve(
    new Set(
      git(bare, "rev-list", "--objects", head)
        .split("\n")
        .map((line) => line.split(" ")[0] ?? ""),
    ),
  );

const deploy = async (files: SourceFile[], message: string) =>
  await commitSource({
    author,
    existingObjects,
    files: async (add) => {
      for (const one of files) {
        // oxlint-disable-next-line no-await-in-loop -- one file at a time, as the deploy reads them
        await add(one);
      }
    },
    message,
    remote: { token: "secret", url },
  });

const checkout = (commit: string) => {
  const dir = path.join(root, `checkout-${commit}`);
  execFileSync("git", ["clone", "--quiet", bare, dir]);
  git(dir, "checkout", "--quiet", commit);

  return dir;
};

describe("commitSource", () => {
  before(async () => {
    execFileSync("git", ["init", "--quiet", "--bare", "--initial-branch=main", bare]);
    git(bare, "config", "http.receivepack", "true");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");

    const { port } = z.object({ port: z.number() }).parse(server.address());

    url = `http://127.0.0.1:${port}/game.git`;
  });

  after(() => {
    server.close();
    rmSync(root, { force: true, recursive: true });
  });

  test("pushes a first commit git can read back", async () => {
    const first = await deploy(
      [
        file("index.html", "<p>hi</p>\n"),
        file("src/main.ts", "export const x = 1;\n"),
        file("src/a-b/c.ts", "c\n"),
        file("src/a.ts", "a\n"),
        file("README.md", "# Game\n"),
      ],
      "Deploy space-pong",
    );

    assert.equal(first.parent, null);
    assert.equal(git(bare, "rev-parse", "main"), first.commit);
    git(bare, "fsck", "--strict");

    const dir = checkout(first.commit);
    assert.equal(readFileSync(path.join(dir, "src/main.ts"), "utf-8"), "export const x = 1;\n");
    assert.equal(
      git(dir, "log", "-1", "--format=%s %an <%ae>"),
      "Deploy space-pong Vibedgames <deploy@vibedgames.com>",
    );
    assert.equal(git(dir, "rev-parse", "HEAD^{tree}"), first.tree);
  });

  test("a second deploy commits on top and drops removed files", async () => {
    const head = git(bare, "rev-parse", "main");

    const second = await deploy(
      [
        file("index.html", "<p>hi</p>\n"),
        file("src/main.ts", "export const x = 2;\n"),
        file("README.md", "# Game\n"),
      ],
      "Deploy again",
    );

    assert.equal(second.parent, head);
    git(bare, "fsck", "--strict");
    const dir = checkout(second.commit);
    assert.equal(readFileSync(path.join(dir, "src/main.ts"), "utf-8"), "export const x = 2;\n");
    assert.equal(git(dir, "ls-files"), "README.md\nindex.html\nsrc/main.ts");
    assert.equal(
      git(dir, "diff", "--name-only", `${head}..HEAD`),
      "src/a-b/c.ts\nsrc/a.ts\nsrc/main.ts",
    );
  });

  test("sends a source bigger than one push in parts, adding one commit to main", async () => {
    const head = git(bare, "rev-parse", "main");

    const noise = Array.from({ length: 3 }, (_, i) => ({
      bytes: crypto.getRandomValues(new Uint8Array(4000)),
      path: `noise-${i}.bin`,
    }));

    const big = await commitSource({
      author,
      existingObjects,
      files: async (add) => {
        for (const one of noise) {
          // oxlint-disable-next-line no-await-in-loop -- one file at a time, as the deploy reads them
          await add(one);
        }
      },
      maxPackBytes: 5000,
      message: "Deploy big",
      remote: { token: "secret", url },
    });

    git(bare, "fsck", "--strict");
    assert.equal(git(bare, "rev-parse", "main"), big.commit);
    assert.equal(git(bare, "rev-list", "--count", `${head}..main`), "1");
    assert.equal(git(bare, "branch", "--list", "vibedgames-staging"), "");

    const dir = checkout(big.commit);
    assert.equal(git(dir, "ls-files"), "noise-0.bin\nnoise-1.bin\nnoise-2.bin");
    assert.deepEqual(new Uint8Array(readFileSync(path.join(dir, "noise-2.bin"))), noise[2]?.bytes);
  });

  test("refuses a push whose token the remote rejects", async () => {
    await assert.rejects(
      commitSource({
        author,
        existingObjects,
        files: async (add) => {
          await add(file("a.txt", "a"));
        },
        message: "nope",
        remote: { token: "wrong", url },
      }),
      /401/u,
    );
  });
});
