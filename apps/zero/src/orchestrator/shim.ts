import { chmodSync, mkdirSync, writeFileSync } from "node:fs";

import { path } from "../node-path.ts";

const own = () => {
  const [, script = ""] = process.argv;
  const onNode = /^node(?:\.exe)?$/u.test(path.basename(process.execPath));

  return onNode ? [process.execPath, "--no-warnings", path.resolve(script)] : [process.execPath];
};

/**
 * Puts a `vgz` in the game's `.vgzero/bin/` that runs this very build of Zero, so an agent's
 * commands never reach an older one installed on the computer.
 */
export const writeShim = (dir: string, command = own()) => {
  const bin = path.join(dir, "bin");
  const file = path.join(bin, "vgz");

  mkdirSync(bin, { recursive: true });
  writeFileSync(
    file,
    `#!/bin/sh\nexec ${command.map((part) => `'${part.replaceAll("'", String.raw`'\''`)}'`).join(" ")} "$@"\n`,
  );
  chmodSync(file, 0o755);
  writeFileSync(
    path.join(bin, "vgz.cmd"),
    `@echo off\r\n${command.map((part) => `"${part}"`).join(" ")} %*\r\n`,
  );
};
