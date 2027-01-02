import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { IMAGE_TOOL_NAMES } from "@repo/contract/asset/image-tools";

import { ASSET_TOOLS } from "./asset-tools.ts";

const PYTHON_TOOLS = new Set(["align-framing", "rebuild-object", "render-threejs"]);

const nodeTools = Object.keys(ASSET_TOOLS).filter((name) => !PYTHON_TOOLS.has(name));

const sourceOf = (name: string) =>
  readFileSync(path.join(import.meta.dirname, "asset", `${name}.ts`), "utf-8");

const namesIn = (source: string, pattern: RegExp) =>
  new Set([...source.matchAll(pattern)].map((match) => match.groups?.name ?? ""));

const declaredBooleans = (source: string) =>
  namesIn(
    /booleans:\s*\[(?<list>[^\]]*)\]/u.exec(source)?.groups?.list ?? "",
    /"(?<name>[^"]+)"/gu,
  );

test("every asset tool has its module", () => {
  for (const name of Object.keys(ASSET_TOOLS)) {
    assert.ok(sourceOf(name).includes("export const run"), `${name}.ts exports no run`);
  }
});

test("every asset tool declares the boolean flags it reads", () => {
  const offenders = nodeTools.flatMap((name) => {
    const source = sourceOf(name);
    const declared = declaredBooleans(source);

    const missing = [...namesIn(source, /getFlag\(\s*args\s*,\s*"(?<name>[^"]+)"/gu)].filter(
      (flag) => !declared.has(flag),
    );

    return missing.length > 0 ? [`${name}: ${missing.join(", ")}`] : [];
  });

  assert.deepEqual(offenders, []);
});

test("every flag an asset tool advertises is declared or takes a value", () => {
  const offenders = nodeTools.flatMap((name) => {
    const source = sourceOf(name);
    const declared = declaredBooleans(source);

    const valued = namesIn(
      source,
      /get(?:String|Number|Int|All)\(\s*args\s*,\s*"(?<name>[^"]+)"/gu,
    );

    const metavar = namesIn(source, /--(?<name>[a-z0-9][a-z0-9-]*)[= ](?:[A-Z_]{2,}|<)/gu);
    const advertised = namesIn(source, /--(?<name>[a-z0-9][a-z0-9-]*)/gu);

    advertised.delete("help");

    const gap = [...advertised].filter(
      (flag) => !declared.has(flag) && !valued.has(flag) && !metavar.has(flag),
    );

    return gap.length > 0 ? [`${name}: ${gap.toSorted().join(", ")}`] : [];
  });

  assert.deepEqual(offenders, []);
});

test("every asset tool loads and reports a usage error, not a crash", (t) => {
  const cwd = mkdtempSync(path.join(tmpdir(), "vg-asset-"));
  t.after(() => {
    rmSync(cwd, { force: true, recursive: true });
  });

  const registry = path.join(import.meta.dirname, "asset-tools.ts");

  const offenders = nodeTools.flatMap((name) => {
    const run = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `const { ASSET_TOOLS } = await import(${JSON.stringify(registry)}); (await ASSET_TOOLS[${JSON.stringify(name)}].load())([]);`,
      ],
      { cwd, encoding: "utf-8", timeout: 30_000 },
    );

    const output = `${run.stdout}${run.stderr}`;

    if (/\b(?:Reference|Type|Syntax)Error\b|^\s+at .+:\d+:\d+\)?$/mu.test(output)) {
      return [`${name}: ${output.trim().split("\n")[0] ?? ""}`];
    }

    return [0, 1, 2].includes(run.status ?? -1) ? [] : [`${name}: exit ${run.status}`];
  });

  assert.deepEqual(offenders, []);
});

test("vg asset <tool> --help names the tool and lists its options", () => {
  const cli = path.join(import.meta.dirname, "..", "index.ts");

  const help = spawnSync(process.execPath, [cli, "asset", "pack-spritesheet", "--help"], {
    encoding: "utf-8",
  });

  assert.equal(help.status, 0, help.stderr);
  assert.ok(help.stdout.startsWith(ASSET_TOOLS["pack-spritesheet"].description));
  assert.match(help.stdout, /--input-dir <value>/u);
});

test("every asset tool runs hosted except the interactive editor, the many-step rebuild-object and render-threejs's own recipe", () => {
  const local = new Set(["rebuild-object", "render-threejs", "tilemap-editor"]);

  assert.deepEqual(
    IMAGE_TOOL_NAMES.toSorted(),
    Object.keys(ASSET_TOOLS)
      .filter((name) => !local.has(name))
      .toSorted(),
  );
});
