import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";

import { contentTag, copiedPaths } from "./push-images.ts";

test("copiedPaths lists what the build context gives, not what a stage or a flag does", () => {
  const dockerfile = [
    "FROM node AS build",
    "COPY package.json lock.yaml /app/",
    "FROM node",
    "COPY --from=build /app /app",
    "COPY --chown=node dist/server.mjs /app/server.mjs",
    "RUN echo COPY nothing here",
  ].join("\n");

  assert.deepEqual(copiedPaths(dockerfile), ["package.json", "lock.yaml", "dist/server.mjs"]);
});

describe("contentTag", () => {
  let context = "";

  const write = (name: string, text: string) => {
    writeFileSync(path.join(context, name), text);
  };

  beforeEach(() => {
    context = mkdtempSync(path.join(tmpdir(), "push-images-"));
    mkdirSync(path.join(context, "dist"));
    write("tools.Dockerfile", "FROM node\nCOPY dist /app\n");
    write("dist/a.txt", "a");
  });

  afterEach(() => {
    rmSync(context, { force: true, recursive: true });
  });

  test("stays the same until something the image holds changes", () => {
    const before = contentTag(context, "tools");
    write("other.txt", "not copied");
    assert.equal(contentTag(context, "tools"), before);

    write("dist/a.txt", "b");
    assert.notEqual(contentTag(context, "tools"), before);

    write("dist/a.txt", "a");
    assert.equal(contentTag(context, "tools"), before);

    write("dist/b.txt", "");
    assert.notEqual(contentTag(context, "tools"), before);
  });

  test("changes with the Dockerfile", () => {
    const before = contentTag(context, "tools");
    write("tools.Dockerfile", "FROM node:24\nCOPY dist /app\n");
    assert.notEqual(contentTag(context, "tools"), before);
  });
});
