import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defineCommand } from "./cli.ts";
import type { Args } from "./cli.ts";

const defs = {
  dir: { description: "Directory.", type: "string" },
  guarded: { description: "Guarded.", type: "boolean" },
  runner: { default: "claude", description: "Runner.", type: "string" },
  slug: { description: "Slug.", required: false, type: "positional" },
} as const;

const read = async (argv: string[]) => {
  const seen: Args<typeof defs>[] = [];

  await defineCommand({
    args: defs,
    meta: { description: "Test.", name: "test" },
    run: (args) => {
      seen.push(args);
    },
  }).invoke(argv, "");

  const [args] = seen;

  assert.ok(args);

  return args;
};

describe("defineCommand", () => {
  it("reads options, inline options, flags and the positional", async () => {
    const args = await read(["my-game", "--dir", "~/games/x", "--runner=codex", "--guarded"]);

    assert.equal(args.positional("slug"), "my-game");
    assert.equal(args.option("dir"), "~/games/x");
    assert.equal(args.option("runner"), "codex");
    assert.equal(args.flag("guarded"), true);
  });

  it("falls back to defaults, then the empty string", async () => {
    const args = await read([]);

    assert.equal(args.positional("slug"), "");
    assert.equal(args.option("dir"), "");
    assert.equal(args.option("runner"), "claude");
    assert.equal(args.flag("guarded"), false);
  });

  it("leaves an option with no value empty rather than taking the next flag", async () => {
    const args = await read(["--dir", "--guarded"]);

    assert.equal(args.option("dir"), "");
    assert.equal(args.flag("guarded"), true);
  });

  it("refuses a missing required positional", async () => {
    const command = defineCommand({
      args: { slug: { description: "Slug.", type: "positional" } },
      meta: { description: "Test.", name: "test" },
      run: () => {
        assert.fail("ran without its positional");
      },
    });

    assert.equal(await command.invoke([], ""), "Missing required positional argument: SLUG");
  });
});
