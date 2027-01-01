import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { z } from "zod";

import { runRecipe } from "../index.ts";
import { findTools } from "../tools.ts";

const FAKE_VG = `
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
const [, , group, tool, ...args] = process.argv;
if (args.includes("--fail")) { console.error("bad input: --fail"); process.exit(2); }
mkdirSync("out", { recursive: true });
writeFileSync("out/listing.txt", readdirSync(".").sort().join(","));
writeFileSync("out/args.txt", [group, tool, ...args].join(" "));
console.log("ok " + tool);
process.exit(0);
`;

const setup = () => {
  const dir = mkdtempSync(path.join(tmpdir(), "vg-tool-test-"));
  const vg = path.join(dir, "vg.mjs");
  writeFileSync(vg, FAKE_VG);
  const input = path.join(dir, "hero.png");
  writeFileSync(input, "png");

  return { dir, input, tools: { ...findTools(), vg } };
};

describe("tool recipe", () => {
  test("runs vg asset <tool> beside its inputs and returns what it wrote, flattened", async () => {
    const { dir, input, tools } = setup();
    const out = path.join(dir, "result");

    const ran = await runRecipe("tool", {
      files: { input_urls: [input] },
      out,
      params: {
        args: ["hero.png", "--out", "out"],
        input_names: ["hero.png"],
        tool: "inspect-image",
      },
      tools,
    });

    assert.deepEqual(
      ran.outputs.map((o) => o.name),
      ["out__args.txt", "out__listing.txt"],
    );
    assert.equal(
      readFileSync(path.join(out, "out__args.txt"), "utf-8"),
      "asset inspect-image hero.png --out out",
    );
    assert.equal(readFileSync(path.join(out, "out__listing.txt"), "utf-8"), "hero.png,out");
    assert.deepEqual(ran.result, {
      files: [
        { name: "out__args.txt", path: "out/args.txt" },
        { name: "out__listing.txt", path: "out/listing.txt" },
      ],
      inputs: ["hero.png"],
      stderr: z.object({ stderr: z.string() }).parse(ran.result).stderr,
      stdout: "ok inspect-image\n",
    });
  });

  test("names unnamed inputs input-N with their extension", async () => {
    const { dir, input, tools } = setup();
    const out = path.join(dir, "result");

    await runRecipe("tool", {
      files: { input_urls: [input, input] },
      out,
      params: { args: [], tool: "inspect-image" },
      tools,
    });

    assert.equal(
      readFileSync(path.join(out, "out__listing.txt"), "utf-8"),
      "input-1.png,input-2.png,out",
    );
  });

  test("a failing tool is a recipe error carrying what it printed", async () => {
    const { tools } = setup();

    await assert.rejects(
      runRecipe("tool", {
        files: { input_urls: [] },
        params: { args: ["--fail"], tool: "inspect-image" },
        tools,
      }),
      (error: Error) =>
        error.name === "RecipeError" &&
        error.message.startsWith("vg asset inspect-image failed:\n") &&
        error.message.includes("bad input: --fail"),
    );
  });

  test("refuses an input name that is not a plain file name", async () => {
    const { input, tools } = setup();

    await assert.rejects(
      runRecipe("tool", {
        files: { input_urls: [input] },
        params: { args: [], input_names: ["../x.png"], tool: "inspect-image" },
        tools,
      }),
      /input_names\.0/u,
    );
  });

  test("needs the vg CLI", async () => {
    const { tools } = setup();

    await assert.rejects(
      runRecipe("tool", {
        files: { input_urls: [] },
        params: { args: [], tool: "inspect-image" },
        tools: { ...tools, vg: undefined },
      }),
      /the vg CLI is not installed here/u,
    );
  });
});
