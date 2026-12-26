#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { asJsonObject, asString, parseJson } from "./json.ts";

const PACKAGE_MANIFEST = new URL("../package.json", import.meta.url);

const ownVersion = () =>
  asString(asJsonObject(parseJson(readFileSync(PACKAGE_MANIFEST, "utf-8")))?.version);

const nativeBinary = () => {
  const name = process.platform === "win32" ? "vgf.exe" : "vgf";

  try {
    return createRequire(import.meta.url).resolve(
      `@vibedgames/factory-${process.platform}-${process.arch}/bin/${name}`,
    );
  } catch {
    return null;
  }
};

const FALLBACK = "./vgf-node.js";
const binary = nativeBinary();
const [first] = process.argv.slice(2);

if (first === "--version" || first === "-v") {
  process.stdout.write(`${ownVersion() ?? "unknown"}\n`);
} else if (binary === null) {
  await import(FALLBACK);
} else {
  const result = spawnSync(binary, process.argv.slice(2), { stdio: "inherit" });

  if (result.error !== undefined) {
    process.stderr.write(`vgf: couldn't start ${binary}: ${result.error.message}\n`);
    process.exit(1);
  }

  if (result.signal !== null) {
    process.kill(process.pid, result.signal);
  }

  process.exit(result.status ?? 1);
}
