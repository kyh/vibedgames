import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, test } from "node:test";

import { z } from "zod";

import { runRecipe } from "../index.ts";
import { findTools } from "../tools.ts";

const FAKE_VG = `
import { mkdirSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const url = args.find((arg) => arg.startsWith("http://127.0.0.1:"));
const page = await fetch(url).then((res) => res.text());
mkdirSync("out", { recursive: true });
writeFileSync("out/args.txt", args.map((arg) => (arg === url ? "<served>" : arg)).join(" "));
writeFileSync("out/page.txt", page);
writeFileSync("out/query.txt", new URL(url).search);
writeFileSync("out/decide.txt", process.env.VG_PLAYTEST_DECIDE_URL ?? "");
console.log("report");
process.exit(Number(args.find((arg) => arg.startsWith("--exit="))?.slice(7) ?? 0));
`;

const setup = (layout: "root" | "nested" = "root") => {
  const dir = mkdtempSync(path.join(tmpdir(), "vg-game-test-"));
  const vg = path.join(dir, "vg.mjs");
  writeFileSync(vg, FAKE_VG);
  const build = path.join(dir, "build");
  const site = layout === "root" ? build : path.join(build, "dist");
  mkdirSync(site, { recursive: true });
  writeFileSync(path.join(site, "index.html"), "<canvas></canvas>");
  const archive = path.join(dir, "game.tar");
  execFileSync("tar", ["-czf", archive, "-C", build, "."]);

  return { archive, dir, tools: { ...findTools(), vg } };
};

const read = (out: string, name: string) => readFileSync(path.join(out, name), "utf-8");

describe("playtest-run and check recipes", () => {
  test("serve the build and run the command against it, returning the report and what it wrote", async () => {
    const { archive, dir, tools } = setup();
    const out = path.join(dir, "result");

    const ran = await runRecipe("playtest-run", {
      files: { archive_url: archive },
      out,
      params: { args: ["--ticks", "5"] },
      tools,
    });

    assert.equal(read(out, "out__args.txt"), "playtest run --url <served> --ticks 5");
    assert.equal(read(out, "out__page.txt"), "<canvas></canvas>");
    assert.equal(read(out, "out__query.txt"), "?test=1");
    assert.equal(
      read(out, "out__decide.txt"),
      "http://decide.vibedgames.internal/api/playtest/decide",
    );

    assert.deepEqual(
      { ...z.looseObject({}).parse(ran.result), stderr: "" },
      {
        code: 0,
        files: [
          { name: "out__args.txt", path: "out/args.txt" },
          { name: "out__decide.txt", path: "out/decide.txt" },
          { name: "out__page.txt", path: "out/page.txt" },
          { name: "out__query.txt", path: "out/query.txt" },
        ],
        passed: true,
        stderr: "",
        stdout: "report\n",
      },
    );
  });

  test("canvas takes the build as its target; others take --url; site picks the folder", async () => {
    const { archive, dir, tools } = setup("nested");
    const canvas = path.join(dir, "canvas");
    const scripted = path.join(dir, "scripted");

    await runRecipe("check", {
      files: { archive_url: archive },
      out: canvas,
      params: { args: ["--json"], check: "canvas", site: "dist" },
      tools,
    });

    await runRecipe("check", {
      files: { archive_url: archive },
      out: scripted,
      params: { args: [], check: "scripted-playtest", site: "dist" },
      tools,
    });

    assert.equal(read(canvas, "out__args.txt"), "check canvas <served> --json");
    assert.equal(read(scripted, "out__args.txt"), "check scripted-playtest --url <served>");
  });

  test("a failed check is a result; a run that could not happen is an error", async () => {
    const { archive, tools } = setup();

    const failed = await runRecipe("check", {
      files: { archive_url: archive },
      params: { args: ["--exit=1"], check: "canvas" },
      tools,
    });

    assert.equal(z.object({ passed: z.boolean() }).parse(failed.result).passed, false);

    await assert.rejects(
      runRecipe("check", {
        files: { archive_url: archive },
        params: { args: ["--exit=2"], check: "canvas" },
        tools,
      }),
      (error: Error) =>
        error.name === "RecipeError" && error.message.startsWith("vg check canvas failed:\n"),
    );
  });

  test("refuses another target and a build without index.html", async () => {
    const { archive, tools } = setup("nested");

    await assert.rejects(
      runRecipe("playtest-run", {
        files: { archive_url: archive },
        params: { args: ["--url=https://example.com"] },
        tools,
      }),
      /--url=https:\/\/example\.com cannot be used here/u,
    );

    await assert.rejects(
      runRecipe("playtest-run", { files: { archive_url: archive }, params: {}, tools }),
      /No index\.html at \. in archive_url/u,
    );

    await assert.rejects(
      runRecipe("playtest-run", {
        files: { archive_url: archive },
        params: { site: "../dist" },
        tools,
      }),
      /site/u,
    );
  });
});
