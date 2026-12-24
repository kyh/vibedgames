#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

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

if (binary === null) {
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
